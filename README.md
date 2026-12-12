# Personal Tracker — React Native

React Native (Expo) mobile app for [Personal Tracker](https://github.com/Kalai-2610/personal-tracker-ui), styled after `https://tracker2k1.netlify.app`, with a GitHub Actions workflow that builds Android (`.apk`) and iOS (`.app`) artifacts on every push to `main`.

## Local Development

```bash
npm install
npx expo start
```

## GitHub Actions (Android APK & iOS)

1. Push the contents of this archive (including `.github/workflows/build-mobile.yml`) to the `main` branch of your GitHub repository.
2. Open the **Actions** tab in GitHub — **Build React Native Android APK & iOS App** runs automatically on every push to `main`.
3. Download the artifacts from the workflow run:
   - `personal-tracker-android-apk` (`app-debug.apk`)
   - `personal-tracker-ios-unsigned` (`PersonalTracker-iOS-unsigned.zip`; add Apple Developer signing certificates to export a signed `.ipa`).
