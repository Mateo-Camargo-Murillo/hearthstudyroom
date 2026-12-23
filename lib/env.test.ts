import { afterEach, describe, expect, it } from "vitest";
import {
  allowMemoryDatabase,
  productionStoreReady,
  publicOrigin,
  sameOrigin,
  supabaseAdminConfigured,
  supabaseConfigured,
  supabasePublishableKey,
  supabaseSecretKey,
} from "@/lib/env";

const originalAppUrl = process.env.APP_URL;
const originalNodeEnv = process.env.NODE_ENV;
const originalDatabaseUrl = process.env.DATABASE_URL;
const originalSupabaseUrl = process.env.SUPABASE_URL;
const originalSupabasePublishable = process.env.SUPABASE_PUBLISHABLE_KEY;
const originalSupabaseSecret = process.env.SUPABASE_SECRET_KEY;
const originalSupabaseAnon = process.env.SUPABASE_ANON_KEY;
const originalSupabaseService = process.env.SUPABASE_SERVICE_ROLE_KEY;

function setEnv(name: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[name];
  else env[name] = value;
}

afterEach(() => {
  setEnv("APP_URL", originalAppUrl);
  setEnv("NODE_ENV", originalNodeEnv);
  setEnv("DATABASE_URL", originalDatabaseUrl);
  setEnv("SUPABASE_URL", originalSupabaseUrl);
  setEnv("SUPABASE_PUBLISHABLE_KEY", originalSupabasePublishable);
  setEnv("SUPABASE_SECRET_KEY", originalSupabaseSecret);
  setEnv("SUPABASE_ANON_KEY", originalSupabaseAnon);
  setEnv("SUPABASE_SERVICE_ROLE_KEY", originalSupabaseService);
});

function request(headers: Record<string, string>) {
  return new Request("https://example.test/api/stripe/portal", {
    method: "POST",
    headers,
  });
}

describe("sameOrigin", () => {
  it("allows same-origin Sec-Fetch-Site even when Origin disagrees with the proxy Host", () => {
    expect(
      sameOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          host: "upstream.internal:443",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
  });

  it("refuses cross-site Sec-Fetch-Site", () => {
    expect(
      sameOrigin(
        request({
          origin: "https://evil.example",
          "x-forwarded-host": "upstream.internal:443",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("allows sec-fetch-site none", () => {
    expect(sameOrigin(request({ "sec-fetch-site": "none" }))).toBe(true);
  });

  it("when Sec-Fetch-Site is missing, requires Origin to match APP_URL", () => {
    process.env.APP_URL = "https://hearth-38d4.apps.grok.bot";
    expect(
      sameOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
        }),
      ),
    ).toBe(true);
    expect(
      sameOrigin(
        request({
          origin: "https://evil.example",
          "x-forwarded-host": "upstream.internal:443",
        }),
      ),
    ).toBe(false);
  });

  it("refuses a missing Origin when Sec-Fetch-Site is also missing", () => {
    expect(sameOrigin(request({ "x-forwarded-host": "upstream.internal:443" }))).toBe(false);
  });
});

describe("publicOrigin", () => {
  it("prefers APP_URL over proxy host headers", () => {
    process.env.APP_URL = "https://hearth-38d4.apps.grok.bot/";
    expect(
      publicOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://hearth-38d4.apps.grok.bot");
  });

  it("falls back to the browser Origin when APP_URL is unset", () => {
    delete process.env.APP_URL;
    expect(
      publicOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://hearth-38d4.apps.grok.bot");
  });
});

describe("production store", () => {
  it("allows the in-memory database outside production", () => {
    setEnv("NODE_ENV", "test");
    expect(allowMemoryDatabase()).toBe(true);
    expect(productionStoreReady()).toBe(true);
  });

  it("refuses a production site that has neither Supabase nor a hosted database", () => {
    setEnv("NODE_ENV", "production");
    setEnv("DATABASE_URL", undefined);
    setEnv("SUPABASE_URL", undefined);
    setEnv("SUPABASE_PUBLISHABLE_KEY", undefined);
    setEnv("SUPABASE_SECRET_KEY", undefined);
    setEnv("SUPABASE_ANON_KEY", undefined);
    setEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    expect(allowMemoryDatabase()).toBe(false);
    expect(productionStoreReady()).toBe(false);
  });

  it("treats a production DATABASE_URL as durable until Supabase keys are added", () => {
    setEnv("NODE_ENV", "production");
    setEnv("DATABASE_URL", "postgres://example");
    setEnv("SUPABASE_URL", undefined);
    setEnv("SUPABASE_PUBLISHABLE_KEY", undefined);
    setEnv("SUPABASE_SECRET_KEY", undefined);
    setEnv("SUPABASE_ANON_KEY", undefined);
    setEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    expect(productionStoreReady()).toBe(true);
  });

  it("requires the Supabase secret key once the project URL is set", () => {
    setEnv("NODE_ENV", "production");
    setEnv("SUPABASE_URL", "https://example.supabase.co");
    setEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example");
    setEnv("SUPABASE_SECRET_KEY", undefined);
    setEnv("SUPABASE_ANON_KEY", undefined);
    setEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    setEnv("DATABASE_URL", "postgres://example");
    expect(productionStoreReady()).toBe(false);
  });
});

describe("Supabase API keys", () => {
  it("prefers publishable and secret keys over the legacy names", () => {
    setEnv("SUPABASE_URL", "https://example.supabase.co");
    setEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_new");
    setEnv("SUPABASE_SECRET_KEY", "sb_secret_new");
    setEnv("SUPABASE_ANON_KEY", "legacy-anon");
    setEnv("SUPABASE_SERVICE_ROLE_KEY", "legacy-service");
    expect(supabasePublishableKey()).toBe("sb_publishable_new");
    expect(supabaseSecretKey()).toBe("sb_secret_new");
    expect(supabaseConfigured()).toBe(true);
    expect(supabaseAdminConfigured()).toBe(true);
  });

  it("falls back to the legacy anon and service_role keys", () => {
    setEnv("SUPABASE_URL", "https://example.supabase.co");
    setEnv("SUPABASE_PUBLISHABLE_KEY", undefined);
    setEnv("SUPABASE_SECRET_KEY", undefined);
    setEnv("SUPABASE_ANON_KEY", "legacy-anon");
    setEnv("SUPABASE_SERVICE_ROLE_KEY", "legacy-service");
    expect(supabasePublishableKey()).toBe("legacy-anon");
    expect(supabaseSecretKey()).toBe("legacy-service");
    expect(supabaseConfigured()).toBe(true);
    expect(supabaseAdminConfigured()).toBe(true);
  });
});

