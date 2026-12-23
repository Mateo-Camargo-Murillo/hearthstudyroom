"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { drawShareProgressCard, shareCardToBlob } from "@/components/dashboard/share-progress-canvas";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { loadGuest } from "@/lib/guest-store";
import {
  buildShareCardModel,
  periodLabel,
  shareSiteUrl,
  type ShareFormat,
  type SharePeriod,
} from "@/lib/share-progress";
import type { Goals, StudySession, Task } from "@/lib/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goals: Goals;
};

const PERIODS: SharePeriod[] = ["today", "week", "month", "all"];
const FORMATS: { id: ShareFormat; label: string; hint: string }[] = [
  { id: "story", label: "Story", hint: "1080 × 1920" },
  { id: "square", label: "Post", hint: "1080 × 1080" },
];

export function ShareProgressDialog({ open, onOpenChange, goals }: Props) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [period, setPeriod] = useState<SharePeriod>("week");
  const [format, setFormat] = useState<ShareFormat>("square");
  const [showName, setShowName] = useState(true);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [sessions, setSessions] = useState<StudySession[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState<"download" | "copy" | "share" | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      setLoadError(null);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      try {
        const me = (await fetch("/api/me").then((r) => r.json())) as {
          user: { displayName?: string } | null;
        };
        if (cancelled) return;
        setDisplayName(me.user?.displayName?.trim() || null);
        if (!me.user) {
          const guest = loadGuest();
          setSessions(guest.sessions);
          setTasks(guest.tasks);
          return;
        }
        const response = await fetch("/api/sessions");
        if (!response.ok) {
          setLoadError("Study history could not be loaded for sharing.");
          setSessions([]);
          return;
        }
        const payload = (await response.json()) as { sessions: StudySession[]; tasks: Task[] };
        if (cancelled) return;
        setSessions(payload.sessions);
        setTasks(payload.tasks);
        void timeZone;
      } catch {
        if (!cancelled) setLoadError("Study history could not be loaded for sharing.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);

  const model = useMemo(() => {
    if (!sessions) return null;
    return buildShareCardModel({
      sessions,
      tasks,
      goals,
      timeZone,
      period,
      format,
      showName,
      displayName,
    });
  }, [sessions, tasks, goals, timeZone, period, format, showName, displayName]);

  useEffect(() => {
    if (!model || !previewRef.current) return;
    drawShareProgressCard(previewRef.current, model);
  }, [model]);

  async function withBlob(kind: "download" | "copy" | "share", run: (blob: Blob, file: File) => Promise<void>) {
    if (!model) return;
    setBusy(kind);
    try {
      const blob = await shareCardToBlob(model);
      const file = new File([blob], `hearth-progress-${model.period}.png`, { type: "image/png" });
      await run(blob, file);
    } catch {
      toast("The progress card could not be created.");
    } finally {
      setBusy(null);
    }
  }

  async function downloadCard() {
    await withBlob("download", async (blob) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `hearth-progress-${period}.png`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast("Progress card downloaded.");
    });
  }

  async function copyLink() {
    setBusy("copy");
    try {
      await navigator.clipboard.writeText(shareSiteUrl());
      toast("Website link copied.");
    } catch {
      toast("The link could not be copied.");
    } finally {
      setBusy(null);
    }
  }

  async function nativeShare() {
    await withBlob("share", async (blob, file) => {
      const url = shareSiteUrl();
      const canFiles = typeof navigator.canShare === "function" ? navigator.canShare({ files: [file] }) : false;
      if (typeof navigator.share === "function" && canFiles) {
        await navigator.share({
          files: [file],
          title: "My Hearth progress",
          text: `Studying with Hearth — ${url}`,
        });
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Hearth", text: "Studying with Hearth", url });
        return;
      }
      // Desktop fallback: download when native share is unavailable.
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = file.name;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
      toast("Sharing isn’t available here — downloaded the image instead.");
    });
  }

  const previewClass =
    format === "story"
      ? "mx-auto aspect-[9/16] w-full max-w-[220px] rounded-2xl bg-[#120c09] shadow-lg"
      : "mx-auto aspect-square w-full max-w-[260px] rounded-2xl bg-[#120c09] shadow-lg";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" aria-describedby="share-progress-desc">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">Share Progress</DialogTitle>
          <DialogDescription id="share-progress-desc">
            A quiet card from your real focus time. Your email stays private.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Range</p>
            <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border p-1">
              {PERIODS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`rounded-xl px-1.5 py-2 text-xs ${period === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  onClick={() => setPeriod(item)}
                >
                  {periodLabel(item)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs text-muted-foreground">Format</p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-border p-1">
              {FORMATS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`rounded-xl px-2 py-2 text-left text-xs ${format === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  onClick={() => setFormat(item.id)}
                >
                  <span className="block font-medium">{item.label}</span>
                  <span className="opacity-80">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-border px-3 py-2.5 text-sm">
            <span>Show my name on the card</span>
            <Switch checked={showName} onCheckedChange={setShowName} aria-label="Show name on card" />
          </label>

          <div className="rounded-3xl border border-border bg-muted/40 p-4">
            {loadError && <p className="mb-3 text-sm text-destructive">{loadError}</p>}
            {!sessions && !loadError && <p className="text-sm text-muted-foreground">Preparing your card…</p>}
            {model && (
              <canvas
                ref={previewRef}
                className={previewClass}
                style={{ width: "100%", height: "auto" }}
                aria-label="Progress card preview"
              />
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-stretch">
          <Button type="button" variant="outline" className="flex-1" disabled={!model || busy !== null} onClick={() => void copyLink()}>
            <Link2 className="size-4" />
            {busy === "copy" ? "Copying…" : "Copy link"}
          </Button>
          <Button type="button" variant="outline" className="flex-1" disabled={!model || busy !== null} onClick={() => void downloadCard()}>
            <Download className="size-4" />
            {busy === "download" ? "Saving…" : "Download PNG"}
          </Button>
          <Button type="button" className="flex-1" disabled={!model || busy !== null} onClick={() => void nativeShare()}>
            <Share2 className="size-4" />
            {busy === "share" ? "Sharing…" : "Share"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
