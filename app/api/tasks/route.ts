import { currentEntitlement } from "@/lib/auth";
import { countTasks, createTask, listTasks } from "@/lib/data";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";
import { readTitle } from "@/lib/validators";
import type { Task } from "@/lib/types";

export async function GET(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  return json({ tasks: await listTasks(guarded.viewer.id) });
}

export async function POST(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const body = asRecord(await readJson(request));
  const title = readTitle(body?.title);
  if (!title) return bad("invalid", "Give the task a short title.", 400);
  if ((await countTasks(guarded.viewer.id)) >= 200) {
    return bad("limit", "The desk is full. Finish or remove a task before adding another.", 400);
  }
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const priority = readPriority(body?.priority);
  const dueOn = readDue(body?.dueOn);
  const listName = readList(body?.listName);
  if (!entitlement.premium && (priority || dueOn || listName)) {
    return bad("premium_required", "Lists, priorities, and due dates are part of Premium.", 403);
  }
  const task = await createTask(guarded.viewer.id, {
    title,
    priority: entitlement.premium ? priority : null,
    dueOn: entitlement.premium ? dueOn : null,
    listName: entitlement.premium ? listName : null,
  });
  return json({ task }, 201);
}

function readPriority(value: unknown): Task["priority"] {
  if (value === "low" || value === "normal" || value === "high") return value;
  return null;
}

function readDue(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

function readList(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (!name) return null;
  return name.slice(0, 40);
}
