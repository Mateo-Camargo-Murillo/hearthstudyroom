export type Phase = "focus" | "short_break" | "long_break";

export type TimerPreset = {
  id: string;
  name: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
};

export type StudyRoutine = {
  id: string;
  name: string;
  days: number[];
  sessions: number;
};

export type Preferences = {
  theme: "light" | "dark" | "system";
  lastRoom: string;
  timerAutoSwitch: boolean;
  notificationsEnabled: boolean;
  soundVolumes: Record<string, number>;
  activeSounds: string[];
  timerPresets: TimerPreset[];
  longBreakInterval: number;
  customFocusMinutes: number | null;
  customShortBreakMinutes: number | null;
  customLongBreakMinutes: number | null;
  routine: StudyRoutine | null;
  favouriteRooms: string[];
  masterVolume: number;
};

export type Task = {
  id: string;
  title: string;
  completed: boolean;
  completedAt: string | null;
  priority: "low" | "normal" | "high" | null;
  dueOn: string | null;
  listName: string | null;
  position: number;
  createdAt: string;
};

export type StudySession = {
  id: string;
  roomId: string;
  phase: Phase;
  plannedSeconds: number;
  elapsedSeconds: number;
  startedAt: string;
  endedAt: string;
  completed: boolean;
};

export type Goals = {
  dailyMinutes: number | null;
  weeklyMinutes: number | null;
};

export type SubscriptionRecord = {
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  planInterval: "month" | "year" | null;
  latestInvoiceStatus: string | null;
};

export type Entitlement = {
  premium: boolean;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  planInterval: "month" | "year" | null;
  latestInvoiceStatus: string | null;
};

export type Viewer = {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  lastRoom: "rainy-bedroom",
  timerAutoSwitch: true,
  notificationsEnabled: false,
  soundVolumes: { rain: 0.55, fireplace: 0.45, cafe: 0.4 },
  activeSounds: [],
  timerPresets: [],
  longBreakInterval: 4,
  customFocusMinutes: null,
  customShortBreakMinutes: null,
  customLongBreakMinutes: null,
  routine: null,
  favouriteRooms: [],
  masterVolume: 0.7,
};

export const DEFAULT_ENTITLEMENT: Entitlement = {
  premium: false,
  status: "none",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  planInterval: null,
  latestInvoiceStatus: null,
};
