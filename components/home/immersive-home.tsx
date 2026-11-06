"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RoomScene } from "@/components/study/room-scene";
import type { LifeMotion } from "@/components/study/midnight-life";

const links = [
  { href: "/study", label: "Rooms" },
  { href: "/dashboard", label: "My Progress" },
  { href: "/pricing", label: "Premium" },
];

export function ImmersiveHome() {
  const [signedIn, setSignedIn] = useState(false);
  const [motion, setMotion] = useState<LifeMotion>("on");

  useEffect(() => {
    void fetch("/api/me")
      .then((response) => response.json())
      .then((data: { user: unknown }) => setSignedIn(Boolean(data.user)))
      .catch(() => setSignedIn(false));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMotion("reduced");
  }, []);

  return (
    <main id="main" className="relative h-dvh overflow-hidden text-[#f6efe4]">
      <RoomScene roomId="rainy-bedroom" priority motion={motion} />
      <header className="absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-4 md:px-8">
        <Link href="/" className="font-heading text-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">Hearth</Link>
        <nav className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-full px-2 py-1 hover:bg-black/25">
              {link.label}
            </Link>
          ))}
          <Link href={signedIn ? "/account" : "/login"} className="rounded-full bg-[#f3e2c4]/90 px-3 py-1 text-[#2a1a10] hover:bg-[#f3e2c4]">
            {signedIn ? "Account" : "Login"}
          </Link>
        </nav>
      </header>
      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-8 md:px-10 md:pb-12">
        <p className="text-xs tracking-[0.22em] uppercase text-[#f6efe4]/85">Rainy Bedroom</p>
        <h1 className="mt-2 max-w-md font-heading text-4xl leading-tight text-[#fff8ee] drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] md:text-6xl">
          The lamp is already on.
        </h1>
        <Link
          href="/study"
          className="mt-5 inline-flex h-12 items-center rounded-full bg-[#e7c27a] px-6 font-heading text-lg text-[#2a160c] shadow-[0_10px_30px_rgba(0,0,0,0.35)] hover:bg-[#f0d08a]"
        >
          Enter Study Room
        </Link>
      </div>
    </main>
  );
}
