import { NextResponse } from "next/server";
import { publicOrigin, supabaseConfigured } from "@/lib/env";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  const next = url.searchParams.get("next") ?? "/study";
  const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/study";
  if (supabaseConfigured()) {
    const code = url.searchParams.get("code");
    if (code) {
      const supabase = await createSupabaseServer();
      await supabase.auth.exchangeCodeForSession(code);
    }
  }
  return NextResponse.redirect(new URL(safeNext, origin));
}
