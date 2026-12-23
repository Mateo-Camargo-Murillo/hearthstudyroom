import { getViewer, verifyLocalEmail } from "@/lib/auth";
import { productionStoreReady, publicOrigin, sameOrigin, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "Email verification needs the production database.", 503);
  const viewer = await getViewer();
  if (!viewer) return bad("unauthorized", "Sign in to continue.", 401);
  if (!(await rateLimit(`verify:${viewer.id}`, 8, 15 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many verification attempts.", 429);
  }
  const body = asRecord(await readJson(request));
  const action = body?.action === "resend" ? "resend" : "confirm";

  if (supabaseConfigured()) {
    if (action === "resend") {
      const supabase = await createSupabaseServer();
      const origin = publicOrigin(request);
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: viewer.email,
        options: { emailRedirectTo: `${origin}/auth/callback?next=/study` },
      });
      if (error) return bad("invalid", error.message, 400);
      return json({ ok: true, previewCode: null });
    }
    return bad("invalid", "Open the link in your email to verify this account.", 400);
  }

  if (action === "resend") {
    return json({ ok: true, previewCode: null });
  }
  const code = typeof body?.code === "string" ? body.code : "";
  const ok = await verifyLocalEmail(viewer.id, code);
  if (!ok) return bad("invalid", "That code is not valid or it has expired.", 400);
  return json({ ok: true });
}
