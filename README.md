# Spider'Alone

Spider'Alone is a mobile-first 3D action game built with **React, TypeScript, Vite and Three.js**. The Android app is packaged with **Capacitor**. This repository is not a Godot project and is not based on Xenia or emulator logs.

## Requirements
- Node.js 22+
- npm
- Java 21 and Android SDK (for local Android builds)

## Run on the web
```bash
npm install
npm run dev
``

## Validate and build
```bash
npm run lint
npm run build
``

## Build Android APK locally
```bash
npm install
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
``
The debug APK is created at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Automatic Android APK build
GitHub Actions workflow `.github/workflows/android-apk.yml` runs on pushes to `main`, pull requests, and manual dispatch. It:
1. Installs Node.js and Java.
2. Installs dependencies.
3. Runs TypeScript validation and the Vite production build.
4. Generates/synchronizes the Capacitor Android project.
5. Builds a debug APK with Gradle and uploads it as the `SpiderAlone-Android-APK` artifact.

Download the APK from **GitHub → Actions → latest successful run → Artifacts**. The workflow fails visibly at the validation/build step if a code or Android packaging error occurs; it does not label a failed build as successful.

## Game assets and licensing
The current playable prototype includes procedural Three.js city/game content. Optional external GLB assets must be added only with appropriate redistribution rights. The supplied city map documented in `CITY_MAP_IMPORT.md` is CC BY 4.0 and requires attribution. The character GLB described in `assets/characters/README.md` must not be redistributed unless you have permission. Keep source/license notices with any imported assets.

## Android release signing
The workflow currently produces an **unsigned debug/test APK artifact**, not a signed store release. A signed release requires a private keystore and repository Actions secrets configured separately. Never commit keystores or passwords.

## Compatibility
The Android APK is packaged as a Capacitor WebView app. Android/API compatibility and performance must be verified on physical devices; a successful CI build alone does not prove gameplay stability or performance on every phone.
