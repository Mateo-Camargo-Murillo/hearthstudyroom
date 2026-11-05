export type WeatherKind = "rain" | "snow" | "leaves" | "stars" | "fireflies" | "bokeh" | "petals";

export type RoomProp =
  | "library"
  | "bedroom"
  | "cafe"
  | "cabin"
  | "paris"
  | "garden"
  | "academia"
  | "ocean"
  | "forest"
  | "observatory"
  | "autumn";

export type Room = {
  id: string;
  name: string;
  description: string;
  premium: boolean;
  weather: WeatherKind;
  prop: RoomProp;
  wall: string;
  floor: string;
  sky: string;
  lamp: string;
  accent: string;
};

export const ROOMS: Room[] = [
  {
    id: "rainy-library",
    name: "Rainy Library",
    description: "Green lamps, tall shelves, and rain on the glass.",
    premium: false,
    weather: "rain",
    prop: "library",
    wall: "#3d4a42",
    floor: "#6b4b32",
    sky: "linear-gradient(180deg, #6e7c86 0%, #9aa7ad 42%, #c5bfb4 100%)",
    lamp: "#f0c27a",
    accent: "#1f3a32",
  },
  {
    id: "cozy-bedroom",
    name: "Cozy Bedroom",
    description: "A small desk, a made bed, and a quiet evening.",
    premium: false,
    weather: "stars",
    prop: "bedroom",
    wall: "#6d5360",
    floor: "#8a6244",
    sky: "linear-gradient(180deg, #1c2438 0%, #3d4a68 55%, #c48b78 100%)",
    lamp: "#ffd7a1",
    accent: "#f2d3c4",
  },
  {
    id: "night-cafe",
    name: "Night Café",
    description: "Pendant lights and a street that has mostly gone home.",
    premium: false,
    weather: "bokeh",
    prop: "cafe",
    wall: "#2c3338",
    floor: "#4a3428",
    sky: "linear-gradient(180deg, #141820 0%, #243044 60%, #3a2a28 100%)",
    lamp: "#f2b56b",
    accent: "#d9784a",
  },
  {
    id: "snowy-cabin",
    name: "Snowy Cabin",
    description: "A fire, pine shadows, and snow that does not ask anything of you.",
    premium: true,
    weather: "snow",
    prop: "cabin",
    wall: "#6a4a34",
    floor: "#4e3424",
    sky: "linear-gradient(180deg, #d5dde4 0%, #eef2f4 50%, #c5d0d6 100%)",
    lamp: "#ffb15a",
    accent: "#2d3d34",
  },
  {
    id: "paris-apartment",
    name: "Paris Apartment",
    description: "A tall window, a narrow balcony, and late light on stone.",
    premium: true,
    weather: "petals",
    prop: "paris",
    wall: "#cbb7a2",
    floor: "#8d6a4a",
    sky: "linear-gradient(180deg, #f0c9a0 0%, #e7a3b0 48%, #7f93b5 100%)",
    lamp: "#ffe0a8",
    accent: "#6d7f96",
  },
  {
    id: "japanese-garden",
    name: "Japanese Garden",
    description: "Shoji light, a maple branch, and water you can almost hear.",
    premium: true,
    weather: "leaves",
    prop: "garden",
    wall: "#d8c7a5",
    floor: "#7d5a3a",
    sky: "linear-gradient(180deg, #f4e2c4 0%, #e7b7a4 40%, #7f9a86 100%)",
    lamp: "#f6d48a",
    accent: "#8c3d3d",
  },
  {
    id: "dark-academia",
    name: "Dark Academia Library",
    description: "Candles, a globe, and shelves that go darker toward the ceiling.",
    premium: true,
    weather: "bokeh",
    prop: "academia",
    wall: "#3a2428",
    floor: "#2a1c16",
    sky: "linear-gradient(180deg, #1a1420 0%, #3a2a32 70%, #6a5344 100%)",
    lamp: "#e7c27a",
    accent: "#6e2430",
  },
  {
    id: "ocean-view",
    name: "Ocean View",
    description: "A wide horizon and a desk the colour of driftwood.",
    premium: true,
    weather: "bokeh",
    prop: "ocean",
    wall: "#d7e0e4",
    floor: "#c2a078",
    sky: "linear-gradient(180deg, #8ec5e8 0%, #d7efe8 52%, #2f7f93 52%, #1d5c6e 100%)",
    lamp: "#fff4d2",
    accent: "#1d5c6e",
  },
  {
    id: "forest-cottage",
    name: "Forest Cottage",
    description: "Moss light, a low beam, and fireflies past the sill.",
    premium: true,
    weather: "fireflies",
    prop: "forest",
    wall: "#4d5a40",
    floor: "#5c4030",
    sky: "linear-gradient(180deg, #1d2a22 0%, #35503c 55%, #1a241c 100%)",
    lamp: "#f0c98a",
    accent: "#c6d2a4",
  },
  {
    id: "midnight-observatory",
    name: "Midnight Observatory",
    description: "A dome, a telescope, and a sky with room in it.",
    premium: true,
    weather: "stars",
    prop: "observatory",
    wall: "#242838",
    floor: "#1c1e28",
    sky: "linear-gradient(180deg, #070b16 0%, #182038 60%, #2a241c 100%)",
    lamp: "#d7e4ff",
    accent: "#8ea2d4",
  },
  {
    id: "autumn-coffee",
    name: "Autumn Coffee Shop",
    description: "Amber glass, falling leaves, and a cup that can wait.",
    premium: true,
    weather: "leaves",
    prop: "autumn",
    wall: "#6a4634",
    floor: "#4a3024",
    sky: "linear-gradient(180deg, #e7b07a 0%, #c47a4a 45%, #6d4a38 100%)",
    lamp: "#ffcf8a",
    accent: "#c4512c",
  },
];

export const FREE_ROOM_IDS = ROOMS.filter((room) => !room.premium).map((room) => room.id);

export function getRoom(id: string) {
  return ROOMS.find((room) => room.id === id) ?? null;
}

export function isFreeRoom(id: string) {
  return FREE_ROOM_IDS.includes(id);
}
