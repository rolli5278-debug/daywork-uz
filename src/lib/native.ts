// Android app (Capacitor) helpers. On the web every function here is a no-op.
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";

export const isNative = () => Capacitor.isNativePlatform();

const KEY = "daywork-native-notify";
let active = true;

function flag(v?: boolean) {
  try {
    if (v === undefined) return localStorage.getItem(KEY) !== "0";
    localStorage.setItem(KEY, v ? "1" : "0");
  } catch { /* ignore */ }
  return v ?? true;
}

export type NativeNotifyState = "on" | "off" | "denied";

export async function nativeNotifyState(): Promise<NativeNotifyState> {
  const p = await LocalNotifications.checkPermissions();
  if (p.display === "denied") return "denied";
  if (p.display !== "granted") return "off";
  return flag() ? "on" : "off";
}

export async function enableNativeNotify(): Promise<NativeNotifyState> {
  const p = await LocalNotifications.requestPermissions();
  if (p.display !== "granted") return p.display === "denied" ? "denied" : "off";
  flag(true);
  return "on";
}

export function disableNativeNotify() { flag(false); }

let nextId = 1;
/** Shows a system notification (used while the app is in the background or on another screen). */
export async function nativeNotify(n: { id: number; title: string; body: string; link: string }) {
  if (!isNative() || !flag()) return;
  if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
  await LocalNotifications.schedule({
    notifications: [{ id: (n.id % 2_000_000_000) || nextId++, title: n.title, body: n.body, extra: { link: n.link }, smallIcon: "ic_stat_daywork", iconColor: "#124830" }],
  });
}

export const appInForeground = () => active;

/** Back button, notification taps and app state. `go` navigates inside the app. */
let started = false;
export function initNative(go: (path: string) => void, mobileUi = false) {
  if (!isNative() || started) return;
  started = true;
  // Like the installed web app: open on the role / sign-in screen, not the landing page.
  if (!mobileUi && location.pathname === "/") go("/rol?source=app");
  App.addListener("appStateChange", ({ isActive }) => { active = isActive; });
  // The mobile UI has its own back-button logic (see mobile/MobileShell.tsx).
  if (!mobileUi) App.addListener("backButton", ({ canGoBack }) => { if (canGoBack) history.back(); else App.exitApp(); });
  LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const link = (a.notification.extra as { link?: string } | undefined)?.link;
    if (link) go(link);
  });
}
