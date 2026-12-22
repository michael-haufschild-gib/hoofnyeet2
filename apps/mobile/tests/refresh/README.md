# Android lab check for a seamless 60 Hz hint

This separate, test-only APK starts the installed private game. Each invocation restarts its process. Use only an idle lab phone with no personal data and a matching private test certificate. Keep production signing keys and devices out of this procedure. The probe declares no launcher or permissions and runs inside the game process with its privileges. Use only a reviewed local test APK. It cannot qualify energy or prove physical scanout.

## Prepare

Set `JAVA_HOME` to the workspace JDK. From the repository root, the first command runs synthetic eligibility and ownership tests with no SDK or phone. The optional second step uses the shared SDK at `ANDROID_HOME`. It accepts platform 37.0 or 37 and uses build tools 36.0.0 by default. Set `BUILD_TOOLS` to an absolute directory to select another installed version.

```sh
sh apps/mobile/tests/refresh/run.sh
lab=$(mktemp -d)
sh apps/mobile/tests/refresh/run.sh "$lab/probe.apk"
```

For the device step, supply the same lab keystore used for the installed `invalid.kiln.fury.offline` APK. Require an exact match of all signer certificate SHA-256 digests before installing anything. Record both APK hashes. Keep `SERIAL` pinned to the test handset. If the private APK or matching test key is unavailable, stop here.

```sh
"$BUILD_TOOLS/apksigner" sign --ks "$LAB_KEYSTORE" --out "$lab/signed.apk" "$lab/probe.apk"
"$BUILD_TOOLS/apksigner" verify --print-certs "$LAB_GAME_APK"
"$BUILD_TOOLS/apksigner" verify --print-certs "$lab/signed.apk"
shasum -a 256 "$LAB_GAME_APK" "$lab/signed.apk"
```

## Compare

Use a physical API 31+ phone already running at 144 Hz. Repeat separately at 90, 120 and, where available, 165 Hz. Do not change settings to obtain a result. For each command enter **Free Play → Level 1** by hand and keep playing the same opening for about six seconds. Use the same orientation, volume, in-game sound, brightness, touch pattern and cool starting state. Allow the device to settle between runs. Repeat in reverse order. Keep each receipt with the device, OS and WebView versions. Install and remove only the test APK.

```sh
probe=invalid.kiln.refresh/.RefreshProbe
adb -s "$SERIAL" install -t "$lab/signed.apk"
adb -s "$SERIAL" shell am instrument -w -e arm control "$probe"
adb -s "$SERIAL" shell am instrument -w -e arm request "$probe"
adb -s "$SERIAL" uninstall invalid.kiln.refresh
rm -f "$lab/probe.apk" "$lab/signed.apk" "$lab/signed.apk.idsig"
rmdir "$lab"
```

Require native and WebView callbacks at the source mode in both baselines. A 144 Hz screen can draw gameplay at 72 fps, and 165 Hz at 82.5 fps. Those draw rates cannot establish the callback rate. A capped or drifting baseline is inconclusive.

The control makes no window request. The request arm selects the one advertised 60-family value exactly. Existing preferences, ambiguous alternatives, multiple resolutions, known adaptive displays, power saving, non-nominal heat and unstable callback rates disqualify the trial. A skip is useful evidence.

Read `before` and `after` separately. Each reports the app-visible mode, app refresh and rates from 48 Android Choreographer and 48 WebView animation intervals. These samples measure callback delivery. Game draws require separate evidence. `observedChanges` counts sampled mode-ID changes and can miss brief switches. A credible response requires a stable high-rate control, `result=complete`, `observed=target reported`, both clocks following the target, exactly one observed switch, unchanged resolution and `cleanup=restored`. `unchanged` means no response during this window. Reject other or inconclusive outcomes. Inspect for flashes and repeat with a pause, focus loss or rotation after the vote to check cleanup.

Keep this experiment separate from the matched 60 fps release measurement. The APK is identical across arms, Free Play seeds vary, and sampling adds work. Do not manufacture different build IDs, matching gameplay logs or power records.

[Android instrumentation and signing](https://source.android.com/docs/core/tests/development/instr-app-e2e) · [Seamless alternatives](<https://developer.android.com/reference/android/view/Display.Mode#getAlternativeRefreshRates()>) · [Window preference](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#preferredRefreshRate)
