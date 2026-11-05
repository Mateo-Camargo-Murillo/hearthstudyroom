import { currentEntitlement } from "@/lib/auth";
import { deleteTask, updateTask } from "@/lib/data";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";
import { readTitle } from "@/lib/validators";
import type { Task } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const { id } = await context.params;
  const body = asRecord(await readJson(request));
  if (!body) return bad("invalid", "The task update was empty.", 400);
  const entitlement = await currentEntitlement(guarded.viewer.id);
  if (!entitlement.premium && ("priority" in body || "dueOn" in body || "listName" in body)) {
    return bad("premium_required", "Lists, priorities, and due dates are part of Premium.", 403);
  }
  const patch: Partial<Pick<Task, "title" | "completed" | "priority" | "dueOn" | "listName">> = {};
  if ("title" in body) {
    const title = readTitle(body.title);
    if (!title) return bad("invalid", "Give the task a short title.", 400);
    patch.title = title;
  }
  if ("completed" in body) {
    if (typeof body.completed !== "boolean") return bad("invalid", "Completed needs to be true or false.", 400);
    patch.completed = body.completed;
  }
  if (entitlement.premium && "priority" in body) {
    patch.priority = body.priority === "low" || body.priority === "normal" || body.priority === "high" ? body.priority : null;
  }
  if (entitlement.premium && "dueOn" in body) {
    patch.dueOn = typeof body.dueOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueOn) ? body.dueOn : null;
  }
  if (entitlement.premium && "listName" in body) {
    patch.listName = typeof body.listName === "string" && body.listName.trim() ? body.listName.trim().slice(0, 40) : null;
  }
  const task = await updateTask(guarded.viewer.id, id, patch);
  if (!task) return bad("not_found", "That task is not on your desk.", 404);
  return json({ task });
}

export async function DELETE(request: Request, context: Context) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const { id } = await context.params;
  const removed = await deleteTask(guarded.viewer.id, id);
  if (!removed) return bad("not_found", "That task is not on your desk.", 404);
  return json({ ok: true });
}
