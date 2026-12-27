import { cookies } from "next/headers";
import { authMode, productionStoreReady, publicOrigin, sameOrigin, supabaseConfigured } from "@/lib/env";
import { SESSION_COOKIE, signUpLocal } from "@/lib/auth";
import { issueLocalVerification } from "@/lib/local-verification";
import * as sqlRepo from "@/lib/repos/sql";
import { sha256 } from "@/lib/tokens";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { encodePendingVerify, pendingVerifyCookie, previewVerificationEnabled, safeNextPath } from "@/lib/pending-verify";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createSupabaseServer } from "@/lib/supabase/server";
import { normalizeEmail, readDisplayName, readPassword } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "Accounts need the production database before sign-up can work.", 503);
  if (!(await rateLimit(clientKey(request, "signup"), 40, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many accounts were started. Try again later.", 429);
  }
  const body = asRecord(await readJson(request));
  const email = normalizeEmail(body?.email);
  const password = readPassword(body?.password);
  const displayName = readDisplayName(body?.displayName);
  const next = safeNextPath(typeof body?.next === "string" ? body.next : "/study");
  if (!email || !password || !displayName) {
    return bad("invalid", "Use a real email, a display name, and a password of at least 8 characters.", 400);
  }
  if (!(await rateLimit(`signup:${email}`, 4, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many accounts were started for this email. Try again later.", 429);
  }

  if (supabaseConfigured()) {
    const supabase = await createSupabaseServer();
    const origin = publicOrigin(request);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/study`,
        data: { display_name: displayName },
      },
    });
    if (error) {
      const exists = error.message.toLowerCase().includes("already");
      return bad(exists ? "exists" : "invalid", exists ? "An account with that email already exists." : error.message, exists ? 409 : 400);
    }
    const verified = Boolean(data.session && data.user?.email_confirmed_at);
    const needsVerification = !verified;
    if (needsVerification) {
      // Signing out also removes PKCE verifiers, so only do it when signup created a session.
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      const token = encodePendingVerify({
        userId: data.user?.id ?? "",
        email,
        next,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });
      if (token) {
        const jar = await cookies();
        jar.set(pendingVerifyCookie(token));
      }
    }
    return json({
      ok: true,
      authMode: authMode(),
      needsVerification,
      email,
      previewCode: null,
    });
  }

  if (!previewVerificationEnabled()) {
    return bad("unconfigured", "Creating an account requires email verification. Connect Supabase to send verification emails.", 503);
  }
  const result = await signUpLocal({ email, password, displayName });
  if (result.error === "exists") return bad("exists", "An account with that email already exists.", 409);
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) {
    await sqlRepo.deleteSession(sha256(previous));
    jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: false, path: "/", maxAge: 0 });
  }
  await issueLocalVerification(result.userId!, email, next);
  await rateLimit(`verify-resend:${email}`, 1, 60 * 1000);
  return json({
    ok: true,
    authMode: result.authMode,
    needsVerification: true,
    email,
    previewCode: null,
  });
}
