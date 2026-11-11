"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatTaskDue, notebookPages, notebookSpreadStart, notebookTurn, NOTEBOOK_LINES, orderNotebookTasks } from "@/lib/notebook";
import type { Task } from "@/lib/types";

export function StudyNotebook({
  tasks,
  onAdd,
  onToggle,
  onRename,
  onRemove,
  onSchedule,
  onClose,
}: {
  tasks: Task[];
  onAdd: (title: string) => Promise<boolean>;
  onToggle: (task: Task) => void;
  onRename: (task: Task, title: string) => void;
  onRemove: (task: Task) => void;
  onSchedule: (task: Task, dueOn: string | null) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const [spread, setSpread] = useState(true);
  const [draft, setDraft] = useState("");
  const seen = useRef<Set<string> | null>(null);
  const pages = notebookPages(tasks);
  const step = spread ? 2 : 1;
  const safePage = notebookSpreadStart(Math.max(pages.length, 1), step, page);
  const today = new Intl.DateTimeFormat("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "America/Toronto",
  }).format(new Date());

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setSpread(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const ordered = orderNotebookTasks(tasks);
    const ids = new Set(ordered.map((task) => task.id));
    const previous = seen.current;
    seen.current = ids;
    if (!previous) return;
    const added = ordered.find((task) => !previous.has(task.id));
    if (!added) return;
    const index = ordered.findIndex((task) => task.id === added.id);
    const face = Math.floor(index / NOTEBOOK_LINES);
    setPage(face - (face % step));
  }, [tasks, step]);

  async function addTask(event: FormEvent) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    const saved = await onAdd(title);
    if (saved) setDraft("");
  }

  return (
    <section
      className="pointer-events-auto absolute top-16 right-3 bottom-28 left-3 z-30 flex min-h-0 flex-col md:right-auto md:w-[min(44rem,calc(100%-30rem))]"
      aria-label="Study notebook"
      data-notebook="open"
      data-notebook-page={safePage}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.4rem] bg-[#3d2618] p-2 shadow-[0_24px_60px_rgb(0_0_0/0.45)] md:p-3">
        <div className="mb-2 flex items-center justify-between px-2 text-[#f3e6d0]">
          <p className="font-heading text-lg">My Tasks</p>
          <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-white/10" onClick={onClose} aria-label="Close notebook">
            <X className="size-4" />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 md:grid-cols-2">
          <Paper
            title="My Tasks"
            date={today}
            tasks={pages[safePage] ?? []}
            pageLabel={`${safePage + 1}`}
            empty={pages.length === 0}
            onToggle={onToggle}
            onRename={onRename}
            onRemove={onRemove}
            onSchedule={onSchedule}
          />
          <Paper
            className="notebook-page-right"
            title={(pages[safePage + 1]?.length ?? 0) > 0 ? "Continued" : ""}
            date={today}
            tasks={pages[safePage + 1] ?? []}
            pageLabel={`${safePage + 2}`}
            empty={false}
            composer
            draft={draft}
            onDraft={setDraft}
            onAdd={addTask}
            onToggle={onToggle}
            onRename={onRename}
            onRemove={onRemove}
            onSchedule={onSchedule}
          />
        </div>
        <div className="md:hidden">
          <form className="mt-2 rounded-xl bg-[#f3e6d0] px-4 py-2" onSubmit={(event) => void addTask(event)}>
            <Composer draft={draft} onDraft={setDraft} />
          </form>
        </div>
        <div className="mt-2 flex items-center justify-between px-1 text-[#f3e6d0]">
          <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm disabled:opacity-40" onClick={() => setPage((current) => notebookTurn(Math.max(pages.length, 1), step, current, -1))} disabled={safePage === 0} aria-label="Previous page">
            <ChevronLeft className="size-4" />
            Previous
          </button>
          <p className="text-xs tracking-wide">{pages.length === 0 ? "A blank page" : `${pages.flat().filter((task) => !task.completed).length} still open`}</p>
          <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm disabled:opacity-40" onClick={() => setPage((current) => notebookTurn(Math.max(pages.length, 1), step, current, 1))} disabled={notebookTurn(Math.max(pages.length, 1), step, safePage, 1) === safePage} aria-label="Next page">
            Next
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

function Paper({
  title,
  date,
  tasks,
  pageLabel,
  empty,
  composer = false,
  draft = "",
  onDraft,
  onAdd,
  onToggle,
  onRename,
  onRemove,
  onSchedule,
  className = "",
}: {
  title: string;
  date: string;
  tasks: Task[];
  pageLabel: string;
  empty: boolean;
  composer?: boolean;
  draft?: string;
  onDraft?: (value: string) => void;
  onAdd?: (event: FormEvent) => void;
  onToggle: (task: Task) => void;
  onRename: (task: Task, title: string) => void;
  onRemove: (task: Task) => void;
  onSchedule: (task: Task, dueOn: string | null) => void;
  className?: string;
}) {
  return (
    <div className={`notebook-page overflow-hidden rounded-lg bg-[#f3e6d0] text-[#3b2a1e] shadow-[inset_0_0_0_1px_rgb(90_60_30/0.15)] ${className}`}>
      <div className="border-b border-[#7f93b2]/30 px-5 pt-4 pb-2 pl-10">
        {title ? <h2 className="font-heading text-[1.65rem] leading-none">{title}</h2> : <div className="h-7" />}
        <p className="mt-1 text-xs tracking-wide text-[#6d5344]">{date}</p>
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="pointer-events-none absolute inset-y-0 left-8 w-px bg-[#c45c4a]/55" />
        <ul className="px-3 py-1 pl-10">
          {empty && tasks.length === 0 && (
            <li className="border-b border-[#7f93b2]/40 py-3 pr-2 font-heading text-[1.02rem] text-[#6d5344]">This page is waiting. Write one thing you mean to finish.</li>
          )}
          {tasks.map((task) => (
            <TaskLine key={task.id} task={task} onToggle={onToggle} onRename={onRename} onRemove={onRemove} onSchedule={onSchedule} />
          ))}
        </ul>
      </div>
      {composer && onAdd && onDraft && (
        <form className="border-t border-[#7f93b2]/40 px-3 py-2 pl-10" onSubmit={onAdd}>
          <Composer draft={draft} onDraft={onDraft} />
        </form>
      )}
      <p className="px-4 py-1.5 text-center font-heading text-xs text-[#6d5344]">{pageLabel}</p>
    </div>
  );
}

function Composer({ draft, onDraft }: { draft: string; onDraft: (value: string) => void }) {
  return (
    <input
      value={draft}
      onChange={(event) => onDraft(event.target.value)}
      placeholder="Write the next thing"
      aria-label="New task in the notebook"
      maxLength={140}
      className="w-full bg-transparent font-heading text-[1.05rem] text-[#3b2a1e] outline-none placeholder:text-[#6d5344]/70"
    />
  );
}

function DueDate({ task, onSchedule }: { task: Task; onSchedule: (task: Task, dueOn: string | null) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-heading text-xs text-[#6d5344]">
        <button type="button" className={task.dueOn ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"} onClick={() => setOpen(true)}>
          {task.dueOn ? `Due ${formatTaskDue(task.dueOn)}` : "Add a date"}
        </button>
        {task.priority && <span className="capitalize">{task.priority}</span>}
        {task.listName && <span>{task.listName}</span>}
      </div>
    );
  }
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6d5344]">
      <label>
        <span className="sr-only">Due date for {task.title}</span>
        <input
          type="date"
          autoFocus
          value={task.dueOn ?? ""}
          onChange={(event) => onSchedule(task, event.target.value || null)}
          onBlur={() => setOpen(false)}
          className="bg-transparent font-heading text-xs outline-none"
        />
      </label>
      {task.dueOn && (
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { onSchedule(task, null); setOpen(false); }}>
          Clear date
        </button>
      )}
    </div>
  );
}

function TaskLine({
  task,
  onToggle,
  onRename,
  onRemove,
  onSchedule,
}: {
  task: Task;
  onToggle: (task: Task) => void;
  onRename: (task: Task, title: string) => void;
  onRemove: (task: Task) => void;
  onSchedule: (task: Task, dueOn: string | null) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setTitle(task.title);
  }, [task.title]);

  return (
    <li className="group border-b border-[#7f93b2]/40 py-1.5 pr-1" data-notebook-task={task.id}>
      <div className="flex items-start gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={task.completed}
          aria-label={task.completed ? `Mark incomplete, ${task.title}` : `Mark complete, ${task.title}`}
          className={`mt-1 grid size-4 shrink-0 place-items-center rounded-[2px] border border-[#3b2a1e] text-[10px] leading-none ${task.completed ? "bg-[#3b2a1e] text-[#f3e6d0]" : "bg-transparent"}`}
          onClick={() => onToggle(task)}
        >
          {task.completed ? "✓" : ""}
        </button>
        <div className="min-w-0 flex-1">
          <input
            value={title}
            aria-label={`Edit ${task.title}`}
            maxLength={140}
            onFocus={() => {
              focused.current = true;
            }}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={(event) => {
              focused.current = false;
              const next = event.currentTarget.value.trim().replace(/\s+/g, " ");
              if (!next || next.length > 140) setTitle(task.title);
              else onRename(task, next);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className={`w-full bg-transparent font-heading text-[1.05rem] outline-none ${task.completed ? "text-[#3b2a1e]/45 line-through decoration-[#3b2a1e]/50" : "text-[#3b2a1e]"}`}
          />
          <DueDate task={task} onSchedule={onSchedule} />
        </div>
        <button
          type="button"
          className="mt-0.5 rounded px-1 text-xs text-[#6d5344] opacity-0 group-hover:opacity-100 focus:opacity-100"
          onClick={() => onRemove(task)}
          aria-label={`Remove ${task.title}`}
        >
          Remove
        </button>
      </div>
    </li>
  );
}
