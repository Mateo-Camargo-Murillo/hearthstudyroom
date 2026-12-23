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
    const authError = url.searchParams.get("error");
    if (authError) return NextResponse.redirect(new URL("/login", origin));
    if (code) {
      const supabase = await createSupabaseServer();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return NextResponse.redirect(new URL("/login", origin));
    }
  }
  return NextResponse.redirect(new URL(safeNext, origin));
}
