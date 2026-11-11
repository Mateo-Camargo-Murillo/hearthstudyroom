import "server-only";

import fs from "fs";
import path from "path";
import { atmosphereFor, type TimeOfDay } from "@/lib/atmosphere";
import type { RoomPlateMap, RoomPlates } from "@/lib/bedroom-plates";
import { ROOMS } from "@/lib/rooms";

const TIMES = ["day", "sunset", "night"] as const satisfies readonly TimeOfDay[];

export function loadRoomPlates(): RoomPlateMap {
  const dir = path.join(process.cwd(), "public", "rooms");
  const map: RoomPlateMap = {};
  for (const room of ROOMS) {
    const native = atmosphereFor(room.id).native;
    const plates: RoomPlates = { [native]: room.image };
    for (const time of TIMES) {
      if (time === native) continue;
      const stem = room.id === "hogwarts" ? "hogwarts-picnic" : room.id;
      const ext = room.id === "hogwarts" ? "webp" : "jpg";
      const file = `${stem}-${time}.${ext}`;
      if (fs.existsSync(path.join(dir, file))) plates[time] = `/rooms/${file}`;
    }
    map[room.id] = plates;
  }
  return map;
}
