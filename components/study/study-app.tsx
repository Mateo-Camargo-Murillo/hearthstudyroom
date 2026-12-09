"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Expand,
  Focus,
  LayoutGrid,
  BookOpen,
  ListTodo,
  Lock,
  Moon,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Star,
  Sun,
  Timer,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ambienceBed, layersFor } from "@/lib/ambience";
import { getSoundEngine } from "@/lib/audio/engine";
import { isMusicId, MUSIC_PIECES, type MusicId } from "@/lib/music";
import { loadGuest, loadTimerSnapshot, saveGuest, saveTimerSnapshot, type GuestState } from "@/lib/guest-store";
import { sanitizePreferences, timerConfigFor } from "@/lib/preferences";
import { PLANS } from "@/lib/pricing";
import { getRoom, resolveRoomId, ROOMS, type Room } from "@/lib/rooms";
import { getSound, SOUNDS, type SoundId } from "@/lib/sounds";
import {
  applyConfig,
  completePhase,
  defaultTimer,
  formatClock,
  modeLabel,
  normalizeTimer,
  pauseTimer,
  phaseDurationMs,
  phaseLabel,
  readClock,
  readElapsed,
  readRemaining,
  resetTimer,
  setCustomMinutes,
  skipPhase,
  setTimerMode,
  startTimer,
  type TimerSnapshot,
} from "@/lib/timer";
import { DEFAULT_PREFERENCES, type Entitlement, type Preferences, type StudySession, type Task, type Viewer } from "@/lib/types";
import { RoomScene } from "@/components/study/room-scene";
import { StudyNotebook } from "@/components/study/study-notebook";
import { emptyNotebook, focusMinutesByDay, formatTaskDue, groupDeskTasks, notesKey, parseNotebook, resolveNotebook, saveNotebook, torontoToday, type NotebookData } from "@/lib/notebook";
import { localDateKey } from "@/lib/stats";
import type { RoomPlateMap } from "@/lib/bedroom-plates";
import { atmosphereFor, type SkyWeather, type TimeOfDay } from "@/lib/atmosphere";

type Me = {
  authMode: "supabase" | "database";
  billingConfigured: boolean;
  user: Viewer | null;
  entitlement: Entitlement;
};

type MotionChoice = "on" | "off" | "reduced";

function chooseWeather(next: SkyWeather) {
  window.localStorage.setItem("hearth.weather", next);
}

function chooseTime(next: TimeOfDay) {
  window.localStorage.setItem("hearth.time", next);
}

function chooseMotion(next: MotionChoice) {
  window.localStorage.setItem("hearth.motion", next);
}

export function StudyApp({ roomPlates }: { roomPlates?: RoomPlateMap }) {
  const [me, setMe] = useState<Me | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [guestSessions, setGuestSessions] = useState<StudySession[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [deskHidden, setDeskHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [timerExpanded, setTimerExpanded] = useState(false);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [timerHidden, setTimerHidden] = useState(false);
  const [motion, setMotion] = useState<MotionChoice>("on");
  const [weather, setWeather] = useState<SkyWeather>("light");
  const [parisClouds, setParisClouds] = useState<SkyWeather>("clear");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay | null>(null);
  const [audioState, setAudioState] = useState("none");
  const [ambienceEnabled, setAmbienceEnabled] = useState(true);
  const [musicId, setMusicId] = useState<MusicId>("rainy-lofi");
  const [musicOn, setMusicOn] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.6);
  const [panel, setPanel] = useState<"timer" | "sounds" | "tasks" | "rooms" | "music" | "settings" | null>(null);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [notebook, setNotebook] = useState<NotebookData | null>(null);
  const [accountMinutes, setAccountMinutes] = useState<Record<string, number>>({});
  const [statsAsOf, setStatsAsOf] = useState(0);
  const [visitSessions, setVisitSessions] = useState<StudySession[]>([]);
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
      const access = Boolean(next.entitlement.premium);
      const gated = next.user ? preferences : sanitizePreferences(preferences, access).preferences;
      setPrefs(withResolvedRooms(gated));
      setTasks(nextTasks);
      setNotebook(resolveNotebook(next.user?.id ?? null));
      setGuestSessions(sessions);
      const config = timerConfigFor(gated, access);
      const stored = loadTimerSnapshot<Partial<TimerSnapshot>>();
      const base = normalizeTimer(stored, config);
      const reconciled = reconcile(base, Date.now());
      setTimer(reconciled.state);
      if (reconciled.finished) await recordSession(next.user, reconciled.finished, gated.lastRoom);
      setReady(true);
    } catch {
      setError("The room could not be opened. Check the connection and try again.");
      setNotebook((current) => current ?? resolveNotebook(null));
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const stored = window.localStorage.getItem("hearth.motion");
    if (stored === "on" || stored === "off" || stored === "reduced") setMotion(stored);
    else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMotion("reduced");
    if (window.localStorage.getItem("hearth.menu") === "closed") setMenuOpen(false);
    if (window.localStorage.getItem("hearth.timerDock") === "open") setTimerExpanded(true);
    const storedWeather = window.localStorage.getItem("hearth.weather") ?? window.localStorage.getItem("hearth.rain");
    const storedStyle = window.localStorage.getItem("hearth.rainStyle");
    if (storedWeather === "clear" || storedWeather === "off" || storedWeather === "none") setWeather("clear");
    else if (storedWeather === "heavy" || storedStyle === "heavy" || storedStyle === "thunder" || storedStyle === "hurricane") setWeather("heavy");
    else if (storedWeather === "light" || storedWeather === "on" || storedWeather === "steady") setWeather("light");
    const storedClouds = window.localStorage.getItem("hearth.paris.clouds");
    if (storedClouds === "clear" || storedClouds === "light" || storedClouds === "heavy") setParisClouds(storedClouds);
    const storedTime = window.localStorage.getItem("hearth.time");
    if (storedTime === "day" || storedTime === "sunset" || storedTime === "night") setTimeOfDay(storedTime);
    const storedMusic = window.localStorage.getItem("hearth.music");
    if (isMusicId(storedMusic)) setMusicId(storedMusic);
    const storedMusicVolume = window.localStorage.getItem("hearth.musicVolume");
    // Number(null) is 0, so a missing key must not mute the player.
    if (storedMusicVolume != null && storedMusicVolume !== "") {
      const volume = Number(storedMusicVolume);
      if (Number.isFinite(volume)) setMusicVolume(Math.min(1, Math.max(0, volume)));
    }
    if (window.localStorage.getItem("hearth.ambience") === "off") setAmbienceEnabled(false);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("motion-off", motion !== "on");
  }, [motion]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const bump = () => {
      setNow(Date.now());
      // Browsers suspend AudioContext while the tab is hidden; resume and
      // restart looping buffers when the user comes back.
      if (document.visibilityState !== "visible") return;
      void getSoundEngine().resume().then(() => {
        if (ambienceEnabledRef.current && getSoundEngine().contextState() === "running") startAmbience();
      });
    };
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
    if (current.mode === "stopwatch" || !current.running || current.endsAt == null || current.endsAt > Date.now()) return;
    if (handledEnd.current === current.endsAt) return;
    handledEnd.current = current.endsAt;
    const result = completePhase(current, Date.now(), { autoStart: current.autoSwitch && document.visibilityState === "visible" });
    if (document.visibilityState !== "visible") {
      result.next.running = false;
      result.next.endsAt = null;
    }
    setTimer(result.next);
    void persistFinished(meRef.current?.user ?? null, result.finished, prefsRef.current.lastRoom, phaseDurationMs({ ...current, phase: result.finished.phase }), setGuestSessions, (session) => {
      if (!meRef.current?.user) return;
      setVisitSessions((currentSessions) => [...currentSessions, session].slice(-40));
    });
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
    if (!ready || !notebook) return;
    saveNotebook(user?.id ?? null, notebook);
  }, [notebook, ready, user]);

  useEffect(() => {
    if (!ready) return;
    const key = notesKey(user?.id ?? null);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key || !event.newValue) return;
      try {
        setNotebook(parseNotebook(JSON.parse(event.newValue) as unknown));
      } catch {
        return;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [ready, user]);

  useEffect(() => {
    if (!ready || user) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "hearth.guest.v1" || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as Partial<GuestState>;
        if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
      } catch {
        return;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [ready, user]);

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

  const ambienceEnabledRef = useRef(ambienceEnabled);
  ambienceEnabledRef.current = ambienceEnabled;
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const musicOnRef = useRef(musicOn);
  musicOnRef.current = musicOn;

  function startAmbience(sky = weatherRef.current) {
    const engine = getSoundEngine();
    const roomId = getRoom(prefsRef.current.lastRoom)?.id ?? "rainy-bedroom";
    const active = layersFor(roomId, sky, prefsRef.current, true, ambienceEnabledRef.current);
    if (active.length === 0) {
      engine.stop();
      setAudioState("none");
      return;
    }
    void engine.resume().then(() => {
      const ducked = musicOnRef.current ? prefsRef.current.masterVolume * 0.45 : prefsRef.current.masterVolume;
      engine.sync(active, ducked);
      setAudioState(engine.contextState());
    }).catch(() => setAudioState(engine.contextState() === "running" ? "running" : "suspended"));
  }

  useEffect(() => {
    if (!ready) return;
    // Do not create the audio context here. Browsers keep a context created
    // before a click suspended, and then the room stays silent.
    const unlock = () => startAmbience();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    if (getSoundEngine().contextState() === "running") startAmbience();
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [prefs.activeSounds, prefs.soundVolumes, prefs.masterVolume, premium, ready, weather, room.id, ambienceEnabled]);

  function onSpeaker() {
    const engine = getSoundEngine();
    if (ambienceEnabledRef.current && engine.contextState() === "running") {
      ambienceEnabledRef.current = false;
      setAmbienceEnabled(false);
      window.localStorage.setItem("hearth.ambience", "off");
      engine.stop();
      setAudioState("none");
      return;
    }
    ambienceEnabledRef.current = true;
    setAmbienceEnabled(true);
    window.localStorage.setItem("hearth.ambience", "on");
    if (prefsRef.current.masterVolume < 0.2) {
      const next = { ...prefsRef.current, masterVolume: 0.85 };
      prefsRef.current = next;
      setPrefs(next);
    }
    startAmbience();
  }

  useEffect(() => {
    if (!ready) return;
    const engine = getSoundEngine();
    if (!musicOn) {
      engine.stopMusic();
      if (engine.contextState() === "running") startAmbience();
      return;
    }
    if (engine.contextState() === "running") {
      engine.playMusic(musicId, musicVolume);
      startAmbience();
    }
  }, [ready, musicOn, musicId, musicVolume]);

  useEffect(() => () => {
    const engine = getSoundEngine();
    engine.stop();
    engine.stopMusic();
  }, []);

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

  const remaining = readClock(timer, now);
  const progress = timer.mode === "stopwatch"
    ? (readElapsed(timer, now) % (25 * 60 * 1000)) / (25 * 60 * 1000)
    : 1 - readRemaining(timer, now) / Math.max(1, phaseDurationMs(timer));
  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    const started = Date.now();
    void (async () => {
      try {
        const response = await fetch("/api/stats?timeZone=America%2FToronto");
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as {
          stats?: {
            todayMinutes?: number;
            weekDays?: { date: string; minutes: number }[];
            heatmap?: { date: string; minutes: number }[];
          };
        };
        const map: Record<string, number> = {};
        for (const day of data.stats?.heatmap ?? []) map[day.date] = day.minutes;
        for (const day of data.stats?.weekDays ?? []) map[day.date] = day.minutes;
        if (typeof data.stats?.todayMinutes === "number") map[torontoToday()] = data.stats.todayMinutes;
        if (!cancelled) {
          setAccountMinutes(map);
          setStatsAsOf(started);
        }
      } catch {
        // Reflections still count sessions recorded on this visit.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  const studyMinutes = useMemo(() => {
    const today = torontoToday();
    const liveMs = timer.mode === "stopwatch" || timer.phase === "focus" ? Math.max(0, readElapsed(timer, now)) : 0;
    const map = user ? { ...accountMinutes } : focusMinutesByDay(guestSessions);
    if (user) {
      for (const session of visitSessions) {
        if (session.phase !== "focus" || session.elapsedSeconds <= 0) continue;
        if (new Date(session.endedAt).getTime() < statsAsOf) continue;
        const day = localDateKey(session.endedAt, "America/Toronto");
        map[day] = (map[day] ?? 0) + Math.round(session.elapsedSeconds / 60);
      }
    }
    if (liveMs >= 30_000) map[today] = (map[today] ?? 0) + Math.round(liveMs / 60_000);
    return map;
  }, [user, accountMinutes, guestSessions, visitSessions, statsAsOf, timer, now]);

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
    const stamp = Date.now();
    const elapsed = current.mode === "stopwatch" ? readElapsed(current, stamp) : phaseDurationMs(current) - readRemaining(current, stamp);
    if ((current.mode === "stopwatch" || current.phase === "focus") && elapsed > 15_000) {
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

  function requestSkip() {
    const current = timerRef.current;
    if (current.mode !== "pomodoro") return;
    if (current.phase === "focus" && current.running) {
      setSkipConfirm(true);
      return;
    }
    commitSkip();
  }

  function commitSkip() {
    const current = timerRef.current;
    const stamp = Date.now();
    if (current.phase === "focus") {
      const elapsed = phaseDurationMs(current) - readRemaining(current, stamp);
      if (elapsed > 15_000) {
        void finishPhase(
          {
            phase: "focus",
            elapsedMs: elapsed,
            startedAt: stamp - elapsed,
            endedAt: stamp,
            completed: false,
          },
          prefsRef.current.lastRoom,
        );
      }
    }
    setSkipConfirm(false);
    setTimer((snapshot) => skipPhase(snapshot));
  }

  async function finishPhase(
    finished: { phase: TimerSnapshot["phase"]; elapsedMs: number; startedAt: number; endedAt: number; completed: boolean },
    roomId: string,
  ) {
    const session: StudySession = {
      id: crypto.randomUUID(),
      roomId,
      phase: finished.phase,
      plannedSeconds: Math.max(1, Math.round(Math.max(finished.elapsedMs, phaseDurationMs({ ...timerRef.current, phase: finished.phase })) / 1000)),
      elapsedSeconds: Math.round(finished.elapsedMs / 1000),
      startedAt: new Date(finished.startedAt).toISOString(),
      endedAt: new Date(finished.endedAt).toISOString(),
      completed: finished.completed,
    };
    if (!me?.user) {
      setGuestSessions((sessions) => [...sessions, session].slice(-400));
      return;
    }
    setVisitSessions((current) => [...current, session].slice(-40));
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

  function setStoredWeather(next: SkyWeather) {
    setWeather(next);
    chooseWeather(next);
    weatherRef.current = next;
    startAmbience(next);
  }

  function setStoredClouds(next: SkyWeather) {
    setParisClouds(next);
    window.localStorage.setItem("hearth.paris.clouds", next);
  }

  function setStoredTime(next: TimeOfDay) {
    setTimeOfDay(next);
    chooseTime(next);
  }

  async function chooseMusic(id: MusicId) {
    const engine = getSoundEngine();
    try {
      await engine.resume();
    } catch {
      setAudioState("blocked");
      toast("The browser blocked the music. Press play again.");
      return;
    }
    const level = musicVolume > 0.05 ? musicVolume : 0.75;
    if (level !== musicVolume) setMusicVolume(level);
    setMusicId(id);
    setMusicOn(true);
    engine.playMusic(id, level);
    setAudioState(engine.contextState());
    window.localStorage.setItem("hearth.music", id);
  }

  function pauseMusic() {
    getSoundEngine().stopMusic();
    setMusicOn(false);
  }

  function setMusicLevel(volume: number) {
    const next = Math.min(1, Math.max(0, volume));
    setMusicVolume(next);
    window.localStorage.setItem("hearth.musicVolume", String(next));
  }

  async function toggleSound(id: SoundId) {
    const sound = getSound(id);
    if (!sound) return;
    if (sound.premium && !premium) {
      setUpgrade("the sound mixer");
      return;
    }
    const engine = getSoundEngine();
    const automatic = prefsRef.current.activeSounds.length === 0 && ambienceEnabledRef.current && ambienceBed(room.id, weatherRef.current)?.id === id;
    if (automatic) {
      ambienceEnabledRef.current = false;
      setAmbienceEnabled(false);
      window.localStorage.setItem("hearth.ambience", "off");
      engine.stop();
      setAudioState("none");
      return;
    }
    try {
      await engine.resume();
    } catch {
      setAudioState("blocked");
      toast("The browser blocked the sound. Press play again.");
      return;
    }
    const current = prefsRef.current;
    const on = current.activeSounds.includes(id);
    const activeSounds = !premium
      ? on ? [] : [id]
      : on ? current.activeSounds.filter((item) => item !== id) : [...current.activeSounds, id].slice(-6);
    const active = activeSounds
      .map((soundId) => getSound(soundId))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => ({ id: item.id, volume: current.soundVolumes[item.id] ?? 0.4 }));
    engine.sync(active, current.masterVolume);
    setAudioState(active.length > 0 ? engine.contextState() : "none");
    setPrefs({ ...current, activeSounds });
  }

  async function addTask(titleInput?: string) {
    const title = (titleInput ?? draft).trim().replace(/\s+/g, " ");
    if (!title || title.length > 140) return false;
    if (!user) {
      if (tasks.length >= 200) {
        toast("The desk is full. Finish or remove a task before adding another.");
        return false;
      }
      setTasks((current) => {
        const position = current.reduce((max, item) => Math.max(max, item.position), 0) + 1;
        return [
          { id: crypto.randomUUID(), title, completed: false, completedAt: null, priority: null, dueOn: null, listName: null, position, createdAt: new Date().toISOString() },
          ...current,
        ];
      });
      if (titleInput == null) setDraft("");
      return true;
    }
    const response = await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    const payload = (await response.json()) as { task?: Task; message?: string };
    if (!response.ok || !payload.task) {
      toast(payload.message ?? "The task could not be added.");
      return false;
    }
    setTasks((current) => [...current, payload.task!]);
    if (titleInput == null) setDraft("");
    return true;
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

  async function renameTask(task: Task, title: string) {
    const next = title.trim().replace(/\s+/g, " ");
    if (!next || next.length > 140 || next === task.title) return;
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, title: next } : item)));
    if (!user) return;
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: next }),
    });
    if (!response.ok) {
      setTasks((current) => current.map((item) => (item.id === task.id ? task : item)));
      toast("The task could not be renamed.");
    }
  }

  async function removeTask(task: Task) {
    setTasks((current) => current.filter((item) => item.id !== task.id));
    if (!user) return;
    const response = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!response.ok) {
      setTasks((current) => current.some((item) => item.id === task.id) ? current : [...current, task]);
      toast("The task could not be removed.");
    }
  }

  async function scheduleTask(task: Task, dueOn: string | null) {
    const nextDue = dueOn && /^\d{4}-\d{2}-\d{2}$/.test(dueOn) ? dueOn : null;
    if (nextDue === task.dueOn) return;
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, dueOn: nextDue } : item)));
    if (!user) return;
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dueOn: nextDue }),
    });
    if (!response.ok) {
      setTasks((current) => current.map((item) => (item.id === task.id ? task : item)));
      toast("The due date could not be saved.");
    }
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

  function setMenu(open: boolean) {
    setMenuOpen(open);
    window.localStorage.setItem("hearth.menu", open ? "open" : "closed");
    if (!open) setPanel(null);
  }

  function setTimerDock(open: boolean) {
    setTimerExpanded(open);
    window.localStorage.setItem("hearth.timerDock", open ? "open" : "closed");
  }

  function enterFocus() {
    setFocusMode(true);
    setDeskHidden(false);
    setPanel(null);
    setNotebookOpen(false);
    setTimerHidden(false);
  }

  function openTool(next: "timer" | "sounds" | "tasks" | "rooms" | "music" | "settings") {
    setNotebookOpen(false);
    setPanel((current) => (current === next ? null : next));
  }

  function openNotebook() {
    setPanel(null);
    setNotebookOpen((open) => !open);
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
      <RoomScene
        roomId={room.id}
        priority
        motion={motion}
        weather={weather}
        clouds={parisClouds}
        time={timeOfDay}
        bedroomPlates={roomPlates?.[room.id]}
      />

      {showDesk && notebookOpen && (
        <StudyNotebook
          tasks={tasks}
          notebook={notebook ?? emptyNotebook()}
          studyMinutes={studyMinutes}
          onChange={setNotebook}
          onClose={() => setNotebookOpen(false)}
        />
      )}

      {showDesk && (
        <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 py-3 md:px-5">
          <Link href="/" className="font-heading text-xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">Hearth</Link>
          <span className="truncate text-sm text-[#f6efe4]/80 drop-shadow">{room.name}</span>
          <div className="plaque ml-auto flex items-center gap-0.5 rounded-full p-1" aria-label="Room controls">
            <HeaderControl label="Settings" pressed={panel === "settings"} onClick={() => openTool("settings")}><Settings className="size-4" /></HeaderControl>
            <HeaderControl label="Focus mode" onClick={enterFocus}><Focus className="size-4" /></HeaderControl>
            <HeaderControl label="Full screen" onClick={() => void toggleFullscreen()}><Expand className="size-4" /></HeaderControl>
            <HeaderControl label={audioState === "running" ? "Mute the room" : "Turn sound on"} pressed={audioState === "running"} onClick={onSpeaker}>
              {audioState === "running" ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </HeaderControl>
            <ThemeButton />
            <HeaderControl label={user ? "Account" : "Login"} href={user ? "/account" : "/login"}><UserRound className="size-4" /></HeaderControl>
          </div>
        </header>
      )}

      {showDesk && (
        <div className="absolute left-3 top-[4.25rem] z-20 md:left-5">
          <div role="radiogroup" aria-label="Time of day" className="plaque flex gap-0.5 rounded-full p-1">
            {(["day", "sunset", "night"] as const).map((choice) => {
              const selected = (timeOfDay ?? atmosphereFor(room.id).native) === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`rounded-full px-3 py-1.5 text-xs capitalize ${selected ? "bg-[#e7c27a] text-[#1a120c]" : "text-[#f6efe4]/85"}`}
                  onClick={() => setStoredTime(choice)}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {focusMode && !deskHidden && !timerHidden && (
        <div className="absolute bottom-4 left-4 z-30">
          <TimerPlaque remaining={remaining} progress={progress} label={modeLabel(timer)} running={timer.running} onToggle={toggleTimer} onReset={onReset} onNext={timer.mode === "pomodoro" ? requestSkip : undefined} onOpen={() => undefined} compact />
        </div>
      )}

      {showDesk && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-end p-3 md:p-5">
          <div className="pointer-events-auto flex max-h-[calc(100dvh-5.25rem)] w-full max-w-full flex-col items-end gap-2 md:max-h-[calc(100dvh-5.75rem)] md:w-max">
          {panel && (
            <section className={`plaque min-h-0 max-w-full flex-auto self-end overflow-y-auto overscroll-contain rounded-3xl p-4 ${panel === "sounds" ? "w-[min(calc(100vw-1.5rem),22rem)]" : "w-[min(calc(100vw-1.5rem),28rem)] md:w-[min(calc(100vw-2.5rem),28rem)]"}`} aria-label="Study tools">
              {panel === "timer" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">The clock</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["pomodoro", "stopwatch", "custom"] as const).map((mode) => (
                      <button key={mode} className={`rounded-full px-2 py-2 text-sm ${timer.mode === mode ? "bg-[#e7c27a] text-[#2a160c]" : "desk-chip"}`} onClick={() => setTimer((current) => setTimerMode(current, mode))}>
                        {mode === "pomodoro" ? "Pomodoro" : mode === "stopwatch" ? "Stopwatch" : "Custom"}
                      </button>
                    ))}
                  </div>
                  {timer.mode === "pomodoro" && (
                    <>
                      <p className="text-sm text-[#f6efe4]/75">Focus {timer.focusMinutes} min · short break {timer.shortBreakMinutes} min · long break {timer.longBreakMinutes} min.</p>
                      <label className="flex items-center justify-between gap-3 text-sm">
                        <span>Move to the next phase on its own</span>
                        <Switch checked={prefs.timerAutoSwitch} onCheckedChange={(checked) => setPrefs((current) => ({ ...current, timerAutoSwitch: checked }))} />
                      </label>
                      <TimerExtras premium={premium} prefs={prefs} setPrefs={setPrefs} onLocked={() => setUpgrade("custom timers")} />
                    </>
                  )}
                  {timer.mode === "stopwatch" && <p className="text-sm text-[#f6efe4]/75">Counts up only while it is running. Paused time is not saved as study.</p>}
                  {timer.mode === "custom" && (
                    <label className="block text-sm" htmlFor="custom-minutes">
                      Minutes for this sitting
                      <Input id="custom-minutes" name="customMinutes" className="mt-1 h-10 border-[#6b5344] bg-[#2a1d14] text-[#f6efe4]" type="number" min={1} max={180} value={timer.customMinutes} onChange={(event) => setTimer((current) => setCustomMinutes(current, Number(event.target.value)))} />
                    </label>
                  )}
                  <p className="text-xs text-[#f6efe4]/70">Space starts and pauses. A hidden tab does not stretch the minute, and changing rooms leaves the clock alone.</p>
                </div>
              )}
              {panel === "sounds" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">Weather & Atmosphere</p>
                  <div className="space-y-1">
                    <p id="time-label" className="text-xs text-[#f6efe4]/70">Time of day</p>
                    <div role="radiogroup" aria-labelledby="time-label" className="grid grid-cols-3 gap-1 rounded-2xl border border-[#e7c27a]/25 p-1">
                      {(["day", "sunset", "night"] as const).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={(timeOfDay ?? atmosphereFor(room.id).native) === choice}
                          className={`rounded-xl px-2 py-2 text-xs capitalize ${ (timeOfDay ?? atmosphereFor(room.id).native) === choice ? "bg-[#e7c27a] text-[#1a120c]" : "text-[#f6efe4]/80"}`}
                          onClick={() => setStoredTime(choice)}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    {atmosphereFor(room.id).precip === "sea" ? (
                      <p className="text-xs text-[#f6efe4]/70" data-sea-weather="still">This room has no rain. The waves and clouds move on their own.</p>
                    ) : (
                    <>
                    <p id="weather-label" className="text-xs text-[#f6efe4]/70">Weather</p>
                    <div role="radiogroup" aria-labelledby="weather-label" className={`grid gap-1 rounded-2xl border border-[#e7c27a]/25 p-1 ${atmosphereFor(room.id).precip === "cloud" ? "grid-cols-2" : "grid-cols-3"}`}>
                      {(atmosphereFor(room.id).precip === "cloud"
                        ? ([["clear", "Clear"], ["light", "Cloudy"]] as const)
                        : (["clear", "light", "heavy"] as const).map((choice, index) => [choice, atmosphereFor(room.id).labels[index]] as const)
                      ).map(([choice, label]) => {
                        const picked = atmosphereFor(room.id).precip === "cloud" ? weather !== "clear" ? "light" : "clear" : weather;
                        return (
                          <button
                            key={choice}
                            type="button"
                            role="radio"
                            aria-checked={picked === choice}
                            className={`rounded-xl px-1.5 py-2 text-xs ${picked === choice ? "bg-[#e7c27a] text-[#1a120c]" : "text-[#f6efe4]/80"}`}
                            onClick={() => setStoredWeather(choice)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    </>
                    )}
                    {room.id === "paris-apartment" && (
                      <div className="space-y-1 pt-2">
                        <p id="cloud-label" className="text-xs text-[#f6efe4]/70">Clouds</p>
                        <div role="radiogroup" aria-labelledby="cloud-label" className="grid grid-cols-3 gap-1 rounded-2xl border border-[#e7c27a]/25 p-1">
                          {([
                            ["clear", "Clear"],
                            ["light", "Less Cloudy"],
                            ["heavy", "Very Cloudy"],
                          ] as const).map(([choice, label]) => (
                            <button
                              key={choice}
                              type="button"
                              role="radio"
                              aria-checked={parisClouds === choice}
                              className={`rounded-xl px-1.5 py-2 text-xs ${parisClouds === choice ? "bg-[#e7c27a] text-[#1a120c]" : "text-[#f6efe4]/80"}`}
                              onClick={() => setStoredClouds(choice)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-[#f6efe4]/65" data-audio-state={audioState}>
                      {audioState === "running"
                        ? `${getSound(layersFor(room.id, weather, prefs, premium, ambienceEnabled)[0]?.id ?? "")?.name ?? "The room"} is playing.`
                        : "Sound is off until you tap the speaker in the corner. The browser blocks it otherwise."}
                    </p>
                  </div>
                </div>
              )}
              {panel === "tasks" && (
                <TaskPanel tasks={tasks} draft={draft} onDraft={setDraft} onAdd={() => void addTask()} onToggle={toggleTask} onRename={renameTask} onRemove={removeTask} onSchedule={scheduleTask} />
              )}
              {panel === "music" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-heading text-2xl">Music</p>
                    <button type="button" className="desk-chip" onClick={() => { if (musicOn) pauseMusic(); else void chooseMusic(musicId); }} aria-pressed={musicOn}>
                      {musicOn ? <Pause className="size-4" /> : <Play className="size-4" />}
                      {musicOn ? "Pause" : "Play"}
                    </button>
                  </div>
                  <p className="text-sm text-[#f6efe4]/75">Original pieces for the room, played in the browser. Closing this panel leaves the music on.</p>
                  <label className="block text-sm">
                    Music volume
                    <Slider className="mt-2" min={0} max={100} value={[Math.round(musicVolume * 100)]} onValueChange={(value) => setMusicLevel((value[0] ?? 0) / 100)} aria-label="Music volume" />
                  </label>
                  <div className="space-y-2">
                    {MUSIC_PIECES.map((piece) => {
                      const selected = piece.id === musicId;
                      return (
                        <button
                          key={piece.id}
                          type="button"
                          aria-pressed={selected && musicOn}
                          className={`w-full rounded-2xl border px-3 py-2 text-left ${selected ? "border-[#e7c27a] bg-[#e7c27a]/12" : "border-[#e7c27a]/20"}`}
                          onClick={() => chooseMusic(piece.id)}
                        >
                          <span className="block text-sm font-medium">{piece.title}</span>
                          <span className="block text-xs text-[#f6efe4]/65">{piece.description}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2 border-t border-[#e7c27a]/25 pt-3">
                    <p className="font-heading text-xl">Sounds</p>
                    <p className="text-xs text-[#f6efe4]/65">The room plays its weather on its own. These sounds replace it when you press play.</p>
                    {SOUNDS.map((sound) => {
                      const locked = sound.premium && !premium;
                      const bed = ambienceBed(room.id, weather);
                      const automatic = prefs.activeSounds.length === 0 && ambienceEnabled && bed?.id === sound.id;
                      const on = prefs.activeSounds.includes(sound.id) || (automatic && !locked);
                      return (
                        <div key={sound.id} className="rounded-2xl border border-[#e7c27a]/20 px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="min-w-0 truncate text-sm">{sound.name} {locked && <Lock className="inline size-3" aria-label="Premium" />}</p>
                            <button type="button" className="desk-chip h-8 shrink-0" onClick={() => void toggleSound(sound.id)}>{on ? "On" : "Play"}</button>
                          </div>
                          {on && !locked && (
                            <Slider
                              className="mt-2"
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
                    <div className="flex items-center gap-2">
                      <label className="block min-w-0 flex-1 text-sm">
                        Sounds volume
                        <Slider className="mt-2" min={0} max={100} value={[Math.round(prefs.masterVolume * 100)]} onValueChange={(value) => setPrefs((current) => ({ ...current, masterVolume: (value[0] ?? 0) / 100 }))} aria-label="Sounds volume" />
                      </label>
                      <button className="desk-chip mt-5 h-8 px-2" onClick={() => setPrefs((current) => ({ ...current, masterVolume: current.masterVolume > 0.01 ? 0 : 0.7 }))} aria-label={prefs.masterVolume > 0.01 ? "Mute ambience" : "Unmute ambience"}>
                        {prefs.masterVolume > 0.01 ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
                      </button>
                    </div>
                    <p className="text-xs text-[#f6efe4]/65" data-audio-state={audioState}>
                      {audioState === "running"
                        ? "Sound is on."
                        : audioState === "blocked"
                          ? "The browser is holding the sound. Click the room once, then press play."
                          : audioState === "suspended"
                            ? "Click the room once to start the sound."
                            : "Sound is off."}
                    </p>
                  </div>
                </div>
              )}
              {panel === "settings" && (
                <div className="space-y-3">
                  <p className="font-heading text-2xl">Settings</p>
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
                  <div className="space-y-2 text-sm">
                    <p id="motion-label">Room animation</p>
                    <div role="radiogroup" aria-labelledby="motion-label" className="grid grid-cols-3 gap-1 rounded-2xl border border-[#e7c27a]/25 p-1">
                      {(["on", "off", "reduced"] as const).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={motion === choice}
                          className={`rounded-xl px-2 py-1.5 text-xs ${motion === choice ? "bg-[#e7c27a] text-[#1a120c]" : "text-[#f6efe4]/80"}`}
                          onClick={() => {
                            setMotion(choice);
                            chooseMotion(choice);
                          }}
                        >
                          {choice === "on" ? "Animations On" : choice === "off" ? "Animations Off" : "Reduced Motion"}
                        </button>
                      ))}
                    </div>
                  </div>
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

          {menuOpen ? (
            <div className="flex w-max max-w-full shrink-0 flex-col items-end gap-2">
              <div className="plaque rounded-[1.7rem]">
                <TimerDock
                  remaining={remaining}
                  progress={progress}
                  label={modeLabel(timer)}
                  running={timer.running}
                  note={!user ? `Today · ${todayMinutes} min on this browser` : undefined}
                  expanded={timerExpanded}
                  onToggle={toggleTimer}
                  onReset={onReset}
                  onNext={timer.mode === "pomodoro" ? requestSkip : undefined}
                  onOpen={() => openTool("timer")}
                  onExpanded={setTimerDock}
                />
              </div>
              <nav className="plaque flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[1.7rem] p-1" aria-label="Study controls">
                <DockButton label="Study timer" short="Timer" pressed={panel === "timer"} onClick={() => openTool("timer")}><Timer className="size-4" /></DockButton>
                <DockButton label="Music" short="Music" pressed={panel === "music"} onClick={() => { if (!musicOn) { void chooseMusic(musicId); setNotebookOpen(false); setPanel("music"); return; } openTool("music"); }}><Music2 className="size-4" /></DockButton>
                <DockButton label="Weather & Atmosphere" short="Weather" pressed={panel === "sounds"} onClick={() => openTool("sounds")}><CloudRain className="size-4" /></DockButton>
                <DockButton label="Tasks" short="Tasks" pressed={panel === "tasks"} onClick={() => openTool("tasks")}><ListTodo className="size-4" /></DockButton>
                <DockButton label="Notebook" short="Notes" pressed={notebookOpen} onClick={openNotebook}><BookOpen className="size-4" /></DockButton>
                <DockButton label="Study rooms" short="Rooms" pressed={panel === "rooms"} onClick={() => openTool("rooms")}><LayoutGrid className="size-4" /></DockButton>
                <DockButton label="My Progress" short="My Progress" pressed={false} href="/dashboard"><BarChart3 className="size-4" /></DockButton>
                <button type="button" className="grid h-12 w-8 shrink-0 place-items-center rounded-xl text-[#e7c27a] hover:bg-white/10" onClick={() => setMenu(false)} aria-label="Hide menu">
                  <ChevronDown className="size-4" />
                </button>
              </nav>
            </div>
          ) : (
            <button type="button" className="plaque flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm" onClick={() => setMenu(true)} aria-expanded={false} aria-label="Show menu">
              <span className="font-heading text-lg tabular-nums">{formatClock(remaining)}</span>
              <span>Menu</span>
            </button>
          )}
          </div>
        </div>
      )}

      {!showDesk && (
        <div className="absolute right-4 bottom-4 z-30 flex gap-2">
          {focusMode && (
            <button className="plaque rounded-full px-4 py-2 text-sm" onClick={() => setTimerHidden((value) => !value)}>
              {timerHidden ? "Show timer" : "Hide timer"}
            </button>
          )}
          <button className="plaque rounded-full px-4 py-2 text-sm" onClick={() => { setDeskHidden(false); setFocusMode(false); setTimerHidden(false); }}>
            {focusMode ? "Exit focus" : "Show the desk"}
          </button>
        </div>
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
      <Dialog open={skipConfirm} onOpenChange={setSkipConfirm}>
        <DialogContent showCloseButton={false} className="border-[#e7c27a]/30 bg-[#1c140f] text-[#f6efe4] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[#f6efe4]">Skip this focus?</DialogTitle>
            <DialogDescription className="text-[#f6efe4]/75">It will not count as a finished Pomodoro. Time already spent stays in your study record.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSkipConfirm(false)}>Keep going</Button>
            <Button onClick={commitSkip}>Skip</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TaskPanel({
  tasks,
  draft,
  onDraft,
  onAdd,
  onToggle,
  onRename,
  onRemove,
  onSchedule,
}: {
  tasks: Task[];
  draft: string;
  onDraft: (value: string) => void;
  onAdd: () => void;
  onToggle: (task: Task) => void;
  onRename: (task: Task, title: string) => void;
  onRemove: (task: Task) => void;
  onSchedule: (task: Task, dueOn: string | null) => void;
}) {
  const grouped = groupDeskTasks(tasks);
  const groups = [
    ["today", "Today", "Nothing is due today.", grouped.today],
    ["outstanding", "Outstanding", "Nothing else is waiting.", grouped.outstanding],
    ["finished", "Finished", "", grouped.finished],
  ] as const;
  return (
    <div className="space-y-3">
      <p className="font-heading text-2xl">Tasks</p>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); onAdd(); }}>
        <Input id="new-task" name="title" value={draft} onChange={(event) => onDraft(event.target.value)} placeholder="One small thing" aria-label="New task" className="h-10 border-[#6b5344] bg-[#2a1d14] text-[#f6efe4]" />
        <Button className="h-10" type="submit">Add</Button>
      </form>
      {tasks.length === 0 && <p className="text-sm text-[#f6efe4]/70">Nothing on the desk yet. Add one small thing to begin.</p>}
      {tasks.length > 0 && groups.map(([id, label, empty, items]) => items.length === 0 && !empty ? null : (
        <section key={id} data-task-group={id}>
          <h3 className="text-xs tracking-wide text-[#f6efe4]/60">{label}</h3>
          {items.length === 0 ? <p className="mt-1 text-sm text-[#f6efe4]/70">{empty}</p> : (
            <ul className="mt-1 space-y-2">
              {items.map((task) => (
                <DeskTaskRow key={task.id} task={task} onToggle={onToggle} onRename={onRename} onRemove={onRemove} onSchedule={onSchedule} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function DeskTaskRow({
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
    <li className="flex items-start gap-2 rounded-2xl border border-[#e7c27a]/20 px-3 py-2" data-desk-task={task.id}>
      <button className="mt-0.5 grid size-5 place-items-center rounded-full border border-[#e7c27a]/50" onClick={() => void onToggle(task)} aria-label={task.completed ? `Mark incomplete, ${task.title}` : `Mark complete, ${task.title}`}>
        {task.completed && <Check className="size-3" />}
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
            else void onRename(task, next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className={`w-full bg-transparent text-sm outline-none ${task.completed ? "text-[#f6efe4]/50 line-through" : ""}`}
        />
        {!task.completed ? (
          <label className="mt-1 flex items-center gap-2 text-xs text-[#f6efe4]/55">
            <span>Due</span>
            <input type="date" value={task.dueOn ?? ""} aria-label={`Due date for ${task.title}`} onChange={(event) => void onSchedule(task, event.target.value || null)} className="bg-transparent" />
          </label>
        ) : task.dueOn ? (
          <p className="mt-1 text-xs text-[#f6efe4]/45">Due {formatTaskDue(task.dueOn)}</p>
        ) : null}
      </div>
      <button type="button" className="text-xs text-[#f6efe4]/60" onClick={() => void onRemove(task)} aria-label={`Remove ${task.title}`}>Remove</button>
    </li>
  );
}

function withResolvedRooms(preferences: Preferences) {
  return {
    ...preferences,
    lastRoom: resolveRoomId(preferences.lastRoom),
    favouriteRooms: preferences.favouriteRooms.map((id) => resolveRoomId(id)).slice(0, 8),
  };
}

function HeaderControl({ label, pressed, onClick, href, children }: { label: string; pressed?: boolean; onClick?: () => void; href?: string; children: ReactNode }) {
  const className = `grid size-9 shrink-0 place-items-center rounded-full text-[#e7c27a] transition-colors hover:bg-white/10 [&_svg]:size-4 ${pressed ? "bg-[#e7c27a]/18 shadow-[inset_0_0_0_1px_rgb(231_194_122/0.6)]" : ""}`;
  const control = href ? (
    <Link href={href} className={className} aria-label={label}>{children}</Link>
  ) : (
    <button type="button" className={className} aria-label={label} aria-pressed={pressed} onClick={onClick}>{children}</button>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{control}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

function DockButton({ label, short, pressed, onClick, href, children }: { label: string; short: string; pressed: boolean; onClick?: () => void; href?: string; children: ReactNode }) {
  const className = `flex h-12 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10px] leading-none transition-colors [&_svg]:size-4 ${pressed ? "bg-[#e7c27a]/18 text-[#e7c27a] shadow-[inset_0_0_0_1px_rgb(231_194_122/0.6)] [&_svg]:text-[#f6e2b0]" : "text-[#f6efe4]/80 hover:bg-white/10 [&_svg]:text-[#e7c27a]"}`;
  const control = href ? (
    <Link href={href} className={className} aria-label={label}>{children}<span>{short}</span></Link>
  ) : (
    <button type="button" className={className} aria-label={label} aria-pressed={pressed} onClick={onClick}>{children}<span>{short}</span></button>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{control}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

function NextSessionButton({ onClick }: { onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="desk-chip h-8" onClick={onClick} aria-label="Skip to next session">
          <SkipForward className="size-3.5" />
          Next
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">Skip to next session</TooltipContent>
    </Tooltip>
  );
}

function TimerDock({
  remaining,
  progress,
  label,
  running,
  note,
  expanded,
  onToggle,
  onReset,
  onNext,
  onOpen,
  onExpanded,
}: {
  remaining: number;
  progress: number;
  label: string;
  running: boolean;
  note?: string;
  expanded: boolean;
  onToggle: () => void;
  onReset: () => void;
  onNext?: () => void;
  onOpen: () => void;
  onExpanded: (open: boolean) => void;
}) {
  const ring = 2 * Math.PI * 16;
  return (
    <div className="flex min-w-0 items-center gap-1 px-1.5 py-1 max-md:gap-0.5 max-md:px-1">
      {expanded ? (
        <button type="button" className="text-[#e7c27a]" onClick={onOpen} aria-label="Open timer settings">
          <TimerFace remaining={remaining} progress={progress} phase={label} size={92} />
        </button>
      ) : (
        <button type="button" className="flex min-w-0 items-center gap-2 rounded-2xl px-1.5 py-1 text-left hover:bg-white/10 max-md:gap-1.5 max-md:px-1" onClick={onOpen} aria-label="Open timer settings">
          <span className="relative grid size-10 shrink-0 place-items-center text-[#e7c27a]">
            <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
              <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${ring * Math.min(1, Math.max(0, progress))} ${ring}`} />
            </svg>
            <Timer className="size-3.5" />
          </span>
          <span className="min-w-[4.5rem] leading-none max-md:min-w-[3.75rem]">
            <span className="block font-heading text-xl tabular-nums">{formatClock(remaining)}</span>
            <span className="mt-1 block text-[10px] tracking-[0.14em] text-[#f6efe4]/60 uppercase">{label}</span>
          </span>
        </button>
      )}
      {expanded ? (
        <div className="grid gap-1.5 pr-1">
          <Button className="h-9" onClick={onToggle}>{running ? <Pause /> : <Play />}{running ? "Pause" : "Start"}</Button>
          <div className="flex gap-1">
            <button type="button" className="desk-chip h-8" onClick={onReset}><RotateCcw className="size-3.5" />Reset</button>
            {onNext && <NextSessionButton onClick={onNext} />}
          </div>
          {note && <p className="max-w-36 text-[11px] leading-snug text-[#f6efe4]/70">{note}</p>}
        </div>
      ) : (
        <>
          <button type="button" className="grid size-10 place-items-center rounded-2xl text-[#e7c27a] hover:bg-white/10" onClick={onToggle} aria-label={running ? "Pause timer" : "Start timer"}>
            {running ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          {onNext && <NextSessionButton onClick={onNext} />}
        </>
      )}
      <button
        type="button"
        className="grid size-8 shrink-0 place-items-center rounded-xl text-[#e7c27a]/85 hover:bg-white/10"
        onClick={() => onExpanded(!expanded)}
        aria-expanded={expanded}
        aria-label={expanded ? "Collapse timer" : "Expand timer"}
      >
        {expanded ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
      </button>
    </div>
  );
}

function TimerPlaque({
  remaining,
  progress,
  label,
  running,
  note,
  onToggle,
  onReset,
  onNext,
  onOpen,
  compact = false,
}: {
  remaining: number;
  progress: number;
  label: string;
  running: boolean;
  note?: string;
  onToggle: () => void;
  onReset: () => void;
  onNext?: () => void;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <div className="plaque flex items-center gap-2 rounded-3xl px-2 py-2">
      <button type="button" className="text-[#e7c27a]" onClick={onOpen} aria-label="Open timer settings">
        <TimerFace remaining={remaining} progress={progress} phase={label} size={compact ? 96 : 128} />
      </button>
      <div className="grid gap-2 pr-2">
        <Button className="h-10" onClick={onToggle}>{running ? <Pause /> : <Play />}{running ? "Pause" : "Start"}</Button>
        <div className="flex flex-wrap gap-1">
          <button className="desk-chip" onClick={onReset}><RotateCcw className="size-4" />Reset</button>
          {onNext && <NextSessionButton onClick={onNext} />}
        </div>
        {note && <p className="max-w-36 text-xs text-[#f6efe4]/70">{note}</p>}
      </div>
    </div>
  );
}

function TimerFace({ remaining, progress, phase, size = 128 }: { remaining: number; progress: number; phase: string; size?: number }) {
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
        <p className={`font-heading ${size > 140 ? "text-5xl" : "text-2xl"}`}>{formatClock(remaining)}</p>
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
  const dark = resolvedTheme !== "light";
  return (
    <HeaderControl label="Dark mode" pressed={dark} onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </HeaderControl>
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
  onRecorded?: (session: StudySession) => void,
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
  onRecorded?.(session);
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
