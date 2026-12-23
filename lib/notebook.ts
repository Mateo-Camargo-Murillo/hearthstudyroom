import { localDateKey } from "@/lib/stats";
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

export type PlanBlock = {
  id: string;
  subject: string;
  time: string;
  goal: string;
  done: boolean;
  /** Calendar day (YYYY-MM-DD) for the weekly plan. */
  day?: string;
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
  blocks: PlanBlock[];
  reflections: StudyReflection[];
};

export const REFLECTION_PLACEHOLDER = "What did you get done?";

export type TextEdit = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

const KEY = "hearth.notes.v1";

export function emptyNotebook(): NotebookData {
  return { subjects: [], notes: [], plan: "", blocks: [], reflections: [] };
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
  const plan = text(record.plan, 8000);
  const blocks = parseBlocks(record.blocks, plan);
  return { subjects, notes, plan: blocks.length > 0 ? blocksToPlan(blocks) : plan, blocks, reflections };
}

function parseBlocks(value: unknown, legacyPlan: string): PlanBlock[] {
  if (Array.isArray(value)) {
    const parsed = value.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.id !== "string" || row.id.trim() === "") return [];
      const day = text(row.day, 12);
      return [{
        id: row.id.slice(0, 80),
        subject: text(row.subject, 60),
        time: text(row.time, 24),
        goal: text(row.goal, 800),
        done: row.done === true,
        day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined,
      }];
    }).slice(0, 40);
    if (parsed.length > 0 || !legacyPlan.trim()) return parsed;
  }
  return legacyPlan.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 40).map((line, index) => {
    const done = line.startsWith("[x] ");
    return { id: `legacy-plan-${index}`, subject: "", time: "", goal: (done ? line.slice(4) : line).slice(0, 800), done };
  });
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
  return data.subjects.length === 0
    && data.notes.length === 0
    && data.reflections.length === 0
    && data.blocks.length === 0
    && data.plan.trim() === "";
}

export function blocksToPlan(blocks: PlanBlock[]) {
  return blocks
    .map((block) => {
      const head = [block.day?.trim(), block.subject.trim(), block.time.trim()].filter(Boolean).join(" · ");
      const goal = block.goal.trim();
      const line = [head, goal].filter(Boolean).join(" — ");
      if (!line) return "";
      return `${block.done ? "[x] " : ""}${line}`;
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 8000);
}

/** Monday–Sunday calendar dates for the week that contains `today` (YYYY-MM-DD). */
export function weekDates(today = torontoToday()) {
  const [year, month, day] = today.split("-").map(Number);
  if (!year || !month || !day) return [today];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return Array.from({ length: 7 }, (_, index) => shiftDate(today, mondayOffset + index));
}

export function shiftDate(ymd: string, days: number) {
  const [year, month, day] = ymd.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function weekdayLabel(ymd: string) {
  const [year, month, day] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function noteMatches(note: Pick<StudyNote, "title" | "body">, subjectName: string, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return subjectName.toLowerCase().includes(needle)
    || note.title.toLowerCase().includes(needle)
    || note.body.toLowerCase().includes(needle);
}

export function noteExportName(title: string) {
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return `${slug || "note"}.txt`;
}

export function noteExportText(note: Pick<StudyNote, "title" | "body">, subjectName: string) {
  const title = note.title.trim() || "Untitled note";
  const lines = [title];
  if (subjectName.trim()) lines.push(`Subject: ${subjectName.trim()}`);
  lines.push("", note.body.replace(/\r\n/g, "\n"));
  return lines.join("\n");
}

export function toggleWrap(value: string, start: number, end: number, marker: "*" | "**"): TextEdit {
  const from = clamp(start, 0, value.length);
  const to = clamp(end, from, value.length);
  if (wrappedBy(value, from, to, marker)) {
    const next = value.slice(0, from - marker.length) + value.slice(from, to) + value.slice(to + marker.length);
    return clipEdit(next, from - marker.length, to - marker.length);
  }
  const selected = value.slice(from, to);
  if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length >= marker.length * 2) {
    const inner = selected.slice(marker.length, selected.length - marker.length);
    const next = value.slice(0, from) + inner + value.slice(to);
    return clipEdit(next, from, from + inner.length);
  }
  const next = value.slice(0, from) + marker + selected + marker + value.slice(to);
  return clipEdit(next, from + marker.length, to + marker.length);
}

export function toggleBullets(value: string, start: number, end: number): TextEdit {
  const from = clamp(start, 0, value.length);
  const to = clamp(end, from, value.length);
  const lineStart = value.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
  let lineEnd = value.indexOf("\n", to);
  if (lineEnd === -1) lineEnd = value.length;
  if (to > from && value[to - 1] === "\n") lineEnd = to - 1;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const content = lines.filter((line) => line.trim() !== "");
  const bulleted = content.length > 0 && content.every((line) => /^\s*[-*]\s/.test(line));
  const nextLines = lines.map((line) => {
    if (line.trim() === "") return line;
    if (bulleted) return line.replace(/^(\s*)[-*]\s+/, "$1");
    if (/^\s*[-*]\s/.test(line)) return line;
    return line.replace(/^(\s*)/, "$1- ");
  });
  const block = nextLines.join("\n");
  const next = value.slice(0, lineStart) + block + value.slice(lineEnd);
  return clipEdit(next, lineStart, lineStart + block.length);
}

export function continueBullet(value: string, start: number, end: number): TextEdit | null {
  if (start !== end) return null;
  const caret = clamp(start, 0, value.length);
  const lineStart = value.lastIndexOf("\n", Math.max(0, caret - 1)) + 1;
  const line = value.slice(lineStart, caret);
  const match = /^(\s*)([-*])\s(.*)$/.exec(line);
  if (!match) return null;
  if (match[3].trim() === "") {
    const next = value.slice(0, lineStart) + value.slice(caret);
    return clipEdit(next, lineStart, lineStart);
  }
  const insert = `\n${match[1]}${match[2]} `;
  const next = value.slice(0, caret) + insert + value.slice(caret);
  const nextCaret = caret + insert.length;
  return clipEdit(next, nextCaret, nextCaret);
}

export function focusMinutesByDay(
  sessions: { phase: string; elapsedSeconds: number; endedAt: string }[],
  timeZone = "America/Toronto",
) {
  const seconds = new Map<string, number>();
  for (const session of sessions) {
    if (session.phase !== "focus" || !Number.isFinite(session.elapsedSeconds) || session.elapsedSeconds <= 0) continue;
    const day = localDateKey(session.endedAt, timeZone);
    seconds.set(day, (seconds.get(day) ?? 0) + session.elapsedSeconds);
  }
  const minutes: Record<string, number> = {};
  for (const [day, total] of seconds) minutes[day] = Math.round(total / 60);
  return minutes;
}

export function formatStudySpan(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours <= 0) return `${rest} min`;
  if (rest === 0) return hours === 1 ? "1 hour" : `${hours} hours`;
  return `${hours} h ${rest} min`;
}

export function reflectionStudyLabel(day: string, today: string, minutes: number) {
  const when = day === today ? "Today" : formatDayLabel(day);
  return `${when} · ${formatStudySpan(minutes)} studied`;
}

function formatDayLabel(day: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

function wrappedBy(value: string, start: number, end: number, marker: string) {
  if (value.slice(start - marker.length, start) !== marker) return false;
  if (value.slice(end, end + marker.length) !== marker) return false;
  if (marker === "*" && (value[start - 2] === "*" || value[end + marker.length] === "*")) return false;
  return true;
}

function clipEdit(value: string, selectionStart: number, selectionEnd: number): TextEdit {
  const next = value.slice(0, 8000);
  return {
    value: next,
    selectionStart: clamp(selectionStart, 0, next.length),
    selectionEnd: clamp(selectionEnd, 0, next.length),
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function resolveNotebook(userId: string | null) {
  const own = loadNotebook(userId);
  if (!userId || !notebookIsEmpty(own)) return own;
  const guest = loadNotebook(null);
  if (notebookIsEmpty(guest)) return own;
  saveNotebook(userId, guest);
  return guest;
}

/** Signed-in notes live on the account. Local pages are copied once if the account is still empty. */
export async function loadAccountNotebook(userId: string): Promise<NotebookData> {
  const local = resolveNotebook(userId);
  try {
    const response = await fetch("/api/notebook");
    if (!response.ok) return local;
    const payload = (await response.json()) as { notebook?: unknown };
    const remote = parseNotebook(payload.notebook);
    if (!notebookIsEmpty(remote)) {
      saveNotebook(userId, remote);
      return remote;
    }
    if (notebookIsEmpty(local)) return remote;
    const imported = await fetch("/api/notebook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(local),
    });
    if (!imported.ok) return local;
    const body = (await imported.json()) as { notebook?: unknown };
    const saved = parseNotebook(body.notebook ?? local);
    saveNotebook(userId, saved);
    return saved;
  } catch {
    return local;
  }
}
