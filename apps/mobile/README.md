# Hoof & Yeet on phones and tablets

The private iOS and Android projects run the same offline game with the application ID `invalid.kiln.fury.offline`.

## Build and audit

From the workspace root with pinned dependencies installed, run

```sh
pnpm build:mobile
pnpm build:mobile audit
```

Sync builds the player and packages it for both systems. Audit compares each native copy with a fresh production build, checks the launcher, code, media and fonts, and follows the local Gradle and Swift package references. Sync again after reinstalling dependencies. Capacitor rewrites the installed plugins’ package manifests to refer to this project's local Swift package.

- Open `output/mobile-native/ios/App/App.xcodeproj` in Xcode or `output/mobile-native/android` in Android Studio. Follow the [Capacitor toolchain requirements](https://capacitorjs.com/docs/getting-started/environment-setup). Keep credentials and personal provisioning outside the source and sync.
- The player opens on `capacitor://localhost` on iOS and `https://localhost` on Android. Progress and settings stay on the device. A locked profile offers a retry.
- Edit templates under `apps/mobile`. Sync and `pnpm build:mobile clean` refuse to discard a changed native directory, including IDE files. Preserve local changes before replacing the generated directory.
- The launcher in `assets/source-art/arcade/launcher.png` was generated through the OpenAI Images API from the accompanying prompt. Android gets a resized copy during packaging.

## Local checks

```sh
node apps/mobile/tests/android.mjs
sh apps/mobile/tests/webkit/run.sh
sh apps/mobile/tests/focus/run.sh
bash apps/mobile/tests/profile/check.sh
bash apps/mobile/tests/recovery/run.sh
bash apps/mobile/tests/thermal/run.sh
bash apps/mobile/tests/haptics/run.sh
```

Run the first two after sync, one at a time. Android uses offline Chromium with the installed JavaScript bridge. The macOS WebKit check uses the iOS file handler, router, native JavaScript and Swift profile files. Both use isolated profiles and simulated OS callbacks. The remaining checks exercise native behavior, including renderer recovery, heat, power-saving settings and a simulated vibration motor. Use macOS with Swift and set `JAVA_HOME` to a JDK supporting Java 21.

## On-device acceptance

1. Cold launch in airplane mode. Finish a level, retry, terminate and continue. Verify Free Play leaves the campaign unchanged.
2. Rotate with two thumbs down. Inspect all four pads, safe areas, gestures and Back through practice, perks and pause. Verify the first fresh press survives a screen change.
3. Interrupt playback, switch headphone routes and return from the lock screen. Check mute, smooth stops and explicit Resume.
4. Exercise low memory, renderer loss and repeated failure. Check the profile survives with no duplicate award or second running WebView.
5. Record first input, presentation, frame pacing, memory and power in a sustained late fight. Match seed, buttons and device conditions. Follow the [device energy comparison](../../tooling/bench/fury/README.md#compare-energy-on-a-device) for measured trials.
6. Launch once with iOS Low Power Mode or Android Battery Saver already on. Toggle it while paused, rotate and resume. Check that the arena still fills the same space and both thumbs land on the same pads. The game should start at tier 2 or lower detail with power saving on. Critical heat takes priority. After switching power saving off, allow at least 30 seconds of stable play with spare frame time before each increase in detail. On a phone that keeps delivering 90 callbacks per second, check for 45 presentations per second with power saving on. Every callback still samples input.

The local checks leave native compilation, installation, physical device trials, distribution identities and signing open.
