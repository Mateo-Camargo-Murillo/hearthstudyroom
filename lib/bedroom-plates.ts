import type { TimeOfDay } from "@/lib/atmosphere";

/** One painting per time of day. The room's original file is its native time. */
export type RoomPlates = Partial<Record<TimeOfDay, string>>;
export type RoomPlateMap = Record<string, RoomPlates>;
