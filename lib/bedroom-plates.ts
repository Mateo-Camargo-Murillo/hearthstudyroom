import type { TimeOfDay } from "@/lib/atmosphere";

/** Night is always the current painting. Day and sunset are optional matching plates. */
export type BedroomPlates = Partial<Record<TimeOfDay, string>>;
