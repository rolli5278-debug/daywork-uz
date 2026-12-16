import { useId } from "react";
import { cn } from "@/lib/utils";

const D = "M10 15h8.5c10.5 0 17 6.8 17 17s-6.5 17-17 17H10z";
const W = "M35.5 22l4.6 21 4.4-13.5 4.4 13.5 4.6-21";

/**
 * Daywork monogram: a "D" with a rising sun inside (the "day") and a "W" (the "work").
 * Interactive: on hover / tap the sun rises, its rays light up and the W redraws itself.
 * The same artwork (static) is used for the home-screen icons in /public/icons.
 */
export function LogoMark({ size = 36, className, animated = true }: { size?: number; className?: string; animated?: boolean }) {
  const clip = useId().replace(/:/g, "") + "-d";
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Daywork" className={cn("dw-logo shrink-0", animated && "dw-logo-anim", className)}>
      <rect width="64" height="64" rx="16" className="fill-primary" />
      <clipPath id={clip}><path d={D} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <g className="dw-sun">
          <circle cx="22.5" cy="41" r="7.5" className="fill-accent" />
          <g className="dw-rays stroke-accent" strokeWidth="2.6" strokeLinecap="round">
            <path d="M22.5 30v-3M15.1 33.6l-2.1-2.1M29.9 33.6l2.1-2.1" />
          </g>
        </g>
      </g>
      <path d={D} fill="none" className="stroke-primary-foreground" strokeWidth="4.5" strokeLinejoin="round" />
      <path d={W} fill="none" className="dw-w stroke-accent" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("group flex items-center gap-2 font-display font-bold", className)}>
      <LogoMark size={34} />
      {!compact && <span className="tracking-tight">Daywork</span>}
    </span>
  );
}
