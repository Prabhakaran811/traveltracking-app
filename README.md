# VT Holidays Driver

Use Node.js 22.13 or newer, Android Studio with Android SDK platform 35, and JDK 21 for Capacitor 7 and Gradle. Angular is standalone with Ionic UI and Capacitor plugins. There are no production credentials in the mobile package.

## Install and build

```powershell
cd mobile
npm ci
npm run typecheck
npm test
npm run build
npx cap sync android
npx cap open android
```

Use an Android emulator or device for the real auth, secure storage, GPS and SQLite flows. `npm run dev` serves browser markup for development. Browser sign-in and native features require the Android runtime. When using the emulator with the local backend:

```powershell
npx ng build --configuration development
npx cap sync android
npx cap run android
```

Only the debug app permits HTTP to the emulator host. Use HTTPS for a physical-device environment. For production regenerate the web assets with `npm run build` before Android sync.

## APK and release bundle

Set ANDROID_HOME to the installed SDK and JAVA_HOME to JDK 21. In android/ run `.\gradlew.bat :app:assembleDebug` for a development APK or `.\gradlew.bat :app:assembleRelease` for release compilation. Configure your release signing key privately in Android Studio before distribution. Keep signing files and SDK-local configuration out of Git.

Set the API URL and optional approved geocoder in src/environments. For launch, deploy the updated backend, grant customers to the correct vendors, then distribute the signed app. Use the [Driver application guide](../docs/DRIVER_MOBILE_APPLICATION.md) for permissions and [offline behavior](../docs/OFFLINE_SYNC_ARCHITECTURE.md) for operational limits.
