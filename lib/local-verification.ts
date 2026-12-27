import { cookies } from "next/headers";
import { startLocalSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import {
  clearedPendingVerifyCookie,
  decodePendingVerify,
  encodePendingVerify,
  PENDING_VERIFY_COOKIE,
  pendingVerifyCookie,
  previewVerificationEnabled,
  safeNextPath,
  type PendingVerify,
} from "@/lib/pending-verify";
import * as sqlRepo from "@/lib/repos/sql";
import { randomToken, sha256 } from "@/lib/tokens";

function verificationHash(token: string, email: string) {
  return sha256(`${email}\n${token}`);
}

export async function readLocalPending() {
  if (!previewVerificationEnabled()) return null;
  const jar = await cookies();
  const pending = decodePendingVerify(jar.get(PENDING_VERIFY_COOKIE)?.value);
  if (!pending?.userId) return null;
  const user = await sqlRepo.findUserById(pending.userId);
  if (!user || user.email_verified_at || user.email !== pending.email) return null;
  return pending;
}

export async function issueLocalVerification(userId: string, email: string, next: string) {
  if (!previewVerificationEnabled()) throw new Error("preview_verification_disabled");
  const previewToken = randomToken();
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  await sqlRepo.saveEmailToken(userId, "verify", verificationHash(previewToken, email), new Date(exp));
  const pending: PendingVerify = { userId, email, next: safeNextPath(next), exp, previewToken };
  const token = encodePendingVerify(pending);
  if (!token) throw new Error("preview_verification_disabled");
  const jar = await cookies();
  jar.set(pendingVerifyCookie(token));
  return pending;
}

export async function completeLocalVerification(token: string) {
  const pending = await readLocalPending();
  if (!pending || !token) return null;
  const rows = await sql<{ id: string }>(
    `with consumed as (
       delete from email_tokens
       where user_id = $1 and purpose = 'verify' and token_hash = $2 and expires_at > now()
         and exists (
           select 1 from users
           where id = $1 and email = $3 and email_verified_at is null
         )
       returning user_id
     )
     update users set email_verified_at = now(), updated_at = now()
     where id in (select user_id from consumed)
     returning id`,
    [pending.userId, verificationHash(token, pending.email), pending.email],
  );
  if (!rows[0]) return null;
  await startLocalSession(rows[0].id);
  const jar = await cookies();
  jar.set(clearedPendingVerifyCookie());
  return pending;
}

export async function changeLocalPendingEmail(currentEmail: string, nextEmail: string, password: string) {
  if (!previewVerificationEnabled()) return { error: "disabled" as const };
  const user = await sqlRepo.findUserByEmail(currentEmail);
  if (!user || !(await verifyPassword(password, user.password_hash))) return { error: "invalid" as const };
  if (user.email_verified_at) return { error: "verified" as const };
  const pending = await readLocalPending();
  try {
    const rows = await sql<{ id: string }>(
      `with changed as (
         update users set email = $2, updated_at = now()
         where id = $1 and email = $3 and email_verified_at is null
         returning id
       ), removed as (
         delete from email_tokens
         where user_id in (select id from changed) and purpose = 'verify'
         returning id
       )
       select id from changed`,
      [user.id, nextEmail, currentEmail],
    );
    if (!rows.length) return { error: "invalid" as const };
  } catch (error) {
    if (sqlRepo.isUniqueViolation(error)) return { error: "exists" as const };
    throw error;
  }
  const updated = await issueLocalVerification(user.id, nextEmail, pending?.next ?? "/study");
  return { error: null, pending: updated };
}
