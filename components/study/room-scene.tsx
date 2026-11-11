import { useEffect, useState } from "react";
import Image from "next/image";
import { BedroomRain } from "@/components/study/bedroom-rain";
import { BedroomSteam } from "@/components/study/bedroom-steam";
import { CabinFire } from "@/components/study/cabin-fire";
import { MidnightLibraryLife, type LifeMotion } from "@/components/study/midnight-life";
import { AtmosphereTint, ExteriorWeather, HotDrinkSteam } from "@/components/study/room-atmosphere";
import type { RoomPlates } from "@/lib/bedroom-plates";
import { atmosphereFor, lightFor, type SkyWeather, type TimeOfDay } from "@/lib/atmosphere";
import { getRoom } from "@/lib/rooms";

export function RoomScene({
  roomId,
  priority = false,
  motion = "on",
  weather = "light",
  clouds = "clear",
  time = null,
  bedroomPlates,
}: {
  roomId: string;
  priority?: boolean;
  motion?: LifeMotion;
  weather?: SkyWeather;
  clouds?: SkyWeather;
  time?: TimeOfDay | null;
  bedroomPlates?: RoomPlates;
}) {
  const room = getRoom(roomId) ?? getRoom("rainy-bedroom")!;
  const livingLibrary = room.id === "midnight-library";
  const rainyBedroom = room.id === "rainy-bedroom";
  const snowyCabin = room.id === "snowy-cabin";
  const light = lightFor(room.id, time);
  const spec = atmosphereFor(room.id);
  const plates = bedroomPlatesFor(room.id, room.image, bedroomPlates);
  const shown = plates.some((plate) => plate.time === light.active) ? light.active : plates[0].time;
  const plateSrc = plates.find((plate) => plate.time === shown)?.src ?? room.image;
  const [canFade, setCanFade] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setCanFade(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const fade = canFade && motion === "on";

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#120c09]" aria-hidden data-room={room.id} data-time={light.active} data-weather={weather} data-clouds={room.id === "paris-apartment" ? clouds : undefined} data-native={spec.native} data-plate={shown}>
      {plates.map((plate) => (
        <Image
          key={plate.time}
          src={plate.src}
          alt=""
          fill
          priority={priority && plate.time === shown}
          quality={80}
          sizes="100vw"
          unoptimized={room.id === "hogwarts"}
          className={`object-cover object-[center_60%] ${fade ? "transition-opacity duration-700 ease-in-out" : ""} ${plate.time === shown ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      <AtmosphereTint roomId={room.id} time={time} plateSrc={plateSrc} />
      <ExteriorWeather roomId={room.id} weather={weather} clouds={room.id === "paris-apartment" ? clouds : "clear"} motion={motion} time={light.active} plateSrc={plateSrc} />
      {snowyCabin && <CabinFire motion={motion} plateSrc={plateSrc} />}
      {!livingLibrary && (
        <div
          className="lamp-wash pointer-events-none absolute size-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: room.lamp.left, top: room.lamp.top, opacity: light.lamp }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(12,8,6,0.45)_100%)]" style={{ opacity: light.shadow }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/55 to-transparent" />
      {livingLibrary && <MidnightLibraryLife motion={motion} />}
      {rainyBedroom && <BedroomRain motion={motion} intensity={weather === "clear" ? "off" : weather} time={light.active} />}
      {rainyBedroom && <BedroomSteam motion={motion} />}
      <HotDrinkSteam roomId={room.id} motion={motion} />
    </div>
  );
}

function bedroomPlatesFor(roomId: string, fallback: string, plates: RoomPlates | undefined) {
  const native = atmosphereFor(roomId).native;
  const list: { time: TimeOfDay; src: string }[] = [{ time: native, src: plates?.[native] ?? fallback }];
  for (const time of ["day", "sunset", "night"] as const) {
    if (time !== native && plates?.[time]) list.push({ time, src: plates[time] });
  }
  return list;
}
