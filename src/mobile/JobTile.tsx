import { CalendarDays, MapPin, Users } from "lucide-react";
import { fmtDate, formatSum, type Job } from "@/lib/mardikor";

export function timeAgo(ms: number, now = Date.now()) {
  const m = Math.max(0, Math.round((now - ms) / 60000));
  if (m < 1) return "hozir";
  if (m < 60) return `${m} daq oldin`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return `${Math.round(h / 24)} kun oldin`;
}

/** Compact Material card for one job. */
export function JobTile({ job, onOpen, className = "" }: { job: Job; onOpen: () => void; className?: string }) {
  const left = job.slots - job.taken;
  return (
    <button onClick={onOpen} className={"w-full rounded-2xl border bg-card p-4 text-left shadow-sm transition active:scale-[0.985] active:bg-muted/60 " + className}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold">{job.type}</span>
        <span className="text-[11px] text-muted-foreground">{timeAgo(Date.parse(job.created_at))}</span>
      </div>
      <h3 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug">{job.title}</h3>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.district}</span>
        <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{fmtDate(job.date)}</span>
        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{left} ta bo‘sh</span>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <span className="font-display text-lg font-bold text-primary">{formatSum(job.pay)}</span>
        <span className="text-xs font-semibold text-primary">Batafsil ›</span>
      </div>
    </button>
  );
}

export const JobTileSkeleton = () => (
  <div className="rounded-2xl border bg-card p-4">
    <div className="skeleton h-5 w-24" /><div className="skeleton mt-3 h-4 w-4/5" /><div className="skeleton mt-2 h-3 w-1/2" /><div className="skeleton mt-4 h-6 w-28" />
  </div>
);
