import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "uz.daywork.app",
  appName: "Daywork",
  webDir: "dist",
  backgroundColor: "#124830",
  android: {
    allowMixedContent: false,
  },
};

export default config;
