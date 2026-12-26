# Android build notes

The Android package is a Capacitor wrapper around the Vite/Three.js web game.

## CI pipeline
The GitHub Actions workflow `.github/workflows/android-apk.yml` runs TypeScript checks, creates the Vite production bundle, syncs the Capacitor Android project, runs Gradle `assembleDebug`, verifies the APK file, and uploads the APK artifact.

If a step fails, open the failed job in GitHub Actions and inspect that step's log. A green workflow is required before the APK artifact is available.

## Local build
Use Node.js 22, Java 21, and an installed Android SDK:

```sh
npm install
npm run lint
npm run build
npx cap add android   # only the first time
npx cap sync android
cd android
./gradlew --no-daemon assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

This is a debug/test APK. It is not signed for Play Store distribution. Test the app on real Android devices, including WebGL rendering, touch input, audio unlock, and memory use, before publishing.
