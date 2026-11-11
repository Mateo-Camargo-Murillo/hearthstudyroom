import { describe, expect, it } from "vitest";
import { notebookPages, notebookTurn, orderNotebookTasks, NOTEBOOK_LINES } from "@/lib/notebook";
import type { Task } from "@/lib/types";

function task(partial: Partial<Task> & Pick<Task, "id" | "title" | "completed" | "position">): Task {
  return {
    completedAt: partial.completed ? "2026-01-02T00:00:00.000Z" : null,
    priority: null,
    dueOn: null,
    listName: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("orderNotebookTasks", () => {
  it("keeps unfinished tasks above finished ones and preserves due dates", () => {
    const tasks = [
      task({ id: "done", title: "Read", completed: true, position: 1, dueOn: "2026-11-12" }),
      task({ id: "later", title: "Write", completed: false, position: 3, dueOn: "2026-11-20" }),
      task({ id: "first", title: "Outline", completed: false, position: 2 }),
    ];
    const ordered = orderNotebookTasks(tasks);
    expect(ordered.map((item) => item.id)).toEqual(["first", "later", "done"]);
    expect(ordered[1]?.dueOn).toBe("2026-11-20");
    expect(ordered[2]?.completed).toBe(true);
  });
});

describe("notebookTurn", () => {
  it("moves a two-page spread onto the next leaf", () => {
    expect(notebookTurn(3, 2, 0, 1)).toBe(2);
    expect(notebookTurn(3, 2, 2, -1)).toBe(0);
    expect(notebookTurn(2, 2, 0, 1)).toBe(0);
    expect(notebookTurn(3, 1, 0, 1)).toBe(1);
    expect(notebookTurn(3, 1, 2, 1)).toBe(2);
  });
});

describe("notebookPages", () => {
  it("turns extra tasks onto the next page", () => {
    const tasks = Array.from({ length: NOTEBOOK_LINES + 2 }, (_, index) =>
      task({ id: `t${index}`, title: `Task ${index}`, completed: false, position: index + 1 }),
    );
    const pages = notebookPages(tasks);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveLength(NOTEBOOK_LINES);
    expect(pages[1]?.map((item) => item.id)).toEqual(["t7", "t8"]);
  });
});
