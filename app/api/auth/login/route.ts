import { productionStoreReady, sameOrigin, supabaseConfigured } from "@/lib/env";
import { signInLocal } from "@/lib/auth";
import { asRecord, bad, json, readJson } from "@/lib/http";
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
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return bad("invalid", "Email or password is not valid.", 401);
    return json({ ok: true });
  }

  const result = await signInLocal(email, password);
  if (result.error) return bad("invalid", "Email or password is not valid.", 401);
  return json({ ok: true });
}
