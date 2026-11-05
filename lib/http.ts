import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { sameOrigin } from "@/lib/env";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function bad(error: string, message: string, status: number) {
  return json({ error, message }, status);
}

export async function readJson(request: Request, max = 20_000) {
  const text = await request.text();
  if (text.length > max) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function asRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export async function guard(request: Request) {
  if (!sameOrigin(request)) {
    return { error: bad("forbidden", "This action has to come from Hearth.", 403) };
  }
  const viewer = await getViewer();
  if (!viewer) return { error: bad("unauthorized", "Sign in to continue.", 401) };
  return { viewer };
}
