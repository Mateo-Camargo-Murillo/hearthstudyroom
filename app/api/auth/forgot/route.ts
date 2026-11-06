import { publicOrigin, sameOrigin, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createSupabaseServer } from "@/lib/supabase/server";
import { normalizeEmail } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!rateLimit(clientKey(request, "forgot"), 30, 60 * 60 * 1000).ok) {
    return bad("rate_limited", "Too many reset requests. Try again later.", 429);
  }
  const body = asRecord(await readJson(request));
  const email = normalizeEmail(body?.email);
  if (!email) return bad("invalid", "Enter the email on your account.", 400);
  if (!rateLimit(`forgot:${email}`, 4, 60 * 60 * 1000).ok) {
    return bad("rate_limited", "Too many reset requests. Try again later.", 429);
  }

  if (supabaseConfigured()) {
    const supabase = await createSupabaseServer();
    const origin = publicOrigin(request);
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
    });
    return json({ ok: true, previewCode: null });
  }

  return json({
    ok: true,
    previewCode: null,
    previewNote: "No email service is connected, so a reset code is not created. Connect Supabase to send reset email.",
  });
}
