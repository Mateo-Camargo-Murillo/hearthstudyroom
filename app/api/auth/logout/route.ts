import { signOut } from "@/lib/auth";
import { sameOrigin } from "@/lib/env";
import { bad, json } from "@/lib/http";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  await signOut();
  return json({ ok: true });
}
