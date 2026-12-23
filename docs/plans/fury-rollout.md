# Hoof & Yeet · Cross-platform release plan

**Keep Kiln.** Ship one TypeScript game on the web, iOS, Android, macOS and Windows. Compile the portable rules to Luau for Roblox and give that build a Roblox renderer, sound system, input adapter and save backend. Keep one source for each rule, chart, character, cue and animation.

A player opens Fury, presses **Start kicking** or **Keep kicking** once and gets control of Buttercup. The level starts on its own music clock. A returning player can hit **Again** without a download, login, device reset or trip through the title.

| Release | Stack | Product | What the platform adds |
| --- | --- | --- | --- |
| Browser | Vite, TypeScript, React, PixiJS 8, WebGL2, Web Audio, Rapier WASM | Free | Lightweight links to available store editions on title and results |
| Steam for Windows and macOS | Same player inside Electron, Steamworks in the main process | US$2.99 once for both desktop builds | Offline play, controller navigation, achievements, Steam Cloud |
| iPhone and iPad | Same player inside Capacitor and WKWebView | US$2.99 paid download | Offline play, durable saves, native haptics, audio interruptions, safe areas |
| Android | Same player inside Capacitor and Android System WebView | US$2.99 paid download | Same mobile features plus system Back and audio focus |
| Roblox | roblox-ts, Rojo, Roblox UI and audio, server persistence | Free | Immediate local combat, Roblox controls, platform saves, platform-specific effects |

**Delivery order.** Establish the portable boundaries and performance measurements first. Ship web, then Steam, iOS and Android. Start the Roblox compiler and replay work alongside web so new gameplay stays shareable. Release Roblox when its native presentation covers the full game. Use the same tag for each target in a release. The browser stays playable throughout.

[Current bottlenecks](#1-what-changes-first) · [Workspace](#2-monorepo-and-dependency-boundaries) · [Kiln](#3-kiln-implementation-backlog) · [Launch](#4-fast-launch-and-level-streaming) · [Frame pacing and power](#5-frame-pacing-memory-and-battery) · [Store builds](#6-browser-steam-and-mobile-builds) · [Roblox](#7-roblox-and-shared-gameplay) · [Delivery checklist](#8-delivery-sequence-and-automated-checks)

## 1. What changes first

Current source and local production build at `cbd7d73`. These are observations. The targets below are proposed release criteria.

| Existing behavior | First change | Proof |
| --- | --- | --- |
| `pnpm-workspace.yaml` already covers packages and games. `app/main.tsx` imports all of Fury before rendering. | Add app workspaces. Paint the usable title while game code and the save load in parallel. | Same origin, existing saves, same dev and build commands |
| Local Vite output includes a 1,603,437-byte game JS chunk, 512,609-byte Pixi chunk and 1,512,456-byte Rapier binary before compression. | Trace dependencies that reach first draw. Split late UI, special effects and arena-specific content. Keep Rapier lazy. | Report actual transferred and parsed bytes by milestone, separately from installed bytes |
| `games/fury/src/game.ts#FURY_CATALOG` is empty. `games/fury/src/view/context.ts#prepareFury` waits on 142 effects totaling 1,551,944 MP3 bytes, the field loop, art, mixer latency and a font. | Move the opening into Kiln's catalog and load only what the selected start can use immediately. | Request trace for fresh, daily, checkpoint and Again. No request for a later world blocks control. |
| `games/fury/src/session.ts#FurySession` starts optional art, physics and next-stop work at level entry. | Move speculative work behind first draw and give it deadlines and cancellation. | No first-kick stall when the next stop, banner or WASM fails |
| `games/fury/src/ui/fury-app.tsx#FuryApp` creates a web platform internally. `games/fury/src/input.ts#FURY_INPUT` binds keys, mouse and touch. | Inject platform services at the app entry. Add gamepad bindings and focus navigation once. | Same actions and saves in every packaged player |
| `games/fury/src/sim/def.ts#furySim` already consumes ordered actions at 120 Hz. | Keep its public contract and compile the pure dependency graph for Luau. | Identical replay inputs, ordered events, checkpoints and outcomes |

### Two clocks to improve

Measure **open to control** and **open to first hit** separately. Seed 11 with `tutorial: true` on RULES 37 accepts kicks in the intro. The first wave begins at tick 144, the first sheep enters at 1.8 s, and a single `L` on tick 515 produces `kick`, `hit`, `kill` at 4.292 s. Faster loading alone leaves those 4.292 seconds intact.

- [ ] Keep the existing timeline while moving code. Run the above trace on every runtime. Report the first rendered kick, first reachable target and first successful hit separately.
- [ ] Move the automatic desktop controls sheet in `games/fury/src/ui/fury-title.tsx` into brief hints on the existing pads during the opening. Keep the current direct mobile start. Keep Controls accessible from the menu. Preserve tutorial state, simultaneous kicks, the daily route and confirmation before replacing a checkpoint.
- [ ] **Separate gameplay decision after parity.** Target a first reachable pair within 2 s on the tutorial only. Schedule both waiting sheep once from `SPAWN` during the intro, aligned to the existing grid. At Farm's 144 BPM and 0.3 s grid origin, beat index 3 lands at 1.55 s. A march at 320 units/s takes 1.4625 s from 560 to 92, leaving a positive entry time. Compute it with `games/fury/src/sim/combat/paths.ts#leadTime`. Preserve the approach, wait behavior, first five independent kicks and roughly 30 s level. Recheck the spacing of later notes and prevent duplicate scheduling at the wave transition.
- [ ] That last change affects outcomes. Isolate it, take the next approved `RULES` value, use the repository golden generator and rerun balance, fairness, tutorial and Luau parity. Ship the faster loader independently if the original opening stays.

## 2. Monorepo and dependency boundaries

Proposed layout. Directories under apps and the new tooling directories are additions. Keep the existing game and package paths stable.

```text
apps/
  web/                  browser entry, browser promotion, static deployment
  mobile/               shared Capacitor configuration and web entry
    ios/                Xcode project, lifecycle, audio route, haptics, save I/O
    android/            Gradle project, lifecycle, audio focus, haptics, save I/O
  desktop/              Electron main, preload, player entry, Steamworks, depots
  roblox/               roblox-ts configuration and Rojo project
    src/client/         local runner, input, screens, sound, 2D presenter
    src/server/         run tickets, replay checks, durable progress
    src/shared/         Roblox runtime bindings used on both sides
games/fury/src/
  sim/                  canonical rules, action vocabulary, charts and content
  content/ rigs/ save/  game data, poses, clips, progression and migrations
  view/ audio/ ui/      one Pixi, Web Audio and React presentation
  game.ts session.ts    host wiring and orchestration
packages/               existing Kiln packages and testkit
tooling/
  assets/               existing catalog, media analysis and hull generation
  portable/             dependency graph, TS staging, data export, parity runner
  releases/             build matrix, manifests, store-specific packaging
  bench/                existing benchmarks plus launch, frame and energy reports
public/                 existing runtime media
assets/                 source artwork, audio and fonts
output/                 disposable staged sources, traces and release artifacts
```

### Workspace migration

1. [ ] Add `apps/*` to `pnpm-workspace.yaml`. Give each app a private manifest, local build commands and its own TypeScript environment. Keep exact versions and shared pins in the pnpm catalog. Limit Electron, Capacitor and Roblox dependencies to the app that uses them.
2. [ ] Extend `tooling/gates/manifest.json`, dependency rules, workspace checks, build roots, lint roots, TypeScript project references and CI together. Cover web, preload, main, native bindings, Roblox client and server separately. Run `pnpm gates:sync`. Keep existing package layers, hot-path checks and shipped-code checks. Only desktop main/build tooling may import Node here. Keep DOM, Node and Roblox ambient types in separate projects.
3. [ ] Move the two files under `app/` to the web entry, update the root HTML, Vite, Playwright, gate paths, import checks and docs atomically. Keep the development origin, `public/` paths, `dist/` web output, `dist-e2e/`, versioned URLs and existing commands. Use the repo ratchet rename mechanism for any moved baseline keys.
4. [ ] Let each entry select shell capabilities and mount the same exported `FuryApp`. Share Vite configuration, chunk policy, media revision map and WASM plugin. Produce separate entry bundles from the same game graph. Compare game chunk contents and media digests in CI. The browser build contains no native SDK, and neither paid build contains the browser promotion.
5. [ ] Run roblox-ts with its own compiler, definitions and project mapping. Build the staged source in an isolated generated tree. Register its generator and freshness check. Exclude build outputs from source discovery while checking their inputs and deployed files. Do not make a web build require Xcode, Gradle, Steam or Studio.

**Dependency direction.** Apps import Fury's entry and Kiln package entries. Fury receives typed services. Kiln never imports an app, game or store SDK. App projects own native plugin calls and platform SDK initialization. `@kiln/platform` continues to own page listeners, storage access, animation frames and navigator. No platform switch inside combat, charts, rigs or individual effects.

### Who owns each feature

| Feature | Single source | Runtime-specific work |
| --- | --- | --- |
| Hits, paths, bosses, perks, loot, scores, daily seed, Again | Fury sim and pure progression functions | Event timestamp conversion and persistence |
| World data, charts, tempo, actor IDs and names | Existing TypeScript tables | Generated Roblox tables for data-only exports |
| Poses, clips, pivots, anchor points, hit-independent animation events | Fury rigs and Kiln rig math | Pixi sprites or Roblox image transforms |
| Input actions, cue intent, screen transitions, settings | Game definitions, action IDs, pure state tables | Device bindings, mixing, focus and widgets |
| Sprites, scenery, effects and sound recordings | Existing masters, manifests and cue IDs | Local hashed files or uploaded Roblox assets and their ID map |
| Rendering, audio, physics, menus | One existing implementation on all five JS targets | Roblox presenter, audio scheduler, cosmetic motion and UI |
| Purchases, achievements, sharing and save locations | Edition configuration and stable achievement IDs | Store shell or Roblox server |

Track reuse by feature. Generate a report listing every rule module as shared source, generated data, runtime binding or unsupported. Require zero unclassified gameplay modules, zero duplicated balance tables and zero hand-maintained platform copies of combat. Report source counts separately from generated code and media. A code-sharing percentage alone cannot detect a forked rule.

## 3. Kiln implementation backlog

Work in dependency order. Each row is independently mergeable behind the existing web entry. Read each package's entry, tests and agent guide before editing it.

| Owner | Implementation | Required checks |
| --- | --- | --- |
| `@kiln/core` | Keep `SimDef`, `Runner`, `InputLogRecorder`, `replay`, `SaveSchema`, `stream`, `dmath` and `ease` authoritative. Isolate only operations that need different JS and Luau implementations. Extend the governor to take a requested presentation cadence and power ceiling. | Existing RNG, math, hash, stall, input and replay vectors. Synthetic 60/90/120/144 Hz, cadence switches and stalls. |
| `@kiln/platform` | Extend `webPlatform` composition to supply storage, haptics, capability and lifecycle overrides. Keep DOM input, viewport, gamepad polling and frame ownership in one place. Fold native and page notifications into one ordered lifecycle stream. | One listener set, one press per pointer or pad edge, rotation during multitouch, duplicate hide/show, interruption, disconnect and disposal. |
| `@kiln/assets` | Generate typed Fury groups from a source manifest with `tooling/assets/catalog.mjs`. Add priority promotion to the existing bounded queue. Preserve shared requests, cancellation, revision keys, retry and ownership. | One fetch per revision, no stale installs after cancellation, complete dependency closure, byte report per start path. |
| `@kiln/audio` | Keep the audio clock, measured latency, ahead cues and decoded bank. Separate music and effects when loading catalog groups. Decode with bounded concurrency and cancel stale owners after decoding. | Loop boundaries, rapid Again, mute, interruption, route changes, peak PCM and no doubled cues. |
| `@kiln/render` | Use the existing group uploads, dynamic textures, atlas frames, passes, scopes, restore sequence and `fit()`. Add an elapsed upload budget alongside bytes and restrict shader warm-up to programs reachable now. | Opening GPU residency, tier transitions, rebuild during upload, restored images, stable memory after repeated trips. |
| `@kiln/host` | Extend `GameDef.groups(options)` for opening requirements. Share the host loader with title prefetch and expose scoped background group acquisition to presenters. Extend `hostReducer` for native interruption and late group readiness. Separate simulation and draw decisions in `packages/host/src/pump.ts`. | A single runner, clock and frame listener. Quit/retry abort old work. Pending levels cannot advance unseen. No duplicate settlement. |
| `@kiln/react` and Fury UI | Retain `useHost`, `useSignal` and `useCommand`. Split title and run code, keep one mounted host, mount secondary screens on demand, and update React at screen or value changes only. | Start before loading finishes, focus restoration, no React commits for unchanged combat UI, no extra canvas after Again. |
| `@kiln/rig`, `@kiln/rig-pixi`, `@kiln/physics`, `@kiln/rig-physics` | Export portable pose inputs from existing rigs. Retain Pixi baking and Rapier for cosmetic motion on JS. Keep physics loading off the title and all scoring paths. | Pose traces, correct joints at each tick, graceful picture fallback when WASM is unavailable. |
| `@kiln/testkit` | Supply a fake in the same change for every new exported port. Reuse manual clocks, fake devices and real host tests. Record first-difference diagnostics for cross-runtime playback. | No device dependency in pure tests, no clock sleeps, no gameplay mocks. |

### Save and lifecycle contract

`KvPort` is synchronous. Native writes are asynchronous. A queued write can still fail after returning to the game.

1. [ ] Start reading the small local save and boot record while loading the shell. Hydrate a single in-memory mirror before `openBoot` or `openStore` reads. Keep the same mirror across title, run, death and title again. Preserve the active key `hoof-and-yeet:fury` and legacy read of `hoof-and-yeet:fury:v1`. Preserve browser storage and cross-tab behavior.
2. [ ] Pass saved text through `FURY_SAVE` and its existing migration path. Preserve a corrupt or newer blob for recovery. A slow or failed read must never create a fresh save over the original. Keep any new durability metadata outside the gameplay payload.
3. [ ] On each logical write, update the mirror synchronously, assign a monotonic revision and queue one ordered durable write. Keep the latest pending revision per key. Acknowledge successful persistence separately through a save status signal, surface failures and retry. Reject late acknowledgements for older revisions. Use an atomic replacement or transactional write and keep a last-good copy.
4. [ ] Drain at death, level settlement, settings changes, hide and exit. Persist during play at existing settlement boundaries so process termination does not depend on a final callback. A hide flushes existing progress. It never awards coins or turns a partial level into a clear. Preserve `Again`, daily separation, replay isolation and current checkpoint semantics.
5. [ ] Deduplicate OS background, WebView visibility and audio interruption events. Clear held buttons, stop frames, cancel scheduled cues, suspend audio and flush writes once. On return, restore resources, require the usual resume gesture where needed, rebase the clock and replan music. Retain Fury's visible-window `play-on` behavior for ordinary focus changes and hitches.
6. [ ] Cover a killed process between queue and acknowledgement, full disk, old build opening a newer save, interruption during a perk pick and switching player profiles. Each store owns its own save location. Cross-store accounts and a custom sync service are unnecessary for launch.

## 4. Fast launch and level streaming

### Milestones and budgets

Use monotonic timestamps from the platform, converted once to the host timeline. Write aggregate measurements in benchmark builds. Use production assets, optimizations and chunking. Keep debug globals and per-frame logging out of release builds.

- **Open** starts with browser navigation, OS launch request, desktop process launch or Roblox join request. Also capture first executable app code. For Roblox time the join externally and the local portion from the earliest ReplicatedFirst script.
- **Title ready** means the correct Start or Continue action accepts input. A static logo does not qualify. Automation presses the primary action at the first available opportunity. Record real player dwell separately.
- **Control** means the first presented arena frame with visible controls and a running input map. Confirm a new press changes the pose and reaches the next eligible tick. Consume the launch gesture. No input may disappear behind an overlay.
- **First hit** records both the sim event and the corresponding presented impact. Log audio scheduling, first music onset, first reachable target and the first ten seconds of frame pacing. Deliberate intro time belongs in the result.
- **Again** spans the press through the first controllable frame at the same checkpoint. **Resume** measures from an accepted resume gesture with a live process. Report process restoration as a cold start.

Proposed p95 limits in seconds, measured per device. Cold means a terminated app with installed files intact, an empty HTTP cache on web, and a fresh client join on Roblox. Keep first install, repeat launch and warm resume results separate.

| Target | Open to title | Open to control | Warm title to control | Again |
| --- | ---: | ---: | ---: | ---: |
| Web, cold 20 Mbit/s down, 60 ms RTT | 1.2 | 3.0 | 0.40 | 0.20 |
| Steam, local SSD | 1.2 | 2.0 | 0.30 | 0.15 |
| iOS, installed | 0.9 | 1.8 | 0.35 | 0.18 |
| Android, installed | 1.1 | 2.2 | 0.40 | 0.20 |
| Roblox, from first local script | 0.8 | 2.5 | 0.45 | 0.25 |

Also track a **5 s join-to-control goal** for Roblox on the reference network. Show matchmaking, engine startup, replication, server save and app preparation separately, including failures. Track p95 live resume under 0.5 s across platforms. For each opening, add its scripted time to first hit to the control budget and allow one presentation interval. Do not hide misses in aggregate averages.

### Load only the selected opening

1. [ ] Split the current eager dependency chain at `app/main.tsx` and `games/fury/src/index.ts`. Render a small title with the correct CSS order and responsive title image. Begin save hydration, engine import, WebGL2 preparation and selected opening fetch in parallel where dependencies allow. Avoid importing the full game through a title barrel. Preserve the single request for each title image on Firefox.
2. [ ] After save hydration, resolve the same start options as `planRun` and `optionsFor`. Use a pure selector for route, stop, tutorial, perks, outfit, available special and immediately reachable cast. Share that selector with actual setup. Never advance a live sim to discover assets. A different mode invalidates speculation and keeps shared owners alive.
3. [ ] Let Play latch exactly once if preparation is unfinished. Install the audio unlock handler before enabling the button. If the native host or audio device still needs a gesture, initialize it in that handler. Unlock synchronously, then await the selected group and mixer latency. Keep the same seed on Retry. Do not reset the save on launch failure.
4. [ ] Replace the empty catalog and private loaders in `games/fury/src/view/art.ts#FuryArt` and `games/fury/src/audio/audio.ts#FuryAudio` incrementally. Start with the opening group, then per-stop, outfit, boss and optional groups. Preserve typed path lookups until the last caller moves. Change `packages/host/src/loading.ts` before migrating music because it currently passes `use: 'effect'` for every decoded group entry.
5. [ ] Transfer ownership from title prefetch to the run before releasing title claims. Reuse Kiln's six-request limit across art and audio. Promote work already in flight when a player selects it. Cap concurrent decodes initially at two on mobile and four on desktop. Check owner generation again before attaching a late bitmap, sound or texture.
6. [ ] Upload essential textures, bake the active coat, warm opening shaders and verify the display font before the clock starts. Preserve `FramePump.start` ordering around tick zero and the music event. Paint the first arena before allowing discretionary work. No full-asset preload, account request, store call or remote config on this path.
7. [ ] Aim for at most 250 KiB compressed JS and CSS to show the web title, 900 KiB cumulative JS and CSS and 3 MiB cumulative transfer through control on the fresh Farm path. Count fonts, art, audio and speculative requests that compete with boot. Record checkpoint and daily sets separately. Fail a build that introduces a new mandatory request without a group owner.

| Group | When to acquire | What to keep or release |
| --- | --- | --- |
| Title | Immediately | Visible art, UI font, save, action bindings. Release large title images on entry. Stop menu music after fade. |
| Control | While title opens, promote on Play | Active pony and poses, controls, lane, visible arena, first attackers and telegraphs, equipped effects, kick and impact sounds, selected music. Keep across Again. |
| Current fight | After control, prioritized by earliest possible use | Remaining cast, specials, hit and death effects. Include anything usable immediately in Control. Keep essential visual fallbacks resident. |
| Boss and prize | During the approach | Reserve compressed boss music, decode by the first wave, stage boss sheets and reachable perk previews before use. |
| Next stop | After first draw and when work fits | Cache next scenery and music bytes. Reconcile actual perks after the choice. Gate travel on missing required art using the existing crossing UI. Release old cast after fade. |
| Optional | Only with spare capacity | Rapier, decoration, rare gags and nonessential UI. Cancel first on memory pressure, hide or route change. |

Use a conservative union of every reachable actor when a procedural wave cannot be resolved cheaply. Precompute opening dependency lists at build time where possible. Fall back to the existing recognizable actor art, simpler effects or silent optional sounds on failure. An attacker must always be visible at the normal entry time. Block before starting or crossing if an essential silhouette or tell is unavailable. Never delay a spawn, change a chart or stall combat for a decorative download.

**Again** cancels old voices and pending work, releases level-scoped objects, restores the original checkpoint and restarts on resident assets. Retain the renderer, audio device, decoded active loops, CPU restore data and hot programs. Avoid shader compilation, filesystem round trips and a second fetch on the normal retry path.

## 5. Frame pacing, memory and battery

Keep gameplay at **120 simulation steps per second**. A 60 Hz screen usually presents two steps, a 120 Hz screen one. Advance by elapsed clock time, keep the fractional remainder and draw at the interpolated time. Buttons still use event timestamps. Low power, dropped frames, slower storage and fewer visual effects cannot change a hit or grade.

### Proposed release limits

| Metric | Target on the reference device for each build |
| --- | --- |
| Default gameplay | Sustained 60 fps where the display and platform grant 60 Hz. Desktop follows refresh up to 144 Hz. Mobile defaults to a stable 60 Hz where supported. |
| High refresh | 90 or 120 fps on capable devices when enabled, with an 11.11 or 8.33 ms period. Only offer rates the runtime can present evenly. |
| Frame pacing | In a 20-minute run, p95 presented interval ≤1.10 periods, p99 ≤1.5 periods, fewer than 1% missed presentation slots. Report every gameplay stall ≥50 ms and eliminate repeatable ones. |
| CPU and GPU | At 60 Hz, target p95 main-thread work ≤8 ms and GPU work ≤10 ms, measured independently. At 120 Hz, ≤4 ms and ≤5 ms. Track the slower pipeline stage and end-to-end presentation. |
| Input | Zero lost valid presses, including both thumbs in the same tick. p95 event timestamp to first visible response ≤3 display periods. Measure pad polling, touch delivery and audio output separately. |
| Music | Keep existing 20 ms clock and 15 ms music correction thresholds on JS. Target p95 absolute beat error ≤15 ms on JS and ≤one display period on Roblox. Report corrections, audible gaps and external audio latency separately. |
| Retry and travel | After warm-up, 20 Agains and two full 24-stop circuits leave no growth in owned resources at equivalent checkpoints. Zero mandatory missing textures or duplicate music. |
| Energy | On the same phone, target at least 20% less incremental energy per minute than the first unoptimized packaged build at matched 60 fps. Idle title after settling ≤15% of combat's incremental power. Hidden game has zero ongoing frames, sound or speculative requests. |

For Roblox, measure client frame time and the work attributable to Fury separately. Record host-imposed frame caps, startup delays and residual platform power alongside the game metrics. A stable 30 fps under an OS cap is reported separately from a passing 60 fps run.

### Frame loop and drawing work

1. [ ] Keep a single `@kiln/host` frame listener. In `packages/host/src/pump.ts`, split runner advancement, cues and input from expensive presentation. Keep every tick and event. On skipped draws, accumulate presentation steps until the next draw. Preserve the existing `LEGACY_MAX_DT` limit for legacy view movement and move time-sensitive animation to absolute tick sampling.
2. [ ] Request an even cadence from the platform when available. On a 120 Hz phone draw every second callback for 60. On a fixed 90 Hz display request 60 through the platform if supported, otherwise use native 90 when sustainable or an even divisor under power limits. Avoid alternating 11 and 22 ms intervals. Never busy-wait. Feed intentional cadence and actual presentation misses separately to `@kiln/core#createGovernor`.
3. [ ] Preserve the Pixi maintenance pump, upload queue, restore draws and font readiness on non-gameplay frames. Add an explicit wake request for pending work. Once idle, stop requesting frames for unchanged screens. Wake on input, resize, asset completion, transition, restore or an active animation. Permit short UI animations at 30 Hz. Pause continuous title decoration and CSS animations when settled or hidden.
4. [ ] Start at Kiln tier 1 on mobile and tier 0 on desktop. Keep the current tier multipliers of 1.0, 0.85 and 0.70 on capped DPR, with a floor of one backing pixel per CSS pixel at tier 3. Track surface pixel area as well as DPR. Keep layout and input coordinates fixed across tier changes. Respect existing governor hysteresis and memory floors. Prefer a calm moment for tier changes. Never pulse brightness or scale with the beat.
5. [ ] Batch by atlas and blend mode within existing layer order. Reuse sprite pools, geometry, labels, effect parameters and scratch arrays. Eliminate per-frame closure and object creation in hot paths. Update visible sprites only. Bound transparent overdraw, full-screen passes, crowd animation and trail length before reducing essential action detail.
6. [ ] Route expensive effects through `@kiln/render#definePass` and current quality subscriptions. Apply reduced particle counts, shorter decorative lifetimes and cheaper cosmetic physics under load. Preserve enemy silhouettes, warning cues, impact timing, damage vignette, button readability and the two independent legs. Keep identical simulation events on every tier.
7. [ ] Instrument long frames around shader linking, coat baking, text rasterization, texture upload, scene construction, audio decode, garbage collection, Rapier initialization and resize. Retain a fixed-size trace buffer and dump after the run. Use release builds for timing and diagnostic builds for attribution.

### Memory and power policy

Kiln already defines these caps in `packages/core/src/budget.ts#DEVICE_BUDGETS`. Use them in every JS shell. Measure whole-process memory separately.

| Kiln line | Mobile | Desktop | Action under pressure |
| --- | ---: | ---: | --- |
| GPU textures, targets and pool | 160 MiB | 384 MiB | Evict inactive scenery, reclaim pooled targets, lower render tier |
| Image restore copies | 32 MiB | 384 MiB | Keep encoded mobile copies, close uploaded bitmaps, restore one at a time |
| Decoded audio | 48 MiB | 128 MiB | Retire inactive cue groups and finished loops, keep current music pinned |
| Encoded audio | 8 MiB | 16 MiB | Release unused owners, retain only useful retry and transition bytes |

- [ ] Keep `UPLOAD_POLICY.frameBytes` at its current 4 MiB ceiling. Initially stop live uploads after 1 ms of CPU submission or the byte cap, whichever comes first. A single large upload cannot be preempted. Move oversized pages to the loading boundary or generate smaller build derivatives from masters. Preserve original public files. Check GPU stalls as well as CPU submission.
- [ ] Keep the host's two music voices, 16 effects and four UI voices. Maintain current field/boss and boss/next transitions with at most two active decoded loops, including the menu fade. Reserve compressed bytes ahead and retain short essential impacts. Release each group from render, loader, audio and budget consistently.
- [ ] On memory pressure, cancel speculative work first. On sustained thermal pressure lower the quality ceiling and stop optional work, then lower presentation rate if needed. Recover only after sustained headroom. Coalesce haptics and writes. No continuous native status polling, native calls inside the per-entity loop or per-frame save serialization.
- [ ] On mobile, compare identical 20-minute input logs at fixed brightness, volume, display rate, network and starting thermal state. Measure joules per minute above a matched static-screen baseline, CPU/GPU occupancy, temperature, throttling and dropped frames by minute. Repeat three times per device and compare medians. Use an external power meter where energy counters are unavailable. Keep profiling traces out of the energy runs.
- [ ] Report resident memory for the full process tree, WebView and GPU separately. For Roblox record tagged instance counts, texture, audio and script memory relative to an empty place. Set per-device ceilings from the first production-equivalent build. A device-memory warning, repeated eviction loop or steadily increasing retained heap blocks that target.

## 6. Browser, Steam and mobile builds

### Browser

- [ ] Serve the Vite build over HTTPS. Keep HTML revalidated, content-hashed bundles immutable and query strings in media cache keys. Serve WASM with the correct MIME type and compress JS, CSS and WASM. Preserve the existing origin and both save keys. Fetch only the selected art resolution.
- [ ] Add a compact store link row to title and results using browser edition data. Show only released destinations. Reserve layout space to avoid moving Play. Keep fights and Again clear. Load no ad SDK and add no startup network dependency.
- [ ] Retain keyboard, mouse, portrait and landscape multitouch. Keep the unsupported-WebGL2 screen and retry paths. Verify the existing Chromium, Firefox and WebKit specs and CI stills after moving the entry.
- [ ] Deploy immutable assets first, then swap the HTML pointer. Retain the previous build's chunks for returning tabs. A rollback restores its HTML and media map together.

### Steam for Windows and macOS

1. [ ] Package one sandboxed [Electron](https://www.electronjs.org/docs/latest/) renderer per game window. Register a standard local [application protocol](https://www.electronjs.org/docs/latest/api/protocol) before readiness and serve the packaged Vite output from a stable origin. Resolve root-relative art, fonts, dynamic chunks, version queries and WASM. Keep Node integration off in the renderer and expose a small typed preload API.
2. [ ] Own filesystem, window mode, controller status where needed and Steamworks in main. Keep GPU acceleration enabled. Initialize optional Steam features asynchronously. Launch installed files offline. Test no client, client offline, overlay open/close, focus changes and reconnect. Preserve the ordinary blur policy and handle intentional overlay pause separately.
3. [ ] Add gamepad mappings for two independent shoulder buttons, face-button SPECIAL and pause. Make title, perk pick, reroll, settings, pause, results and Again fully navigable with visible focus. Avoid duplicate actions when Steam Input emits keyboard events too. Test hot-plug and disconnect mid-run.
4. [ ] Save one versioned progress file per Steam user. Map Windows and macOS roots using [Steam Auto-Cloud overrides](https://partner.steamgames.com/doc/features/cloud). Keep device settings, crash markers and transient files out of sync. Bind existing feat IDs to achievements. Persist pending unlocks, reconcile once on reconnect and never award from replay.
5. [ ] Produce a Windows x64 build and a signed, notarized macOS universal build with matching native binding architectures. Build [separate depots](https://partner.steamgames.com/doc/store/application/platforms) for one app and purchase. Confirm launch, overlay, runtime assets, controller-only menus, save transfer in both directions and offline restart from the packaged paths.

### Shared mobile implementation

1. [ ] Configure one [Capacitor project](https://capacitorjs.com/docs/basics/workflow) with local Vite output as `webDir`. Sync both native projects from the same player revision. Check the packaged bundle for all media, fonts, chunks and WASM. Launch in airplane mode after installation. Avoid a remote URL and network-dependent startup.
2. [ ] Reuse WebGL2, Web Audio, React and pointer input. Keep taps off the native bridge. Connect low-frequency [app lifecycle events](https://capacitorjs.com/docs/apis/app), save I/O, haptics and OS audio events to the platform overrides. Hydrate the mirror from native storage. Use [Preferences](https://capacitorjs.com/docs/apis/preferences) for small settings and a transactional local file for progress.
3. [ ] Keep the viewport in CSS pixels with safe insets applied once. Recompute both visible pads and hit regions on the same layout update. Cover narrow phones, tablets, gesture bars, split windows, simultaneous thumbs and turning a device during a held press. Resize the existing canvas in place.
4. [ ] Exercise lock/unlock, background termination, notifications, calls, headphones, Bluetooth switching, power saving, low memory and interrupted first launch. Re-measure output latency when the device changes. Discard old queued samples and reschedule from the current tick. Muting audio must leave the simulation running.
5. [ ] Start local play without a platform account dialog. Make platform services optional after control. Verify that all editions retain the same difficulty, moves, 24-stop circuit, achievements in the rap sheet and checkpoint behavior.

| iOS work | Android work |
| --- | --- |
| Configure Xcode app and iPad layouts, local WebView origin, safe areas, Swift lifecycle hooks and audio session interruption/route handling. Check WebView process loss and restoration from disk. | Configure Gradle app and local WebView origin, hardware acceleration, Kotlin lifecycle hooks, audio focus, insets and system Back. Pop the active menu, then pause before allowing exit. |
| Build an archive and installable distribution build. Exercise an older 60 Hz phone, a high-refresh phone and a tablet. Inspect launch, CPU, GPU and power traces in Instruments. | Build an Android App Bundle and exercise installed split packages. Cover an economical GPU, a current midrange phone, a high-refresh phone and a tablet. Inspect startup, frame timelines and thermal behavior in Perfetto. |

## 7. Roblox and shared gameplay

Compile the rules twice. Vite consumes the canonical TypeScript directly. [roblox-ts and Rojo](https://roblox-ts.com/docs/guides/syncing-with-rojo/) turn a checked subset and the Roblox app into a place. A generated file must identify its source and generator. Fix incompatibilities in the canonical module, a small runtime binding or the generator. Never maintain a second combat implementation.

### Compile the same source

1. [ ] Use the pinned TypeScript compiler API to trace value imports from `games/fury/src/sim/def.ts#furySim`. Include the pure functions used for checkpoint selection, daily seed derivation, settlement, progression and presentation timing. Extract `bankRun` and the action conversion from `games/fury/src/game.ts` into pure Fury modules as needed. Keep the UTC calendar and seed acquisition at the platform edge. Preserve the existing daily key.
2. [ ] Resolve only referenced pure exports of Kiln entries. The sim currently needs `random`, `stream`, `dmath` and `ease` at runtime. Type-only references stay type-only. Reject any route to React, DOM, Pixi, audio devices, host debug code, Rapier, Node, filesystem or timers. Print the complete import chain on failure.
3. [ ] Classify each dependency as portable executable code, immutable data or runtime-specific primitive. Emit a deterministic tree with rewritten module paths, type declarations, data modules and a source map back to the repository. Stage it together with client, server and shared app sources inside one roblox-ts project root. Run `rbxtsc` followed by `rojo build`. Use `rojo serve` for development.
4. [ ] Compile common code against both type environments. Prefer plain loops, explicit ordered arrays and discriminated unions. Replace unsupported JS conveniences only where encountered. Use symbol-aware transformations for imports and calls to known primitives. An unsupported expression fails with file, symbol and operation. No source-text substitutions or silent generic polyfills.
5. [ ] Generate static realm, roster, equipment, clip, cue and UI data from the very exports used by the web build. Use build-time evaluation only for immutable, input-independent values. Keep procedural waves, randomness, choice, perk predicates and special timing executable. Store stable logical IDs and generate exhaustive mappings for every actor, screen, event, cue and attachment.
6. [ ] Add the second compiler to CI before platform packaging. Start with the sim and content graph, then progression and action conversion, then rig sampling and other pure presentation logic. Every changed portable module must pass both compilers and the replay comparison. Delete transitional code as soon as its consumer is shared.

### Runtime differences to resolve deliberately

| Risk | Portable implementation and regression case |
| --- | --- |
| Seeds and bit arithmetic | Preserve `packages/core/src/random.ts` exactly. Implement 32-bit operations with [Luau bit32](https://luau.org/compatibility/), including unsigned shifts and low-32 multiplication using 16-bit halves. Match JS integer coercion and UTF-16 seed hashing. Test negative seeds, high bits, emoji, stream labels and repeated draws. |
| Floating point | Preserve operation order, double precision, negative zero where relevant, JS rounding at negative halves, remainder for negative operands and finite sentinel values. Compile deterministic math and easing kernels. Bind typed storage where required. Never substitute platform trig for outcome math. |
| Collections | Keep gameplay indices zero-based at TS boundaries. Let the compiler lower ordinary array access once. Distinguish list, tuple, side-keyed record and dictionary. Specify stable ordering and ties for every sort. Preserve splice, removal and append order. Never use dictionary traversal order for RNG or events. |
| Missing fields and JSON | Represent explicit null separately from an absent key. Preserve empty arrays versus empty objects and numeric side keys through typed codecs. Round-trip `queued[-1]`, missing optional fields, a null checkpoint and index-zero picks. |
| Clock and actions | Share tick assignment and queue ordering from `packages/core/src/runner.ts#Runner` where portable. Bind platform clock reads and reusable buffer storage. Log `L`, `R`, `S`, `{ pick: n }` and `X` in the exact order applied. Preserve the resume gesture, simultaneous buttons, play-on stalls and the frozen death clock. |

### Cross-runtime parity gate

- [ ] Start with the RNG, deterministic math and hash vectors under `packages/core/tests/fixtures`. Include timer boundaries, multi-action ticks, perks, delayed inputs, double kicks, deaths, restarts, daily, late laps and the tutorial trace.
- [ ] Use the existing replay files in `games/fury/tests/golden/fury`, excluding the balance report. Feed identical headers, options, actions and end ticks into Node and the compiled Luau modules. Compare tick-zero events, every `CHECK_EVERY` window of 120 ticks, and the final partial window and summary.
- [ ] Export typed Luau state and ordered events to a test-only transport with lossless numeric encoding. Decode on Node and run the existing `@kiln/core#stateHash` and `@kiln/core#eventHash` on both results. This avoids depending on Roblox JSON key order or decimal formatting. Keep the existing JS golden check as an independent reference.
- [ ] On a mismatch, replay through the first bad window one tick at a time. Report input index, expected and actual event order, first divergent state path, stream key, seed and rules version. Add a focused regression for that operation. No float tolerances for outcomes or re-recording expected results to accept drift.
- [ ] Run pure generated modules in a pinned Luau runner with the compiler's module imports resolved by the harness. Replay the same suite in a private Roblox test place against the actual generated ModuleScripts. Exercise multiple frame cadences independently from fixed-tick replay. Keep traces and golden fixtures outside the public place.

### Native Roblox presentation

Use the same composition, poses and controls in a 2D stage. No embedded browser, per-sprite server replication or physics-driven scoring.

1. [ ] Generate a Roblox asset manifest from the selected source masters. Produce platform-specific sheets and sound derivatives outside `public/`. Record content digest, logical ID, uploaded revision, pixel rectangle, pivot, dimensions, orientation, decoded duration, lead-in and beat origin. Reuse unchanged uploads. Fail packaging on a missing required ID, inaccessible asset, invalid crop or unexpected duration.
2. [ ] Place only the initial UI and boot code in [ReplicatedFirst](https://create.roblox.com/docs/reference/engine/classes/ReplicatedFirst). Start the save request, essential module loading and [opening asset preload](https://create.roblox.com/docs/reference/engine/classes/ContentProvider) concurrently. Require only the selected opening before play. Keep optional modules out of the initial require chain and measure replication bytes separately from asset downloads.
3. [ ] Build fixed layers in a ScreenGui. Pool [ImageLabel atlas cells](https://create.roblox.com/docs/reference/engine/classes/ImageLabel), map the same world coordinates into the safe rectangle, preserve z-order, and write only changed properties. Separate static scenery from moving actors and HUD. Size pools from peak concurrent actors and effect lifetimes in the logs. Reserve gameplay sprites before spending any capacity on particles.
4. [ ] Run `@kiln/rig#compileRig` during the asset build. Export compact bone, slot, skin, socket, clip and attachment tables, including `games/fury/src/rigs/pony.ts#PONY`. Reuse tick-sampled moves and the procedural pony layer where portable. Convert transforms to position, size and rotation in one adapter. Bake only combinations that the destination cannot represent, such as sheared attachments. Compare hoof, head and saddle anchors against existing pose traces.
5. [ ] Drive a single local [RunService](https://create.roblox.com/docs/reference/engine/classes/RunService) update with a monotonic clock and an integer step target. Timestamp touches, keyboard, gamepad and menu actions on receipt. Process every due step before drawing once. Preserve stall handling. Keep the active simulation in plain data, with no Instance creation, remote calls, loading or yields in the update.
6. [ ] Translate shared semantic cues to pooled local sounds. Use the same tempo, rate, loop origin and tick offsets. Preload field and boss audio by deadline. Measure [Sound.TimePosition](https://create.roblox.com/docs/reference/engine/classes/Sound) against expected wrapped playback, accounting for measured transcode offsets. Adjust the sound on sustained drift, seek on resume and rebase after stalls. Keep button judgement independent of replicated time and audio load failures.
7. [ ] Replace shader-only effects with atlas animation, tint, parallax and bounded local particles. Use deterministic cosmetic arcs or sampled poses for thrown bodies. Map heavy effects to simpler visual equivalents such as flying props and confetti. Keep grade, attack warning, red damage vignette, five-hit SPECIAL and earned Rampage legible. No beat-driven resizing or brightness changes.
8. [ ] Rebuild title, controls, pause, perk choice, reroll, results, gear previews and rap sheet from shared state, labels and commands. Disconnect event handlers and return objects to pools on restart. Inspect the worst boss, simultaneous specials, rapid retries and long sessions with the [Roblox MicroProfiler](https://create.roblox.com/docs/performance-optimization/microprofiler).

### Server and save design

- [ ] Server reads the player record, applies the shared migrations and issues a run ID, rules version, content revision, start options, seed and checkpoint revision. Prepare a fresh or continued start while the title opens. If storage is unavailable, offer retry or an explicitly unbanked local run. Never overwrite the player record with guessed progress.
- [ ] Client applies inputs immediately. Send ordered, bounded batches of tick/action pairs with sequence numbers outside the draw loop. Server checks session ownership, elapsed time, valid input types, ordering, deadlines, permissible choices and payload sizes using the [client-server boundary guidance](https://create.roblox.com/docs/scripting/security/client-server-boundary). Never accept a client-provided score, perk award or save blob.
- [ ] Replay accepted batches incrementally on the server using the same compiled sim. Bound processing per server update, cap pending history and discard acknowledged windows. Compare the final checkpoint before granting progress. Prioritize local play over acknowledgement. A disconnect, duplicate or delayed packet cannot grant a second reward.
- [ ] Give each retry a distinct attempt ID tied to the same authoritative starting checkpoint. Allow an immediate local restart while queued settlements finish in order. Use the last accepted checkpoint after a mismatch. Never apply a later choice to an earlier attempt.
- [ ] Persist deltas at the same settlement boundaries using [DataStore UpdateAsync](https://create.roblox.com/docs/cloud-services/data-stores). Check the expected revision and applied attempt/settlement ID in the transaction. Coalesce writes within the available request budget, retry with backoff and retain the last acknowledged record. Keep daily and endless progress separate. Exercise simultaneous sessions, retry storms, departure and shutdown.
- [ ] Benchmark server replay cost for several simultaneous players before setting place capacity. Budget for one 120 Hz sim per active player plus late batches. Reduce concurrent players per server if headroom disappears. Never decrease gameplay tick rate to fit more players.

## 8. Delivery sequence and automated checks

Each row is a batch of reviewable changes. Merge the first five in order. The Luau work begins after the source boundaries are in place. Desktop and mobile consume the same optimized player. Release each store independently once its package passes.

| Batch | Depends on | Deliverable | Exit condition |
| --- | --- | --- | --- |
| A · Baseline | Current web | Scripted launch, first kick, first hit, memory and cadence measurements. Capture representative saves and logs. | Reproducible release profile, per-stage bytes and an attributed frame trace |
| B · Workspace | A | Move the web entry, add app scopes and build graph, preserve web commands and origin. | Clean checkout builds and serves identical web behavior. Existing saves open. |
| C · Shared boundaries | B | Inject platform services, extract pure progression and cue decisions, add gamepad controls and fakes. | Identical JS goldens. No native dependency in shared packages. |
| D · Startup | C | Typed catalog, group ownership, title split, opening preload, one-action launch, streaming and warm Again. | Cold and warm web budgets pass. Failed downloads preserve checkpoint. |
| E · Pacing and power | D | Cadence-aware host, idle sleep, measured upload scheduling, memory and thermal policy. | Frame, input, memory and hidden-state checks pass on web. Record native energy against each first package. |
| F · Browser release | E | Static deployment and browser-only promotion, with links enabled per released store. | Cold web launch, existing player upgrade and rollback pass. |
| G · Steam | C, then E | Packaged Windows and macOS builds, controllers, achievements, save files and Cloud. | Both depots pass installed launch, offline play, save transfer and frame tests. |
| H · Mobile | C, then E | Shared Capacitor project, native persistence and lifecycle, iOS archive and Android bundle. | Installed offline launch, process death, touch, energy and sustained pacing pass independently on each OS. |
| I · Portable rules | C | Checked TS source graph, static data export, runtime bindings, Luau compiler and replay runner. | Every existing gameplay log matches. CI rejects new incompatible rules. |
| J · Roblox | I, D for asset grouping | Place, local presenter, audio, server replay and persistence. | All 24 stops, late laps, low-end client, duplicate settlements and multi-client load pass. |
| K · Release | Respective target | Promote the accepted artifact and record its revisions. | Exact build can be recovered and rolled back without downgrading a save. |

### First merge

- [ ] Instrument `games/fury/src/ui/fury-app.tsx`, `games/fury/src/view/context.ts` and the existing host frame pump in a benchmark build. Capture launch, title, Play, selected assets ready, first presented frame, first kick, first hit and Again. Start the browser timer outside the game chunk. Include failure and cancellation outcomes.
- [ ] Add a dependency report for the first frame, the first wave and a complete tour. Read exact file sizes from the production build. Pair resource timing with first use, decode and upload measurements so an early fetch cannot be mistaken for a required fetch.
- [ ] Record seed 11 on Farm, `resume-stop08.json` with equipment, `double-thumb-stop11.json` and `resume-stop48.json`. Use the same action logs and initial state for all later comparisons. Preserve a continuous baseline alongside held-tick correctness runs.
- [ ] Save one machine-readable report per device and revision. Include target, runtime, screen mode, power mode, start path, cache state, timestamps, transfer bytes, peak budget lines, frame percentiles, missed slots, clock error and failed actions. Keep raw traces as build artifacts. This merge must leave every existing gameplay hash unchanged.

### Proposed command surface

Keep existing commands. Add the following root commands as their batches land, with explicit output roots so concurrent packaging jobs cannot overwrite one another. These commands are to be implemented.

| Proposed command | Product |
| --- | --- |
| `pnpm build:player --target web` | Current web distribution with browser edition entry |
| `pnpm build:player --target desktop` / `pnpm build:player --target mobile` | Local edition bundles with the same game modules and media revisions |
| `pnpm build:portable` | Source coverage report, staged Roblox modules, generated data and source map |
| `pnpm test:parity` | All game logs on JS and Luau, plus first divergent tick diagnostics |
| `pnpm build:roblox` | Rojo place and platform media manifest, no test fixtures |
| `pnpm package:steam` / `pnpm package:ios` / `pnpm package:android` | Native artifacts on the matching OS runners |
| `pnpm bench:launch` / `pnpm bench:play` / `pnpm bench:power` | Per-target result files, traces and comparisons against declared limits |

### Verification matrix

1. [ ] **Each shared change.** Run focused unit tests and `pnpm verify:diff`. Keep `pnpm golden`, architecture checks, native import boundaries, generated freshness and portable parity in CI. Use `games/fury/tests/support/golden.ts` and `games/fury/tests/support/fury-bot.ts` as the reference. Preserve current rules and saves through all infrastructure changes.
2. [ ] **First and returning sessions.** Automate empty save, legacy save, version 4 checkpoint, newer save, daily, tutorial, Continue with active gear, retry, rapid Again and quitting during a load. Verify the first delivered action and first impact. Check the responsive title, Controls and rotated rap sheet. Assert that varying the asset delivery order cannot change the inventory.
3. [ ] **Combat.** Exercise the logs for tutorial, double thumb, death/Again, special, reroll and stop 48. Add high-load runs covering a boss plus escort, both kicks on the same tick, charging SPECIAL, Rampage, ragdolls, perk preview, multiple trips and a second lap. Compare input and results at different presentation rates. Use held runs and `seekTick` for deterministic checks, real-time play for pacing and energy.
4. [ ] **Failures.** Break the first actor sheet, optional physics, future realm, audio device, WebGL context and save write individually. Retry with the same seed. Assert visible fallback or a useful retry screen, one active listener set, no old owner reacquired, no duplicate bank and no dropped gameplay action.
5. [ ] **Launch measurement.** Run at least 30 cold and 30 warm launches per reference device and mode for release qualification. Match the same save, seed, network profile, OS, refresh, power policy and package type. Include a constrained 5 Mbit/s and 150 ms RTT run to expose request waterfalls. Report failures separately, including the frequency of lost launches. Compare distributions per device, never pooled across platforms.
6. [ ] **Sustained performance.** Use physical devices for frame, heat and energy traces. Pin an older supported iPhone, a 120 Hz iPhone, iPad, an entry Android phone with 4 GB RAM, a 90/120 Hz Android, an integrated-GPU Windows PC and Apple silicon Mac. Add an Intel Mac if included in the supported desktop build. Record actual model, OS, runtime version and driver in each report. Run Roblox mobile on the same phones. Keep simulated devices for functional coverage only.
7. [ ] **CI layout.** Keep the pinned browser container in `.github/workflows/ci.yml`. Add separate native workflows and scope the existing job-image check to the browser workflow while retaining its enforcement. Build Windows on Windows, macOS and iOS on macOS, Android on Linux and the Roblox place in an isolated pinned toolchain. Run desktop and mobile smoke checks against installed artifacts. Serialize browser commands on a shared machine. Keep VRT in CI.
8. [ ] **Before promotion.** Run `pnpm verify` once per candidate, read the summary and failures, then collect platform-specific reports. Keep the generated asset inventory exact. No debug handles, dev servers, absolute developer paths, test-only scenes or unexpected network dependencies in release artifacts.

### Versioning and recovery

- [ ] Emit a manifest per target containing commit, app version, build number, target architecture, rules version, save schema, content revision, media digests, toolchain versions, native binding revisions and performance report. Store the exact tested binaries and matching source maps. Promote those binaries without rebuilding.
- [ ] Keep `RULES`, the save version and the asset revision independent. A shell update changes the build number. A changed outcome follows the approved rules and golden workflow. A save change ships a migration and old-save fixture. A media change invalidates only affected URLs or Roblox IDs.
- [ ] Roll back web HTML, Steam branches or Roblox place and asset maps as matched sets. Stop a mobile rollout and issue a higher-build-number correction from the last good revision. Preserve newer saves untouched. Let existing Roblox sessions finish on their original rules and content revision.
- [ ] Turn on each browser store destination only after its matching edition is public. Keep other release dates and links independent.

**Done** means every target starts with one primary action, restores its own progress, plays the same rules, survives interruptions, passes its launch and sustained-performance budgets, and can ship the next world from one set of game sources.
