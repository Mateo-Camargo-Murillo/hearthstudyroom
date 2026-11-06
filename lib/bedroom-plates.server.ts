import "server-only";

import fs from "fs";
import path from "path";
import type { BedroomPlates } from "@/lib/bedroom-plates";

const FILES = {
  day: "rainy-bedroom-day.jpg",
  sunset: "rainy-bedroom-sunset.jpg",
} as const;

export function rainyBedroomPlates(): BedroomPlates {
  const dir = path.join(process.cwd(), "public", "rooms");
  const plates: BedroomPlates = { night: "/rooms/rainy-bedroom.jpg" };
  for (const time of ["day", "sunset"] as const) {
    if (fs.existsSync(path.join(dir, FILES[time]))) plates[time] = `/rooms/${FILES[time]}`;
  }
  return plates;
}
