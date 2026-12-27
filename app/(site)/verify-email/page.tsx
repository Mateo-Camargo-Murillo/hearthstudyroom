import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VerifyEmailPanel } from "@/components/auth/verify-email-panel";
import { getViewer } from "@/lib/auth";
import { supabaseConfigured } from "@/lib/env";
import { readLocalPending } from "@/lib/local-verification";
import { decodePendingVerify, PENDING_VERIFY_COOKIE, previewVerificationEnabled, safeNextPath } from "@/lib/pending-verify";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Verify your email to activate your Hearth account and save study progress.",
  robots: { index: false, follow: false },
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const viewer = await getViewer();
  const jar = await cookies();
  const preview = previewVerificationEnabled();
  const pending = preview
    ? await readLocalPending()
    : decodePendingVerify(jar.get(PENDING_VERIFY_COOKIE)?.value);
  const next = safeNextPath(params.next ?? pending?.next ?? "/study");

  if (viewer?.emailVerified && (!pending || viewer.email.toLowerCase() === pending.email.toLowerCase())) {
    redirect(next);
  }

  return (
    <VerifyEmailPanel
      email={pending?.email || ""}
      next={next}
      notice={params.notice === "link" ? "That verification link could not sign you in. Request a new email, or log in if you already verified." : null}
      canVerify={supabaseConfigured() || preview}
      preview={preview}
      previewToken={preview ? pending?.previewToken ?? null : null}
    />
  );
}
