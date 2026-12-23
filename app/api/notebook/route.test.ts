import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyNotebook } from "@/lib/notebook";

const getViewer = vi.fn();
const currentEntitlement = vi.fn();
const sameOrigin = vi.fn(() => true);
const getNotebook = vi.fn();
const saveNotebookRecord = vi.fn();
const importNotebookRecord = vi.fn();
const productionStoreReady = vi.fn(() => true);

vi.mock("@/lib/auth", () => ({
  getViewer: () => getViewer(),
  currentEntitlement: (id: string | null) => currentEntitlement(id),
}));

vi.mock("@/lib/env", () => ({
  sameOrigin: () => sameOrigin(),
  authMode: () => "database",
  stripeConfigured: () => false,
  supabaseConfigured: () => false,
  productionStoreReady: () => productionStoreReady(),
}));

vi.mock("@/lib/data", () => ({
  getNotebook: (id: string) => getNotebook(id),
  saveNotebookRecord: (id: string, data: unknown) => saveNotebookRecord(id, data),
  importNotebookRecord: (id: string, data: unknown) => importNotebookRecord(id, data),
}));

describe("notebook API", () => {
  beforeEach(() => {
    getViewer.mockReset();
    currentEntitlement.mockReset();
    sameOrigin.mockReturnValue(true);
    productionStoreReady.mockReturnValue(true);
    getNotebook.mockReset();
    saveNotebookRecord.mockReset();
    importNotebookRecord.mockReset();
    getNotebook.mockResolvedValue(null);
    saveNotebookRecord.mockResolvedValue(undefined);
    importNotebookRecord.mockResolvedValue(undefined);
  });

  it("reports Notes as read-only for signed-out visitors", async () => {
    getViewer.mockResolvedValue(null);
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ premium: false, writable: false, notebook: emptyNotebook() });
  });

  it("returns saved account notes for a signed-in reader", async () => {
    getViewer.mockResolvedValue({ id: "user-1", email: "a@b.c", displayName: "A", emailVerified: true });
    currentEntitlement.mockResolvedValue({ premium: false, status: "none", renewsAt: null, plan: null });
    getNotebook.mockResolvedValue({
      subjects: [{ id: "s1", name: "History", createdAt: "2026-12-01T00:00:00.000Z" }],
      notes: [],
      plan: "",
      blocks: [],
      reflections: [],
    });
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(200);
    const payload = await response.json() as { writable: boolean; notebook: { subjects: { name: string }[] } };
    expect(payload.writable).toBe(false);
    expect(payload.notebook.subjects[0]?.name).toBe("History");
  });

  it("rejects notebook writes without Premium", async () => {
    getViewer.mockResolvedValue({ id: "user-1", email: "a@b.c", displayName: "A", emailVerified: true });
    currentEntitlement.mockResolvedValue({ premium: false, status: "none", renewsAt: null, plan: null });
    const { PUT } = await import("./route");
    const response = await PUT(new Request("http://localhost/api/notebook", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({ subjects: [], notes: [], plan: "", blocks: [], reflections: [] }),
    }));
    expect(response.status).toBe(403);
    const payload = await response.json() as { error: string };
    expect(payload.error).toBe("premium_required");
    expect(saveNotebookRecord).not.toHaveBeenCalled();
  });

  it("allows notebook writes when Premium is active", async () => {
    getViewer.mockResolvedValue({ id: "user-1", email: "a@b.c", displayName: "A", emailVerified: true });
    currentEntitlement.mockResolvedValue({ premium: true, status: "active", renewsAt: null, plan: "month" });
    const { PUT } = await import("./route");
    const response = await PUT(new Request("http://localhost/api/notebook", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({ subjects: [], notes: [], plan: "", blocks: [], reflections: [] }),
    }));
    expect(response.status).toBe(200);
    const payload = await response.json() as { ok: boolean; writable: boolean };
    expect(payload).toMatchObject({ ok: true, writable: true });
    expect(saveNotebookRecord).toHaveBeenCalled();
  });

  it("imports local notes once when the account notebook is empty", async () => {
    getViewer.mockResolvedValue({ id: "user-1", email: "a@b.c", displayName: "A", emailVerified: true });
    const { POST } = await import("./route");
    const notebook = {
      subjects: [{ id: "s1", name: "Biology", createdAt: "2026-12-01T00:00:00.000Z" }],
      notes: [],
      plan: "",
      blocks: [],
      reflections: [],
    };
    const response = await POST(new Request("http://localhost/api/notebook", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify(notebook),
    }));
    expect(response.status).toBe(200);
    const payload = await response.json() as { imported: boolean };
    expect(payload.imported).toBe(true);
    expect(importNotebookRecord).toHaveBeenCalled();
  });
});
