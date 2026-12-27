import { afterEach, describe, expect, it } from "vitest";
import { decodePendingVerify, encodePendingVerify, safeNextPath } from "@/lib/pending-verify";

const originalSecret = process.env.SUPABASE_SECRET_KEY;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = originalSecret;
});

describe("pending email verification", () => {
  it("round-trips a signed pending signup and rejects a changed token", () => {
    process.env.SUPABASE_SECRET_KEY = "test-secret-key";
    const token = encodePendingVerify({
      userId: "user-1",
      email: "reader@example.com",
      next: "/dashboard",
      exp: Date.now() + 60_000,
    });
    expect(token).toBeTruthy();
    expect(decodePendingVerify(token)).toMatchObject({
      userId: "user-1",
      email: "reader@example.com",
      next: "/dashboard",
    });
    expect(decodePendingVerify(`${token}x`)).toBeNull();
  });

  it("expires old pending signups and keeps redirects on this site", () => {
    process.env.SUPABASE_SECRET_KEY = "test-secret-key";
    const token = encodePendingVerify({
      userId: "user-1",
      email: "reader@example.com",
      next: "/study",
      exp: Date.now() - 1,
    });
    expect(decodePendingVerify(token)).toBeNull();
    expect(safeNextPath("https://evil.example")).toBe("/study");
    expect(safeNextPath("//evil.example")).toBe("/study");
    expect(safeNextPath("/pricing")).toBe("/pricing");
  });
});
