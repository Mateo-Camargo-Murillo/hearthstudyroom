export type WeatherKind = "rain" | "snow" | "leaves" | "stars" | "fireflies" | "bokeh" | "petals";

export type Room = {
  id: string;
  name: string;
  description: string;
  premium: boolean;
  weather: WeatherKind;
  image: string;
  /** Window region, as percentages of the painting, where weather is drawn. */
  window: { top: string; left: string; width: string; height: string };
  /** Optional steam source, as percentages of the painting. */
  steam?: { left: string; top: string };
  lamp: { left: string; top: string };
};

const LEGACY_ROOMS: Record<string, string> = {
  "rainy-library": "midnight-library",
  "cozy-bedroom": "rainy-bedroom",
  "dark-academia": "midnight-library",
  "autumn-coffee": "autumn-library",
};

export const ROOMS: Room[] = [
  {
    id: "rainy-bedroom",
    name: "Rainy Bedroom",
    description: "A warm lamp, a stack of books, and rain on the bedroom window.",
    premium: false,
    weather: "rain",
    image: "/rooms/rainy-bedroom.jpg",
    window: { top: "0%", left: "50%", width: "50%", height: "62%" },
    steam: { left: "63%", top: "68%" },
    lamp: { left: "14%", top: "42%" },
  },
  {
    id: "midnight-library",
    name: "Midnight Library",
    description: "Tall shelves, candles, and rain against gothic glass.",
    premium: false,
    weather: "rain",
    image: "/rooms/midnight-library.jpg",
    window: { top: "0%", left: "0%", width: "42%", height: "58%" },
    lamp: { left: "10%", top: "58%" },
  },
  {
    id: "night-cafe",
    name: "Night Café",
    description: "Pendant lamps, a quiet cup, and rain on the café windows.",
    premium: false,
    weather: "rain",
    image: "/rooms/night-cafe.jpg",
    window: { top: "6%", left: "58%", width: "42%", height: "48%" },
    steam: { left: "28%", top: "72%" },
    lamp: { left: "30%", top: "16%" },
  },
  {
    id: "snowy-cabin",
    name: "Snowy Cabin",
    description: "A stone fire, pine walls, and snow beyond the glass.",
    premium: true,
    weather: "snow",
    image: "/rooms/snowy-cabin.jpg",
    window: { top: "8%", left: "64%", width: "34%", height: "46%" },
    lamp: { left: "22%", top: "62%" },
  },
  {
    id: "japanese-garden",
    name: "Japanese Garden",
    description: "Shoji light, a maple, and a moon over the pond.",
    premium: true,
    weather: "leaves",
    image: "/rooms/japanese-garden.jpg",
    window: { top: "8%", left: "34%", width: "46%", height: "52%" },
    lamp: { left: "28%", top: "58%" },
  },
  {
    id: "paris-apartment",
    name: "Paris Apartment",
    description: "A tall window, zinc roofs, and dusk on the balcony.",
    premium: true,
    weather: "petals",
    image: "/rooms/paris-apartment.jpg",
    window: { top: "4%", left: "4%", width: "54%", height: "58%" },
    lamp: { left: "28%", top: "62%" },
  },
  {
    id: "forest-cottage",
    name: "Forest Cottage",
    description: "Mossy beams, a kettle, and fireflies in the trees.",
    premium: true,
    weather: "fireflies",
    image: "/rooms/forest-cottage.jpg",
    window: { top: "16%", left: "34%", width: "34%", height: "38%" },
    steam: { left: "34%", top: "62%" },
    lamp: { left: "72%", top: "58%" },
  },
  {
    id: "autumn-library",
    name: "Autumn Library",
    description: "A green chair, copper light, and gold trees at the window.",
    premium: true,
    weather: "leaves",
    image: "/rooms/autumn-library.jpg",
    window: { top: "2%", left: "0%", width: "34%", height: "52%" },
    lamp: { left: "8%", top: "62%" },
  },
  {
    id: "ocean-view",
    name: "Ocean View",
    description: "A driftwood desk and a wide, quiet sea.",
    premium: true,
    weather: "bokeh",
    image: "/rooms/ocean-view.jpg",
    window: { top: "6%", left: "28%", width: "52%", height: "48%" },
    lamp: { left: "22%", top: "58%" },
  },
  {
    id: "midnight-observatory",
    name: "Midnight Observatory",
    description: "A brass telescope and a dome full of stars.",
    premium: true,
    weather: "stars",
    image: "/rooms/midnight-observatory.jpg",
    window: { top: "0%", left: "30%", width: "46%", height: "52%" },
    lamp: { left: "8%", top: "62%" },
  },
  {
    id: "hogwarts",
    name: "Hogwarts",
    description: "A picnic bench on the hill, and the castle across the lake.",
    premium: true,
    weather: "stars",
    image: "/rooms/hogwarts-picnic.webp",
    window: { top: "0%", left: "18%", width: "70%", height: "62%" },
    lamp: { left: "50%", top: "80%" },
  },
];

export const FREE_ROOM_IDS = ROOMS.filter((room) => !room.premium).map((room) => room.id);

export function resolveRoomId(id: string) {
  return LEGACY_ROOMS[id] ?? id;
}

export function getRoom(id: string) {
  const resolved = resolveRoomId(id);
  return ROOMS.find((room) => room.id === resolved) ?? null;
}

export function isFreeRoom(id: string) {
  return FREE_ROOM_IDS.includes(resolveRoomId(id));
}
