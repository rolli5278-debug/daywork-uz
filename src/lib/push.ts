// Browser push notifications (Web Push). The service worker is public/sw.js.
import { publicSettings, rpc } from "./supabase";
import { disableNativeNotify, enableNativeNotify, isNative, nativeNotifyState } from "./native";

export type PushState = "on" | "off" | "denied" | "unsupported" | "ios-install";

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function urlB64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function registerServiceWorker() {
  // The Android app ships its files inside the APK, so it needs no offline cache.
  if (!("serviceWorker" in navigator) || import.meta.env.DEV || isNative()) return;
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(console.error); });
}

export async function pushState(): Promise<PushState> {
  if (isNative()) return nativeNotifyState();
  // iPhone/iPad only allow web push for apps added to the Home Screen.
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  await rpc("dw_save_push_sub", { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth });
}

/** Asks for permission and subscribes this device for the signed-in user. */
export async function enablePush(): Promise<PushState> {
  if (isNative()) return enableNativeNotify();
  const st = await pushState();
  if (st === "ios-install" || st === "unsupported" || st === "denied") return st;
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const { vapid_public } = await publicSettings();
  if (!vapid_public) throw new Error("Push xabarlar serverda hali sozlanmagan.");
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(vapid_public) }));
  await save(sub);
  return "on";
}

export async function disablePush() {
  if (isNative()) return disableNativeNotify();
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await rpc("dw_delete_push_sub", { p_endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
}

/** After sign-in on a device that already allowed push: attach the subscription to this user. */
export async function syncPush() {
  if (isNative()) return;
  try {
    if ((await pushState()) !== "on") return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await save(sub);
  } catch { /* not critical */ }
}
