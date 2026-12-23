# Steam overlay in Electron games: problem and solutions

Dec 21, 2026 · @michael

## Summary

The overlay fails because Steam only draws over frames that the launched process presents itself, and Electron renders in a separate GPU process that only presents a frame when the page changes. On Windows, the standard fix has three parts: move GPU work into the main process, turn off DirectComposition, and force about 60 repaints a second. `steamworks.js` applies all three with one call, `electronEnableSteamOverlay()`.

Those flags are a workaround, not a guarantee. They are unreliable on some NVIDIA machines, can cause window glitches, and do little on macOS or Linux desktop. The sturdier option is `steamworks-ffi-node`’s native overlay window, which copies Electron’s frames into a native OpenGL or Metal window that Steam can hook.

Recommended path:

1. Start with `electronEnableSteamOverlay()` and test on Windows, launched from the Steam client.
2. If the overlay is missing on any target platform or GPU, switch to `steamworks-ffi-node` and `addElectronSteamOverlay()`.
3. Keep achievements, stats and cloud saves independent of the overlay. They go through the Steamworks API and work either way; only the pop-up toast needs the overlay.

## Why Electron breaks the overlay

The overlay needs three things at once: Steam launched the process, Steam’s hook sees GPU frames presented by that process, and those frames keep coming. A stock Electron app fails the second and third.

*Diagram: Steam can only draw over frames from the process it launched (Steam overlay hook · default Electron vs the fix)*

By default, Chromium’s GPU process presents frames that Steam’s hook never sees. The fix moves GPU work into the main process and keeps frames coming with a repaint timer.

### 1. Steam hooks the process it launched, but Chromium draws from another one

Steam injects its overlay renderer into the game it launches and draws on top of each frame that process presents. Valve supports DirectX 7–12, OpenGL, Metal and Vulkan, and turns the overlay off for software-rendered games ([Steamworks: Steam Overlay](https://partner.steamgames.com/doc/features/overlay)).

In Chromium, the main process does no GPU drawing; a separate GPU process does. Construct’s lead developer found the overlay only works for rendering done in the main app process, and that `--in-process-gpu` fixes it by pulling GPU work back into that process ([Construct blog](https://construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)).

The visible symptom: Steam treats the app as software-rendered. There is no Shift+Tab hint, and activating the overlay from code opens it in Steam’s own window instead of over the game ([steamworks.js #102](https://www.github.com/ceifa/steamworks.js/issues/102)).

### 2. Chromium only draws when something changes

A browser presents a new frame only when the page changes. The overlay draws during the game’s frame, so on a static screen it never appears, or it freezes half-open. Greenworks’ troubleshooting guide says the app must draw every frame for the overlay to work ([greenworks troubleshooting](https://github.com/goldfire/greenworks/blob/master/docs/troubleshooting.md)).

A game with a constant `requestAnimationFrame` canvas loop already draws every frame. Menus, card games, visual novels and DOM-based UIs often do not.

### 3. DirectComposition on Windows

On Windows, Chromium hands its output to the system compositor through DirectComposition instead of presenting a plain swap chain. The overlay is built for plain swap chains: over a composition swap chain it blends with the wrong alpha mode and looks washed out ([Construct blog](https://construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)). `--disable-direct-composition` makes Chromium present a conventional swap chain.

## Behaviour by platform

Windows is the only platform where Chromium flags alone usually get the overlay working. On macOS the flags do not help, and on Linux results vary by session type and driver.

| Platform | How Steam attaches | What goes wrong in Electron | What to use |
| --- | --- | --- | --- |
| Windows | Injects its overlay renderer into the launched process and draws on each DirectX, OpenGL or Vulkan present | GPU work runs in a separate process; DirectComposition output; no frames while the page is idle | `electronEnableSteamOverlay()`; the native-window approach if it fails on some GPUs |
| macOS | Hooks Metal or OpenGL; from 10.15 the build needs extra entitlements ([Steamworks: Steam Overlay](https://partner.steamgames.com/doc/features/overlay)) | Chromium shows frames through CoreAnimation layers, which the overlay has long failed to draw over, even in Unreal games ([Unreal forum](https://forums.unrealengine.com/t/4-15-0-os-x-steam-yields-no-steam-overlay/386804)) | `steamworks-ffi-node` native overlay window (Metal) |
| Linux desktop | Preloads `gameoverlayrenderer.so` into processes Steam launches | Same GPU-process split; one report shows the overlay process running with nothing on screen ([steamworks.js #94](https://www.github.com/ceifa/steamworks.js/issues/94)) | `in-process-gpu` first; then the native window, which is X11-only |
| Steam Deck, Game Mode | The game runs inside gamescope, which composites Steam’s overlay and notifications itself ([NVIDIA forum](https://forums.developer.nvidia.com/t/gamescope-renders-steam-overlay-without-alpha/369869)) | Older reports of Electron apps failing to launch or take focus in Game Mode ([Steam Community](https://steamcommunity.com/app/1675200/discussions/1/4826187053916237100)) | Test on a Deck early; Desktop Mode behaves like Linux desktop |

On hybrid-GPU laptops, `--in-process-gpu` also stops Chromium’s switch for picking the discrete GPU from working ([Construct forum](https://construct.net/en/forum/construct-3/general-discussion-7/gaming-laptops-broken-182785)). On some NVIDIA machines the flag alone has not been enough ([Construct forum](https://www.construct.net/forum/construct-2/general-discussion-17/recording-gameplay-issue-nwjs-118578/page-2)).

## Solutions

Try these in order. Option 1 fixes most Windows builds in a few lines; option 4 is the route for macOS, Linux and machines where the flags fail.

### Option 1: steamworks.js one-liner (Windows, try first)

`electronEnableSteamOverlay()` adds `in-process-gpu` and `disable-direct-composition` to Electron’s command line. It also starts a timer on every window, including ones created later, that calls `webContents.invalidate()` about 60 times a second ([steamworks.js source](https://raw.githubusercontent.com/ceifa/steamworks.js/main/index.js)).

```js
// main.js
const { app, BrowserWindow } = require('electron');
const steamworks = require('steamworks.js');

const APP_ID = 480; // your Steam app ID (480 = Spacewar, for testing)

// Player started the .exe directly: let Steam relaunch it, so the overlay gets injected
if (steamworks.restartAppIfNecessary(APP_ID)) app.exit(0);

const client = steamworks.init(APP_ID);

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1280, height: 720 });
  win.loadFile('index.html');
});

// Last line of main.js, before the app is ready
steamworks.electronEnableSteamOverlay();
```

- If the game already redraws every frame (a canvas or WebGL loop), call `electronEnableSteamOverlay(true)` to skip the repaint timer ([steamworks.js typings](https://raw.githubusercontent.com/ceifa/steamworks.js/main/index.d.ts)).
- Keep `steamworks.js` in the main process and reach it from the page over IPC. One developer shipped a live Steam game this way with `contextIsolation` left on ([steamworks.js #121](https://www.github.com/ceifa/steamworks.js/issues/121)).
- Ship the Steam API binaries from `sdk/redistributable_bin` in the build root, and keep native modules out of the asar archive, for example `asar: { unpack: '*.{node,dll,so,dylib}' }` ([steamworks.js README](https://github.com/ceifa/steamworks.js), [#75](https://www.github.com/ceifa/steamworks.js/issues/75)).

### Option 2: the same fix by hand

Use this with greenworks, or when you want control over the flags. Switches must be added before the app’s `ready` event.

```js
const { app, BrowserWindow } = require('electron');

app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('disable-direct-composition'); // see option 3

function keepPainting(win) {
  const timer = setInterval(() => {
    if (win.isDestroyed()) return clearInterval(timer);
    win.webContents.invalidate();
  }, 1000 / 60);
}

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1280, height: 720 });
  keepPainting(win);
  win.loadFile('index.html');
});
```

For a quick test without rebuilding, add `--in-process-gpu --disable-direct-composition` to the game’s launch options in the Steam client ([electron-steam-notes](https://github.com/JamesMoulang/electron-steam-notes)). Ship the flags in code so players cannot lose them.

### Option 3: drop DirectComposition’s switch if players see ghost windows

On Windows 11, Alt+Tab can leave duplicate “ghost” windows of the game that cannot be closed. The original reporter traced it to `disable-direct-composition`; the issue is still open in late 2026 ([steamworks.js #95](https://www.github.com/ceifa/steamworks.js/issues/95)).

Results without the switch vary. Several users say the overlay still works on Windows 10 and 11, while one saw a grey full-screen window. Another avoided the ghosts by not using native full-screen and requesting full-screen from the page instead.

To test it, use option 2 without the second `appendSwitch` line, then check overlay, full-screen and Alt+Tab on Windows 10 and 11.

### Option 4: native overlay window with steamworks-ffi-node (macOS, Linux, stubborn Windows)

This library opens a native window (Metal on macOS, OpenGL on Windows and Linux), copies each Electron frame into it as a texture, and lets Steam hook that window. Its author lists it as experimental ([overlay docs](https://github.com/ArtyProf/steamworks-ffi-node/blob/main/docs/STEAM_OVERLAY_INTEGRATION.md)).

```js
import { app, BrowserWindow } from 'electron';
import SteamworksSDK from 'steamworks-ffi-node';

const steam = SteamworksSDK.getInstance();
if (!steam.init({ appId: 480 })) app.quit();
setInterval(() => steam.runCallbacks(), 1000);

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1280, height: 720 });
  if (steam.isOverlayAvailable()) {
    win.webContents.once('did-finish-load', () =>
      setTimeout(() => steam.addElectronSteamOverlay(win, { fps: 60, vsync: true }), 500));
  }
  win.loadFile('index.html');
});

app.on('before-quit', () => steam.shutdown());
```

- Tested by its author on macOS 10.15+, Windows 10+ and SteamOS Desktop Mode. Linux needs X11 with OpenGL 3.3; there is no Wayland support, so force X11 with `--ozone-platform=x11` on Wayland desktops.
- Packaging: unpack `steam-overlay.node`, `koffi/**` and `@koromix/**` from the asar archive. macOS needs the entitlements listed in its docs, including `disable-library-validation`.
- Cost, by the author’s measure: about 1–3% extra CPU and 50–100 MB of memory. High-DPI scaling may need extra handling.

### Option 5: design for a missing overlay

Even with a fix, some players will have the overlay off or a driver where it fails. Make sure nothing important depends on it.

- Achievements, stats and cloud saves work through the Steamworks API without the overlay. Show your own in-game unlock toast as well.
- When Steam cannot draw over the game, overlay calls such as opening a store page appear in Steam’s own window instead ([steamworks.js #102](https://www.github.com/ceifa/steamworks.js/issues/102)). Links and invites still work, just outside the game.
- If you sell in-game items, test purchases on every platform. Steam opens the overlay to show the purchase-approval dialog ([Steamworks: Microtransactions](https://partner.steamgames.com/doc/features/microtransactions/implementation)).

### What not to switch to

WebView2-based shells, including Tauri on Windows, are worse here. WebView2 adds a process that `--in-process-gpu` cannot merge, and Construct’s attempt to draw the overlay over it never worked properly ([Construct blog](https://construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)). NW.js behaves like Electron and takes the same flags.

## Recommended setup and test plan

For a Windows-only game, ship option 1. If you also ship macOS or Linux, use `steamworks-ffi-node` on every platform rather than mixing two Steam libraries, and keep option 5’s fallbacks either way.

Expect one trade-off with `in-process-gpu`: a GPU driver crash closes the whole game, because there is no separate GPU process left for Chromium to restart.

### Setup details that affect the overlay

- Register the app as a Game. Steam turns the overlay off by default for the Software app type; it can be turned back on under Installation, General Installation ([Steamworks: Steam Overlay](https://partner.steamgames.com/doc/features/overlay)).
- Initialize Steam in the main process before creating any window. Valve asks for `SteamAPI_Init` before the graphics device exists, so the hook can catch its creation.
- Listen for the overlay-activated callback and pause single-player games while the overlay is open, as Valve suggests.
- Avoid `transparent: true` windows on Windows. Greenworks reports the overlay then blends with whatever is behind the game ([greenworks troubleshooting](https://github.com/goldfire/greenworks/blob/master/docs/troubleshooting.md)).

### Test checklist

- [ ] Launch from the Steam client, not the .exe. For local builds, add the game as a non-Steam game and restart Steam first.
- [ ] At launch, Steam’s Shift+Tab hint appears. No hint means Steam sees the game as software-rendered.
- [ ] Leave a static menu idle for 30 seconds, then press Shift+Tab. The overlay opens and animates smoothly.
- [ ] Unlock a test achievement. The toast appears over the game.
- [ ] On Windows 11, Alt+Tab ten times in windowed and full-screen modes. No ghost windows remain.
- [ ] Repeat on NVIDIA, AMD and Intel GPUs, and on one hybrid-GPU laptop. Check the laptop still uses the discrete GPU.
- [ ] Test at 100% and 150% display scaling.
- [ ] macOS: a signed build with the overlay entitlements opens the overlay.
- [ ] Linux: X11 and Wayland desktops; Steam Deck in Game Mode and Desktop Mode.
- [ ] If you sell in-game items, complete a sandbox purchase on every platform.
- [ ] Compare CPU and GPU load with the repaint timer on and off. If the game already draws every frame, turn the timer off.

## Sources

Valve documentation

- [Steamworks: Steam Overlay](https://partner.steamgames.com/doc/features/overlay)
- [Steamworks: Microtransactions Implementation Guide](https://partner.steamgames.com/doc/features/microtransactions/implementation)

Libraries

- [steamworks.js README](https://github.com/ceifa/steamworks.js), [source of electronEnableSteamOverlay](https://raw.githubusercontent.com/ceifa/steamworks.js/main/index.js), [typings](https://raw.githubusercontent.com/ceifa/steamworks.js/main/index.d.ts)
- [steamworks-ffi-node: Steam overlay integration](https://github.com/ArtyProf/steamworks-ffi-node/blob/main/docs/STEAM_OVERLAY_INTEGRATION.md)
- [greenworks troubleshooting](https://github.com/goldfire/greenworks/blob/master/docs/troubleshooting.md)
- [electron-steam-notes](https://github.com/JamesMoulang/electron-steam-notes)

Investigations and issue reports

- [Construct: Trying to show the Steam Overlay over WebView2](https://construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)
- steamworks.js issues: [#75 asar unpacking](https://www.github.com/ceifa/steamworks.js/issues/75), [#94 Linux overlay not shown](https://www.github.com/ceifa/steamworks.js/issues/94), [#95 ghost windows](https://www.github.com/ceifa/steamworks.js/issues/95), [#102 no overlay hint](https://www.github.com/ceifa/steamworks.js/issues/102), [#121 IPC with contextIsolation](https://www.github.com/ceifa/steamworks.js/issues/121)
- [Unreal forum: no Steam overlay on macOS (CoreAnimation)](https://forums.unrealengine.com/t/4-15-0-os-x-steam-yields-no-steam-overlay/386804)
- [NVIDIA forum: gamescope draws the Steam overlay](https://forums.developer.nvidia.com/t/gamescope-renders-steam-overlay-without-alpha/369869)
- [Steam Community: Electron apps in Steam Deck Game Mode](https://steamcommunity.com/app/1675200/discussions/1/4826187053916237100)
- Construct forum threads on [hybrid-GPU laptops](https://construct.net/en/forum/construct-3/general-discussion-7/gaming-laptops-broken-182785) and [NVIDIA results](https://www.construct.net/forum/construct-2/general-discussion-17/recording-gameplay-issue-nwjs-118578/page-2)
