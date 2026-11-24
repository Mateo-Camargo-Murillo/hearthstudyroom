"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  blocksToPlan,
  continueBullet,
  formatTaskDue,
  groupDeskTasks,
  noteExportName,
  noteExportText,
  noteMatches,
  REFLECTION_PLACEHOLDER,
  reflectionStudyLabel,
  toggleBullets,
  toggleWrap,
  torontoToday,
  type NotebookData,
  type PlanBlock,
  type StudyNote,
  type StudyReflection,
  type TextEdit,
} from "@/lib/notebook";
import { localDateKey } from "@/lib/stats";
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
  studyMinutes,
  onChange,
  onClose,
}: {
  tasks: Task[];
  notebook: NotebookData;
  studyMinutes: Record<string, number>;
  onChange: (next: NotebookData) => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<Section>("notes");
  const [subjectId, setSubjectId] = useState<string | null>(notebook.subjects[0]?.id ?? null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [subjectDraft, setSubjectDraft] = useState("");
  const [query, setQuery] = useState("");
  const [reflectionId, setReflectionId] = useState<string | null>(notebook.reflections[0]?.id ?? null);
  const today = torontoToday();
  const grouped = groupDeskTasks(tasks, today);
  const index = SECTIONS.findIndex((item) => item[0] === section);
  const activeSubject = notebook.subjects.find((subject) => subject.id === subjectId) ?? notebook.subjects[0] ?? null;
  const subjectNotes = notebook.notes.filter((note) => note.subjectId === activeSubject?.id);
  const searching = query.trim().length > 0;
  const visibleNotes = searching
    ? notebook.notes.filter((note) => noteMatches(note, subjectName(notebook, note.subjectId), query))
    : subjectNotes;
  const activeNote = notebook.notes.find((note) => note.id === noteId)
    ?? (searching ? visibleNotes[0] ?? null : subjectNotes[0] ?? null);
  const activeReflection = notebook.reflections.find((entry) => entry.id === reflectionId) ?? notebook.reflections[0] ?? null;
  const reflectionDay = activeReflection ? localDateKey(activeReflection.createdAt, "America/Toronto") : today;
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
    const cleaned = cleanName(name);
    if (!cleaned || notebook.subjects.length >= 24) return;
    if (notebook.subjects.some((subject) => subject.name.toLowerCase() === cleaned.toLowerCase())) {
      const existing = notebook.subjects.find((subject) => subject.name.toLowerCase() === cleaned.toLowerCase());
      if (existing) setSubjectId(existing.id);
      setSubjectDraft("");
      return;
    }
    const subject = { id: crypto.randomUUID(), name: cleaned, createdAt: new Date().toISOString() };
    onChange({ ...notebook, subjects: [...notebook.subjects, subject] });
    setSubjectId(subject.id);
    setNoteId(null);
    setSubjectDraft("");
  }

  function addNote() {
    if (notebook.notes.length >= 200) return;
    const cleaned = cleanName(subjectDraft);
    let subjects = notebook.subjects;
    let subject = cleaned
      ? subjects.find((item) => item.name.toLowerCase() === cleaned.toLowerCase()) ?? null
      : activeSubject;
    if (!subject && cleaned) {
      if (subjects.length >= 24) return;
      subject = { id: crypto.randomUUID(), name: cleaned, createdAt: new Date().toISOString() };
      subjects = [...subjects, subject];
    }
    if (!subject) {
      subject = subjects.find((item) => item.name.toLowerCase() === "general") ?? null;
      if (!subject) {
        if (subjects.length >= 24) return;
        subject = { id: crypto.randomUUID(), name: "General", createdAt: new Date().toISOString() };
        subjects = [...subjects, subject];
      }
    }
    const now = new Date().toISOString();
    const note: StudyNote = { id: crypto.randomUUID(), subjectId: subject.id, title: "", body: "", createdAt: now, updatedAt: now };
    onChange({ ...notebook, subjects, notes: [note, ...notebook.notes] });
    setSubjectId(subject.id);
    setNoteId(note.id);
    setFocusNoteId(note.id);
    setSubjectDraft("");
    setQuery("");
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

  function setBlocks(blocks: PlanBlock[]) {
    onChange({ ...notebook, blocks, plan: blocksToPlan(blocks) });
  }

  function addBlock() {
    if (notebook.blocks.length >= 40) return;
    const block: PlanBlock = { id: crypto.randomUUID(), subject: "", time: "", goal: "", done: false };
    setBlocks([...notebook.blocks, block]);
    setFocusBlockId(block.id);
  }

  function addReflection() {
    if (notebook.reflections.length >= 100) return;
    const now = new Date().toISOString();
    const entry: StudyReflection = { id: crypto.randomUUID(), body: "", createdAt: now, updatedAt: now };
    onChange({ ...notebook, reflections: [entry, ...notebook.reflections] });
    setReflectionId(entry.id);
  }

  function renderNoteEditor() {
    return (
      <NoteEditor
        key={activeNote?.id ?? "empty"}
        note={activeNote}
        subjectName={activeNote ? subjectName(notebook, activeNote.subjectId) : ""}
        focusNoteId={focusNoteId}
        onChange={(patch) => activeNote && updateNote(activeNote, patch)}
        onAddNote={addNote}
        onRemoveNote={() => activeNote && removeNote(activeNote)}
      />
    );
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
                notes={visibleNotes}
                query={query}
                searching={searching}
                subjectDraft={subjectDraft}
                activeSubjectId={activeSubject?.id ?? null}
                activeNoteId={activeNote?.id ?? null}
                onQuery={setQuery}
                onDraft={setSubjectDraft}
                onSelectSubject={(id) => { setSubjectId(id); setNoteId(null); }}
                onAddSubject={addSubject}
                onRemoveSubject={removeSubject}
                onSelectNote={(note) => { setSubjectId(note.subjectId); setNoteId(note.id); }}
                onAddNote={addNote}
                onRemoveNote={removeNote}
              />
            )}
            {section === "notes" && (
              <div className="min-h-0 flex-1 border-t border-[#7f93b2]/30 md:hidden">
                {renderNoteEditor()}
              </div>
            )}
            {section === "plan" && (
              <PlanPage
                dateLabel={dateLabel}
                blocks={notebook.blocks}
                focusBlockId={focusBlockId}
                onAdd={addBlock}
                onPatch={(id, patch) => setBlocks(notebook.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)))}
                onRemove={(id) => setBlocks(notebook.blocks.filter((block) => block.id !== id))}
              />
            )}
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
                <ReflectionEditor
                  entry={activeReflection}
                  studyLabel={activeReflection ? reflectionStudyLabel(reflectionDay, today, studyMinutes[reflectionDay] ?? 0) : ""}
                  minutes={studyMinutes[reflectionDay] ?? 0}
                  onChange={(body) => activeReflection && onChange({ ...notebook, reflections: notebook.reflections.map((item) => item.id === activeReflection.id ? { ...item, body, updatedAt: new Date().toISOString() } : item) })}
                />
              </div>
            )}
          </div>
          <div className="notebook-spine" aria-hidden="true" />
          <div className="notebook-leaf notebook-leaf-right">
            {section === "notes" && renderNoteEditor()}
            {section === "plan" && <TodaySummary tasks={grouped.today} outstanding={grouped.outstanding.length} />}
            {section === "reflection" && (
              <ReflectionEditor
                entry={activeReflection}
                studyLabel={activeReflection ? reflectionStudyLabel(reflectionDay, today, studyMinutes[reflectionDay] ?? 0) : ""}
                minutes={studyMinutes[reflectionDay] ?? 0}
                onChange={(body) => activeReflection && onChange({ ...notebook, reflections: notebook.reflections.map((item) => item.id === activeReflection.id ? { ...item, body, updatedAt: new Date().toISOString() } : item) })}
              />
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
  query,
  searching,
  subjectDraft,
  activeSubjectId,
  activeNoteId,
  onQuery,
  onDraft,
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
  query: string;
  searching: boolean;
  subjectDraft: string;
  activeSubjectId: string | null;
  activeNoteId: string | null;
  onQuery: (value: string) => void;
  onDraft: (value: string) => void;
  onSelectSubject: (id: string) => void;
  onAddSubject: (name: string) => void;
  onRemoveSubject: (id: string) => void;
  onSelectNote: (note: StudyNote) => void;
  onAddNote: () => void;
  onRemoveNote: (note: StudyNote) => void;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="My Notes" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <form className="mb-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); onAddSubject(subjectDraft); }}>
          <input value={subjectDraft} onChange={(event) => onDraft(event.target.value)} placeholder="Name a subject" aria-label="New subject" maxLength={40} className="min-w-0 flex-1 border-b border-[#7f93b2]/40 bg-transparent font-heading text-sm outline-none placeholder:text-[#6d5344]/70" />
          <button type="submit" className="font-heading text-sm text-[#6d5344]">Add</button>
        </form>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" className="rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAddNote} data-new-note="true">
            + New note
          </button>
          {activeSubjectId && (
            <button type="button" className="text-xs text-[#6d5344]" onClick={() => onRemoveSubject(activeSubjectId)}>Remove subject</button>
          )}
        </div>
        {subjects.length === 0 && <p className="mb-3 font-heading text-sm text-[#6d5344]">Name the subject you are studying, or start a note and it will be filed under General.</p>}
        <div className="mb-3 flex flex-wrap gap-1">
          {subjects.map((subject) => (
            <button key={subject.id} type="button" className={`rounded-full px-2 py-1 font-heading text-xs ${subject.id === activeSubjectId ? "bg-[#3b2a1e] text-[#f3e6d0]" : "text-[#3b2a1e] ring-1 ring-[#3b2a1e]/25"}`} onClick={() => onSelectSubject(subject.id)} aria-pressed={subject.id === activeSubjectId}>
              {subject.name}
            </button>
          ))}
        </div>
        <label className="mb-3 flex items-center gap-2 border-b border-[#7f93b2]/40">
          <span className="text-xs text-[#6d5344]" aria-hidden="true">Search</span>
          <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Subject or words in a note" aria-label="Search notes" className="min-w-0 flex-1 bg-transparent py-1 font-heading text-sm outline-none placeholder:text-[#6d5344]/70" data-note-search="true" />
        </label>
        {notes.length === 0 && (
          <p className="font-heading text-sm text-[#6d5344]">
            {searching ? "No notes match that search." : "No notes on this subject yet."}
          </p>
        )}
        <ul>
          {notes.map((note) => {
            const name = subjects.find((subject) => subject.id === note.subjectId)?.name ?? "";
            return (
              <li key={note.id} className="border-b border-[#7f93b2]/35 py-1.5" data-note-id={note.id}>
                <div className="flex items-start gap-2">
                  <button type="button" className={`min-w-0 flex-1 text-left font-heading text-[1.02rem] ${note.id === activeNoteId ? "text-[#3b2a1e]" : "text-[#3b2a1e]/75"}`} onClick={() => onSelectNote(note)}>
                    <span className="block">{note.title.trim() || "Untitled note"}</span>
                    {searching && name && <span className="block text-xs text-[#6d5344]">{name}</span>}
                  </button>
                  {pendingId === note.id ? (
                    <ConfirmDelete onConfirm={() => { onRemoveNote(note); setPendingId(null); }} onCancel={() => setPendingId(null)} />
                  ) : (
                    <button type="button" className="text-xs text-[#6d5344]" onClick={() => setPendingId(note.id)} aria-label={`Delete ${note.title || "untitled note"}`}>Delete</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function NoteEditor({
  note,
  subjectName,
  focusNoteId,
  onChange,
  onAddNote,
  onRemoveNote,
}: {
  note: StudyNote | null;
  subjectName: string;
  focusNoteId: string | null;
  onChange: (patch: Partial<Pick<StudyNote, "title" | "body">>) => void;
  onAddNote: () => void;
  onRemoveNote: () => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const saved = useSavedFlag(note ? `${note.id}:${note.title}\n${note.body}` : "");
  const openNoteId = note?.id ?? null;

  useEffect(() => {
    if (!openNoteId || openNoteId !== focusNoteId) return;
    const node = titleRef.current;
    if (!node || node.getClientRects().length === 0) return;
    node.focus();
  }, [openNoteId, focusNoteId]);

  useEffect(() => {
    const pending = pendingSelection.current;
    const node = bodyRef.current;
    if (!pending || !node || node.getClientRects().length === 0) return;
    pendingSelection.current = null;
    node.focus();
    node.setSelectionRange(pending.start, pending.end);
  }, [note?.body]);

  function apply(edit: TextEdit) {
    pendingSelection.current = { start: edit.selectionStart, end: edit.selectionEnd };
    onChange({ body: edit.value });
  }

  function format(kind: "bold" | "italic" | "list") {
    const node = bodyRef.current;
    if (!note || !node) return;
    const edit = kind === "list"
      ? toggleBullets(note.body, node.selectionStart, node.selectionEnd)
      : toggleWrap(note.body, node.selectionStart, node.selectionEnd, kind === "bold" ? "**" : "*");
    apply(edit);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title={note ? "Note" : "My Notes"} dateLabel={note ? subjectName : ""} aside={note && saved ? <span className="text-xs tracking-wide text-[#6d5344]" role="status" data-saved="true">Saved</span> : null} />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        {note ? (
          <>
            <input ref={titleRef} value={note.title} onChange={(event) => onChange({ title: event.target.value.slice(0, 120) })} placeholder="Title" aria-label="Note title" data-note-title="true" className="mb-2 w-full bg-transparent font-heading text-xl outline-none placeholder:text-[#6d5344]/60" />
            <div className="mb-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label="Note formatting">
              <FormatButton label="Bold" onClick={() => format("bold")}>B</FormatButton>
              <FormatButton label="Italic" onClick={() => format("italic")} italic>I</FormatButton>
              <FormatButton label="Bullet list" onClick={() => format("list")}>List</FormatButton>
              <span className="mx-1 h-4 w-px bg-[#7f93b2]/40" aria-hidden="true" />
              <button type="button" className="rounded px-1.5 py-0.5 font-heading text-sm text-[#3b2a1e] hover:bg-[#3b2a1e]/10" onClick={() => downloadText(noteExportName(note.title), noteExportText(note, subjectName))} data-export-note="true">
                Export
              </button>
              {confirming ? (
                <ConfirmDelete onConfirm={() => { setConfirming(false); onRemoveNote(); }} onCancel={() => setConfirming(false)} />
              ) : (
                <button type="button" className="rounded px-1.5 py-0.5 font-heading text-sm text-[#6d5344] hover:bg-[#3b2a1e]/10" onClick={() => setConfirming(true)} data-delete-note="true">
                  Delete
                </button>
              )}
            </div>
            <textarea
              ref={bodyRef}
              value={note.body}
              onChange={(event) => onChange({ body: event.target.value.slice(0, 8000) })}
              onKeyDown={(event) => {
                if (!note) return;
                const node = event.currentTarget;
                if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "b") {
                  event.preventDefault();
                  apply(toggleWrap(note.body, node.selectionStart, node.selectionEnd, "**"));
                } else if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "i") {
                  event.preventDefault();
                  apply(toggleWrap(note.body, node.selectionStart, node.selectionEnd, "*"));
                } else if (event.key === "Enter" && !event.shiftKey) {
                  const next = continueBullet(note.body, node.selectionStart, node.selectionEnd);
                  if (next) {
                    event.preventDefault();
                    apply(next);
                  }
                }
              }}
              placeholder="Write what you want to remember."
              aria-label="Note"
              className="notebook-rules min-h-32 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none placeholder:text-[#6d5344]/60"
            />
          </>
        ) : (
          <div className="flex flex-col items-start gap-3 py-2">
            <p className="font-heading text-[1.05rem] text-[#3b2a1e]">This page is waiting for a note.</p>
            <p className="font-heading text-sm text-[#6d5344]">Write a subject on the left if you want one, then open a fresh page here.</p>
            <button type="button" className="rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAddNote} data-new-note="empty">
              + New note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function PlanPage({
  dateLabel,
  blocks,
  focusBlockId,
  onAdd,
  onPatch,
  onRemove,
}: {
  dateLabel: string;
  blocks: PlanBlock[];
  focusBlockId: string | null;
  onAdd: () => void;
  onPatch: (id: string, patch: Partial<Omit<PlanBlock, "id">>) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Study plan" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <p className="mb-3 font-heading text-sm text-[#6d5344]">This page is for editing. Each block is one sitting: a subject, a time, and the goal.</p>
        {blocks.length === 0 && <p className="mb-3 font-heading text-[1.05rem]">No blocks yet. Add the first sitting below.</p>}
        <ul className="space-y-3">
          {blocks.map((block) => (
            <PlanBlockRow key={block.id} block={block} focus={block.id === focusBlockId} onPatch={(patch) => onPatch(block.id, patch)} onRemove={() => onRemove(block.id)} />
          ))}
        </ul>
        <button type="button" className="mt-3 rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAdd} data-add-block="true">
          + Add block
        </button>
      </div>
    </div>
  );
}

function PlanBlockRow({
  block,
  focus,
  onPatch,
  onRemove,
}: {
  block: PlanBlock;
  focus: boolean;
  onPatch: (patch: Partial<Omit<PlanBlock, "id">>) => void;
  onRemove: () => void;
}) {
  const subjectRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focus) return;
    const node = subjectRef.current;
    if (!node || node.getClientRects().length === 0) return;
    node.focus();
  }, [focus]);

  return (
    <li className={`border-b border-[#7f93b2]/40 pb-3 ${block.done ? "opacity-70" : ""}`} data-plan-block={block.id} data-plan-done={block.done ? "true" : "false"}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-heading text-sm text-[#3b2a1e]">
          <input type="checkbox" checked={block.done} onChange={(event) => onPatch({ done: event.target.checked })} aria-label={`Mark ${block.subject.trim() || "this block"} done`} />
          Done
        </label>
        <button type="button" className="text-xs text-[#6d5344]" onClick={onRemove} aria-label={`Delete ${block.subject.trim() || "block"}`}>Delete</button>
      </div>
      <div className={`grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem] ${block.done ? "line-through decoration-[#6d5344]/70" : ""}`}>
        <LineField inputRef={subjectRef} label="Subject" value={block.subject} placeholder="Biology" maxLength={60} onChange={(subject) => onPatch({ subject })} marker="subject" />
        <LineField label="Time" value={block.time} placeholder="25 min" maxLength={24} onChange={(time) => onPatch({ time })} />
      </div>
      <div className={block.done ? "line-through decoration-[#6d5344]/70" : ""}>
        <LineField label="Goal" value={block.goal} placeholder="What finished looks like" maxLength={800} onChange={(goal) => onPatch({ goal })} />
      </div>
    </li>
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
        <button type="button" className="mb-3 rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAdd}>New reflection</button>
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

function ReflectionEditor({
  entry,
  studyLabel,
  minutes,
  onChange,
}: {
  entry: StudyReflection | null;
  studyLabel: string;
  minutes: number;
  onChange: (body: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Reflection" dateLabel={entry ? new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", timeZone: "America/Toronto" }).format(new Date(entry.createdAt)) : ""} />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        {entry ? (
          <>
            <p className="mb-2 font-heading text-sm text-[#6d5344]" data-study-time={minutes}>{studyLabel}</p>
            <textarea value={entry.body} onChange={(event) => onChange(event.target.value.slice(0, 8000))} placeholder={REFLECTION_PLACEHOLDER} aria-label="Reflection" className="notebook-rules min-h-40 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none placeholder:text-[#6d5344]/60" />
          </>
        ) : (
          <p className="font-heading text-sm text-[#6d5344]">Start a reflection when you want to look back on the work.</p>
        )}
      </div>
    </div>
  );
}

function PageHeading({ title, dateLabel, aside }: { title: string; dateLabel: string; aside?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-[#7f93b2]/30 px-5 pt-4 pb-2">
      <div className="min-w-0">
        <h2 className="font-heading text-[1.55rem] leading-none text-[#3b2a1e]">{title}</h2>
        {dateLabel && <p className="mt-1 text-xs tracking-wide text-[#6d5344]">{dateLabel}</p>}
      </div>
      {aside}
    </div>
  );
}

function LineField({
  label,
  value,
  placeholder,
  maxLength,
  onChange,
  inputRef,
  marker,
}: {
  label: string;
  value: string;
  placeholder: string;
  maxLength: number;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  marker?: string;
}) {
  return (
    <label className="mt-1 block">
      <span className="text-[0.65rem] tracking-wide text-[#6d5344]">{label}</span>
      <input
        ref={inputRef}
        value={value}
        placeholder={placeholder}
        aria-label={label === "Subject" ? "Block subject" : label === "Time" ? "Block time" : "Block goal"}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value.slice(0, maxLength))}
        data-plan-field={marker}
        className="w-full border-b border-[#7f93b2]/40 bg-transparent font-heading text-[1.02rem] outline-none placeholder:text-[#6d5344]/50"
      />
    </label>
  );
}

function FormatButton({ label, onClick, italic, children }: { label: string; onClick: () => void; italic?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`rounded px-1.5 py-0.5 text-sm text-[#3b2a1e] hover:bg-[#3b2a1e]/10 ${italic ? "italic" : "font-heading font-semibold"}`} onClick={onClick} aria-label={label}>
      {children}
    </button>
  );
}

function ConfirmDelete({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs text-[#6d5344]">
      <span>Delete this note?</span>
      <button type="button" className="font-heading text-[#3b2a1e] underline" onClick={onConfirm}>Delete</button>
      <button type="button" onClick={onCancel}>Keep</button>
    </span>
  );
}

function useSavedFlag(signature: string) {
  const [saved, setSaved] = useState(false);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const noteId = signature.split(":")[0] ?? "";
    if (!noteId || seen.current !== noteId) {
      seen.current = noteId || null;
      setSaved(false);
      return;
    }
    setSaved(false);
    const id = window.setTimeout(() => setSaved(true), 500);
    return () => window.clearTimeout(id);
  }, [signature]);
  return saved;
}

function subjectName(notebook: NotebookData, subjectId: string) {
  return notebook.subjects.find((subject) => subject.id === subjectId)?.name ?? "";
}

function cleanName(name: string) {
  return name.trim().replace(/\s+/g, " ").slice(0, 40);
}

function downloadText(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
