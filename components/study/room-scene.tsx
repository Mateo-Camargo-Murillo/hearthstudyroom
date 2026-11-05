"use client";

import { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { getRoom, type Room, type WeatherKind } from "@/lib/rooms";

export function RoomScene({ roomId }: { roomId: string }) {
  const room = getRoom(roomId) ?? getRoom("rainy-library")!;
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: room.wall }} aria-hidden>
      <div className="absolute inset-x-[8%] top-[7%] h-[58%] overflow-hidden rounded-[1.6rem] shadow-[0_30px_80px_rgba(0,0,0,0.28)] md:inset-x-[18%] md:h-[62%]">
        <div className="absolute inset-0" style={{ background: room.sky }} />
        <Weather kind={room.weather} seed={room.id} still={Boolean(reduce)} />
        <Skyline prop={room.prop} accent={room.accent} />
        <div className="absolute inset-2 rounded-[1.2rem] border border-white/20" />
      </div>
      <Floor color={room.floor} />
      <Furniture room={room} />
      <div
        className="lamp-glow pointer-events-none absolute bottom-[18%] left-[12%] h-40 w-40 rounded-full blur-3xl md:left-[22%]"
        style={{ background: room.lamp }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.38)_100%)]" />
    </div>
  );
}

function Floor({ color }: { color: string }) {
  return (
    <div
      className="absolute inset-x-0 bottom-0 h-[34%]"
      style={{
        background: `linear-gradient(180deg, transparent, ${color} 28%)`,
      }}
    />
  );
}

function Weather({ kind, seed, still }: { kind: WeatherKind; seed: string; still: boolean }) {
  const bits = useMemo(() => particles(seed, kind), [seed, kind]);
  return (
    <div className="absolute inset-0 overflow-hidden">
      {bits.map((bit) => (
        <span
          key={bit.id}
          className={still ? "absolute rounded-full" : `absolute rounded-full ${classFor(kind)}`}
          style={{
            left: `${bit.left}%`,
            top: still ? `${bit.top}%` : "-8%",
            width: bit.size,
            height: kind === "rain" ? bit.size * 6 : bit.size,
            opacity: bit.opacity,
            animationDelay: `${bit.delay}s`,
            animationDuration: `${bit.duration}s`,
            background: colorFor(kind),
            transform: kind === "rain" ? "rotate(12deg)" : undefined,
          }}
        />
      ))}
    </div>
  );
}

function classFor(kind: WeatherKind) {
  if (kind === "snow") return "particle-snow";
  if (kind === "leaves" || kind === "petals") return "particle-leaf";
  if (kind === "stars" || kind === "fireflies" || kind === "bokeh") return "particle-star";
  return "particle-rain";
}

function colorFor(kind: WeatherKind) {
  if (kind === "snow") return "white";
  if (kind === "leaves") return "#c4512c";
  if (kind === "petals") return "#f3c1cf";
  if (kind === "fireflies") return "#e7f0a4";
  if (kind === "bokeh") return "rgba(255,214,150,0.85)";
  if (kind === "stars") return "white";
  return "rgba(230,236,240,0.75)";
}

function particles(seed: string, kind: WeatherKind) {
  const random = mulberry32(hash(seed));
  const count = kind === "stars" ? 40 : kind === "bokeh" ? 16 : 28;
  return Array.from({ length: count }, (_, id) => ({
    id,
    left: random() * 100,
    top: random() * 100,
    delay: random() * -8,
    duration: 5 + random() * (kind === "rain" ? 2 : 8),
    size: kind === "stars" ? 1 + random() * 2 : kind === "bokeh" ? 8 + random() * 18 : 2 + random() * 4,
    opacity: 0.3 + random() * 0.6,
  }));
}

function Skyline({ prop, accent }: { prop: Room["prop"]; accent: string }) {
  if (prop === "ocean") {
    return <div className="absolute inset-x-0 bottom-0 h-[46%]" style={{ background: accent }} />;
  }
  if (prop === "paris") {
    return (
      <svg viewBox="0 0 400 200" className="absolute inset-x-0 bottom-0 h-[70%] w-full" preserveAspectRatio="xMidYMax meet">
        <path d="M190 170 L200 40 L210 170 Z" fill={accent} opacity="0.85" />
        <path d="M184 110 H216 M180 140 H220" stroke="rgba(255,255,255,0.35)" />
        <rect x="40" y="120" width="70" height="80" fill={accent} opacity="0.45" />
        <rect x="290" y="100" width="60" height="100" fill={accent} opacity="0.4" />
      </svg>
    );
  }
  if (prop === "forest" || prop === "cabin" || prop === "garden") {
    return (
      <svg viewBox="0 0 400 180" className="absolute inset-x-0 bottom-0 h-[62%] w-full">
        <path d="M20 180 L70 70 L120 180 Z" fill={accent} />
        <path d="M90 180 L150 40 L210 180 Z" fill={accent} opacity="0.85" />
        <path d="M180 180 L250 60 L320 180 Z" fill={accent} opacity="0.7" />
        <path d="M280 180 L340 90 L390 180 Z" fill={accent} opacity="0.55" />
      </svg>
    );
  }
  if (prop === "observatory" || prop === "bedroom" || prop === "academia") {
    return <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(255,244,210,0.35),transparent_18%)]" />;
  }
  return <div className="absolute inset-x-0 bottom-0 h-16 bg-black/10" />;
}

function Furniture({ room }: { room: Room }) {
  return (
    <svg viewBox="0 0 1200 800" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMax slice">
      <rect x="80" y="560" width="1040" height="28" rx="8" fill={room.floor} opacity="0.95" />
      {room.prop === "library" && <Library accent={room.accent} lamp={room.lamp} />}
      {room.prop === "bedroom" && <Bedroom accent={room.accent} lamp={room.lamp} />}
      {room.prop === "cafe" && <Cafe lamp={room.lamp} />}
      {room.prop === "cabin" && <Cabin lamp={room.lamp} />}
      {room.prop === "paris" && <Paris />}
      {room.prop === "garden" && <Garden accent={room.accent} />}
      {room.prop === "academia" && <Academia lamp={room.lamp} />}
      {room.prop === "ocean" && <Ocean />}
      {room.prop === "forest" && <Forest lamp={room.lamp} />}
      {room.prop === "observatory" && <Observatory accent={room.accent} />}
      {room.prop === "autumn" && <Autumn lamp={room.lamp} />}
    </svg>
  );
}

function Library({ accent, lamp }: { accent: string; lamp: string }) {
  return (
    <g>
      <rect x="90" y="250" width="150" height="330" rx="6" fill={accent} />
      {Array.from({ length: 8 }, (_, row) => (
        <g key={row}>
          {Array.from({ length: 6 }, (_, col) => (
            <rect key={col} x={104 + col * 20} y={268 + row * 38} width="14" height="26" rx="1" fill={["#c47a4a", "#d8c7a2", "#6e7c68", "#8d4a3a", "#efe6d6", "#315c4d"][(row + col) % 6]} />
          ))}
        </g>
      ))}
      <rect x="960" y="280" width="150" height="300" rx="6" fill={accent} />
      <rect x="430" y="588" width="340" height="16" rx="4" fill="#4a3424" />
      <rect x="470" y="548" width="70" height="40" rx="3" fill="#efe6d6" />
      <rect x="560" y="560" width="50" height="28" rx="3" fill="#6e2430" />
      <path d="M760 588 v-70 h26 v70" fill={lamp} />
      <ellipse cx="773" cy="508" rx="28" ry="12" fill={lamp} />
    </g>
  );
}

function Bedroom({ accent, lamp }: { accent: string; lamp: string }) {
  return (
    <g>
      <rect x="120" y="430" width="280" height="140" rx="18" fill={accent} />
      <rect x="140" y="450" width="90" height="46" rx="10" fill="#fff8ef" />
      <rect x="250" y="456" width="120" height="70" rx="12" fill="#f4e2d4" />
      <rect x="700" y="560" width="280" height="18" rx="4" fill="#5c4030" />
      <rect x="760" y="520" width="90" height="40" rx="4" fill="#efe6d6" />
      <circle cx="980" cy="500" r="18" fill={lamp} />
      <path d="M180 390 q140 -40 280 0" fill="none" stroke="#f2d3c4" strokeWidth="3" />
    </g>
  );
}

function Cafe({ lamp }: { lamp: string }) {
  return (
    <g>
      <rect x="160" y="500" width="880" height="70" rx="8" fill="#2a211c" />
      {[240, 420, 600, 780, 960].map((x) => (
        <g key={x}>
          <line x1={x} y1="180" x2={x} y2="250" stroke={lamp} strokeWidth="2" />
          <ellipse cx={x} cy="268" rx="26" ry="14" fill={lamp} opacity="0.9" />
        </g>
      ))}
      <rect x="300" y="530" width="36" height="24" rx="6" fill="#efe6d6" />
      <rect x="700" y="526" width="28" height="22" rx="4" fill="#d9784a" />
    </g>
  );
}

function Cabin({ lamp }: { lamp: string }) {
  return (
    <g>
      <rect x="120" y="390" width="180" height="190" rx="8" fill="#3a2418" />
      <path d="M150 500 q40 -20 90 10 q-20 40 -90 20 z" fill={lamp} opacity="0.85" />
      <rect x="620" y="575" width="360" height="16" rx="4" fill="#4e3424" />
      <rect x="700" y="540" width="80" height="36" rx="3" fill="#efe6d6" />
    </g>
  );
}

function Paris() {
  return (
    <g>
      <path d="M180 470 h260 v120 h-260 z" fill="none" stroke="#6d543f" strokeWidth="8" />
      <path d="M190 500 h240 M190 530 h240 M190 560 h240" stroke="#6d543f" strokeWidth="3" />
      <rect x="760" y="575" width="240" height="14" rx="3" fill="#6b4e38" />
      <rect x="800" y="545" width="40" height="30" fill="#efe6d6" />
    </g>
  );
}

function Garden({ accent }: { accent: string }) {
  return (
    <g>
      {[0, 1, 2, 3, 4].map((col) => (
        <line key={col} x1={220 + col * 150} y1="160" x2={220 + col * 150} y2="500" stroke="rgba(255,248,235,0.45)" strokeWidth="6" />
      ))}
      <line x1="180" y1="250" x2="980" y2="250" stroke="rgba(255,248,235,0.35)" strokeWidth="6" />
      <path d="M860 430 q80 20 40 90 q-70 -10 -40 -90" fill={accent} />
      <rect x="180" y="520" width="46" height="70" rx="6" fill="#6d5430" />
      <polygon points="203,470 176,530 230,530" fill="#f6d48a" />
    </g>
  );
}

function Academia({ lamp }: { lamp: string }) {
  return (
    <g>
      <rect x="100" y="240" width="170" height="340" fill="#2a1618" />
      <rect x="930" y="240" width="170" height="340" fill="#2a1618" />
      <circle cx="600" cy="560" r="36" fill="#1d3d38" stroke={lamp} strokeWidth="4" />
      <ellipse cx="600" cy="560" rx="16" ry="36" fill="none" stroke={lamp} />
      <rect x="820" y="500" width="8" height="80" fill="#4a3424" />
      <ellipse cx="824" cy="492" rx="10" ry="16" fill={lamp} />
    </g>
  );
}

function Ocean() {
  return (
    <g>
      <rect x="250" y="590" width="700" height="14" rx="4" fill="#efe8dc" />
      <rect x="520" y="555" width="120" height="36" rx="4" fill="#f7f1e6" />
      <circle cx="860" cy="560" r="16" fill="#d7efe8" stroke="#1d5c6e" />
    </g>
  );
}

function Forest({ lamp }: { lamp: string }) {
  return (
    <g>
      <rect x="160" y="180" width="28" height="420" fill="#3a2a1c" />
      <rect x="1000" y="180" width="28" height="420" fill="#3a2a1c" />
      <rect x="500" y="580" width="280" height="14" rx="4" fill="#4a3424" />
      <circle cx="760" cy="530" r="16" fill={lamp} />
    </g>
  );
}

function Observatory({ accent }: { accent: string }) {
  return (
    <g>
      <path d="M430 470 a180 180 0 0 1 360 0" fill="none" stroke={accent} strokeWidth="10" />
      <line x1="700" y1="500" x2="860" y2="390" stroke="#d7e4ff" strokeWidth="8" />
      <circle cx="860" cy="390" r="16" fill="#d7e4ff" />
      <rect x="250" y="590" width="220" height="12" fill="#2a3144" />
    </g>
  );
}

function Autumn({ lamp }: { lamp: string }) {
  return (
    <g>
      <rect x="180" y="500" width="820" height="64" rx="8" fill="#3a241c" />
      <rect x="360" y="470" width="50" height="36" rx="8" fill="#efe6d6" />
      <circle cx="820" cy="500" r="22" fill="#c4512c" />
      <rect x="812" y="478" width="16" height="12" rx="2" fill="#6a8a3a" />
      {[260, 520, 700].map((x) => (
        <circle key={x} cx={x} cy="250" r="10" fill={lamp} />
      ))}
    </g>
  );
}

function hash(value: string) {
  let h = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    h ^= value.charCodeAt(index);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
