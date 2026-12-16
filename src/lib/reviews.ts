// Ratings, public reviews and complaints (stored in Supabase).
import { people, q, sb, type Person } from "./supabase";

export type RatedRole = "worker" | "employer";
export type Review = {
  id: string; acceptance_id: string; job_id: string; author_id: string; target_id: string; target_role: RatedRole;
  stars: number; comment: string; hidden: boolean; created_at: string;
};
/** Review with names / job title filled in for display. */
export type ReviewView = Review & { fromName: string; toName: string; jobTitle: string };

export type ComplaintStatus = "new" | "resolved" | "rejected";
export type Complaint = {
  id: string; acceptance_id: string; job_id: string; author_id: string; target_id: string;
  reason: string; text: string; status: ComplaintStatus; admin_note: string; handled_by: string | null; created_at: string;
};

export const MAX_COMMENT = 500;
export const COMPLAINT_REASONS = [
  "Ishga kelmadi", "To‘lov qilinmadi yoki kam to‘landi", "Qo‘pol muomala", "Ish sifati past",
  "Shartlar e’londagidan farq qildi", "Firibgarlik", "Boshqa",
];

export type Stats = {
  id: string; avg: number; count: number; worker_avg: number; worker_count: number;
  employer_avg: number; employer_count: number; confirmed_complaints: number;
};
export const emptyStats = (id: string): Stats => ({ id, avg: 0, count: 0, worker_avg: 0, worker_count: 0, employer_avg: 0, employer_count: 0, confirmed_complaints: 0 });

export async function statsFor(ids: string[]): Promise<Record<string, Stats>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return {};
  const rows = await q(sb.from("dw_person_stats").select("*").in("id", uniq));
  return Object.fromEntries((rows as Stats[]).map((s) => [s.id, s]));
}

/** Adds author/target names and job titles. Reviews by/for blocked people are dropped. */
export async function withNames(list: Review[]): Promise<ReviewView[]> {
  const [ps, jobs] = await Promise.all([
    people(list.flatMap((r) => [r.author_id, r.target_id])),
    list.length ? q(sb.from("dw_jobs").select("id,title").in("id", [...new Set(list.map((r) => r.job_id))])) : Promise.resolve([]),
  ]);
  const titles = Object.fromEntries((jobs as { id: string; title: string }[]).map((j) => [j.id, j.title]));
  return list
    .filter((r) => ps[r.author_id] && ps[r.target_id] && !ps[r.author_id]!.blocked && !ps[r.target_id]!.blocked)
    .map((r) => ({ ...r, fromName: ps[r.author_id]!.name, toName: ps[r.target_id]!.name, jobTitle: titles[r.job_id] ?? "" }));
}

export async function publicReviews(opts: { targetId?: string; limit?: number } = {}): Promise<ReviewView[]> {
  let qb = sb.from("dw_reviews").select("*").eq("hidden", false).order("created_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.targetId) qb = qb.eq("target_id", opts.targetId);
  return withNames((await q(qb)) as Review[]);
}

export type RankRow = { id: string; name: string; avg: number; count: number; person: Person };
/** Public leaderboard for one role, best rated first. */
export async function leaderboard(role: RatedRole): Promise<RankRow[]> {
  const col = role === "worker" ? "worker" : "employer";
  const rows = (await q(sb.from("dw_person_stats").select("*").gt(`${col}_count`, 0).order(`${col}_avg`, { ascending: false }).limit(50))) as Stats[];
  const ps = await people(rows.map((r) => r.id));
  return rows
    .filter((r) => ps[r.id])
    .map((r) => ({ id: r.id, name: ps[r.id]!.name, person: ps[r.id]!, avg: role === "worker" ? r.worker_avg : r.employer_avg, count: role === "worker" ? r.worker_count : r.employer_count }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count);
}

export const fmtAvg = (n: number) => n.toFixed(1).replace(".", ",");
