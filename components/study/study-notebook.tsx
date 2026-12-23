"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Lock, X } from "lucide-react";
import {
  blocksToPlan,
  continueBullet,
  noteExportName,
  noteExportText,
  noteMatches,
  REFLECTION_PLACEHOLDER,
  reflectionStudyLabel,
  toggleBullets,
  toggleWrap,
  torontoToday,
  weekDates,
  weekdayLabel,
  type NotebookData,
  type PlanBlock,
  type StudyNote,
  type StudyReflection,
  type TextEdit,
} from "@/lib/notebook";
import { localDateKey } from "@/lib/stats";

const SECTIONS = [
  ["notes", "My Notes"],
  ["plan", "Weekly plan"],
  ["reflection", "Reflections"],
] as const;

type Section = (typeof SECTIONS)[number][0];

const PLACEHOLDER = "placeholder:text-[#5a4336]";

export function StudyNotebook({
  notebook,
  studyMinutes,
  onChange,
  onClose,
  writable = true,
  onUpgrade,
}: {
  tasks: unknown;
  notebook: NotebookData;
  studyMinutes: Record<string, number>;
  onChange: (next: NotebookData) => void;
  onClose: () => void;
  /** Premium subscribers can edit; free users preview only. */
  writable?: boolean;
  onUpgrade?: () => void;
}) {
  const [section, setSection] = useState<Section>("notes");
  const [subjectId, setSubjectId] = useState<string | null>(notebook.subjects[0]?.id ?? null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [reflectionId, setReflectionId] = useState<string | null>(notebook.reflections[0]?.id ?? null);
  const today = torontoToday();
  const days = weekDates(today);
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
  const emptyNotes = notebook.notes.length === 0;

  function requestUpgrade() {
    onUpgrade?.();
  }

  function commit(next: NotebookData) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    onChange(next);
  }

  function addNote() {
    if (!writable) {
      requestUpgrade();
      return;
    }
    if (notebook.notes.length >= 200) return;
    let subjects = notebook.subjects;
    let subject = activeSubject ?? subjects.find((item) => item.name.toLowerCase() === "general") ?? null;
    if (!subject) {
      if (subjects.length >= 24) return;
      subject = { id: crypto.randomUUID(), name: "General", createdAt: new Date().toISOString() };
      subjects = [...subjects, subject];
    }
    const now = new Date().toISOString();
    const note: StudyNote = { id: crypto.randomUUID(), subjectId: subject.id, title: "", body: "", createdAt: now, updatedAt: now };
    commit({ ...notebook, subjects, notes: [note, ...notebook.notes] });
    setSubjectId(subject.id);
    setNoteId(note.id);
    setFocusNoteId(note.id);
    setQuery("");
  }

  function updateNote(note: StudyNote, patch: Partial<Pick<StudyNote, "title" | "body">>) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    commit({
      ...notebook,
      notes: notebook.notes.map((item) => (item.id === note.id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item)),
    });
  }

  function setNoteSubject(note: StudyNote, name: string) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    const cleaned = cleanName(name);
    let subjects = notebook.subjects;
    let subject = cleaned
      ? subjects.find((item) => item.name.toLowerCase() === cleaned.toLowerCase()) ?? null
      : subjects.find((item) => item.id === note.subjectId) ?? null;
    if (cleaned && !subject) {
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
    commit({
      ...notebook,
      subjects,
      notes: notebook.notes.map((item) => (item.id === note.id ? { ...item, subjectId: subject!.id, updatedAt: new Date().toISOString() } : item)),
    });
    setSubjectId(subject.id);
  }

  function removeNote(note: StudyNote) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    commit({ ...notebook, notes: notebook.notes.filter((item) => item.id !== note.id) });
    if (noteId === note.id) setNoteId(null);
  }

  function setBlocks(blocks: PlanBlock[]) {
    commit({ ...notebook, blocks, plan: blocksToPlan(blocks) });
  }

  function upsertDayGoal(day: string, goal: string) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    const existing = notebook.blocks.find((block) => block.day === day);
    if (existing) {
      setBlocks(notebook.blocks.map((block) => (block.id === existing.id ? { ...block, goal: goal.slice(0, 800) } : block)));
      return;
    }
    if (!goal.trim() || notebook.blocks.length >= 40) return;
    setBlocks([...notebook.blocks, { id: crypto.randomUUID(), subject: "", time: "", goal: goal.slice(0, 800), done: false, day }]);
  }

  function upsertDayDeadline(day: string, deadline: string) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    const existing = notebook.blocks.find((block) => block.day === day);
    if (existing) {
      setBlocks(notebook.blocks.map((block) => (block.id === existing.id ? { ...block, time: deadline.slice(0, 24) } : block)));
      return;
    }
    if (!deadline.trim() || notebook.blocks.length >= 40) return;
    setBlocks([...notebook.blocks, { id: crypto.randomUUID(), subject: "", time: deadline.slice(0, 24), goal: "", done: false, day }]);
  }

  function saveReflection(body: string) {
    if (!writable) {
      requestUpgrade();
      return;
    }
    const cleaned = body.slice(0, 400);
    const todays = notebook.reflections.find((entry) => localDateKey(entry.createdAt, "America/Toronto") === today);
    if (todays) {
      commit({
        ...notebook,
        reflections: notebook.reflections.map((entry) => (entry.id === todays.id ? { ...entry, body: cleaned, updatedAt: new Date().toISOString() } : entry)),
      });
      setReflectionId(todays.id);
      return;
    }
    if (notebook.reflections.length >= 100) return;
    const now = new Date().toISOString();
    const entry: StudyReflection = { id: crypto.randomUUID(), body: cleaned, createdAt: now, updatedAt: now };
    commit({ ...notebook, reflections: [entry, ...notebook.reflections] });
    setReflectionId(entry.id);
  }

  function renderNoteEditor() {
    return (
      <NoteEditor
        key={activeNote?.id ?? "empty"}
        note={activeNote}
        subjectName={activeNote ? subjectName(notebook, activeNote.subjectId) : ""}
        focusNoteId={focusNoteId}
        writable={writable}
        onChange={(patch) => activeNote && updateNote(activeNote, patch)}
        onSubjectChange={(name) => activeNote && setNoteSubject(activeNote, name)}
        onAddNote={addNote}
        onRemoveNote={() => activeNote && removeNote(activeNote)}
        onUpgrade={requestUpgrade}
        showEmptyButton={emptyNotes}
      />
    );
  }

  return (
    <section
      className="pointer-events-auto absolute top-16 left-3 z-30 flex h-[min(34rem,calc(100dvh-10.5rem))] w-[min(28rem,calc(100%-1.5rem))] max-w-[calc(100%-1.5rem)] flex-col md:w-[min(27.5rem,42vw)]"
      aria-label="Study notebook"
      data-notebook="open"
      data-notebook-section={section}
    >
      <div className="flex min-h-0 flex-1 flex-col rounded-[1.35rem] bg-[#4a2e1c] p-2 shadow-[0_30px_70px_rgb(0_0_0/0.5),inset_0_1px_0_rgb(255_220_170/0.2)]">
        <div className="mb-2 flex items-center gap-1 px-1 text-[#f3e6d0]">
          <div className="flex min-w-0 flex-1 gap-1" role="tablist" aria-label="Notebook pages">
            {SECTIONS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={section === id} className={`truncate rounded-t-lg px-2.5 py-1.5 font-heading text-sm ${section === id ? "bg-[#f3e6d0] text-[#3b2a1e]" : "text-[#f3e6d0]/80 hover:bg-white/10"}`} onClick={() => setSection(id)}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/10" onClick={onClose} aria-label="Close notebook">
            <X className="size-4" />
          </button>
        </div>
        <div className="notebook-book notebook-book-compact min-h-0 flex-1">
          <div className="notebook-leaf notebook-leaf-single">
            {!writable && (
              <div className="flex items-center gap-2 border-b border-[#7f93b2]/35 px-4 py-2.5 text-[#3b2a1e]" data-notebook-premium="locked">
                <Lock className="size-3.5 shrink-0 text-[#8a6a3d]" aria-hidden="true" />
                <p className="min-w-0 flex-1 font-heading text-xs leading-snug text-[#5a4336]">
                  Preview only — writing notes is part of Premium. Your pages stay here if a subscription ends.
                </p>
                <button
                  type="button"
                  className="shrink-0 rounded-full bg-[#3b2a1e] px-2.5 py-1 font-heading text-[0.7rem] text-[#f3e6d0]"
                  onClick={requestUpgrade}
                  data-notebook-upgrade="true"
                >
                  Unlock with Premium
                </button>
              </div>
            )}
            {section === "notes" && (
              emptyNotes ? (
                renderNoteEditor()
              ) : (
                <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)]">
                  <NotesIndex
                    dateLabel={dateLabel}
                    subjects={notebook.subjects}
                    notes={visibleNotes}
                    query={query}
                    searching={searching}
                    activeSubjectId={activeSubject?.id ?? null}
                    activeNoteId={activeNote?.id ?? null}
                    writable={writable}
                    onQuery={setQuery}
                    onSelectSubject={(id) => { setSubjectId(id); setNoteId(null); }}
                    onSelectNote={(note) => { setSubjectId(note.subjectId); setNoteId(note.id); }}
                    onAddNote={addNote}
                    onRemoveNote={removeNote}
                  />
                  <div className="min-h-0 flex-1 border-t border-[#7f93b2]/30 md:border-t-0 md:border-l">
                    {renderNoteEditor()}
                  </div>
                </div>
              )
            )}
            {section === "plan" && (
              <WeeklyPlan
                dateLabel={dateLabel}
                days={days}
                today={today}
                blocks={notebook.blocks}
                writable={writable}
                onGoal={upsertDayGoal}
                onDeadline={upsertDayDeadline}
              />
            )}
            {section === "reflection" && (
              <ReflectionPage
                today={today}
                dateLabel={dateLabel}
                entries={notebook.reflections}
                activeId={activeReflection?.id ?? null}
                studyLabel={activeReflection ? reflectionStudyLabel(reflectionDay, today, studyMinutes[reflectionDay] ?? 0) : ""}
                minutes={studyMinutes[reflectionDay] ?? 0}
                draft={activeReflection && localDateKey(activeReflection.createdAt, "America/Toronto") === today ? activeReflection.body : ""}
                writable={writable}
                onSave={saveReflection}
                onSelect={setReflectionId}
                onUpgrade={requestUpgrade}
              />
            )}
          </div>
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
  activeSubjectId,
  activeNoteId,
  writable,
  onQuery,
  onSelectSubject,
  onSelectNote,
  onAddNote,
  onRemoveNote,
}: {
  dateLabel: string;
  subjects: NotebookData["subjects"];
  notes: StudyNote[];
  query: string;
  searching: boolean;
  activeSubjectId: string | null;
  activeNoteId: string | null;
  writable: boolean;
  onQuery: (value: string) => void;
  onSelectSubject: (id: string) => void;
  onSelectNote: (note: StudyNote) => void;
  onAddNote: () => void;
  onRemoveNote: (note: StudyNote) => void;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="My Notes" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <button type="button" className="mb-3 rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAddNote} data-new-note="true">
          + New note
        </button>
        {subjects.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1">
            {subjects.map((subject) => (
              <button key={subject.id} type="button" className={`rounded-full px-2 py-1 font-heading text-xs ${subject.id === activeSubjectId ? "bg-[#3b2a1e] text-[#f3e6d0]" : "text-[#3b2a1e] ring-1 ring-[#3b2a1e]/25"}`} onClick={() => onSelectSubject(subject.id)} aria-pressed={subject.id === activeSubjectId}>
                {subject.name}
              </button>
            ))}
          </div>
        )}
        <label className="mb-3 flex items-center gap-2 border-b border-[#7f93b2]/40">
          <span className="text-xs text-[#5a4336]" aria-hidden="true">Search</span>
          <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Subject or words in a note" aria-label="Search notes" className={`min-w-0 flex-1 bg-transparent py-1 font-heading text-sm outline-none ${PLACEHOLDER}`} data-note-search="true" />
        </label>
        {notes.length === 0 && (
          <p className="font-heading text-sm text-[#5a4336]">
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
                    {searching && name && <span className="block text-xs text-[#5a4336]">{name}</span>}
                  </button>
                  {writable && (pendingId === note.id ? (
                    <ConfirmDelete onConfirm={() => { onRemoveNote(note); setPendingId(null); }} onCancel={() => setPendingId(null)} />
                  ) : (
                    <button type="button" className="text-xs text-[#5a4336]" onClick={() => setPendingId(note.id)} aria-label={`Delete ${note.title || "untitled note"}`}>Delete</button>
                  ))}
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
  writable,
  onChange,
  onSubjectChange,
  onAddNote,
  onRemoveNote,
  onUpgrade,
  showEmptyButton,
}: {
  note: StudyNote | null;
  subjectName: string;
  focusNoteId: string | null;
  writable: boolean;
  onChange: (patch: Partial<Pick<StudyNote, "title" | "body">>) => void;
  onSubjectChange: (name: string) => void;
  onAddNote: () => void;
  onRemoveNote: () => void;
  onUpgrade: () => void;
  showEmptyButton: boolean;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [subjectDraft, setSubjectDraft] = useState(subjectName === "General" ? "" : subjectName);
  const saved = useSavedFlag(note ? `${note.id}:${note.title}\n${note.body}` : "");
  const openNoteId = note?.id ?? null;

  useEffect(() => {
    setSubjectDraft(subjectName === "General" ? "" : subjectName);
  }, [subjectName, openNoteId]);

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
    if (!writable) {
      onUpgrade();
      return;
    }
    pendingSelection.current = { start: edit.selectionStart, end: edit.selectionEnd };
    onChange({ body: edit.value });
  }

  function format(kind: "bold" | "italic" | "list") {
    if (!writable) {
      onUpgrade();
      return;
    }
    const node = bodyRef.current;
    if (!note || !node) return;
    const edit = kind === "list"
      ? toggleBullets(note.body, node.selectionStart, node.selectionEnd)
      : toggleWrap(note.body, node.selectionStart, node.selectionEnd, kind === "bold" ? "**" : "*");
    apply(edit);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title={note ? "Note" : "My Notes"} dateLabel="" aside={note && writable && saved ? <span className="text-xs tracking-wide text-[#5a4336]" role="status" data-saved="true">Saved</span> : null} />
      <div className="notebook-margin flex min-h-0 flex-1 flex-col px-4 py-2">
        {note ? (
          <>
            <input
              ref={titleRef}
              value={note.title}
              readOnly={!writable}
              onChange={(event) => onChange({ title: event.target.value.slice(0, 120) })}
              placeholder="Title"
              aria-label="Note title"
              data-note-title="true"
              className={`mb-2 w-full bg-transparent font-heading text-xl outline-none ${PLACEHOLDER} ${writable ? "" : "cursor-default"}`}
            />
            <label className="mb-2 block">
              <span className="text-[0.65rem] tracking-wide text-[#5a4336]">Subject (optional)</span>
              <input
                value={subjectDraft}
                readOnly={!writable}
                onChange={(event) => setSubjectDraft(event.target.value.slice(0, 40))}
                onBlur={() => { if (writable) onSubjectChange(subjectDraft); }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (writable) onSubjectChange(subjectDraft); } }}
                placeholder="e.g. Biology"
                aria-label="Note subject"
                maxLength={40}
                className={`w-full border-b border-[#7f93b2]/40 bg-transparent font-heading text-sm outline-none ${PLACEHOLDER}`}
              />
            </label>
            <div className="mb-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label="Note formatting">
              <FormatButton label="Bold" onClick={() => format("bold")}>B</FormatButton>
              <FormatButton label="Italic" onClick={() => format("italic")} italic>I</FormatButton>
              <FormatButton label="Bullet list" onClick={() => format("list")}>List</FormatButton>
              <span className="mx-1 h-4 w-px bg-[#7f93b2]/40" aria-hidden="true" />
              <button type="button" className="rounded px-1.5 py-0.5 font-heading text-sm text-[#3b2a1e] hover:bg-[#3b2a1e]/10" onClick={() => downloadText(noteExportName(note.title), noteExportText(note, subjectName || "General"))} data-export-note="true">
                Export
              </button>
              {writable && (confirming ? (
                <ConfirmDelete onConfirm={() => { setConfirming(false); onRemoveNote(); }} onCancel={() => setConfirming(false)} />
              ) : (
                <button type="button" className="rounded px-1.5 py-0.5 font-heading text-sm text-[#5a4336] hover:bg-[#3b2a1e]/10" onClick={() => setConfirming(true)} data-delete-note="true">
                  Delete
                </button>
              ))}
            </div>
            <textarea
              ref={bodyRef}
              value={note.body}
              readOnly={!writable}
              onChange={(event) => onChange({ body: event.target.value.slice(0, 8000) })}
              onKeyDown={(event) => {
                if (!note || !writable) return;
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
              className={`notebook-rules min-h-32 w-full flex-1 resize-none bg-transparent font-heading text-[1.05rem] outline-none ${PLACEHOLDER}`}
            />
          </>
        ) : showEmptyButton ? (
          <div className="flex flex-col items-start gap-3 py-6">
            <p className="font-heading text-[1.05rem] text-[#3b2a1e]">Start a note when you are ready.</p>
            <button type="button" className="rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]" onClick={onAddNote} data-new-note="empty">
              + New note
            </button>
          </div>
        ) : (
          <p className="py-6 font-heading text-sm text-[#5a4336]">Pick a note on the left, or add a new one.</p>
        )}
      </div>
    </div>
  );
}

function WeeklyPlan({
  dateLabel,
  days,
  today,
  blocks,
  writable,
  onGoal,
  onDeadline,
}: {
  dateLabel: string;
  days: string[];
  today: string;
  blocks: PlanBlock[];
  writable: boolean;
  onGoal: (day: string, goal: string) => void;
  onDeadline: (day: string, deadline: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Weekly plan" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <p className="mb-3 font-heading text-sm text-[#5a4336]">
          Goals and deadlines for the week. Today’s to-dos stay in Tasks.
        </p>
        <ul className="space-y-3">
          {days.map((day) => {
            const block = blocks.find((item) => item.day === day);
            return (
              <li key={day} className={`rounded-xl px-2 py-2 ${day === today ? "bg-[#3b2a1e]/8" : ""}`} data-plan-day={day}>
                <p className="font-heading text-sm text-[#3b2a1e]">{weekdayLabel(day)}{day === today ? " · today" : ""}</p>
                <label className="mt-1 block">
                  <span className="text-[0.65rem] tracking-wide text-[#5a4336]">Goal</span>
                  <input
                    value={block?.goal ?? ""}
                    readOnly={!writable}
                    onChange={(event) => onGoal(day, event.target.value)}
                    placeholder="What should this day move forward?"
                    aria-label={`Goal for ${weekdayLabel(day)}`}
                    maxLength={800}
                    className={`w-full border-b border-[#7f93b2]/40 bg-transparent font-heading text-[1.02rem] outline-none ${PLACEHOLDER}`}
                  />
                </label>
                <label className="mt-1 block">
                  <span className="text-[0.65rem] tracking-wide text-[#5a4336]">Deadline</span>
                  <input
                    value={block?.time ?? ""}
                    readOnly={!writable}
                    onChange={(event) => onDeadline(day, event.target.value)}
                    placeholder="Optional — e.g. essay due"
                    aria-label={`Deadline for ${weekdayLabel(day)}`}
                    maxLength={24}
                    className={`w-full border-b border-[#7f93b2]/40 bg-transparent font-heading text-[1.02rem] outline-none ${PLACEHOLDER}`}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function ReflectionPage({
  today,
  dateLabel,
  entries,
  activeId,
  studyLabel,
  minutes,
  draft,
  writable,
  onSave,
  onSelect,
  onUpgrade,
}: {
  today: string;
  dateLabel: string;
  entries: StudyReflection[];
  activeId: string | null;
  studyLabel: string;
  minutes: number;
  draft: string;
  writable: boolean;
  onSave: (body: string) => void;
  onSelect: (id: string) => void;
  onUpgrade: () => void;
}) {
  const [text, setText] = useState(draft);
  useEffect(() => {
    setText(draft);
  }, [draft, today]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeading title="Reflections" dateLabel={dateLabel} />
      <div className="notebook-margin min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <p className="mb-2 font-heading text-sm text-[#3b2a1e]">What did you get done?</p>
        {studyLabel && <p className="mb-2 text-xs text-[#5a4336]" data-study-time={minutes}>{studyLabel}</p>}
        <textarea
          value={text}
          readOnly={!writable}
          onChange={(event) => setText(event.target.value.slice(0, 400))}
          onBlur={() => { if (writable && (text.trim() || draft.trim())) onSave(text); }}
          placeholder={REFLECTION_PLACEHOLDER}
          aria-label="Today’s reflection"
          rows={3}
          className={`mb-2 w-full resize-none rounded-xl border border-[#7f93b2]/35 bg-[#f6ead6]/70 px-3 py-2 font-heading text-[1.02rem] outline-none ${PLACEHOLDER}`}
        />
        <button
          type="button"
          className="mb-4 rounded-full bg-[#3b2a1e] px-3 py-1.5 font-heading text-sm text-[#f3e6d0]"
          onClick={() => { if (writable) onSave(text); else onUpgrade(); }}
        >
          Save for today
        </button>
        <p className="mb-2 text-xs tracking-wide text-[#5a4336]">Saved with the date for My Progress</p>
        <ul>
          {entries.map((entry) => {
            const day = localDateKey(entry.createdAt, "America/Toronto");
            const label = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" }).format(new Date(entry.createdAt));
            return (
              <li key={entry.id} className="border-b border-[#7f93b2]/35 py-2">
                <button type="button" className={`w-full text-left font-heading text-[1.02rem] ${entry.id === activeId ? "text-[#3b2a1e]" : "text-[#3b2a1e]/75"}`} onClick={() => { onSelect(entry.id); if (day === today) setText(entry.body); }}>
                  <span className="block text-xs text-[#5a4336]">{label}{day === today ? " · today" : ""}</span>
                  {entry.body.trim().slice(0, 100) || "Empty reflection"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function PageHeading({ title, dateLabel, aside }: { title: string; dateLabel: string; aside?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-[#7f93b2]/30 px-5 pt-4 pb-2">
      <div className="min-w-0">
        <h2 className="font-heading text-[1.4rem] leading-none text-[#3b2a1e]">{title}</h2>
        {dateLabel && <p className="mt-1 text-xs tracking-wide text-[#5a4336]">{dateLabel}</p>}
      </div>
      {aside}
    </div>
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
    <span className="flex shrink-0 items-center gap-2 text-xs text-[#5a4336]">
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
