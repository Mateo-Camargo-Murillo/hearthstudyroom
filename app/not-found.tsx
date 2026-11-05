import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="text-sm tracking-[0.18em] text-muted-foreground uppercase">404</p>
        <h1 className="mt-2 font-heading text-4xl">This room is dark.</h1>
        <p className="mt-3 text-muted-foreground">That page is not part of the house.</p>
        <Button className="mt-6 h-11" asChild><Link href="/">Back to the door</Link></Button>
      </div>
    </main>
  );
}
