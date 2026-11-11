import type { Task } from "@/lib/types";

export type StudySubject = {
  id: string;
  name: string;
  createdAt: string;
};

export type StudyNote = {
  id: string;
  subjectId: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type StudyReflection = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type NotebookData = {
  subjects: StudySubject[];
  notes: StudyNote[];
  plan: string;
  reflections: StudyReflection[];
};

const KEY = "hearth.notes.v1";

export function emptyNotebook(): NotebookData {
  return { subjects: [], notes: [], plan: "", reflections: [] };
}

export function notesKey(userId: string | null) {
  return userId ? `${KEY}:${userId}` : KEY;
}

export function torontoToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function groupDeskTasks(tasks: Task[], today = torontoToday()) {
  const todayTasks: Task[] = [];
  const outstanding: Task[] = [];
  const finished: Task[] = [];
  for (const task of tasks) {
    if (task.completed) finished.push(task);
    else if (task.dueOn && task.dueOn <= today) todayTasks.push(task);
    else outstanding.push(task);
  }
  const byPosition = (a: Task, b: Task) => a.position - b.position || a.createdAt.localeCompare(b.createdAt);
  return {
    today: todayTasks.sort(byPosition),
    outstanding: outstanding.sort(byPosition),
    finished: finished.sort(byPosition),
  };
}

export function formatTaskDue(dueOn: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueOn);
  if (!match) return dueOn;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
}

function text(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").slice(0, max);
}

function nameOf(value: unknown) {
  const name = text(value, 40).trim().replace(/\s+/g, " ");
  return name;
}

export function parseNotebook(value: unknown): NotebookData {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const subjects = Array.isArray(record.subjects)
    ? record.subjects.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        const name = nameOf(row.name);
        if (typeof row.id !== "string" || !name) return [];
        return [{ id: row.id, name, createdAt: text(row.createdAt, 40) || new Date(0).toISOString() }];
      }).slice(0, 24)
    : [];
  const subjectIds = new Set(subjects.map((subject) => subject.id));
  const notes = Array.isArray(record.notes)
    ? record.notes.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        if (typeof row.id !== "string" || typeof row.subjectId !== "string" || !subjectIds.has(row.subjectId)) return [];
        const createdAt = text(row.createdAt, 40) || new Date(0).toISOString();
        return [{
          id: row.id,
          subjectId: row.subjectId,
          title: text(row.title, 120),
          body: text(row.body, 8000),
          createdAt,
          updatedAt: text(row.updatedAt, 40) || createdAt,
        }];
      }).slice(0, 200)
    : [];
  const reflections = Array.isArray(record.reflections)
    ? record.reflections.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        if (typeof row.id !== "string") return [];
        const createdAt = text(row.createdAt, 40) || new Date(0).toISOString();
        return [{ id: row.id, body: text(row.body, 8000), createdAt, updatedAt: text(row.updatedAt, 40) || createdAt }];
      }).slice(0, 100)
    : [];
  return { subjects, notes, plan: text(record.plan, 8000), reflections };
}

export function loadNotebook(userId: string | null): NotebookData {
  if (typeof window === "undefined") return emptyNotebook();
  try {
    const raw = window.localStorage.getItem(notesKey(userId));
    return raw ? parseNotebook(JSON.parse(raw) as unknown) : emptyNotebook();
  } catch {
    return emptyNotebook();
  }
}

export function saveNotebook(userId: string | null, data: NotebookData) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(notesKey(userId), JSON.stringify(data));
}

export function notebookIsEmpty(data: NotebookData) {
  return data.subjects.length === 0 && data.notes.length === 0 && data.plan.trim() === "" && data.reflections.length === 0;
}

export function resolveNotebook(userId: string | null) {
  const own = loadNotebook(userId);
  if (!userId || !notebookIsEmpty(own)) return own;
  const guest = loadNotebook(null);
  if (notebookIsEmpty(guest)) return own;
  saveNotebook(userId, guest);
  return guest;
}
