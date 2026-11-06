import Image from "next/image";
import { BedroomRain } from "@/components/study/bedroom-rain";
import { BedroomSteam } from "@/components/study/bedroom-steam";
import { MidnightLibraryLife, type LifeMotion } from "@/components/study/midnight-life";
import { AtmosphereTint, ExteriorWeather, HotDrinkSteam } from "@/components/study/room-atmosphere";
import { atmosphereFor, lightFor, type SkyWeather, type TimeOfDay } from "@/lib/atmosphere";
import { getRoom } from "@/lib/rooms";

export function RoomScene({
  roomId,
  priority = false,
  motion = "on",
  weather = "light",
  time = null,
}: {
  roomId: string;
  priority?: boolean;
  motion?: LifeMotion;
  weather?: SkyWeather;
  time?: TimeOfDay | null;
}) {
  const room = getRoom(roomId) ?? getRoom("rainy-bedroom")!;
  const livingLibrary = room.id === "midnight-library";
  const rainyBedroom = room.id === "rainy-bedroom";
  const light = lightFor(room.id, time);
  const spec = atmosphereFor(room.id);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#120c09]" aria-hidden data-room={room.id} data-time={light.active} data-weather={weather} data-native={spec.native}>
      <Image
        src={room.image}
        alt=""
        fill
        priority={priority}
        quality={80}
        sizes="100vw"
        className="object-cover object-[center_60%]"
      />
      <AtmosphereTint roomId={room.id} time={time} />
      <ExteriorWeather roomId={room.id} weather={weather} motion={motion} />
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
      {rainyBedroom && <BedroomRain motion={motion} intensity={weather === "clear" ? "off" : weather} />}
      {rainyBedroom && <BedroomSteam motion={motion} />}
      <HotDrinkSteam roomId={room.id} motion={motion} />
    </div>
  );
}
