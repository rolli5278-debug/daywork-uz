import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { enablePush, pushState, type PushState } from "@/lib/push";
import { cn } from "@/lib/utils";

const KEY = "daywork-push-prompt-hidden";

export async function turnOnPush(setState?: (s: PushState) => void) {
  try {
    const s = await enablePush();
    setState?.(s);
    if (s === "on") toast.success("Push xabarlar yoqildi. Yangi ishlar va xabarlar haqida darhol bilasiz.");
    else if (s === "denied") toast.error("Brauzer bildirishnomalarni bloklagan. Sayt sozlamalaridan ruxsat bering.");
    else if (s === "ios-install") toast("iPhone’da avval ilovani ish stoliga qo‘shing: Ulashish → “Ekranga qo‘shish”.");
    else if (s === "unsupported") toast.error("Bu brauzer push xabarlarni qo‘llab-quvvatlamaydi.");
  } catch (e) {
    toast.error((e as Error).message);
  }
}

/** Invitation to turn on push notifications (new jobs, chat messages). Hidden once on or dismissed. */
export function PushPrompt({ className }: { className?: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } });
  useEffect(() => { pushState().then(setState).catch(() => setState("unsupported")); }, []);
  if (hidden || !state || state === "on" || state === "unsupported" || state === "denied") return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } };
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border border-accent/60 bg-accent/15 p-4 text-sm", className)}>
      <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <b>Yangi ish chiqqanda darhol xabar oling</b>
        {state === "ios-install" ? (
          <p className="mt-1 text-muted-foreground">iPhone/iPad’da push xabarlar faqat ish stoliga qo‘shilgan ilovada ishlaydi: Safari’da <Share className="inline h-3.5 w-3.5" /> “Ulashish” → “Ekranga qo‘shish” (Add to Home Screen), so‘ng Daywork’ni o‘sha belgidan oching.</p>
        ) : (
          <>
            <p className="mt-1 text-muted-foreground">Hududingizda yangi zayavka joylansa yoki chatda xabar kelsa, telefoningizga bildirishnoma keladi.</p>
            <Button size="sm" className="mt-3" onClick={() => turnOnPush(setState)}>Bildirishnomalarni yoqish</Button>
          </>
        )}
      </div>
      <button onClick={hide} className="text-muted-foreground hover:text-foreground" aria-label="Yopish"><X className="h-4 w-4" /></button>
    </div>
  );
}
