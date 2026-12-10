import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "com.vtholidays.driver",
  appName: "VT Holidays Driver",
  webDir: "dist/browser",
  plugins: {
    SplashScreen: { launchShowDuration: 1200, backgroundColor: "#F0F6FF" },
  },
};
export default config;
