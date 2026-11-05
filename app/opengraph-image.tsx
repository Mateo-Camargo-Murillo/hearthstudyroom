import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#2a211c",
          color: "#f6efe4",
          padding: 72,
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: 6 }}>HEARTH</div>
        <div style={{ fontSize: 76, lineHeight: 1.05, maxWidth: 860 }}>A quiet room for deep work.</div>
        <div style={{ fontSize: 28, opacity: 0.8 }}>Rooms, a faithful timer, and weather you can hear.</div>
      </div>
    ),
    size,
  );
}
