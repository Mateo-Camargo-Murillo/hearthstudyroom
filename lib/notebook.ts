import type { Task } from "@/lib/types";

export const NOTEBOOK_LINES = 7;

export function orderNotebookTasks(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    const byDone = Number(a.completed) - Number(b.completed);
    if (byDone !== 0) return byDone;
    const byPosition = a.position - b.position;
    if (byPosition !== 0) return byPosition;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function notebookPages(tasks: Task[], lines = NOTEBOOK_LINES) {
  const ordered = orderNotebookTasks(tasks);
  const pages: Task[][] = [];
  for (let index = 0; index < ordered.length; index += lines) pages.push(ordered.slice(index, index + lines));
  return pages;
}

export function notebookSpreadStart(pageCount: number, step: number, page: number) {
  const lastPage = Math.max(pageCount - 1, 0);
  const maxPage = lastPage - (lastPage % step);
  const clamped = Math.min(Math.max(page, 0), maxPage);
  return clamped - (clamped % step);
}

export function notebookTurn(pageCount: number, step: number, page: number, direction: 1 | -1) {
  const start = notebookSpreadStart(pageCount, step, page);
  const lastPage = Math.max(pageCount - 1, 0);
  const maxPage = lastPage - (lastPage % step);
  if (direction < 0) return Math.max(0, start - step);
  return Math.min(maxPage, start + step);
}

export function formatTaskDue(dueOn: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueOn);
  if (!match) return dueOn;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
}
