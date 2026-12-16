import { useNavigate } from "react-router-dom";
import { Bell, BellRing, CheckCheck, MessageCircle, Briefcase, CheckCircle2, LifeBuoy } from "lucide-react";
import { BottomSheet } from "@/components/ui/sheet";
import { useSession } from "@/lib/session";
import { fmtDateTime } from "@/lib/mardikor";
import { rpc } from "@/lib/supabase";
import { haptic } from "./native";

const iconFor = (kind: string) => kind === "message" ? MessageCircle : kind === "done" ? CheckCircle2 : kind === "job" || kind === "accept" ? Briefcase : kind === "ticket" ? LifeBuoy : Bell;

/** Bell with an unread badge for the top app bar, and the list of notifications as a bottom sheet. */
export function NotificationsButton({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { unread } = useSession();
  return (
    <button aria-label="Bildirishnomalar" onClick={() => { haptic(); onOpenChange(true); }} className="relative grid h-12 w-12 place-items-center rounded-full active:bg-white/15">
      {unread > 0 ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
      {unread > 0 && <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-foreground">{unread > 99 ? "99+" : unread}</span>}
    </button>
  );
}

export function NotificationsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { notifications, unread, reloadCounts } = useSession();
  const nav = useNavigate();
  const go = async (id: number, link: string) => {
    onOpenChange(false);
    await rpc("dw_mark_notifications_read", { p_ids: [id] }).catch(() => {});
    reloadCounts();
    nav(link);
  };
  const readAll = async () => { await rpc("dw_mark_notifications_read", {}).catch(() => {}); reloadCounts(); };
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Bildirishnomalar" description={unread > 0 ? `${unread} ta yangi` : "Hammasi o‘qilgan"}>
      {unread > 0 && (
        <button onClick={readAll} className="flex items-center gap-1.5 text-sm font-semibold text-primary"><CheckCheck className="h-4 w-4" /> Hammasini o‘qildi deb belgilash</button>
      )}
      {notifications.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Hozircha bildirishnoma yo‘q. Yangi ish chiqqanda shu yerda ko‘rasiz.</p>}
      <ul className="-mx-2 max-h-[55dvh] divide-y overflow-y-auto">
        {notifications.map((n) => {
          const Icon = iconFor(n.kind);
          return (
            <li key={n.id}>
              <button onClick={() => go(n.id, n.link)} className={"flex w-full items-start gap-3 px-2 py-3 text-left active:bg-muted " + (!n.read_at ? "bg-accent/10" : "")}>
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className={"block leading-snug " + (!n.read_at ? "font-bold" : "font-medium")}>{n.title}</span>
                  {n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{n.body}</span>}
                  <span className="mt-0.5 block text-xs text-muted-foreground">{fmtDateTime(n.created_at)}</span>
                </span>
                {!n.read_at && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />}
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
