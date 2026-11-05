"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Check,
  CloudRain,
  Expand,
  Eye,
  ListTodo,
  Lock,
  Moon,
  X,
  Pause,
  Play,
  RotateCcw,
  Star,
  Sun,
  Timer,
  Volume2,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { getSoundEngine } from "@/lib/audio/engine";
import { loadGuest, loadTimerSnapshot, saveGuest, saveTimerSnapshot, type GuestState } from "@/lib/guest-store";
import { timerConfigFor } from "@/lib/preferences";
import { PLANS } from "@/lib/pricing";
import { getRoom, resolveRoomId, ROOMS, type Room } from "@/lib/rooms";
import { getSound, SOUNDS, type SoundId } from "@/lib/sounds";
import {
  applyConfig,
  completePhase,
  defaultTimer,
  formatClock,
  pauseTimer,
  phaseDurationMs,
  phaseLabel,
  readRemaining,
  resetTimer,
  startTimer,
  type TimerSnapshot,
} from "@/lib/timer";
import { DEFAULT_PREFERENCES, type Entitlement, type Preferences, type StudySession, type Task, type Viewer } from "@/lib/types";
import { RoomScene } from "@/components/study/room-scene";

type Me = {
  authMode: "supabase" | "database";
  billingConfigured: boolean;
  user: Viewer | null;
  entitlement: Entitlement;
};

export function StudyApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [guestSessions, setGuestSessions] = useState<StudySession[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [deskHidden, setDeskHidden] = useState(false);
  const [panel, setPanel] = useState<"timer" | "sounds" | "tasks" | "rooms" | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [intervalChoice, setIntervalChoice] = useState<"month" | "year">("year");
  const [now, setNow] = useState(() => Date.now());
  const [timer, setTimer] = useState<TimerSnapshot>(() => defaultTimer());
  const [draft, setDraft] = useState("");
  const timerRef = useRef(timer);
  const handledEnd = useRef<number | null>(null);
  timerRef.current = timer;
  const prefsRef = useRef(prefs);
  const meRef = useRef(me);
  prefsRef.current = prefs;
  meRef.current = me;
  const user = me?.user ?? null;
  const premium = Boolean(me?.entitlement.premium);
  const room = getRoom(prefs.lastRoom) ?? ROOMS[0];

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/me");
      if (!response.ok) throw new Error("me");
      const next = (await response.json()) as Me;
      setMe(next);
      let preferences = loadGuest().preferences;
      let nextTasks = loadGuest().tasks;
      let sessions = loadGuest().sessions;
      if (next.user) {
        const [prefResponse, taskResponse] = await Promise.all([fetch("/api/preferences"), fetch("/api/tasks")]);
        if (!prefResponse.ok || !taskResponse.ok) throw new Error("data");
        preferences = ((await prefResponse.json()) as { preferences: Preferences }).preferences;
        nextTasks = ((await taskResponse.json()) as { tasks: Task[] }).tasks;
        const guest = loadGuest();
        if (guest.tasks.length > 0 && nextTasks.length === 0 && !sessionStorage.getItem("hearth.merged")) {
          for (const task of guest.tasks) {
            await fetch("/api/tasks", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ title: task.title }),
            });
          }
          sessionStorage.setItem("hearth.merged", "1");
          const refreshed = await fetch("/api/tasks");
          if (refreshed.ok) nextTasks = ((await refreshed.json()) as { tasks: Task[] }).tasks;
        }
        sessions = [];
      }
      setPrefs(withResolvedRooms(preferences));
      setTasks(nextTasks);
      setGuestSessions(sessions);
      const config = timerConfigFor(preferences, next.entitlement.premium);
      const stored = loadTimerSnapshot<TimerSnapshot>();
      const fresh = defaultTimer(config);
      const base = stored
        ? { ...fresh, phase: stored.phase, running: stored.running, endsAt: stored.endsAt, remainingMs: stored.remainingMs, cycleFocuses: stored.cycleFocuses }
        : fresh;
      const reconciled = reconcile(base, Date.now());
      setTimer(reconciled.state);
      if (reconciled.finished) await recordSession(next.user, reconciled.finished, preferences.lastRoom);
      setReady(true);
    } catch {
      setError("The room could not be opened. Check the connection and try again.");
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const bump = () => setNow(Date.now());
    document.addEventListener("visibilitychange", bump);
    window.addEventListener("focus", bump);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", bump);
      window.removeEventListener("focus", bump);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const current = timerRef.current;
    if (!current.running || current.endsAt == null || current.endsAt > Date.now()) return;
    if (handledEnd.current === current.endsAt) return;
    handledEnd.current = current.endsAt;
    const result = completePhase(current, Date.now(), { autoStart: current.autoSwitch && document.visibilityState === "visible" });
    if (document.visibilityState !== "visible") {
      result.next.running = false;
      result.next.endsAt = null;
    }
    setTimer(result.next);
    void persistFinished(meRef.current?.user ?? null, result.finished, prefsRef.current.lastRoom, phaseDurationMs({ ...current, phase: result.finished.phase }), setGuestSessions);
    void notify(result.finished.phase, prefsRef.current.notificationsEnabled);
    getSoundEngine().chime();
  }, [now, ready]);

  useEffect(() => {
    if (!ready) return;
    saveTimerSnapshot(timer);
  }, [timer, ready]);

  useEffect(() => {
    if (!ready) return;
    const config = timerConfigFor(prefs, premium);
    setTimer((current) => applyConfig(current, config));
  }, [ready, premium, prefs]);

  useEffect(() => {
    if (!ready || user) return;
    const state: GuestState = { tasks, preferences: prefs, sessions: guestSessions };
    saveGuest(state);
  }, [tasks, prefs, guestSessions, ready, user]);

  useEffect(() => {
    if (!ready || !user) return;
    const handle = window.setTimeout(() => {
      void fetch("/api/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(prefs),
      }).then(async (response) => {
        if (response.status === 403) {
          setUpgrade("Premium");
          toast("That change is part of Premium.");
        }
      });
    }, 400);
    return () => window.clearTimeout(handle);
  }, [prefs, ready, user]);

  useEffect(() => {
    if (!ready) return;
    const engine = getSoundEngine();
    const active = prefs.activeSounds
      .map((id) => getSound(id))
      .filter((sound): sound is NonNullable<typeof sound> => Boolean(sound))
      .filter((sound) => premium || !sound.premium)
      .slice(0, premium ? 6 : 1)
      .map((sound) => ({ id: sound.id, volume: prefs.soundVolumes[sound.id] ?? 0.5 }));
    if (active.length === 0) {
      engine.stop();
      return;
    }
    void engine.resume().then(() => {
      engine.sync(active, prefs.masterVolume);
    }).catch(() => undefined);
  }, [prefs.activeSounds, prefs.soundVolumes, prefs.masterVolume, premium, ready]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === " ") {
        event.preventDefault();
        toggleTimer();
      } else if (event.key === "f") {
        void toggleFullscreen();
      } else if (event.key === "Escape") {
        setFocusMode(false);
        setDeskHidden(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const remaining = readRemaining(timer, now);
  const progress = 1 - remaining / Math.max(1, phaseDurationMs(timer));
  const todayMinutes = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Math.round(
      guestSessions
        .filter((session) => session.phase === "focus" && new Date(session.endedAt).getTime() >= start.getTime())
        .reduce((sum, session) => sum + session.elapsedSeconds, 0) / 60,
    );
  }, [guestSessions]);

  function toggleTimer() {
    setTimer((current) => {
      const stamp = Date.now();
      if (current.running) return pauseTimer(current, stamp);
      void getSoundEngine().resume();
      return startTimer(current, stamp);
    });
  }

  function onReset() {
    const current = timerRef.current;
    const elapsed = phaseDurationMs(current) - readRemaining(current, Date.now());
    if (current.phase === "focus" && elapsed > 15_000) {
      void finishPhase(
        {
          phase: "focus",
          elapsedMs: elapsed,
          startedAt: Date.now() - elapsed,
          endedAt: Date.now(),
          completed: false,
        },
        prefsRef.current.lastRoom,
      );
    }
    setTimer((snapshot) => resetTimer(snapshot));
  }

  async function finishPhase(
    finished: { phase: TimerSnapshot["phase"]; elapsedMs: number; startedAt: number; endedAt: number; completed: boolean },
    roomId: string,
  ) {
    const session: StudySession = {
      id: crypto.randomUUID(),
      roomId,
      phase: finished.phase,
      plannedSeconds: Math.round(phaseDurationMs({ ...timerRef.current, phase: finished.phase }) / 1000),
      elapsedSeconds: Math.round(finished.elapsedMs / 1000),
      startedAt: new Date(finished.startedAt).toISOString(),
      endedAt: new Date(finished.endedAt).toISOString(),
      completed: finished.completed,
    };
    if (!me?.user) {
      setGuestSessions((sessions) => [...sessions, session].slice(-400));
      return;
    }
    await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(session),
    });
  }

  function chooseRoom(next: Room) {
    if (next.premium && !premium) {
      setUpgrade(next.name);
      return;
    }
    setPrefs((current) => ({ ...current, lastRoom: next.id }));
  }

  function toggleSound(id: SoundId) {
    const sound = getSound(id);
    if (!sound) return;
    if (sound.premium && !premium) {
      setUpgrade("the sound mixer");
      return;
    }
    setPrefs((current) => {
      const on = current.activeSounds.includes(id);
      if (!premium) return { ...current, activeSounds: on ? [] : [id] };
      const activeSounds = on ? current.activeSounds.filter((item) => item !== id) : [...current.activeSounds, id].slice(-6);
      return { ...current, activeSounds };
    });
    void getSoundEngine().resume();
  }

  async function addTask() {
    const title = draft.trim();
    if (!title) return;
    if (!user) {
      setTasks((current) => [
        { id: crypto.randomUUID(), title, completed: false, completedAt: null, priority: null, dueOn: null, listName: null, position: current.length + 1, createdAt: new Date().toISOString() },
        ...current,
      ]);
      setDraft("");
      return;
    }
    const response = await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    const payload = (await response.json()) as { task?: Task; message?: string };
    if (!response.ok || !payload.task) {
      toast(payload.message ?? "The task could not be added.");
      return;
    }
    setTasks((current) => [...current, payload.task!]);
    setDraft("");
  }

  async function toggleTask(task: Task) {
    if (!user) {
      setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, completed: !item.completed, completedAt: item.completed ? null : new Date().toISOString() } : item)));
      return;
    }
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ completed: !task.completed }),
    });
    const payload = (await response.json()) as { task?: Task };
    if (payload.task) setTasks((current) => current.map((item) => (item.id === task.id ? payload.task! : item)));
  }

  async function subscribe() {
    if (!user) {
      window.location.href = `/signup?next=${encodeURIComponent("/pricing?plan=" + intervalChoice)}`;
      return;
    }
    const response = await fetch("/api/stripe/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ interval: intervalChoice }),
    });
    const payload = (await response.json()) as { url?: string; message?: string };
    if (!response.ok || !payload.url) {
      toast(payload.message ?? "Checkout could not be opened.");
      return;
    }
    window.location.href = payload.url;
  }

  const upgradeRoom = ROOMS.find((item) => item.name === upgrade);
  const showDesk = !focusMode && !deskHidden;

  if (!ready) {
    return <div className="grid h-dvh place-items-center bg-[#120c09] text-[#f6efe4]">Lighting the lamp…</div>;
  }
  if (error) {
    return (
      <div className="grid h-dvh place-items-center bg-[#120c09] px-6 text-center text-[#f6efe4]">
        <div>
          <p className="font-heading text-3xl">The lamp did not catch.</p>
          <p className="mt-2 text-[#f6efe4]/75">{error}</p>
          <Button className="mt-6 h-11" onClick={() => void load()}>Try again</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-dvh overflow-hidden text-[#f6efe4]">
      <RoomScene roomId={room.id} priority />

      {showDesk && (
        <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 py-3 md:px-5">
          <Link href="/" className="font-heading text-xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">Hearth</Link>
          <span className="truncate text-sm text-[#f6efe4]/80 drop-shadow">{room.name}</span>
          <div className="ml-auto flex items-center gap-1">
            <button className="desk-chip" onClick={() => setFocusMode(true)}>Focus</button>
            <button className="desk-chip px-2" onClick={() => void toggleFullscreen()} aria-label="Full screen"><Expand className="size-4" /></button>
            <ThemeButton />
            <Link className="desk-chip" href={user ? "/account" : "/login"}>{user ? "Account" : "Login"}</Link>
          </div>
        </header>
      )}

      {focusMode && !deskHidden && (
        <button className="absolute inset-0 z-10 grid place-items-center" onClick={toggleTimer} aria-label={timer.running ? "Pause timer" : "Start timer"}>
          <TimerFace remaining={remaining} progress={progress} phase={phaseLabel(timer.phase)} large />
        </button>
      )}

      {showDesk && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-stretch gap-2 p-3 md:items-end md:p-5">
          {panel && (
            <section className="plaque max-h-[min(48dvh,480px)] w-full overflow-auto rounded-3xl p-3 md:w-[380px]" aria-label="Study tools">
              {panel === "timer" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">The clock</p>
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span>Move to the next phase on its own</span>
                    <Switch checked={prefs.timerAutoSwitch} onCheckedChange={(checked) => setPrefs((current) => ({ ...current, timerAutoSwitch: checked }))} />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span>Tell me when a phase ends</span>
                    <Switch
                      checked={prefs.notificationsEnabled}
                      onCheckedChange={(checked) => {
                        if (checked && "Notification" in window) void Notification.requestPermission();
                        setPrefs((current) => ({ ...current, notificationsEnabled: checked }));
                      }}
                    />
                  </label>
                  <TimerExtras premium={premium} prefs={prefs} setPrefs={setPrefs} onLocked={() => setUpgrade("custom timers")} />
                  <p className="text-xs text-[#f6efe4]/70">Space starts and pauses. The clock keeps the end time, so a hidden tab does not stretch the minute.</p>
                </div>
              )}
              {panel === "sounds" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">Weather</p>
                  <label className="block text-sm">
                    Master
                    <Slider className="mt-2" min={0} max={100} value={[Math.round(prefs.masterVolume * 100)]} onValueChange={(value) => setPrefs((current) => ({ ...current, masterVolume: (value[0] ?? 0) / 100 }))} aria-label="Master volume" />
                  </label>
                  {SOUNDS.map((sound) => {
                    const locked = sound.premium && !premium;
                    const on = prefs.activeSounds.includes(sound.id);
                    return (
                      <div key={sound.id} className="rounded-2xl border border-[#e7c27a]/20 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium">{sound.name} {locked && <Lock className="inline size-3" aria-label="Premium" />}</p>
                            <p className="text-xs text-[#f6efe4]/65">{sound.description}</p>
                          </div>
                          <button className="desk-chip" onClick={() => toggleSound(sound.id)}>{on ? "On" : "Play"}</button>
                        </div>
                        {!locked && (
                          <Slider
                            className="mt-3"
                            min={0}
                            max={100}
                            value={[Math.round((prefs.soundVolumes[sound.id] ?? 0.4) * 100)]}
                            onValueChange={(value) => setPrefs((current) => ({ ...current, soundVolumes: { ...current.soundVolumes, [sound.id]: (value[0] ?? 0) / 100 } }))}
                            aria-label={`${sound.name} volume`}
                          />
                        )}
                      </div>
                    );
                  })}
                  {!premium && <button className="desk-chip w-full" onClick={() => setUpgrade("the sound mixer")}>Mix more than one sound</button>}
                  <p className="flex items-center gap-1 text-xs text-[#f6efe4]/65"><Volume2 className="size-3" /> Made in the browser. Nothing plays until you press play.</p>
                </div>
              )}
              {panel === "tasks" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">On the desk</p>
                  <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void addTask(); }}>
                    <Input id="new-task" name="title" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="One small thing" aria-label="New task" className="h-10 border-[#6b5344] bg-[#2a1d14] text-[#f6efe4]" />
                    <Button className="h-10" type="submit">Add</Button>
                  </form>
                  {tasks.length === 0 && <p className="text-sm text-[#f6efe4]/70">Nothing on the desk yet. Add one small thing to begin.</p>}
                  <ul className="space-y-2">
                    {tasks.map((task) => (
                      <li key={task.id} className="flex items-start gap-2 rounded-2xl border border-[#e7c27a]/20 px-3 py-2">
                        <button className="mt-0.5 grid size-5 place-items-center rounded-full border border-[#e7c27a]/50" onClick={() => void toggleTask(task)} aria-label={task.completed ? "Mark incomplete" : "Mark complete"}>
                          {task.completed && <Check className="size-3" />}
                        </button>
                        <span className={task.completed ? "text-sm text-[#f6efe4]/50 line-through" : "text-sm"}>{task.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {panel === "rooms" && (
                <div>
                  <p className="font-heading text-2xl">Rooms</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {ROOMS.map((item) => {
                      const locked = item.premium && !premium;
                      const favourite = prefs.favouriteRooms.includes(item.id);
                      return (
                        <button key={item.id} onClick={() => chooseRoom(item)} className={`overflow-hidden rounded-2xl border text-left ${item.id === room.id ? "border-[#e7c27a]" : "border-[#e7c27a]/20"}`}>
                          <Image src={item.image} alt="" width={320} height={128} className="h-16 w-full object-cover" />
                          <span className="flex items-center justify-between gap-1 px-2 py-2 text-sm">
                            {item.name}
                            {locked && <Lock className="size-3.5" aria-label="Premium" />}
                          </span>
                          {premium && (
                            <span
                              className="flex items-center gap-1 px-2 pb-2 text-xs text-[#f6efe4]/70"
                              onClick={(event) => {
                                event.stopPropagation();
                                setPrefs((current) => ({
                                  ...current,
                                  favouriteRooms: favourite ? current.favouriteRooms.filter((id) => id !== item.id) : [...current.favouriteRooms, item.id].slice(0, 8),
                                }));
                              }}
                            >
                              <Star className={`size-3 ${favourite ? "fill-current" : ""}`} /> {favourite ? "Favourite" : "Save"}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="flex items-end justify-between gap-2">
            <div className="plaque rounded-3xl px-4 py-3">
              <p className="text-[10px] tracking-[0.18em] uppercase text-[#f6efe4]/70">{phaseLabel(timer.phase)}</p>
              <p className="font-heading text-4xl leading-none md:text-5xl">{formatClock(remaining)}</p>
              <div className="mt-3 flex gap-2">
                <Button className="h-9" onClick={toggleTimer}>{timer.running ? <Pause /> : <Play />}{timer.running ? "Pause" : "Start"}</Button>
                <button className="desk-chip" onClick={onReset}><RotateCcw className="size-4" />Reset</button>
              </div>
              {!user && <p className="mt-2 text-xs text-[#f6efe4]/70">Today · {todayMinutes} min on this browser</p>}
            </div>
            <div className="plaque flex flex-col gap-1 rounded-full p-1">
              <DockButton label="Timer settings" pressed={panel === "timer"} onClick={() => setPanel((current) => current === "timer" ? null : "timer")}><Timer className="size-4" /></DockButton>
              <DockButton label="Sounds" pressed={panel === "sounds"} onClick={() => setPanel((current) => current === "sounds" ? null : "sounds")}><CloudRain className="size-4" /></DockButton>
              <DockButton label="Tasks" pressed={panel === "tasks"} onClick={() => setPanel((current) => current === "tasks" ? null : "tasks")}><ListTodo className="size-4" /></DockButton>
              <DockButton label="Rooms" pressed={panel === "rooms"} onClick={() => setPanel((current) => current === "rooms" ? null : "rooms")}><Eye className="size-4" /></DockButton>
              <DockButton label="Hide controls" pressed={false} onClick={() => { setDeskHidden(true); setPanel(null); }}><span className="text-[10px] font-medium">Hide</span></DockButton>
            </div>
          </div>
        </div>
      )}

      {!showDesk && (
        <button className="plaque absolute right-4 bottom-4 z-30 rounded-full px-4 py-2 text-sm" onClick={() => { setDeskHidden(false); setFocusMode(false); }}>
          Show the desk
        </button>
      )}

      <Dialog open={upgrade != null} onOpenChange={(open) => !open && setUpgrade(null)}>
        <DialogContent showCloseButton={false} className="overflow-hidden border-[#e7c27a]/30 bg-[#1c140f] p-0 text-[#f6efe4] sm:max-w-md">
          <DialogClose className="absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-full bg-[#1c140f]/85 text-[#f6efe4] ring-1 ring-[#e7c27a]/40" aria-label="Close">
            <X className="size-4" />
          </DialogClose>
          {upgradeRoom && <Image src={upgradeRoom.image} alt="" width={768} height={320} className="h-40 w-full object-cover" />}
          <div className="grid gap-4 p-4">
            <DialogHeader>
              <DialogTitle className="font-heading text-2xl text-[#f6efe4]">Unlock {upgrade}</DialogTitle>
              <DialogDescription className="text-[#f6efe4]/75">
                Premium opens the rest of the rooms, a real mixer, custom timers, and a longer memory of your studying. The free rooms stay open either way.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["year", "month"] as const).map((key) => (
                <button key={key} onClick={() => setIntervalChoice(key)} className={`rounded-2xl border p-3 text-left ${intervalChoice === key ? "border-[#e7c27a]" : "border-[#e7c27a]/25"}`}>
                  <Badge variant="secondary">{key === "year" ? "Yearly" : "Monthly"}</Badge>
                  <p className="mt-2 font-heading text-2xl">{PLANS[key].amount} <span className="font-sans text-sm text-[#f6efe4]/70">{PLANS[key].cadence}</span></p>
                  <p className="mt-1 text-xs text-[#f6efe4]/65">{PLANS[key].detail}</p>
                </button>
              ))}
            </div>
            <Button className="h-11" onClick={() => void subscribe()}>{user ? "Continue to Stripe" : "Create an account to subscribe"}</Button>
            {!me?.billingConfigured && <p className="text-xs text-[#f6efe4]/65">Stripe is not connected in this environment, so checkout will explain that instead of opening a payment page.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function withResolvedRooms(preferences: Preferences) {
  return {
    ...preferences,
    lastRoom: resolveRoomId(preferences.lastRoom),
    favouriteRooms: preferences.favouriteRooms.map((id) => resolveRoomId(id)).slice(0, 8),
  };
}

function DockButton({ label, pressed, onClick, children }: { label: string; pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`grid h-10 min-w-10 place-items-center rounded-full px-2 ${pressed ? "bg-[#e7c27a] text-[#2a160c]" : "text-[#f6efe4] hover:bg-white/10"}`} aria-label={label} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

function TimerFace({ remaining, progress, phase, large = false }: { remaining: number; progress: number; phase: string; large?: boolean }) {
  const size = large ? 280 : 180;
  const radius = 46;
  const circ = 2 * Math.PI * radius;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="6" />
        <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${circ * Math.min(1, Math.max(0, progress))} ${circ}`} strokeLinecap="round" />
      </svg>
      <div className="text-center">
        <p className="text-xs tracking-[0.16em] uppercase opacity-70">{phase}</p>
        <p className={`font-heading ${large ? "text-7xl" : "text-5xl"}`}>{formatClock(remaining)}</p>
      </div>
    </div>
  );
}

function TimerExtras({
  premium,
  prefs,
  setPrefs,
  onLocked,
}: {
  premium: boolean;
  prefs: Preferences;
  setPrefs: (value: Preferences | ((current: Preferences) => Preferences)) => void;
  onLocked: () => void;
}) {
  if (!premium) {
    return <Button variant="outline" className="w-full" onClick={onLocked}>Custom durations and presets</Button>;
  }
  return (
    <div className="grid grid-cols-3 gap-2 text-sm">
      <NumberField label="Focus" value={prefs.customFocusMinutes ?? 25} onChange={(value) => setPrefs((current) => ({ ...current, customFocusMinutes: value }))} />
      <NumberField label="Short" value={prefs.customShortBreakMinutes ?? 5} onChange={(value) => setPrefs((current) => ({ ...current, customShortBreakMinutes: value }))} />
      <NumberField label="Long" value={prefs.customLongBreakMinutes ?? 15} onChange={(value) => setPrefs((current) => ({ ...current, customLongBreakMinutes: value }))} />
      <div className="col-span-3">
        <Button
          variant="outline"
          className="w-full"
          onClick={() => setPrefs((current) => ({
            ...current,
            timerPresets: [
              ...current.timerPresets,
              {
                id: crypto.randomUUID(),
                name: `Preset ${current.timerPresets.length + 1}`,
                focusMinutes: current.customFocusMinutes ?? 25,
                shortBreakMinutes: current.customShortBreakMinutes ?? 5,
                longBreakMinutes: current.customLongBreakMinutes ?? 15,
                longBreakInterval: current.longBreakInterval,
              },
            ].slice(0, 12),
          }))}
        >
          Save these durations as a preset
        </Button>
        <div className="mt-2 flex flex-wrap gap-2">
          {prefs.timerPresets.map((preset) => (
            <Button key={preset.id} size="sm" variant="secondary" onClick={() => setPrefs((current) => ({ ...current, customFocusMinutes: preset.focusMinutes, customShortBreakMinutes: preset.shortBreakMinutes, customLongBreakMinutes: preset.longBreakMinutes, longBreakInterval: preset.longBreakInterval }))}>
              {preset.name}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = `timer-${label.toLowerCase()}`;
  return (
    <label htmlFor={id}>
      {label}
      <Input id={id} name={id} className="mt-1 h-10 border-[#6b5344] bg-[#2a1d14] text-[#f6efe4]" type="number" min={1} max={180} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <button className="desk-chip px-2" aria-label="Toggle colour theme" onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen().catch(() => undefined);
  else await document.exitFullscreen();
}

async function notify(phase: TimerSnapshot["phase"], enabled: boolean) {
  if (!enabled || !("Notification" in window) || Notification.permission !== "granted") return;
  new Notification("Hearth", { body: `${phaseLabel(phase)} is finished.` });
}

function reconcile(snapshot: TimerSnapshot, now: number) {
  if (!snapshot.running || snapshot.endsAt == null || snapshot.endsAt > now) {
    return { state: snapshot.running ? { ...snapshot, remainingMs: readRemaining(snapshot, now) } : snapshot, finished: null, roomId: "rainy-bedroom" };
  }
  const result = completePhase(snapshot, now, { autoStart: false });
  return { state: result.next, finished: result.finished, roomId: "rainy-bedroom" };
}

function persistFinished(
  user: Viewer | null,
  finished: { phase: TimerSnapshot["phase"]; elapsedMs: number; startedAt: number; endedAt: number; completed: boolean },
  roomId: string,
  plannedMs: number,
  setSessions: (update: (sessions: StudySession[]) => StudySession[]) => void,
) {
  const session: StudySession = {
    id: crypto.randomUUID(),
    roomId,
    phase: finished.phase,
    plannedSeconds: Math.max(1, Math.round(plannedMs / 1000)),
    elapsedSeconds: Math.max(0, Math.round(finished.elapsedMs / 1000)),
    startedAt: new Date(finished.startedAt).toISOString(),
    endedAt: new Date(finished.endedAt).toISOString(),
    completed: finished.completed,
  };
  if (!user) {
    setSessions((sessions) => [...sessions, session].slice(-400));
    return;
  }
  void fetch("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(session),
  });
}

async function recordSession(user: Viewer | null, finished: { phase: TimerSnapshot["phase"]; elapsedMs: number; startedAt: number; endedAt: number; completed: boolean }, roomId: string) {
  if (!user) return;
  await fetch("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: crypto.randomUUID(),
      roomId,
      phase: finished.phase,
      plannedSeconds: Math.max(1, Math.round(finished.elapsedMs / 1000)),
      elapsedSeconds: Math.round(finished.elapsedMs / 1000),
      startedAt: new Date(finished.startedAt).toISOString(),
      endedAt: new Date(finished.endedAt).toISOString(),
      completed: finished.completed,
    }),
  });
}
