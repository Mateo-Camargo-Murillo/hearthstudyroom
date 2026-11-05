import type { Metadata } from "next";
import { Fraunces, Nunito } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const outfit = Nunito({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const appUrl = process.env.APP_URL?.trim() || "http://127.0.0.1:3457";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Hearth — a quiet room for deep work",
    template: "%s · Hearth",
  },
  description: "A cozy virtual study room with a faithful timer, ambient sound, and a record of the hours you keep. Free rooms, with Premium when you want more weather.",
  openGraph: {
    title: "Hearth — a quiet room for deep work",
    description: "Choose a room, start a timer that stays honest in the background, and keep a small list of what you came to do.",
    type: "website",
    locale: "en_CA",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hearth — a quiet room for deep work",
    description: "A cozy virtual study room with rooms, a timer, and weather you can hear.",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${outfit.variable} ${fraunces.variable}`}>
      <body className="min-h-dvh antialiased">
        <ThemeProvider>
          <TooltipProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
              Skip to content
            </a>
            {children}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
