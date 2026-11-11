import { describe, expect, it } from "vitest";
import { groupDeskTasks, parseNotebook } from "@/lib/notebook";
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
    expect(parsed.reflections[0]?.body).toBe("The quiet hour helped.");
  });
});
