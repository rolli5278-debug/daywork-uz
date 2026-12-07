import { useRef, useState, type ReactNode } from "react";
import { Loader2, ArrowDown } from "lucide-react";
import { haptic } from "./native";

const TRIGGER = 64;
/** Pull the page down from the top to reload it (like every Android app). */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown> | unknown; children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const startY = useRef<number | null>(null);
  const atTop = () => (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;
  return (
    <div
      onTouchStart={(e) => { if (!busy && atTop()) startY.current = e.touches[0]!.clientY; }}
      onTouchMove={(e) => {
        if (startY.current == null) return;
        const dy = e.touches[0]!.clientY - startY.current;
        if (dy > 0 && atTop()) setPull(Math.min(dy * 0.5, 90)); else if (dy <= 0) setPull(0);
      }}
      onTouchEnd={async () => {
        const go = pull >= TRIGGER; startY.current = null;
        if (!go) { setPull(0); return; }
        setBusy(true); setPull(TRIGGER * 0.75); haptic();
        try { await onRefresh(); } finally { setBusy(false); setPull(0); }
      }}
    >
      <div className="pointer-events-none flex justify-center overflow-hidden transition-[height] duration-200" style={{ height: pull > 4 || busy ? pull : 0 }} aria-hidden>
        <div className="mt-2 grid h-9 w-9 place-items-center rounded-full bg-card text-primary shadow-md ring-1 ring-border">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowDown className={"h-5 w-5 transition-transform " + (pull >= TRIGGER ? "rotate-180" : "")} />}
        </div>
      </div>
      {children}
    </div>
  );
}
