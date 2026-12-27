import { cookies } from "next/headers";
import { productionStoreReady, sameOrigin, supabaseConfigured } from "@/lib/env";
import { signInLocal } from "@/lib/auth";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { clearedPendingVerifyCookie, encodePendingVerify, pendingVerifyCookie, previewVerificationEnabled, safeNextPath } from "@/lib/pending-verify";
import { issueLocalVerification, readLocalPending } from "@/lib/local-verification";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createSupabaseServer } from "@/lib/supabase/server";
import { normalizeEmail, readPassword } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "Accounts need the production database before sign-in can work.", 503);
  if (!(await rateLimit(clientKey(request, "login"), 80, 15 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many sign-in attempts. Wait a few minutes and try again.", 429);
  }
  const body = asRecord(await readJson(request));
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !readPassword(password)) return bad("invalid", "Email or password is not valid.", 400);
  if (!(await rateLimit(`login:${email}`, 8, 15 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many sign-in attempts. Wait a few minutes and try again.", 429);
  }

  if (supabaseConfigured()) {
    const supabase = await createSupabaseServer();
    const result = await supabase.auth.signInWithPassword({ email, password });
    const error = result.error;
    const unverifiedSession = !error && !result.data.user?.email_confirmed_at;
    if (unverifiedSession) await supabase.auth.signOut({ scope: "local" });
    if (error || unverifiedSession) {
      const unconfirmed = unverifiedSession || error?.code === "email_not_confirmed" || Boolean(error?.message.toLowerCase().includes("email not confirmed"));
      if (unconfirmed) {
        const token = encodePendingVerify({
          userId: "",
          email,
          next: safeNextPath(typeof body?.next === "string" ? body.next : "/study"),
          exp: Date.now() + 24 * 60 * 60 * 1000,
        });
        if (token) {
          const jar = await cookies();
          jar.set(pendingVerifyCookie(token));
        }
        return bad("unverified", "Verify your email to activate this account.", 403);
      }
      return bad("invalid", "Email or password is not valid.", 401);
    }
    const jar = await cookies();
    jar.set(clearedPendingVerifyCookie());
    return json({ ok: true });
  }

  const result = await signInLocal(email, password);
  if (result.error === "unverified") {
    if (previewVerificationEnabled()) {
      const pending = await readLocalPending();
      if (!pending || pending.userId !== result.userId || !pending.previewToken) {
        await issueLocalVerification(result.userId!, email, safeNextPath(typeof body?.next === "string" ? body.next : "/study"));
      }
    }
    return bad("unverified", "Verify your email to activate this account.", 403);
  }
  if (result.error) return bad("invalid", "Email or password is not valid.", 401);
  const jar = await cookies();
  jar.set(clearedPendingVerifyCookie());
  return json({ ok: true });
}
