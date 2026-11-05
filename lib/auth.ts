import { cookies } from "next/headers";
import { authMode, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env";
import { entitlementFromSubscription } from "@/lib/entitlements";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getSubscription } from "@/lib/data";
import * as sqlRepo from "@/lib/repos/sql";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { randomToken, sha256, sixDigitCode } from "@/lib/tokens";
import { DEFAULT_ENTITLEMENT, type Viewer } from "@/lib/types";

export const SESSION_COOKIE = "hearth_session";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THIRTY_DAYS,
  };
}

export async function getViewer(): Promise<Viewer | null> {
  if (supabaseConfigured()) return supabaseViewer();
  return localViewer();
}

async function localViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await sqlRepo.findSessionUser(sha256(token));
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || row.email.split("@")[0],
    emailVerified: Boolean(row.email_verified_at),
  };
}

async function supabaseViewer(): Promise<Viewer | null> {
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const display = await supabase.from("profiles").select("display_name").eq("id", data.user.id).maybeSingle();
  const metaName = typeof data.user.user_metadata?.display_name === "string" ? data.user.user_metadata.display_name : "";
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    displayName: display.data?.display_name || metaName || (data.user.email ?? "").split("@")[0] || "Reader",
    emailVerified: Boolean(data.user.email_confirmed_at),
  };
}

export async function currentEntitlement(userId: string | null) {
  if (!userId) return { ...DEFAULT_ENTITLEMENT };
  const record = await getSubscription(userId);
  return entitlementFromSubscription(record);
}

export async function signUpLocal(input: { email: string; password: string; displayName: string }) {
  const passwordHash = await hashPassword(input.password);
  let userId: string;
  try {
    userId = await sqlRepo.createLocalUser({ email: input.email, passwordHash, displayName: input.displayName });
  } catch (error) {
    if (sqlRepo.isUniqueViolation(error)) return { error: "exists" as const };
    throw error;
  }
  const code = sixDigitCode();
  const expires = new Date(Date.now() + 1000 * 60 * 30);
  await sqlRepo.saveEmailToken(userId, "verify", sha256(code), expires);
  await startLocalSession(userId);
  return { error: null, previewCode: code, authMode: authMode() };
}

export async function signInLocal(email: string, password: string) {
  const user = await sqlRepo.findUserByEmail(email);
  if (!user) return { error: "invalid" as const };
  const match = await verifyPassword(password, user.password_hash);
  if (!match) return { error: "invalid" as const };
  await startLocalSession(user.id);
  return { error: null };
}

async function startLocalSession(userId: string) {
  const token = randomToken();
  await sqlRepo.createSession(userId, sha256(token), new Date(Date.now() + THIRTY_DAYS * 1000));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, cookieOptions());
}

export async function signOut() {
  if (supabaseConfigured()) {
    const supabase = await createSupabaseServer();
    await supabase.auth.signOut();
    return;
  }
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sqlRepo.deleteSession(sha256(token));
  jar.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}

export async function verifyLocalEmail(userId: string, code: string) {
  const ok = await sqlRepo.consumeEmailToken(userId, "verify", sha256(code.trim()));
  if (!ok) return false;
  await sqlRepo.markEmailVerified(userId);
  return true;
}

export async function resendLocalVerification(userId: string) {
  const code = sixDigitCode();
  await sqlRepo.saveEmailToken(userId, "verify", sha256(code), new Date(Date.now() + 1000 * 60 * 30));
  return code;
}

export async function requestLocalReset(email: string) {
  const user = await sqlRepo.findUserByEmail(email);
  if (!user) return null;
  const code = sixDigitCode();
  await sqlRepo.saveEmailToken(user.id, "reset", sha256(code), new Date(Date.now() + 1000 * 60 * 30));
  return code;
}

export async function resetLocalPassword(email: string, code: string, password: string) {
  const user = await sqlRepo.findUserByEmail(email);
  if (!user) return false;
  const ok = await sqlRepo.consumeEmailToken(user.id, "reset", sha256(code.trim()));
  if (!ok) return false;
  await sqlRepo.updatePasswordHash(user.id, await hashPassword(password));
  return true;
}

export async function deleteCurrentUser(viewer: Viewer) {
  if (supabaseConfigured()) {
    if (!supabaseAdminConfigured()) throw new Error("supabase_admin_unconfigured");
    const admin = createSupabaseAdmin();
    const { error } = await admin.auth.admin.deleteUser(viewer.id);
    if (error) throw new Error(error.message);
    return;
  }
  await signOut();
  await sqlRepo.deleteLocalUser(viewer.id);
}
