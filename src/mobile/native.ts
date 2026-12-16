import { SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Toast } from "@capacitor/toast";
import { SplashScreen } from "@capacitor/splash-screen";
import { toast } from "sonner";
import { isNative } from "./env";

export { ImpactStyle, App };
/** Short vibration on taps (Android app only). */
export const haptic = (style: ImpactStyle = ImpactStyle.Light) => { if (isNative()) Haptics.impact({ style }).catch(() => {}); };
/** Android's own short "toast" in the app; a plain in-page toast in a browser. */
export const toastShort = (text: string) => {
  if (isNative()) Toast.show({ text, duration: "short", position: "bottom" }).catch(() => {});
  else toast(text);
};
/** Light status-bar icons on the green top bar, dark navigation-bar icons on the light bottom bar. */
export async function setupSystemBars() {
  if (!isNative()) return;
  try {
    await SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar });
    await SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar });
  } catch { /* older WebView */ }
}
export const hideSplash = () => { if (isNative()) SplashScreen.hide().catch(() => {}); };
