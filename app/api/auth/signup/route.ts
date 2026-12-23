import { authMode, productionStoreReady, publicOrigin, sameOrigin, supabaseConfigured } from "@/lib/env";
import { signUpLocal } from "@/lib/auth";
import { asRecord, bad, json, readJson } from "@/lib/http";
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
    return json({
      ok: true,
      authMode: authMode(),
      needsVerification: !data.session,
      previewCode: null,
    });
  }

  const result = await signUpLocal({ email, password, displayName });
  if (result.error === "exists") return bad("exists", "An account with that email already exists.", 409);
  return json({
    ok: true,
    authMode: result.authMode,
    needsVerification: false,
    previewCode: null,
  });
}
