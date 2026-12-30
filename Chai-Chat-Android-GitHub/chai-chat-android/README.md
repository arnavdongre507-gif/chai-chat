# Chai Chat – Android (GitHub Actions build)

Build the Android APK automatically on GitHub. No Android Studio required on your computer.

## How to use

1. Create a new GitHub repository (public or private).
2. Upload / push this entire folder to the repo (including `.github/`, `www/`, `package.json`, `capacitor.config.json`).
3. Make sure your Supabase URL and key are correct in `www/config.js`.
4. Push to the `main` (or `master`) branch, or go to the **Actions** tab and run the “Build Android APK” workflow manually.

The workflow will:
- Install dependencies
- Add the Android platform
- Inject camera/microphone/internet permissions
- Build a debug APK
- Upload the APK as an artifact

### Download the APK
1. Go to your repo → **Actions** tab
2. Open the latest successful run
3. Download the `chai-chat-debug-apk` artifact
4. Unzip it and install `app-debug.apk` on your Android phone (enable “Install unknown apps” if needed)

## Notes
- This produces a **debug** APK (fine for testing). For a signed release APK you would need to add a keystore (not included here).
- Calls need camera + microphone permission (already added by the workflow).
- The improved animations from the desktop version are included.
- If you update any file in `www/`, just push again — a new APK will be built.

## Local testing (optional)
If you ever want to build locally later:
```bash
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```
