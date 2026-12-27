import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { publicOrigin, supabaseConfigured } from "@/lib/env";
import { clearedPendingVerifyCookie, decodePendingVerify, PENDING_VERIFY_COOKIE, safeNextPath } from "@/lib/pending-verify";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  const jar = await cookies();
  const pending = decodePendingVerify(jar.get(PENDING_VERIFY_COOKIE)?.value);
  const requested = url.searchParams.get("next");
  // Preserve the destination chosen at signup while keeping the existing Supabase redirect URL.
  const safeNext = safeNextPath(
    pending && (!requested || requested === "/study") ? pending.next : requested ?? pending?.next,
  );
  if (!supabaseConfigured()) {
    const viewer = await getViewer();
    if (viewer?.emailVerified) return NextResponse.redirect(new URL(safeNext, origin));
    return failed(origin, safeNext);
  }

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const authError = url.searchParams.get("error");
  if (authError) return failed(origin, safeNext);
  if (!code && !(tokenHash && type)) return failed(origin, safeNext);

  const supabase = await createSupabaseServer();
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return failed(origin, safeNext);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as "signup" | "email" | "magiclink" | "recovery" | "invite" | "email_change",
    });
    if (error) return failed(origin, safeNext);
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user?.email_confirmed_at) {
    if (data.user) await supabase.auth.signOut({ scope: "local" });
    return failed(origin, safeNext);
  }

  const response = NextResponse.redirect(new URL(safeNext, origin));
  response.cookies.set(clearedPendingVerifyCookie());
  return response;
}

function failed(origin: string, next: string) {
  // Cross-device verification consumes the email link at Supabase, but cannot
  // always create a session in that browser. Ask the user to log in.
  const target = new URL("/login", origin);
  target.searchParams.set("next", next);
  target.searchParams.set("notice", "verify");
  return NextResponse.redirect(target);
}
