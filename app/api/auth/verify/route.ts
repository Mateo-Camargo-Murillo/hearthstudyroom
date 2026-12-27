import { cookies } from "next/headers";
import { getViewer } from "@/lib/auth";
import { changeLocalPendingEmail, completeLocalVerification, issueLocalVerification, readLocalPending } from "@/lib/local-verification";
import { productionStoreReady, publicOrigin, sameOrigin, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import {
  clearedPendingVerifyCookie,
  decodePendingVerify,
  encodePendingVerify,
  PENDING_VERIFY_COOKIE,
  pendingVerifyCookie,
  previewVerificationEnabled,
  RESEND_COOLDOWN_SECONDS,
  safeNextPath,
} from "@/lib/pending-verify";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { normalizeEmail, readPassword } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "Email verification needs the production database.", 503);
  const body = asRecord(await readJson(request));
  const action = body?.action === "resend" ? "resend" : body?.action === "change-email" ? "change-email" : "confirm";

  if (supabaseConfigured()) {
    try {
      if (action === "resend") return await resendVerification(request, body);
      if (action === "change-email") return await changePendingEmail(request, body);
      return bad("invalid", "Open the link in your email to verify this account.", 400);
    } catch {
      return bad("unavailable", "Email verification could not be updated. Try again.", 503);
    }
  }

  if (!previewVerificationEnabled()) {
    return bad("unconfigured", "Email verification requires Supabase.", 503);
  }
  try {
    const pending = await readLocalPending();
    if (action === "change-email") {
      const currentEmail = normalizeEmail(pending?.email ?? body?.email);
      const nextEmail = normalizeEmail(body?.nextEmail);
      const password = readPassword(body?.password);
      if (!currentEmail || !nextEmail || !password) {
        return bad("invalid", "Enter the current email, the new email, and the account password.", 400);
      }
      if (currentEmail === nextEmail) return bad("invalid", "Enter a different email address.", 400);
      if (!(await rateLimit(clientKey(request, "verify-email-change"), 8, 60 * 60 * 1000)).ok) {
        return bad("rate_limited", "Too many email changes. Try again later.", 429);
      }
      const changed = await changeLocalPendingEmail(currentEmail, nextEmail, password);
      if (changed.error === "exists") return bad("exists", "An account with that email already exists.", 409);
      if (changed.error === "verified") return bad("invalid", "This email is already verified. Log in to continue.", 409);
      if (changed.error) return bad("invalid", "Email or password is not valid.", 401);
      await rateLimit(`verify-resend:${nextEmail}`, 1, RESEND_COOLDOWN_SECONDS * 1000);
      return json({ ok: true, email: nextEmail, retryAfter: RESEND_COOLDOWN_SECONDS });
    }

    if (!pending) return bad("unauthorized", "Log in with your account password to continue verifying your email.", 401);

    if (action === "resend") {
      const cooldown = await rateLimit(`verify-resend:${pending.email}`, 1, RESEND_COOLDOWN_SECONDS * 1000);
      if (!cooldown.ok) {
        return json({ error: "rate_limited", message: "Wait a minute before requesting another verification email.", retryAfter: RESEND_COOLDOWN_SECONDS }, 429);
      }
      if (!(await rateLimit(`verify-resend-hour:${pending.email}`, 5, 60 * 60 * 1000)).ok) {
        return bad("rate_limited", "Too many verification emails for this address. Try again later.", 429);
      }
      await issueLocalVerification(pending.userId, pending.email, pending.next);
      return json({ ok: true, email: pending.email, retryAfter: RESEND_COOLDOWN_SECONDS, previewCode: null });
    }

    if (!(await rateLimit(`verify:${pending.userId}`, 8, 15 * 60 * 1000)).ok) {
      return bad("rate_limited", "Too many verification attempts.", 429);
    }
    const code = typeof body?.code === "string" ? body.code : "";
    const verified = await completeLocalVerification(code);
    if (!verified) return bad("invalid", "That verification link is not valid or it has expired.", 400);
    return json({ ok: true, next: verified.next });
  } catch {
    return bad("unavailable", "Email verification could not be updated. Try again.", 503);
  }
}

async function resendVerification(request: Request, body: Record<string, unknown> | null) {
  const viewer = await getViewer();
  if (viewer?.emailVerified) return json({ ok: true, alreadyVerified: true, email: viewer.email });

  const pending = await readPending();
  const email = normalizeEmail(body?.email) ?? pending?.email ?? viewer?.email ?? null;
  if (!email) return bad("invalid", "Enter the email on the account.", 400);

  if (!(await rateLimit(clientKey(request, "verify-resend"), 12, 60 * 60 * 1000)).ok) {
    return json({ error: "rate_limited", message: "Too many verification emails. Try again later.", retryAfter: RESEND_COOLDOWN_SECONDS }, 429);
  }
  const cooldown = await rateLimit(`verify-resend:${email}`, 1, RESEND_COOLDOWN_SECONDS * 1000);
  if (!cooldown.ok) {
    return json({ error: "rate_limited", message: "Wait a minute before requesting another verification email.", retryAfter: RESEND_COOLDOWN_SECONDS }, 429);
  }
  if (!(await rateLimit(`verify-resend-hour:${email}`, 5, 60 * 60 * 1000)).ok) {
    return json({ error: "rate_limited", message: "Too many verification emails for this address. Try again later.", retryAfter: RESEND_COOLDOWN_SECONDS }, 429);
  }

  const supabase = await createSupabaseServer();
  const origin = publicOrigin(request);
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/study` },
  });
  if (error && !alreadySent(error.message)) return bad("invalid", "A new verification email could not be sent.", 400);
  return json({ ok: true, email, retryAfter: RESEND_COOLDOWN_SECONDS, previewCode: null });
}

async function changePendingEmail(request: Request, body: Record<string, unknown> | null) {
  if (!supabaseAdminConfigured()) return bad("unconfigured", "Email changes need the account service.", 503);
  const pending = await readPending();
  const viewer = await getViewer();
  const currentEmail = normalizeEmail(body?.email) ?? pending?.email ?? viewer?.email ?? null;
  const nextEmail = normalizeEmail(body?.nextEmail);
  const password = readPassword(body?.password);
  if (!currentEmail || !nextEmail || !password) {
    return bad("invalid", "Enter the current email, the new email, and the account password.", 400);
  }
  if (currentEmail === nextEmail) return bad("invalid", "Enter a different email address.", 400);
  if (!(await rateLimit(clientKey(request, "verify-email-change"), 8, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many email changes. Try again later.", 429);
  }

  const supabase = await createSupabaseServer();
  const signedIn = await supabase.auth.signInWithPassword({ email: currentEmail, password });
  if (!signedIn.error && signedIn.data.session) {
    if (!signedIn.data.user?.email_confirmed_at) {
      await supabase.auth.signOut({ scope: "local" });
      return bad("unverified", "Verify your email before changing this account.", 403);
    }
    await clearPending();
    return json({ ok: true, signedIn: true, email: currentEmail });
  }
  if (!isUnconfirmed(signedIn.error)) {
    return bad("invalid", "Email or password is not valid.", 401);
  }

  const admin = createSupabaseAdmin();
  const userId = pending?.userId || viewer?.id || (await userIdForEmail(admin, currentEmail));
  if (!userId) return bad("invalid", "That account could not be updated.", 400);
  const existing = await admin.auth.admin.getUserById(userId);
  const account = existing.data.user;
  if (!account || account.email?.toLowerCase() !== currentEmail) {
    return bad("invalid", "That account could not be updated.", 400);
  }
  if (account.email_confirmed_at) {
    return bad("invalid", "This email is already verified. Log in to continue.", 409);
  }

  const updated = await admin.auth.admin.updateUserById(userId, { email: nextEmail, email_confirm: false });
  if (updated.error) {
    const taken = updated.error.message.toLowerCase().includes("already") || updated.error.message.toLowerCase().includes("registered");
    return bad(taken ? "exists" : "invalid", taken ? "An account with that email already exists." : "The email could not be updated.", taken ? 409 : 400);
  }

  const origin = publicOrigin(request);
  const resent = await supabase.auth.resend({
    type: "signup",
    email: nextEmail,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/study` },
  });
  await writePending({
    userId,
    email: nextEmail,
    next: pending?.next ?? "/study",
    exp: Date.now() + 24 * 60 * 60 * 1000,
  });
  if (resent.error && !alreadySent(resent.error.message)) {
    return json({
      ok: true,
      email: nextEmail,
      retryAfter: RESEND_COOLDOWN_SECONDS,
      message: "The email was updated. Use resend if the new link does not arrive.",
    });
  }
  return json({ ok: true, email: nextEmail, retryAfter: RESEND_COOLDOWN_SECONDS });
}

async function userIdForEmail(admin: ReturnType<typeof createSupabaseAdmin>, email: string) {
  const linked = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const user = linked.data.user;
  if (!user?.id || user.email?.toLowerCase() !== email) return "";
  return user.id;
}

function isUnconfirmed(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const code = error.code?.toLowerCase() ?? "";
  const message = error.message?.toLowerCase() ?? "";
  return code === "email_not_confirmed" || message.includes("email not confirmed") || message.includes("not confirmed");
}

function alreadySent(message: string) {
  const text = message.toLowerCase();
  return text.includes("already") && text.includes("confirm");
}

async function readPending() {
  const jar = await cookies();
  return decodePendingVerify(jar.get(PENDING_VERIFY_COOKIE)?.value);
}

async function writePending(pending: { userId: string; email: string; next: string; exp: number }) {
  const token = encodePendingVerify({ ...pending, next: safeNextPath(pending.next) });
  if (!token) return;
  const jar = await cookies();
  jar.set(pendingVerifyCookie(token));
}

async function clearPending() {
  const jar = await cookies();
  jar.set(clearedPendingVerifyCookie());
}
