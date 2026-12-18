import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FaceCheck, type FaceResult } from "./FaceCheck";

// E'lon joylash va ishni qabul qilishdan oldin yuzni tasdiqlash.
// askFace() oynani ochadi; tekshiruv o'tsa natijani, yopilsa null qaytaradi.
// Bir marta o'tgan tekshiruv 5 daqiqa amal qiladi (masalan internet uzilib qayta urinilganda).
const GRACE_MS = 5 * 60_000;
let last: FaceResult | null = null;
type Req = { reason: string; resolve: (r: FaceResult | null) => void };
let listener: ((r: Req) => void) | null = null;

export function askFace(reason: string): Promise<FaceResult | null> {
  if (last && Date.now() - Date.parse(last.at) < GRACE_MS) return Promise.resolve(last);
  if (!listener) return Promise.resolve(null);
  return new Promise((resolve) => listener!({ reason, resolve }));
}

export function FaceGateHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    listener = (r) => {
      setKey((k) => k + 1);
      setReq(r);
    };
    return () => {
      listener = null;
    };
  }, []);

  const close = (r: FaceResult | null) => {
    req?.resolve(r);
    setReq(null);
  };

  return (
    <Dialog open={!!req} onOpenChange={(o) => !o && close(null)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogTitle className="sr-only">Yuzni tasdiqlash</DialogTitle>
        <DialogDescription className="text-sm">{req?.reason}</DialogDescription>
        {req && (
          <FaceCheck
            key={key}
            onPassed={(r) => {
              last = r;
              setTimeout(() => close(r), 900);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
