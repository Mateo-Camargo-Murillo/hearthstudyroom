import { describe, expect, it } from "vitest";
import {
  blocksToPlan,
  continueBullet,
  focusMinutesByDay,
  formatStudySpan,
  groupDeskTasks,
  noteExportText,
  noteMatches,
  parseNotebook,
  reflectionStudyLabel,
  toggleBullets,
  toggleWrap,
} from "@/lib/notebook";
import type { Task } from "@/lib/types";

function task(partial: Partial<Task> & Pick<Task, "id" | "title" | "completed" | "position">): Task {
  return {
    completedAt: partial.completed ? "2026-11-02T00:00:00.000Z" : null,
    priority: null,
    dueOn: null,
    listName: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    ...partial,
  };
}

describe("groupDeskTasks", () => {
  it("splits today, outstanding, and finished without copying records", () => {
    const dueToday = task({ id: "today", title: "Review", completed: false, position: 2, dueOn: "2026-11-11" });
    const overdue = task({ id: "over", title: "Draft", completed: false, position: 1, dueOn: "2026-11-10" });
    const later = task({ id: "later", title: "Revise", completed: false, position: 3, dueOn: "2026-11-20" });
    const open = task({ id: "open", title: "Read", completed: false, position: 4 });
    const done = task({ id: "done", title: "Outline", completed: true, position: 5, dueOn: "2026-11-11" });
    const grouped = groupDeskTasks([later, done, dueToday, open, overdue], "2026-11-11");
    expect(grouped.today.map((item) => item.id)).toEqual(["over", "today"]);
    expect(grouped.outstanding.map((item) => item.id)).toEqual(["later", "open"]);
    expect(grouped.finished.map((item) => item.id)).toEqual(["done"]);
    expect(grouped.today[1]).toBe(dueToday);
  });
});

describe("parseNotebook", () => {
  it("keeps subjects and the notes that belong to them", () => {
    const parsed = parseNotebook({
      subjects: [{ id: "bio", name: "Biology", createdAt: "2026-11-01T00:00:00.000Z" }],
      notes: [
        { id: "n1", subjectId: "bio", title: "Cells", body: "Membranes.", createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z" },
        { id: "n2", subjectId: "missing", title: "Orphan", body: "Drop me.", createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z" },
      ],
      plan: "Chapter 4",
      reflections: [{ id: "r1", body: "The quiet hour helped.", createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z" }],
    });
    expect(parsed.subjects.map((subject) => subject.name)).toEqual(["Biology"]);
    expect(parsed.notes.map((note) => note.id)).toEqual(["n1"]);
    expect(parsed.plan).toBe("Chapter 4");
    expect(parsed.blocks.map((block) => block.goal)).toEqual(["Chapter 4"]);
    expect(parsed.reflections[0]?.body).toBe("The quiet hour helped.");
  });

  it("keeps structured plan blocks and ignores a stale plan string", () => {
    const parsed = parseNotebook({
      plan: "Old paragraph",
      blocks: [
        { id: "b1", subject: "Calculus", time: "25 min", goal: "Finish the problem set", done: true },
        { id: "", subject: "Skip", time: "", goal: "", done: false },
      ],
    });
    expect(parsed.blocks).toEqual([
      { id: "b1", subject: "Calculus", time: "25 min", goal: "Finish the problem set", done: true },
    ]);
    expect(parsed.plan).toBe("[x] Calculus · 25 min — Finish the problem set");
  });
});

describe("note editing", () => {
  const note = { title: "Cells", body: "Membranes keep the cell together." };

  it("matches a subject name, a title, or the body", () => {
    expect(noteMatches(note, "Biology", "bio")).toBe(true);
    expect(noteMatches(note, "Biology", "membrane")).toBe(true);
    expect(noteMatches(note, "Biology", "cells")).toBe(true);
    expect(noteMatches(note, "Biology", "history")).toBe(false);
  });

  it("wraps bold and italic, and toggles them off", () => {
    expect(toggleWrap("Cells", 0, 5, "**")).toMatchObject({ value: "**Cells**", selectionStart: 2, selectionEnd: 7 });
    expect(toggleWrap("**Cells**", 2, 7, "**").value).toBe("Cells");
    expect(toggleWrap("quiet", 0, 5, "*").value).toBe("*quiet*");
    expect(toggleWrap("*quiet*", 1, 6, "*").value).toBe("quiet");
  });

  it("turns lines into a bullet list and continues the list", () => {
    expect(toggleBullets("Read\nRest", 0, 4).value).toBe("- Read\nRest");
    expect(toggleBullets("- Read\n- Rest", 0, 14).value).toBe("Read\nRest");
    expect(continueBullet("- Read", 6, 6)).toMatchObject({ value: "- Read\n- ", selectionStart: 9 });
    expect(continueBullet("- ", 2, 2)?.value).toBe("");
  });

  it("exports the note as readable text", () => {
    expect(noteExportText(note, "Biology")).toBe("Cells\nSubject: Biology\n\nMembranes keep the cell together.");
  });
});

describe("study time on a reflection", () => {
  it("sums focus minutes for the Toronto day and skips breaks", () => {
    const minutes = focusMinutesByDay([
      { phase: "focus", elapsedSeconds: 1500, endedAt: "2026-11-23T15:00:00.000Z" },
      { phase: "short_break", elapsedSeconds: 300, endedAt: "2026-11-23T15:30:00.000Z" },
      { phase: "focus", elapsedSeconds: 600, endedAt: "2026-11-22T15:00:00.000Z" },
    ]);
    expect(minutes["2026-11-23"]).toBe(25);
    expect(minutes["2026-11-22"]).toBe(10);
  });

  it("labels today and an earlier day", () => {
    expect(formatStudySpan(0)).toBe("0 min");
    expect(formatStudySpan(90)).toBe("1 h 30 min");
    expect(reflectionStudyLabel("2026-11-23", "2026-11-23", 25)).toBe("Today · 25 min studied");
    expect(reflectionStudyLabel("2026-11-20", "2026-11-23", 60)).toBe("Nov 20 · 1 hour studied");
  });

  it("writes a plan line from a block", () => {
    expect(blocksToPlan([{ id: "b", subject: "History", time: "40 min", goal: "Outline the chapter", done: false }])).toBe(
      "History · 40 min — Outline the chapter",
    );
  });

  it("builds a Monday–Sunday week around a Toronto date", async () => {
    const { weekDates } = await import("@/lib/notebook");
    expect(weekDates("2026-12-08")).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });
});
