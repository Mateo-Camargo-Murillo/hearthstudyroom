"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatTaskDue, groupDeskTasks, torontoToday, type NotebookData, type StudyNote, type StudyReflection } from "@/lib/notebook";
import type { Task } from "@/lib/types";

const SECTIONS = [
  ["notes", "My Notes"],
  ["plan", "Study plan"],
  ["reflection", "Reflections"],
] as const;

type Section = (typeof SECTIONS)[number][0];

export function StudyNotebook({
  tasks,
  notebook,
  onChange,
  onClose,
}: {
  tasks: Task[];
  notebook: NotebookData;
  onChange: (next: NotebookData) => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<Section>("notes");
  const [subjectId, setSubjectId] = useState<string | null>(notebook.subjects[0]?.id ?? null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [reflectionId, setReflectionId] = useState<string | null>(notebook.reflections[0]?.id ?? null);
  const today = torontoToday();
  const grouped = groupDeskTasks(tasks, today);
  const index = SECTIONS.findIndex((item) => item[0] === section);
  const activeSubject = notebook.subjects.find((subject) => subject.id === subjectId) ?? notebook.subjects[0] ?? null;
  const subjectNotes = notebook.notes.filter((note) => note.subjectId === activeSubject?.id);
  const activeNote = subjectNotes.find((note) => note.id === noteId) ?? subjectNotes[0] ?? null;
  const activeReflection = notebook.reflections.find((entry) => entry.id === reflectionId) ?? notebook.reflections[0] ?? null;
  const dateLabel = new Intl.DateTimeFormat("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "America/Toronto",
  }).format(new Date());

  function turn(direction: -1 | 1) {
    const next = SECTIONS[index + direction];
    if (next) setSection(next[0]);
  }

  function addSubject(name: string) {
    const cleaned = name.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!cleaned || notebook.subjects.length >= 24) return;
    const subject = { id: crypto.randomUUID(), name: cleaned, createdAt: new Date().toISOString() };
    onChange({ ...notebook, subjects: [...notebook.subjects, subject] });
    setSubjectId(subject.id);
    setNoteId(null);
  }

  function addNote() {
    if (!activeSubject || notebook.notes.length >= 200) return;
    const now = new Date().toISOString();
    const note: StudyNote = { id: crypto.randomUUID(), subjectId: activeSubject.id, title: "", body: "", createdAt: now, updatedAt: now };
    onChange({ ...notebook, notes: [note, ...notebook.notes] });
    setNoteId(note.id);
  }

  function updateNote(note: StudyNote, patch: Partial<Pick<StudyNote, "title" | "body">>) {
    onChange({
      ...notebook,
      notes: notebook.notes.map((item) => (item.id === note.id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item)),
    });
  }

  function removeNote(note: StudyNote) {
    onChange({ ...notebook, notes: notebook.notes.filter((item) => item.id !== note.id) });
    if (noteId === note.id) setNoteId(null);
  }

  function removeSubject(id: string) {
    onChange({
      ...notebook,
      subjects: notebook.subjects.filter((subject) => subject.id !== id),
      notes: notebook.notes.filter((note) => note.subjectId !== id),
    });
    if (subjectId === id) setSubjectId(null);
  }

  function addReflection() {
    if (notebook.reflections.length >= 100) return;
    const now = new Date().toISOString();
    const entry: StudyReflection = { id: crypto.randomUUID(), body: "", createdAt: now, updatedAt: now };
    onChange({ ...notebook, reflections: [entry, ...notebook.reflections] });
    setReflectionId(entry.id);
  }

  return (
    <section className="pointer-events-auto absolute top-16 right-3 bottom-28 left-3 z-30 flex min-h-0 flex-col md:right-auto md:w-[min(46rem,calc(100%-30rem))]" aria-label="Study notebook" data-notebook="open" data-notebook-section={section}>
      <div className="flex min-h-0 flex-1 flex-col rounded-[1.6rem] bg-[#4a2e1c] p-2 shadow-[0_30px_70px_rgb(0_0_0/0.5),inset_0_1px_0_rgb(255_220_170/0.2)] md:p-3">
        <div className="mb-2 flex items-center gap-1 px-1 text-[#f3e6d0]">
          <div className="flex min-w-0 flex-1 gap-1" role="tablist" aria-label="Notebook pages">
            {SECTIONS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={section === id} className={`truncate rounded-t-lg px-3 py-1.5 font-heading text-sm ${section === id ? "bg-[#f3e6d0] text-[#3b2a1e]" : "text-[#f3e6d0]/80 hover:bg-white/10"}`} onClick={() => setSection(id)}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/10" onClick={onClose} aria-label="Close notebook">
            <X className="size-4" />
          </button>
        </div>
        <div className="notebook-book min-h-0 flex-1">
          <div className="notebook-leaf notebook-leaf-left">
            {section === "notes" && (
              <NotesIndex
                dateLabel={dateLabel}
                subjects={notebook.subjects}
                notes={subjectNotes}
                activeSubjectId={activeSubject?.id ?? null}
                activeNoteId={activeNote?.id ?? null}
                onSelectSubject={setSubjectId}
                onAddSubject={addSubject}
                onRemoveSubject={removeSubject}
                onSelectNote={setNoteId}
                onAddNote={addNote}
                onRemoveNote={removeNote}
              />
            )}
            {section === "notes" && (
              <div className="min-h-0 flex-1 border-t border-[#7f93b2]/30 md:hidden">
                <NoteEditor note={activeNote} onChange={(patch) => activeNote && updateNote(activeNote, patch)} />
              </div>
            )}
            {section === "plan" && <PlanPage dateLabel={dateLabel} plan={notebook.plan} onChange={(plan) => onChange({ ...notebook, plan })} />}
            {section === "plan" && (
              <div className="md:hidden">
                <TodaySummary tasks={grouped.today} outstanding={grouped.outstanding.length} />
              </div>
            )}
            {section === "reflection" && (
              <ReflectionIndex dateLabel={dateLabel} entries={notebook.reflections} activeId={activeReflection?.id ?? null} onSelect={setReflectionId} onAdd={addReflection} />
            )}
            {section === "reflection" && (
              <div className="min-h-0 flex-1 border-t border-[#7f93b2]/30 md:hidden">
                <ReflectionEditor entry={activeReflection} onChange={(body) => activeReflection && onChange({ ...notebook, reflections: notebook.reflections.map((item) => item.id === activeReflection.id ? { ...item, body, updatedAt: new Date().toISOString() } : item) })} />
              </div>
            )}
          </div>
          <div className="notebook-spine" aria-hidden="true" />
          <div className="notebook-leaf notebook-leaf-right">
            {section === "notes" && <NoteEditor note={activeNote} onChange={(patch) => activeNote && updateNote(activeNote, patch)} />}
            {section === "plan" && <TodaySummary tasks={grouped.today} outstanding={grouped.outstanding.length} />}
            {section === "reflection" && (
              <ReflectionEditor entry={activeReflection} onChange={(body) => activeReflection && onChange({ ...notebook, reflections: notebook.reflections.map((item) => item.id === activeReflection.id ? { ...item, body, updatedAt: new Date().toISOString() } : item) })} />
            )}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between px-1 text-[#f3e6d0]">
          <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm disabled:opacity-40" onClick={() => turn(-1)} disabled={index === 0} aria-label="Previous page">
            <ChevronLeft className="size-4" />
            Previous
          </button>
          <p className="text-xs tracking-wide">{SECTIONS[index]?.[1]}</p>
          <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm disabled:opacity-40" onClick={() => turn(1)} disabled={index === SECTIONS.length - 1} aria-label="Next page">
            Next
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

function NotesIndex({
  dateLabel,
  subjects,
  notes,
  activeSubjectId,
  activeNoteId,
  onSelectSubject,
  onAddSubject,
  onRemoveSubject,
  onSelectNote,
  onAddNote,
  onRemoveNote,
}: {
  dateLabel: string;
  subjects: NotebookData["subjects"];
  notes: StudyNote[];
  activeSubjectId: string | null;
  activeNoteId: string | null;
  onSelectSubject: (id: string) => void;
  onAddSubject: (name: string) => void;
  onRemoveSubject: (id: string) => void;
  onSelectNote: (id: string) => void;
  onAddNote: () => void;
  onRemoveNote: (note: StudyNote) => void;
}) {
  const [draft, setDraft] = useState("");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="My Notes" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <form className="mb-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); onAddSubject(draft); setDraft(""); }}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Name a subject" aria-label="New subject" maxLength={40} className="min-w-0 flex-1 border-b border-[#7f93b2]/40 bg-transparent font-heading text-sm outline-none placeholder:text-[#6d5344]/70" />
          <button type="submit" className="font-heading text-sm text-[#6d5344]">Add</button>
        </form>
        {subjects.length === 0 && <p className="font-heading text-sm text-[#6d5344]">Name the subject you are studying, then keep the notes here.</p>}
        <div className="mb-3 flex flex-wrap gap-1">
          {subjects.map((subject) => (
            <button key={subject.id} type="button" className={`rounded-full px-2 py-1 font-heading text-xs ${subject.id === activeSubjectId ? "bg-[#3b2a1e] text-[#f3e6d0]" : "text-[#3b2a1e] ring-1 ring-[#3b2a1e]/25"}`} onClick={() => onSelectSubject(subject.id)} aria-pressed={subject.id === activeSubjectId}>
              {subject.name}
            </button>
          ))}
        </div>
        {activeSubjectId && (
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className="font-heading text-sm" onClick={onAddNote}>New note</button>
            <button type="button" className="text-xs text-[#6d5344]" onClick={() => onRemoveSubject(activeSubjectId)}>Remove subject</button>
          </div>
        )}
        <ul>
          {notes.map((note) => (
            <li key={note.id} className="flex items-start gap-2 border-b border-[#7f93b2]/35 py-1.5" data-note-id={note.id}>
              <button type="button" className={`min-w-0 flex-1 text-left font-heading text-[1.02rem] ${note.id === activeNoteId ? "text-[#3b2a1e]" : "text-[#3b2a1e]/75"}`} onClick={() => onSelectNote(note.id)}>
                {note.title.trim() || "Untitled note"}
              </button>
              <button type="button" className="text-xs text-[#6d5344]" onClick={() => onRemoveNote(note)} aria-label={`Remove ${note.title || "untitled note"}`}>Remove</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function NoteEditor({ note, onChange }: { note: StudyNote | null; onChange: (patch: Partial<Pick<StudyNote, "title" | "body">>) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title={note ? "Note" : "My Notes"} dateLabel="" />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        {note ? (
          <>
            <input value={note.title} onChange={(event) => onChange({ title: event.target.value.slice(0, 120) })} placeholder="Title" aria-label="Note title" className="mb-2 w-full bg-transparent font-heading text-xl outline-none placeholder:text-[#6d5344]/60" />
            <textarea value={note.body} onChange={(event) => onChange({ body: event.target.value.slice(0, 8000) })} placeholder="Write what you want to remember." aria-label="Note" className="notebook-rules min-h-32 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none placeholder:text-[#6d5344]/60" />
          </>
        ) : (
          <p className="font-heading text-sm text-[#6d5344]">Choose a note, or start a new one for this subject.</p>
        )}
      </div>
    </div>
  );
}

function PlanPage({ dateLabel, plan, onChange }: { dateLabel: string; plan: string; onChange: (plan: string) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Study plan" dateLabel={dateLabel} />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        <p className="mb-2 font-heading text-sm text-[#6d5344]">What you will study, and what finished looks like.</p>
        <textarea value={plan} onChange={(event) => onChange(event.target.value.slice(0, 8000))} placeholder="Chapter, time, and the point you want to reach." aria-label="Study plan" className="notebook-rules min-h-40 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none placeholder:text-[#6d5344]/60" />
      </div>
    </div>
  );
}

function TodaySummary({ tasks, outstanding }: { tasks: Task[]; outstanding: number }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Today" dateLabel="From your task list" />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-3" data-today-summary="tasks">
        <p className="font-heading text-sm text-[#6d5344]">Outstanding tasks due today. Check them off in Tasks.</p>
        {tasks.length === 0 ? (
          <p className="mt-4 font-heading text-[1.05rem]">Nothing is due today.</p>
        ) : (
          <ul className="mt-3">
            {tasks.slice(0, 6).map((task) => (
              <li key={task.id} className="border-b border-[#7f93b2]/35 py-2 font-heading text-[1.02rem]">
                {task.title}
                {task.dueOn && task.dueOn < torontoToday() && <span className="ml-2 text-xs text-[#6d5344]">Due {formatTaskDue(task.dueOn)}</span>}
              </li>
            ))}
          </ul>
        )}
        {tasks.length > 6 && <p className="mt-2 text-xs text-[#6d5344]">And {tasks.length - 6} more in Tasks.</p>}
        {outstanding > 0 && <p className="mt-4 text-sm text-[#6d5344]">{outstanding} other {outstanding === 1 ? "task is" : "tasks are"} still open in Tasks.</p>}
      </div>
    </div>
  );
}

function ReflectionIndex({
  dateLabel,
  entries,
  activeId,
  onSelect,
  onAdd,
}: {
  dateLabel: string;
  entries: StudyReflection[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Reflections" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <button type="button" className="mb-3 font-heading text-sm" onClick={onAdd}>New reflection</button>
        {entries.length === 0 && <p className="font-heading text-sm text-[#6d5344]">A few lines about how the study went.</p>}
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} className="border-b border-[#7f93b2]/35 py-2">
              <button type="button" className={`text-left font-heading text-[1.02rem] ${entry.id === activeId ? "text-[#3b2a1e]" : "text-[#3b2a1e]/75"}`} onClick={() => onSelect(entry.id)}>
                <span className="block text-xs text-[#6d5344]">{new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" }).format(new Date(entry.createdAt))}</span>
                {entry.body.trim().slice(0, 80) || "Empty page"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ReflectionEditor({ entry, onChange }: { entry: StudyReflection | null; onChange: (body: string) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Reflection" dateLabel={entry ? new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", timeZone: "America/Toronto" }).format(new Date(entry.createdAt)) : ""} />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        {entry ? (
          <textarea value={entry.body} onChange={(event) => onChange(event.target.value.slice(0, 8000))} placeholder="What stayed with you from this sitting?" aria-label="Reflection" className="notebook-rules min-h-40 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none placeholder:text-[#6d5344]/60" />
        ) : (
          <p className="font-heading text-sm text-[#6d5344]">Start a reflection when you want to look back on the work.</p>
        )}
      </div>
    </div>
  );
}

function PageHeading({ title, dateLabel }: { title: string; dateLabel: string }) {
  return (
    <div className="border-b border-[#7f93b2]/30 px-5 pt-4 pb-2">
      <h2 className="font-heading text-[1.55rem] leading-none text-[#3b2a1e]">{title}</h2>
      {dateLabel && <p className="mt-1 text-xs tracking-wide text-[#6d5344]">{dateLabel}</p>}
    </div>
  );
}
