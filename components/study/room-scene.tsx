import Image from "next/image";
import { BedroomRain, type RainIntensity } from "@/components/study/bedroom-rain";
import { BedroomSteam } from "@/components/study/bedroom-steam";
import { MidnightLibraryLife, type LifeMotion } from "@/components/study/midnight-life";
import { getRoom, type WeatherKind } from "@/lib/rooms";

function weatherCount(kind: WeatherKind, rain: RainIntensity) {
  if (kind !== "rain") return COUNTS[kind];
  if (rain === "off") return 0;
  if (rain === "heavy") return 52;
  return 16;
}

const COUNTS: Record<WeatherKind, number> = {
  rain: 28,
  snow: 24,
  leaves: 12,
  stars: 18,
  fireflies: 14,
  bokeh: 8,
  petals: 12,
};

export function RoomScene({
  roomId,
  priority = false,
  motion = "on",
  rain = "light",
  storm = false,
}: {
  roomId: string;
  priority?: boolean;
  motion?: LifeMotion;
  rain?: RainIntensity;
  storm?: boolean;
}) {
  const room = getRoom(roomId) ?? getRoom("rainy-bedroom")!;
  const livingLibrary = room.id === "midnight-library";
  const rainyBedroom = room.id === "rainy-bedroom";
  const bits = Array.from({ length: weatherCount(room.weather, rain) }, (_, index) => index);
  const rainPace = room.weather === "rain" && rain === "heavy" ? 0.58 : room.weather === "rain" ? 1.35 : 1;

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#120c09]" aria-hidden>
      <Image
        src={room.image}
        alt=""
        fill
        priority={priority}
        sizes="100vw"
        className="object-cover object-[center_60%]"
      />
      {!livingLibrary && !rainyBedroom && (
      <div
        className="pointer-events-none absolute overflow-hidden"
        style={room.window}
      >
        {bits.map((index) => (
          <span
            key={index}
            className={`weather-bit weather-${room.weather}`}
            style={{
              left: `${(index * 37) % 100}%`,
              animationDelay: `${(index % 11) * 0.28}s`,
              animationDuration: `${(3.2 + (index % 6) * 0.7) * rainPace}s`,
            }}
          />
        ))}
      </div>
      )}
      {room.steam && !rainyBedroom && (
        <div className="pointer-events-none absolute" style={{ left: room.steam.left, top: room.steam.top }}>
          <span className="steam" />
          <span className="steam steam-late" />
          <span className="steam steam-later" />
        </div>
      )}
      {!livingLibrary && (
        <div
          className="lamp-wash pointer-events-none absolute size-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: room.lamp.left, top: room.lamp.top }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(12,8,6,0.45)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/55 to-transparent" />
      {livingLibrary && <MidnightLibraryLife motion={motion} />}
      {rainyBedroom && <BedroomRain motion={motion} intensity={rain} storm={storm} />}
      {rainyBedroom && <BedroomSteam motion={motion} />}
    </div>
  );
}
