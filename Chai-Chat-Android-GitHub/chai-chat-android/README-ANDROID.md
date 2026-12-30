# Chai Chat - Android Version

This is a hybrid Android app built with **Capacitor**, using the same HTML/JS/CSS as the desktop version (including the improved animations).

## Prerequisites
1. Node.js (LTS)
2. Android Studio (with Android SDK)
3. Java 17

## Setup & Build

1. Install dependencies:
   ```bash
   cd chai-chat-android
   npm install
   ```

2. Add the Android platform (only once):
   ```bash
   npx cap add android
   ```

3. **Important: Add permissions** for calls (camera + microphone).
   Open `android/app/src/main/AndroidManifest.xml` and add these lines inside the `<manifest>` tag (before `<application>`):

   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
   <uses-feature android:name="android.hardware.camera" android:required="false" />
   <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
   ```

4. Sync the web assets:
   ```bash
   npx cap sync android
   ```

5. Open in Android Studio and build/run:
   ```bash
   npx cap open android
   ```
   Then in Android Studio: Build → Build Bundle(s) / APK(s) → Build APK(s).

## Notes
- The app uses the same Supabase backend. Put your keys in `www/config.js` before building.
- Animations and UI from the improved desktop version are included.
- Calls use WebRTC (`getUserMedia`). The permission prompts will appear on first use.
- For production, consider signing the APK and setting a proper app icon (replace the default one in Android Studio).
- If you update the web files later, run `npx cap sync android` again.

## Quick test on emulator or device
After `npx cap open android`, select a device/emulator and press the Run button.
