import { currentEntitlement, getViewer } from "@/lib/auth";
import { getNotebook, importNotebookRecord, saveNotebookRecord } from "@/lib/data";
import { productionStoreReady } from "@/lib/env";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";
import { emptyNotebook, notebookIsEmpty, parseNotebook } from "@/lib/notebook";

export async function GET() {
  if (!productionStoreReady()) {
    return json({ premium: false, writable: false, notebook: emptyNotebook() });
  }
  const viewer = await getViewer();
  if (!viewer) return json({ premium: false, writable: false, notebook: emptyNotebook() });
  const entitlement = await currentEntitlement(viewer.id);
  const stored = await getNotebook(viewer.id);
  return json({
    premium: entitlement.premium,
    writable: entitlement.premium,
    notebook: stored ? parseNotebook(stored) : emptyNotebook(),
  });
}

export async function POST(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  if (!productionStoreReady()) return bad("unconfigured", "Notes need the production database.", 503);
  const stored = await getNotebook(guarded.viewer.id);
  if (stored && !notebookIsEmpty(parseNotebook(stored))) {
    return json({ ok: true, imported: false, notebook: parseNotebook(stored) });
  }
  const raw = await readJson(request, 400_000);
  const record = asRecord(raw);
  if (!record) return bad("invalid", "The notebook could not be read.", 400);
  const notebook = parseNotebook(record);
  await importNotebookRecord(guarded.viewer.id, notebook);
  return json({ ok: true, imported: true, notebook });
}

export async function PUT(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  if (!productionStoreReady()) return bad("unconfigured", "Notes need the production database.", 503);
  const entitlement = await currentEntitlement(guarded.viewer.id);
  if (!entitlement.premium) {
    return bad("premium_required", "Notes are part of Premium. Your existing pages stay saved until you unlock writing again.", 403);
  }
  const raw = await readJson(request, 400_000);
  const record = asRecord(raw);
  if (!record) return bad("invalid", "The notebook could not be read.", 400);
  const notebook = parseNotebook(record);
  await saveNotebookRecord(guarded.viewer.id, notebook);
  return json({ ok: true, writable: true, notebook });
}
