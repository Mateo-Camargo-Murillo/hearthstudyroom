import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  user: null as null | { id: string; email: string; email_confirmed_at?: string; user_metadata: Record<string, unknown> },
  signupSession: false,
  confirmed: false,
  signOut: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => state.jar.has(name) ? { name, value: state.jar.get(name)! } : undefined,
    set: (cookie: { name: string; value: string; maxAge?: number } | string, value?: string, options?: { maxAge?: number }) => {
      const entry = typeof cookie === "string" ? { name: cookie, value: value ?? "", ...options } : cookie;
      if (entry.maxAge === 0) state.jar.delete(entry.name);
      else state.jar.set(entry.name, entry.value);
    },
  }),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true, remaining: 1 }),
  clientKey: (_request: Request, action: string) => action,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServer: async () => {
    const makeUser = (email = "reader@example.com") => ({
      id: "supabase-user",
      email,
      ...(state.confirmed ? { email_confirmed_at: new Date().toISOString() } : {}),
      user_metadata: {},
    });
    return {
      auth: {
        signUp: async ({ email }: { email: string }) => {
          const user = makeUser(email);
          if (state.signupSession) state.user = user;
          return { data: { user, session: state.signupSession ? { access_token: "test" } : null }, error: null };
        },
        signInWithPassword: async ({ email }: { email: string }) => {
          state.user = makeUser(email);
          return { data: { user: state.user, session: { access_token: "test" } }, error: null };
        },
        getUser: async () => ({ data: { user: state.user }, error: null }),
        signOut: async (options: unknown) => {
          state.signOut(options);
          state.user = null;
          return { error: null };
        },
        exchangeCodeForSession: async (code: string) => {
          if (code !== "valid") return { error: new Error("invalid") };
          state.user = makeUser();
          return { error: null };
        },
      },
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      }),
    };
  },
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as verify } from "@/app/api/auth/verify/route";
import { GET as callback } from "@/app/auth/callback/route";
import { POST as createTask } from "@/app/api/tasks/route";
import { getViewer, SESSION_COOKIE } from "@/lib/auth";
import { decodePendingVerify, PENDING_VERIFY_COOKIE } from "@/lib/pending-verify";

function post(path: string, body: unknown) {
  return new Request(`http://127.0.0.1:3457${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
    body: JSON.stringify(body),
  });
}

const password = "test-password-123";

function useSupabase() {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
}

beforeEach(() => {
  state.jar.clear();
  state.user = null;
  state.signupSession = false;
  state.confirmed = false;
  state.signOut.mockClear();
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL", "APP_URL"]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => vi.unstubAllEnvs());

describe("preview registration", () => {
  it("requires verification before creating a session or saving account progress", async () => {
    const email = "local-reader@example.com";
    const response = await signup(post("/api/auth/signup", { email, password, displayName: "Reader", next: "/dashboard" }));
    expect(await response.json()).toMatchObject({ ok: true, needsVerification: true });
    expect(state.jar.has(SESSION_COOKIE)).toBe(false);
    expect(await getViewer()).toBeNull();
    expect((await createTask(post("/api/tasks", { title: "Blocked" }))).status).toBe(401);

    const signedIn = await login(post("/api/auth/login", { email, password }));
    expect(signedIn.status).toBe(403);
    expect(await signedIn.json()).toMatchObject({ error: "unverified" });
    expect(state.jar.has(SESSION_COOKIE)).toBe(false);

    const original = decodePendingVerify(state.jar.get(PENDING_VERIFY_COOKIE))!;
    expect(original.previewToken).toBeTruthy();

    const corrected = "corrected-reader@example.com";
    const changed = await verify(post("/api/auth/verify", { action: "change-email", nextEmail: corrected, password }));
    expect(changed.status).toBe(200);
    expect((await verify(post("/api/auth/verify", { action: "confirm", code: original.previewToken }))).status).toBe(400);

    await verify(post("/api/auth/verify", { action: "resend" }));
    const current = decodePendingVerify(state.jar.get(PENDING_VERIFY_COOKIE))!;
    expect(current.email).toBe(corrected);
    expect(current.previewToken).not.toBe(original.previewToken);

    const confirmed = await verify(post("/api/auth/verify", { action: "confirm", code: current.previewToken }));
    expect(await confirmed.json()).toMatchObject({ ok: true, next: "/dashboard" });
    expect(await getViewer()).toMatchObject({ email: corrected, emailVerified: true });
    expect((await createTask(post("/api/tasks", { title: "Saved" }))).status).toBe(201);
    expect((await verify(post("/api/auth/verify", { action: "confirm", code: current.previewToken }))).status).toBe(401);
  });

  it("does not expose preview verification in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://unused.example/test");
    const response = await signup(post("/api/auth/signup", { email: "prod@example.com", password, displayName: "Reader" }));
    expect(response.status).toBe(503);
    expect((await verify(post("/api/auth/verify", { action: "confirm", code: "anything" }))).status).toBe(503);
    expect(state.jar.has(SESSION_COOKIE)).toBe(false);
  });
});

describe("Supabase registration", () => {
  it("keeps a new account signed out until a valid callback confirms the email", async () => {
    useSupabase();
    const response = await signup(post("/api/auth/signup", { email: "reader@example.com", password, displayName: "Reader" }));
    expect(await response.json()).toMatchObject({ needsVerification: true });
    expect(state.signOut).not.toHaveBeenCalled();
    expect(await getViewer()).toBeNull();

    const empty = await callback(new Request("http://127.0.0.1:3457/auth/callback"));
    expect(new URL(empty.headers.get("location")!).pathname).toBe("/login");

    const invalid = await callback(new Request("http://127.0.0.1:3457/auth/callback?code=invalid"));
    expect(new URL(invalid.headers.get("location")!).pathname).toBe("/login");

    state.confirmed = true;
    const valid = await callback(new Request("http://127.0.0.1:3457/auth/callback?code=valid&next=/study"));
    expect(new URL(valid.headers.get("location")!).pathname).toBe("/study");
    expect(await getViewer()).toMatchObject({ emailVerified: true });
  });

  it("removes Supabase sessions for unverified accounts and blocks account data", async () => {
    useSupabase();
    state.signupSession = true;
    const response = await signup(post("/api/auth/signup", { email: "reader@example.com", password, displayName: "Reader" }));
    expect(await response.json()).toMatchObject({ needsVerification: true });
    expect(state.user).toBeNull();

    expect((await login(post("/api/auth/login", { email: "reader@example.com", password }))).status).toBe(403);
    expect(state.user).toBeNull();

    state.user = { id: "supabase-user", email: "reader@example.com", user_metadata: {} };
    expect(await getViewer()).toBeNull();
    expect((await createTask(post("/api/tasks", { title: "Blocked" }))).status).toBe(401);

    const result = await callback(new Request("http://127.0.0.1:3457/auth/callback?code=valid"));
    expect(new URL(result.headers.get("location")!).pathname).toBe("/login");
    expect(state.user).toBeNull();
  });
});
