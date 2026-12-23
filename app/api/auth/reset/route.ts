import { getViewer, resetLocalPassword } from "@/lib/auth";
import { productionStoreReady, sameOrigin, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createSupabaseServer } from "@/lib/supabase/server";
import { normalizeEmail, readPassword } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "Password reset needs the production database.", 503);
  if (!(await rateLimit(clientKey(request, "reset"), 30, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many password changes. Try again later.", 429);
  }
  const body = asRecord(await readJson(request));
  const password = readPassword(body?.password);
  if (!password) return bad("invalid", "Choose a password of at least 8 characters.", 400);

  if (supabaseConfigured()) {
    const viewer = await getViewer();
    if (!viewer) return bad("unauthorized", "Open the reset link from your email, then choose a new password.", 401);
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return bad("invalid", error.message, 400);
    await supabase.auth.signOut({ scope: "others" });
    return json({ ok: true });
  }

  const email = normalizeEmail(body?.email);
  const code = typeof body?.code === "string" ? body.code : "";
  if (!email || code.trim().length < 6) return bad("invalid", "Enter your email, reset code, and a new password.", 400);
  if (!(await rateLimit(`reset:${email}`, 5, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many password changes. Try again later.", 429);
  }
  const ok = await resetLocalPassword(email, code, password);
  if (!ok) return bad("invalid", "That reset code is not valid or it has expired.", 400);
  return json({ ok: true });
}
