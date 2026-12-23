"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { ShareProgressDialog } from "@/components/dashboard/share-progress-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadGuest, saveGuest } from "@/lib/guest-store";
import { loadAccountNotebook, loadNotebook, type StudyReflection } from "@/lib/notebook";
import { computeStats } from "@/lib/stats";
import type { Goals, StudyRoutine } from "@/lib/types";

type StatsResponse = {
  premium: boolean;
  stats: {
    totalMinutes: number;
    completedSessions: number;
    todayMinutes: number;
    weekMinutes: number;
    monthMinutes: number;
    currentStreak: number;
    longestStreak: number;
    averageFocusMinutes: number;
    completedTasks: number;
    weekDays: { date: string; minutes: number }[];
    heatmap: { date: string; minutes: number }[];
    dailyGoalMinutes: number | null;
    weeklyGoalMinutes: number | null;
    dailyProgress: number;
    weeklyProgress: number;
  };
};

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DashboardView() {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<StatsResponse | null>(null);
  const [goals, setGoals] = useState<Goals>({ dailyMinutes: null, weeklyMinutes: null });
  const [routine, setRoutine] = useState<StudyRoutine | null>(null);
  const [reflections, setReflections] = useState<StudyReflection[]>([]);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    void (async () => {
      const me = await fetch("/api/me").then((response) => response.json()) as { user: { id?: string } | null; entitlement: { premium: boolean } };
      const notebook = me.user?.id ? await loadAccountNotebook(me.user.id) : loadNotebook(null);
      setReflections(notebook.reflections.filter((entry) => entry.body.trim()).slice(0, 8));
      if (!me.user) {
        const guest = loadGuest();
        const storedGoals = window.localStorage.getItem("hearth.goals");
        const goals = storedGoals ? (JSON.parse(storedGoals) as Goals) : { dailyMinutes: null, weeklyMinutes: null };
        setGoals(goals);
        setRoutine(guest.preferences.routine);
        setData({
          premium: Boolean(me.entitlement?.premium),
          stats: computeStats({
            sessions: guest.sessions,
            tasks: guest.tasks,
            goals,
            timeZone,
            includeAdvanced: Boolean(me.entitlement?.premium),
          }),
        });
        setState("ready");
        return;
      }
      const [statsResponse, goalsResponse, prefsResponse] = await Promise.all([
        fetch(`/api/stats?timeZone=${encodeURIComponent(timeZone)}`),
        fetch("/api/goals"),
        fetch("/api/preferences"),
      ]);
      if (!statsResponse.ok) {
        setState("error");
        return;
      }
      setData((await statsResponse.json()) as StatsResponse);
      if (goalsResponse.ok) {
        const payload = (await goalsResponse.json()) as { goals: Goals };
        setGoals(payload.goals);
      }
      if (prefsResponse.ok) {
        const payload = (await prefsResponse.json()) as { preferences: { routine: StudyRoutine | null } };
        setRoutine(payload.preferences.routine);
      }
      setState("ready");
    })();
  }, []);

  async function saveGoals() {
    const me = await fetch("/api/me").then((response) => response.json()) as { user: unknown };
    if (!me.user) {
      window.localStorage.setItem("hearth.goals", JSON.stringify(goals));
      toast("Goals saved on this browser.");
      return;
    }
    const response = await fetch("/api/goals", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(goals),
    });
    const payload = (await response.json()) as { message?: string };
    if (!response.ok) toast(payload.message ?? "Goals could not be saved.");
    else toast("Goals saved.");
  }

  async function saveRoutine() {
    const me = await fetch("/api/me").then((response) => response.json()) as { user: unknown };
    if (!me.user) {
      const guest = loadGuest();
      saveGuest({ ...guest, preferences: { ...guest.preferences, routine } });
      toast("Routine saved on this browser.");
      return;
    }
    const prefs = await fetch("/api/preferences").then((response) => response.json()) as { preferences: Record<string, unknown> };
    const response = await fetch("/api/preferences", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...prefs.preferences, routine }),
    });
    const payload = (await response.json()) as { message?: string };
    if (!response.ok) toast(payload.message ?? "The routine could not be saved.");
    else toast("Routine saved.");
  }

  if (state === "loading") return <p className="text-muted-foreground">Gathering the hours…</p>;
  if (state === "error") return <p>The dashboard could not be loaded.</p>;
  if (!data) return null;
  const max = Math.max(30, ...data.stats.weekDays.map((day) => day.minutes));
  const today = new Date().getDay();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => setShareOpen(true)}>
          <Share2 className="size-4" />
          Share Progress
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="All study time" value={`${data.stats.totalMinutes} min`} />
        <Stat label="Finished focus sessions" value={String(data.stats.completedSessions)} />
        <Stat label="Today" value={`${data.stats.todayMinutes} min`} />
        <Stat label="This week" value={`${data.stats.weekMinutes} min`} />
      </div>
      <ShareProgressDialog open={shareOpen} onOpenChange={setShareOpen} goals={goals} />
      {reflections.length > 0 && (
        <section className="rounded-3xl border border-border bg-card p-5">
          <h2 className="font-heading text-2xl">Reflections</h2>
          <p className="mt-1 text-sm text-muted-foreground">From your notebook, saved with the date.</p>
          <ul className="mt-4 space-y-3">
            {reflections.map((entry) => (
              <li key={entry.id} className="border-b border-border/70 pb-3 last:border-0 last:pb-0">
                <p className="text-xs tracking-wide text-muted-foreground">
                  {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(entry.createdAt))}
                </p>
                <p className="mt-1 text-sm leading-6">{entry.body.trim()}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="rounded-3xl border border-border bg-card p-5">
        <h2 className="font-heading text-2xl">This week</h2>
        <div className="mt-4 grid grid-cols-7 items-end gap-2">
          {data.stats.weekDays.map((day, index) => (
            <div key={day.date} className="text-center">
              <div className="mx-auto w-full max-w-8 rounded-full bg-muted" style={{ height: 120 }}>
                <div className="w-full rounded-full bg-primary" style={{ height: `${Math.max(6, (day.minutes / max) * 120)}px`, marginTop: `${120 - Math.max(6, (day.minutes / max) * 120)}px` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{days[index]}</p>
              <p className="text-xs">{day.minutes}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm">Current streak · {data.stats.currentStreak} day{data.stats.currentStreak === 1 ? "" : "s"}</p>
      </section>

      {data.premium ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-border bg-card p-5">
            <h2 className="font-heading text-2xl">A longer look</h2>
            <p className="mt-3 text-sm">This month · {data.stats.monthMinutes} min</p>
            <p className="text-sm">Longest streak · {data.stats.longestStreak} days</p>
            <p className="text-sm">Average finished focus · {data.stats.averageFocusMinutes} min</p>
            <p className="text-sm">Completed tasks · {data.stats.completedTasks}</p>
            <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: "repeat(17, minmax(0, 1fr))" }}>
              {data.stats.heatmap.map((day) => (
                <div key={day.date} title={`${day.date}: ${day.minutes} min`} className="aspect-square rounded-sm" style={{ background: heat(day.minutes) }} />
              ))}
            </div>
          </div>
          <div className="rounded-3xl border border-border bg-card p-5">
            <h2 className="font-heading text-2xl">Goals</h2>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${data.stats.weeklyProgress * 100}%` }} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Weekly progress {Math.round(data.stats.weeklyProgress * 100)}%</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="text-sm" htmlFor="daily-minutes">Daily minutes
                <Input id="daily-minutes" name="dailyMinutes" className="mt-1 h-10" type="number" min={15} value={goals.dailyMinutes ?? ""} onChange={(event) => setGoals((current) => ({ ...current, dailyMinutes: event.target.value ? Number(event.target.value) : null }))} />
              </label>
              <label className="text-sm" htmlFor="weekly-minutes">Weekly minutes
                <Input id="weekly-minutes" name="weeklyMinutes" className="mt-1 h-10" type="number" min={15} value={goals.weeklyMinutes ?? ""} onChange={(event) => setGoals((current) => ({ ...current, weeklyMinutes: event.target.value ? Number(event.target.value) : null }))} />
              </label>
            </div>
            <Button className="mt-4" onClick={() => void saveGoals()}>Save goals</Button>
            <div className="mt-6">
              <h3 className="font-heading text-xl">Routine</h3>
              <p className="text-sm text-muted-foreground">A reminder of how many focus blocks you wanted today. Today is day {today}.</p>
              <Input id="routine-name" name="routineName" className="mt-2 h-10" placeholder="Evening study" aria-label="Routine name" value={routine?.name ?? ""} onChange={(event) => setRoutine((current) => ({ id: current?.id ?? crypto.randomUUID(), name: event.target.value, days: current?.days ?? [1, 2, 3, 4, 5], sessions: current?.sessions ?? 3 }))} />
              <Input id="routine-sessions" name="routineSessions" className="mt-2 h-10" type="number" min={1} max={12} aria-label="Focus blocks in the routine" value={routine?.sessions ?? 3} onChange={(event) => setRoutine((current) => ({ id: current?.id ?? crypto.randomUUID(), name: current?.name || "Study", days: current?.days ?? [1, 2, 3, 4, 5], sessions: Number(event.target.value) }))} />
              <Button className="mt-3" variant="outline" onClick={() => void saveRoutine()}>Save routine</Button>
              {routine && routine.days.includes(today) && <p className="mt-3 text-sm">Today’s routine: {routine.sessions} focus blocks.</p>}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl border border-dashed border-border p-5">
          <h2 className="font-heading text-2xl">The longer record is Premium</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Monthly hours, the heatmap, your longest streak, average session length, and personal goals stay locked until a subscription is confirmed. Today, this week, and the current streak above are already yours.</p>
          <Button className="mt-4" asChild><Link href="/pricing">See Premium</Link></Button>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-3xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-heading text-3xl">{value}</p>
    </article>
  );
}

function heat(minutes: number) {
  if (minutes <= 0) return "var(--muted)";
  if (minutes < 25) return "color-mix(in oklch, var(--sage) 35%, var(--muted))";
  if (minutes < 50) return "color-mix(in oklch, var(--sage) 60%, var(--muted))";
  return "var(--sage)";
}
