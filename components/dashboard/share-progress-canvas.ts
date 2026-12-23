import { formatShareMinutes, type ShareCardModel } from "@/lib/share-progress";

const BROWN = "#1c140f";
const BROWN_DEEP = "#120c09";
const GOLD = "#e7c27a";
const CREAM = "#f6efe4";
const MUTED = "rgba(246, 239, 228, 0.62)";
const BAR = "rgba(231, 194, 122, 0.88)";
const BAR_DIM = "rgba(231, 194, 122, 0.22)";

export function shareCardSize(format: ShareCardModel["format"]) {
  return format === "story" ? { width: 1080, height: 1920 } : { width: 1080, height: 1080 };
}

/** Draw the share card onto a canvas at native 1080px size. */
export function drawShareProgressCard(canvas: HTMLCanvasElement, model: ShareCardModel) {
  const { width, height } = shareCardSize(model.format);
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) return;

  const story = model.format === "story";
  const pad = story ? 88 : 72;
  const contentW = width - pad * 2;

  // Warm dark field with a soft gold wash.
  const wash = pen.createLinearGradient(0, 0, width, height);
  wash.addColorStop(0, BROWN_DEEP);
  wash.addColorStop(0.45, BROWN);
  wash.addColorStop(1, "#24180f");
  pen.fillStyle = wash;
  pen.fillRect(0, 0, width, height);

  const glow = pen.createRadialGradient(width * 0.5, height * 0.18, 40, width * 0.5, height * 0.2, width * 0.55);
  glow.addColorStop(0, "rgba(231, 194, 122, 0.18)");
  glow.addColorStop(1, "rgba(231, 194, 122, 0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, width, height);

  // Thin gold frame.
  pen.strokeStyle = "rgba(231, 194, 122, 0.35)";
  pen.lineWidth = 2;
  roundRect(pen, 36, 36, width - 72, height - 72, 28);
  pen.stroke();

  let y = pad + (story ? 40 : 12);

  pen.fillStyle = GOLD;
  pen.font = "600 42px Georgia, 'Times New Roman', serif";
  pen.fillText("Hearth", pad, y);
  y += 48;

  pen.fillStyle = MUTED;
  pen.font = "400 28px system-ui, sans-serif";
  pen.fillText(model.periodLabel, pad, y);
  y += story ? 56 : 44;

  if (model.displayName) {
    pen.fillStyle = CREAM;
    pen.font = "500 36px Georgia, 'Times New Roman', serif";
    pen.fillText(truncate(pen, model.displayName, contentW), pad, y);
    y += story ? 70 : 52;
  }

  pen.fillStyle = CREAM;
  pen.font = `600 ${story ? 120 : 96}px Georgia, 'Times New Roman', serif`;
  pen.fillText(formatShareMinutes(model.minutes), pad, y + (story ? 20 : 8));
  y += story ? 100 : 78;

  pen.fillStyle = MUTED;
  pen.font = "400 30px system-ui, sans-serif";
  pen.fillText("studied with focus", pad, y);
  y += story ? 72 : 56;

  // Stat chips
  const chips: { label: string; value: string }[] = [
    { label: "Sessions", value: String(model.completedSessions) },
    { label: "Streak", value: `${model.currentStreak}d` },
  ];
  if (model.period === "all" || model.period === "month") {
    if (model.longestStreak > 0) chips.push({ label: "Best streak", value: `${model.longestStreak}d` });
    if (model.averageFocusMinutes > 0) chips.push({ label: "Avg focus", value: `${model.averageFocusMinutes}m` });
  }
  if (model.completedTasks > 0 && (model.period === "all" || model.period === "week")) {
    chips.push({ label: "Tasks done", value: String(model.completedTasks) });
  }

  const chipW = (contentW - 24) / 2;
  const chipH = story ? 118 : 100;
  let chipX = pad;
  let chipY = y;
  chips.slice(0, 4).forEach((chip, index) => {
    if (index > 0 && index % 2 === 0) {
      chipX = pad;
      chipY += chipH + 18;
    }
    pen.fillStyle = "rgba(246, 239, 228, 0.06)";
    roundRect(pen, chipX, chipY, chipW, chipH, 22);
    pen.fill();
    pen.strokeStyle = "rgba(231, 194, 122, 0.22)";
    pen.lineWidth = 1.5;
    roundRect(pen, chipX, chipY, chipW, chipH, 22);
    pen.stroke();
    pen.fillStyle = MUTED;
    pen.font = "400 24px system-ui, sans-serif";
    pen.fillText(chip.label, chipX + 28, chipY + 40);
    pen.fillStyle = CREAM;
    pen.font = "600 40px Georgia, 'Times New Roman', serif";
    pen.fillText(chip.value, chipX + 28, chipY + 86);
    chipX += chipW + 24;
  });
  y = chipY + chipH + (story ? 64 : 48);

  // Activity graph
  pen.fillStyle = MUTED;
  pen.font = "400 26px system-ui, sans-serif";
  pen.fillText(model.activityLabel, pad, y);
  y += 28;

  const graphH = story ? 280 : 200;
  const graphTop = y;
  const bars = model.activity.length > 0 ? model.activity : [{ date: "—", minutes: 0 }];
  const max = Math.max(25, ...bars.map((d) => d.minutes));
  const gap = bars.length > 20 ? 4 : bars.length > 7 ? 8 : 14;
  const barW = Math.max(4, (contentW - gap * (bars.length - 1)) / bars.length);

  bars.forEach((day, index) => {
    const h = Math.max(day.minutes > 0 ? 10 : 4, (day.minutes / max) * (graphH - 16));
    const x = pad + index * (barW + gap);
    const by = graphTop + graphH - h;
    pen.fillStyle = day.minutes > 0 ? BAR : BAR_DIM;
    roundRect(pen, x, by, barW, h, Math.min(10, barW / 2));
    pen.fill();
  });
  y = graphTop + graphH + (story ? 72 : 52);

  // Phrase
  pen.fillStyle = GOLD;
  pen.font = `italic 500 ${story ? 40 : 34}px Georgia, 'Times New Roman', serif`;
  const phraseLines = wrapText(pen, `“${model.phrase}”`, contentW);
  for (const line of phraseLines) {
    pen.fillText(line, pad, y);
    y += story ? 52 : 44;
  }

  // Footer branding
  const footerY = height - pad - (story ? 20 : 8);
  pen.fillStyle = MUTED;
  pen.font = "400 26px system-ui, sans-serif";
  pen.fillText("hearthstudyroom.com", pad, footerY);
  pen.fillStyle = "rgba(231, 194, 122, 0.55)";
  pen.font = "500 24px Georgia, 'Times New Roman', serif";
  const brand = "Hearth";
  const brandW = pen.measureText(brand).width;
  pen.fillText(brand, width - pad - brandW, footerY);
}

export async function shareCardToBlob(model: ShareCardModel): Promise<Blob> {
  const canvas = document.createElement("canvas");
  drawShareProgressCard(canvas, model);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not render the progress card.");
  return blob;
}

function roundRect(pen: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  pen.beginPath();
  pen.moveTo(x + radius, y);
  pen.arcTo(x + w, y, x + w, y + h, radius);
  pen.arcTo(x + w, y + h, x, y + h, radius);
  pen.arcTo(x, y + h, x, y, radius);
  pen.arcTo(x, y, x + w, y, radius);
  pen.closePath();
}

function truncate(pen: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (pen.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && pen.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function wrapText(pen: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (pen.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}
