# Offline desktop player

The renderer mounts the same `@game/fury` entry as the web player. The packaged app opens `fury://game/` from its local `player/` directory. It needs no server or store account.

## Build and verify

Run these commands from the workspace root with the same dependencies as the web game.

```sh
pnpm build:player --target desktop
pnpm build:player audit --target desktop
node tooling/build/check-dist.mjs output/desktop/app/player
```

The first command assembles the game in `output/desktop/app/`. Keep `output/desktop/receipt.json` alongside it for local checks. The audit rebuilds in memory, checks the current rules, file identities, rendered modules and build inputs, then compares the installed bytes. Use the same Node version and platform to reproduce the receipt. A changed or unrecognized folder blocks replacement. Move it aside for inspection before rebuilding.

For a local launch on macOS with the official [Electron 45.8.2 runtime](https://github.com/electron/electron/releases/tag/v45.8.2), set `FURY_ELECTRON` to the absolute path of that runtime’s `Electron.app/Contents/MacOS/Electron`. Keep that runtime separate from the app folder.

```sh
profile="$(mktemp -d)"
"$FURY_ELECTRON" "$PWD/output/desktop/app" --user-data-dir="$profile"
```

Quit the game and repeat the second line with the same profile to check that controls and progress survive. These are development builds. Store signing, notarization and Steam services are separate release steps.

## Rehearse an installed layout

Use an unmodified [Electron 45.8.2 ZIP](https://github.com/electron/electron/releases/tag/v45.8.2). Set `target` to `darwin-arm64`, `darwin-x64` or `win32-x64` and use the corresponding archive. Run these commands on the build machine after verifying the desktop player.

```sh
target=darwin-arm64
export FURY_ELECTRON_ZIP="$HOME/Downloads/electron-v45.8.2-$target.zip"
node tooling/desktop/cli.mjs build --target "$target"
node tooling/desktop/cli.mjs audit --target "$target"
```

Each command checks the pinned archive digest, verifies the current player and inspects the full runtime tree. Keep the complete `output/desktop-dev/<target>/runtime/` directory together, including the license files. For an Apple Silicon Mac launch with a disposable profile, run

```sh
profile="$(mktemp -d)"
output/desktop-dev/darwin-arm64/runtime/Electron.app/Contents/MacOS/Electron --user-data-dir="$profile"
```

On Windows, launch `runtime\electron.exe` with `--user-data-dir` pointing to a separate empty absolute directory. The Mac menu shortcut Control–Command–F fills the current display. The green window button retains the system’s full-screen mode. Windows uses F11.

After closing the game, `node tooling/desktop/cli.mjs clean --target "$target"` removes that target only if its receipt matches the installed files. Progress stays in the profile. Clean a prior rehearsal before rebuilding the same target.

Use these stock runtimes only for private development. Replacing the demo resources changes the app bundle, so the game still needs its own distribution signing and macOS notarization.

### Universal Mac rehearsal

Build the desktop player once. Supply both unmodified Electron 45.8.2 Mac archives. No separate ARM or Intel installation is required.

```sh
target=darwin-universal
export FURY_ELECTRON_ARM64_ZIP="$HOME/Downloads/electron-v45.8.2-darwin-arm64.zip"
export FURY_ELECTRON_X64_ZIP="$HOME/Downloads/electron-v45.8.2-darwin-x64.zip"
node tooling/desktop/cli.mjs build --target "$target"
node tooling/desktop/cli.mjs audit --target "$target"
```

The builder streams both native slices into each of 14 executables and libraries, keeps both V8 snapshots and installs one copy of the game. The audit verifies the full tree and compares each slice with its pinned archive. Both commands reject differing shared resources.

On Apple silicon, quit fully between launches. Use the Intel command only when Rosetta is already available. Reuse this disposable profile to check that progress survives switching architectures.

```sh
game="$PWD/output/desktop-dev/darwin-universal/runtime/Electron.app/Contents/MacOS/Electron"
profile="$(mktemp -d)"
/usr/bin/arch -arm64 "$game" --user-data-dir="$profile"
/usr/bin/arch -x86_64 "$game" --user-data-dir="$profile"
```

Keep this bundle private. Rosetta checks translated execution. Native Intel testing, distribution signing, notarization and Steam integration remain separate.

## Launch and saves

Installed builds launch normally. The game keeps offline progress under the operating system’s application data directory.

- macOS uses `~/Library/Application Support/Hoof and Yeet/profiles/offline/`.
- Windows uses `%APPDATA%\Hoof and Yeet\profiles\offline\`.

`progress.kv` contains the game’s versioned save. `progress.kv.previous` retains the last completed revision after a replacement. Close the game before backing up this folder. Leave damaged and newer versions intact. Device key bindings live in `keyboard.kv`, crash recovery in `boot.kv`. The old `legacy.kv` is read-only. Browser storage is separate.

For a developer rehearsal, launch the prepared package root with the pinned stock Electron executable and `--user-data-dir=<absolute-empty-directory>`. A relaunch can use that same marked directory. A development launch without this option fails. Rehearsals stay outside the installed profile.

## Package contract

The app root contains the contents of `main/`, with the authored preload compiled by `tooling/build/preload.mjs` to `preload.cjs`, plus `player.json` and `player/`. The manifest identifies the desktop target and each file’s path, exact URL, type, byte count and SHA-256 digest. The protocol verifies the bytes it serves, including audio ranges.

Keep app and file access in main. The [sandboxed preload](https://www.electronjs.org/docs/latest/tutorial/esm#sandboxed-preload-scripts-cant-use-esm-imports) exposes named profile operations through [context isolation](https://www.electronjs.org/docs/latest/api/context-bridge). The renderer can neither pick files nor name IPC channels. Keep [protocol registration](https://www.electronjs.org/docs/latest/api/protocol) and [profile selection](https://www.electronjs.org/docs/latest/api/app#appsetpathname-path) before readiness.
