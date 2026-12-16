import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "uz.daywork.app",
  appName: "Daywork",
  webDir: "dist",
  backgroundColor: "#124830",
  android: { allowMixedContent: false },
  plugins: {
    SplashScreen: { launchShowDuration: 0, launchAutoHide: false, backgroundColor: "#124830", showSpinner: false },
    SystemBars: { insetsHandling: "css", style: "DARK" },
  },
};

export default config;
