import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin, Navigation } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { centerFor, googleMapsUrl, yandexMapsUrl, type GeoPoint } from "@/lib/mardikor";
import { cn } from "@/lib/utils";

// Free OpenStreetMap tiles via Leaflet: no API key or billing needed (Yandex/Google maps
// both require a paid key). "Open in Yandex / Google" buttons hand the route to those apps.
const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export type PinKind = "job" | "worker" | "me";
const PIN_COLOR: Record<PinKind, string> = { job: "#0f5132", worker: "#2aabee", me: "#f59e0b" };

function pinIcon(L: typeof Leaflet, kind: PinKind, label: string) {
  const c = PIN_COLOR[kind];
  return L.divIcon({
    className: "",
    iconSize: [30, 40],
    iconAnchor: [15, 38],
    popupAnchor: [0, -34],
    html: `<div title="${label}" style="position:relative;width:30px;height:40px">
      <svg viewBox="0 0 30 40" width="30" height="40"><path d="M15 39C15 39 28 24 28 14A13 13 0 0 0 2 14C2 24 15 39 15 39Z" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg></div>`,
  });
}

/** Loads Leaflet lazily so pages without a map stay light. */
function useLeaflet() {
  const [L, setL] = useState<typeof Leaflet | null>(null);
  useEffect(() => { let on = true; import("leaflet").then((m) => on && setL(m.default ?? m)); return () => { on = false; }; }, []);
  return L;
}

export function getCurrentPosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) { reject(new Error("unsupported")); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/**
 * Map where the user marks a place: "Joylashuvimni aniqlash" uses the phone's GPS,
 * or they tap / drag the pin by hand (works even if GPS permission is refused).
 */
export function LocationPicker({ value, onChange, region, className, hint }: {
  value?: GeoPoint; onChange: (p: GeoPoint) => void; region?: string; className?: string; hint?: string;
}) {
  const L = useLeaflet();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const marker = useRef<Leaflet.Marker | null>(null);
  const cb = useRef(onChange); cb.current = onChange;
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!L || !box.current || map.current) return;
    const start = value ?? centerFor(region);
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([start.lat, start.lng], value ? 16 : 12);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    const place = (p: GeoPoint) => {
      if (!marker.current) {
        marker.current = L.marker([p.lat, p.lng], { draggable: true, icon: pinIcon(L, "me", "Siz") }).addTo(m);
        marker.current.on("dragend", () => { const ll = marker.current!.getLatLng(); cb.current({ lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) }); });
      } else marker.current.setLatLng([p.lat, p.lng]);
    };
    if (value) place(value);
    m.on("click", (e: Leaflet.LeafletMouseEvent) => { const p = { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }; place(p); cb.current(p); });
    (m as unknown as { _place: typeof place })._place = place;
    map.current = m;
    setTimeout(() => m.invalidateSize(), 150);
    return () => { m.remove(); map.current = null; marker.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L]);

  // Move the view when the region changes and nothing is picked yet.
  useEffect(() => {
    if (map.current && !value) { const c = centerFor(region); map.current.setView([c.lat, c.lng], 12); }
  }, [region, value]);

  const locate = async () => {
    setLocating(true);
    try {
      const p = await getCurrentPosition();
      (map.current as unknown as { _place?: (p: GeoPoint) => void })?._place?.(p);
      map.current?.setView([p.lat, p.lng], 16);
      onChange(p);
      toast.success("Joylashuvingiz aniqlandi");
    } catch (e) {
      const denied = (e as GeolocationPositionError)?.code === 1;
      toast.error(denied ? "Joylashuvga ruxsat berilmadi. Xaritada joyingizni qo‘lda belgilang." : "Joylashuvni aniqlab bo‘lmadi. Xaritada joyingizni qo‘lda belgilang.");
    } finally { setLocating(false); }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Button type="button" variant="secondary" className="w-full" onClick={locate} disabled={locating}>
        {locating ? <Loader2 className="animate-spin" /> : <Crosshair />} Joylashuvimni aniqlash
      </Button>
      <div className="relative isolate overflow-hidden rounded-xl border">
        <div ref={box} className="h-64 w-full bg-muted" />
        {!L && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground"><Loader2 className="animate-spin" /></div>}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 shrink-0" />
        {value ? <>Joylashuv belgilandi. Aniqlashtirish uchun xaritaga bosing yoki belgini suring.</> : (hint ?? "Tugmani bosing yoki xaritada joyingizga bosing.")}
      </p>
    </div>
  );
}

export type MapPinData = { point: GeoPoint; label: string; kind: PinKind };

/** Read-only map with several labelled pins (work place, worker, you). */
export function PinsMap({ pins, className }: { pins: MapPinData[]; className?: string }) {
  const L = useLeaflet();
  const box = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(pins);
  useEffect(() => {
    if (!L || !box.current || pins.length === 0) return;
    const m = L.map(box.current, { scrollWheelZoom: false });
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    const ll = pins.map((p) => {
      L.marker([p.point.lat, p.point.lng], { icon: pinIcon(L, p.kind, p.label) }).addTo(m).bindTooltip(p.label, { permanent: true, direction: "top", offset: [0, -36] });
      return L.latLng(p.point.lat, p.point.lng);
    });
    if (ll.length === 1) m.setView(ll[0], 15); else m.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [40, 70], paddingBottomRight: [40, 30], maxZoom: 16 });
    setTimeout(() => m.invalidateSize(), 150);
    return () => { m.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, key]);
  if (pins.length === 0) return null;
  return (
    <div className={cn("relative isolate overflow-hidden rounded-xl border", className)}>
      <div ref={box} className="h-56 w-full bg-muted" />
    </div>
  );
}

/** Opens the place (or a route from `from`) in Yandex Maps / Google Maps. */
export function MapLinks({ to, from }: { to: GeoPoint; from?: GeoPoint }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant="secondary"><a href={yandexMapsUrl(to, from)} target="_blank" rel="noopener noreferrer"><Navigation /> Yandex xaritada</a></Button>
      <Button asChild size="sm" variant="secondary"><a href={googleMapsUrl(to, from)} target="_blank" rel="noopener noreferrer"><Navigation /> Google xaritada</a></Button>
    </div>
  );
}
