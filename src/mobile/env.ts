import { Capacitor } from "@capacitor/core";

/** True inside the Android app (Capacitor). */
export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

const KEY = "ui_mode";
/** `?ui=mobile` turns the mobile interface on in a normal browser (for previews); `?ui=web` turns it off. */
export function initUiMode() {
  try {
    const q = new URLSearchParams(location.search).get("ui");
    if (q === "mobile") localStorage.setItem(KEY, "mobile");
    if (q === "web") localStorage.removeItem(KEY);
  } catch { /* storage unavailable */ }
}
/** The separate mobile interface is used in the app, and in a browser when switched on with ?ui=mobile. */
export const isMobileUI = () => {
  if (isNative()) return true;
  try { return localStorage.getItem(KEY) === "mobile"; } catch { return false; }
};
