import { Link } from "react-router-dom";
import { Stars } from "./Stars";
import type { ReviewView } from "@/lib/reviews";
import { fmtDate } from "@/lib/mardikor";

/** Public list of reviews. `showTarget` adds "→ who was rated" (for the global feed). */
export function ReviewList({ items, showTarget, empty = "Hozircha izohlar yo‘q." }: { items: ReviewView[]; showTarget?: boolean; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-3">
      {items.map((r) => (
        <li key={r.id} className="rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Stars value={r.stars} size={14} />
            <Link to={`/u/${r.author_id}`} className="font-bold hover:underline">{r.fromName}</Link>
            {showTarget && <>→ <Link to={`/u/${r.target_id}`} className="font-semibold text-primary hover:underline">{r.toName}</Link></>}
            <span className="ml-auto text-xs text-muted-foreground">{fmtDate(r.created_at)}</span>
          </div>
          {r.comment && <p className="mt-2 whitespace-pre-line break-words text-sm">{r.comment}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{r.target_role === "worker" ? "Ishchi sifatida" : "Ish beruvchi sifatida"}{r.jobTitle && ` · ${r.jobTitle}`}</p>
        </li>
      ))}
    </ul>
  );
}
