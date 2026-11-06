/** Clear water on glass: a thin wet trail, a bright rim, and an empty centre. */
export function drawGlassDrop(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  tail: number,
  alpha: number,
  lean = 0,
) {
  const head = Math.max(0.85, radius);
  const trail = Math.min(Math.max(head * 1.15, tail), head * 2.4);
  const tipX = x + lean * 0.35;

  const streak = pen.createLinearGradient(tipX, y - trail, x, y - head * 0.15);
  streak.addColorStop(0, "rgba(220, 230, 238, 0)");
  streak.addColorStop(1, `rgba(232, 240, 246, ${alpha * 0.28})`);
  pen.strokeStyle = streak;
  pen.lineWidth = Math.max(0.35, head * 0.18);
  pen.lineCap = "round";
  pen.beginPath();
  pen.moveTo(tipX, y - trail);
  pen.quadraticCurveTo(x + lean * 0.15, y - trail * 0.45, x, y - head * 0.2);
  pen.stroke();

  // The middle stays clear so the room shows through. Only the edge catches light.
  const rim = pen.createRadialGradient(x, y + head * 0.08, head * 0.42, x, y, head);
  rim.addColorStop(0, "rgba(255, 255, 255, 0)");
  rim.addColorStop(0.58, "rgba(255, 255, 255, 0)");
  rim.addColorStop(0.8, `rgba(236, 244, 250, ${alpha * 0.42})`);
  rim.addColorStop(0.92, `rgba(255, 252, 246, ${alpha * 0.72})`);
  rim.addColorStop(1, "rgba(255, 255, 255, 0)");
  pen.fillStyle = rim;
  pen.beginPath();
  pen.arc(x, y, head, 0, Math.PI * 2);
  pen.fill();

  pen.fillStyle = `rgba(255, 255, 252, ${Math.min(0.75, alpha * 0.8)})`;
  pen.beginPath();
  pen.arc(x - head * 0.28, y - head * 0.3, Math.max(0.3, head * 0.14), 0, Math.PI * 2);
  pen.fill();
}
