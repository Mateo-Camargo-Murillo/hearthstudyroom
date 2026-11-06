/** A bead of water running down glass: a fading tail, a rounded head, and a catchlight. */
export function drawGlassDrop(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  tail: number,
  alpha: number,
  lean = 0,
) {
  const head = Math.max(0.9, radius);
  const trail = Math.max(head * 1.8, tail);
  const tipX = x + lean;
  const neck = y - head * 0.9;

  pen.beginPath();
  pen.moveTo(tipX, y - trail);
  pen.bezierCurveTo(x + lean * 0.25 - head * 0.08, y - trail * 0.45, x - head * 0.35, neck, x - head, y);
  pen.bezierCurveTo(x - head * 1.05, y + head * 0.95, x + head * 1.05, y + head * 0.95, x + head, y);
  pen.bezierCurveTo(x + head * 0.35, neck, x + lean * 0.25 + head * 0.08, y - trail * 0.45, tipX, y - trail);
  pen.closePath();

  const body = pen.createLinearGradient(x, y - trail, x, y + head);
  body.addColorStop(0, "rgba(210, 224, 236, 0)");
  body.addColorStop(0.38, `rgba(196, 214, 228, ${alpha * 0.22})`);
  body.addColorStop(0.72, `rgba(220, 232, 242, ${alpha * 0.62})`);
  body.addColorStop(1, `rgba(176, 198, 214, ${alpha * 0.48})`);
  pen.fillStyle = body;
  pen.fill();

  pen.fillStyle = `rgba(255, 253, 248, ${Math.min(0.9, alpha * 0.85)})`;
  pen.beginPath();
  pen.ellipse(x - head * 0.28, y - head * 0.22, head * 0.28, head * 0.18, -0.5, 0, Math.PI * 2);
  pen.fill();
}
