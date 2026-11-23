import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/sounds/:path*",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
    ];
  },
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  images: {
    // 2560 sits between the defaults so a large monitor is not handed a 2048 plate and asked to stretch it.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 2560, 3840],
    qualities: [75, 80],
    formats: ["image/webp"],
  },
};

export default nextConfig;
