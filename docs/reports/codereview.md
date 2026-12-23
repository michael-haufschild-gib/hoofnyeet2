# Code review: performance, edge cases and bugs

Reviewed 22 December 2026 on the working tree of `main`, including its uncommitted changes. No code was changed.

## Summary

The render loop, sim and loaders are in good shape. No crash or wrong combat result turned up. The remaining battery cost is mostly work that continues when the picture does not need it, plus Android phones running their display faster than the game draws.

Fix first:

1. **B1.** An audio interruption while a fight is loading starts a frozen fight with no pause menu.
2. **P1 and P2.** Android panels stay at their full refresh rate, and 144 Hz and 165 Hz phones draw every frame.
3. **P3 and P4.** Paused, results and title screens keep waking at display rate.
4. **B2.** On desktop, one damaged crash-marker file stops a healthy save from opening.

| ID | Finding | Kind | Priority | Evidence |
| --- | --- | --- | --- | --- |
| B1 | Interrupted audio before a level starts leaves it frozen | Bug | High | Reproduced |
| B2 | A damaged `boot.kv` blocks the whole desktop profile | Edge case | Medium | Reproduced |
| B3 | A failed web save is not retried until the next save | Edge case | Low | Reproduced |
| B4 | The save version is copied by hand into other writers | Edge case | Medium | Read |
| B5 | A desktop renderer crash has no recovery | Edge case | Medium | Read |
| P1 | Android never asks for a 60 Hz display | Battery | High | Read |
| P2 | 144 Hz and 165 Hz phones present every frame | Battery | High | Measured |
| P3 | Pause and results keep the frame loop running | Battery | High | Measured |
| P4 | The title cartoon never settles | Battery | High | Read |
| P5 | Decorative CSS loops never stop | Battery | Medium | Read |
| P6 | The weather shader ignores tier and reduced motion | Battery | Medium | Read |
| P7 | Muted games keep audio output running | Battery | Medium | Read |
| P8 | Practice kicks draw at full display rate | Battery | Low | Read |
| P9 | Production hashes the sim state every second | CPU | Low | Measured |

"Reproduced" and "Measured" mean a script ran the real modules on this Mac, with the project's fake devices where a device was needed. "Read" means the code path was traced but not run. **Nothing here was measured on a phone**, so no battery percentages are given.

## Bugs and edge cases

### B1. An audio interruption during loading starts a frozen fight

**Where:** `packages/host/src/reducer.ts` line 80 (`pauseFor`), line 162 (`loaded`), `packages/host/src/run.ts` line 113, `packages/audio/src/clock.ts` line 189

**What happens:** `pauseFor` ignores every reason unless the run is already playing. `loaded` then checks only whether the page was hidden. An interrupted device holds the audio clock, so the run reports `running` while no tick passes.

| Interruption | Status | Ticks after 2 s |
| --- | --- | --- |
| Before `host.start` | `running` | 0 |
| While the level loads | `running` | 0 |
| During play | `paused` (`audio-interrupted`) | 0, as intended |

**What the player sees:** a call or Siri arrives on the loading screen, then the arena appears and does not move. There is no pause menu. A tap can restart the device, as can the end of the interruption. If the system refuses the restart, the fight stays frozen.

The first case matters most. Fury prepares its assets before it calls `startFury` (`games/fury/src/ui/fury-app.tsx` lines 114-127), so most of the loading screen falls before the run exists. The mobile apps turn an audible interruption into hidden then visible (`apps/mobile/src/focus.ts` lines 62-67). That covers a run that is already loading, but the page is visible again by the time a later run starts.

**Fix:** after `loaded` is dispatched in `LiveRun.play`, check the device and dispatch `audio: interrupted` when it is interrupted. `LiveRun.check` already does this after a back-forward restore. Add both failing rows above as host tests.

### B2. A damaged crash marker locks the player out of a healthy desktop save

**Where:** `apps/desktop/main/files.mjs` lines 44-51 (`hydrate`), line 118

**What happens:** `hydrate` tolerates damage only in `keyboard.kv`. An empty `boot.kv` makes the whole load reject, even with a valid campaign beside it. The player gets "Couldn't open the game" and a Reload button that fails the same way.

An empty `progress.kv` also rejects. Refusing to overwrite it is deliberate and tested. However, each save writes `progress.kv.previous`, and no code reads it.

**Likelihood:** low, because writes are synced and renamed into place. Disk faults, sync tools and manual restores can still cause it.

**Fix:** treat `boot.kv` as disposable and start it fresh. For `progress.kv`, offer the previous copy on the error screen and keep the damaged original.

### B3. A failed web save waits for the next save

**Where:** `packages/platform/src/store.ts` lines 116-124, lines 151-168

**What happens:** `store()` and `commit()` clear `pending` before the write. If the write fails, neither the quiet timer nor leaving the page tries again. In the test, storage recovered straight after a quota failure, yet hiding the page still left the old save on disk.

A second effect: returning to the value already on disk still reports the earlier `quota` status, because the shortcut on line 154 returns the old status.

**Impact:** low. It needs a temporary storage failure and no later save. The installed apps use `ProfileMirror`, which keeps failed writes queued.

**Fix:** set `pending` again when the write returns anything but `ok`. Return `ok` when the text already matches the stored text.

### B4. The save version is copied by hand

**Where:** `games/fury/src/save/save.ts` line 361, `apps/web/src/playables/cloud.ts` line 23, `apps/mobile/ios/App/App/FuryProfileStore.swift` line 18, `apps/mobile/android/app/src/main/java/invalid/kiln/fury/offline/FuryProfileStore.java` line 99

**What happens:** all four say 20 today, so nothing is broken. The Playables writer accepts only its own number. If the save moves to 21 and that copy is missed, every campaign write there returns `blocked`. The iOS and Android stores follow the same rule, so a missed copy there would stop campaign saves on phones. The Playables tests also hardcode 20, so they would still pass. No test I found compares the copies with `FURY_SAVE.version`.

**Fix:** add one test that compares every copy with `FURY_SAVE.version`.

### B5. A desktop renderer crash leaves a dead window

**Where:** `apps/desktop/main/window.mjs`

**What happens:** the shell checks `isCrashed()` when closing or sending visibility, but nothing listens for `render-process-gone`. After a GPU or memory crash the window stays open with no way to reload. Android handles the same case in `MainActivity.java`.

**Fix:** listen for the event and reuse the Reload or Quit dialog from `recoverEntry`. Reset `profile.ready` before the reload.

## Battery and performance

### P1. Ask Android for a 60 Hz display

**Where:** `apps/mobile/android/app/src/main/java/invalid/kiln/fury/offline/MainActivity.java`

**What happens:** a search of `apps/` found no refresh-rate request. On a 120 Hz phone the game draws 60 frames a second, but the panel, browser compositor, JavaScript callbacks and CSS animations can all keep running at 120.

**Fix:** set `preferredRefreshRate` or a matching `preferredDisplayModeId` on the window, choosing a mode at the current resolution. Android treats this as a preference, so keep `PresentationCadence` as the fallback.

**Visual effect:** none intended in fights, which already draw at 60 on 120 Hz phones. Menu animations would drop from 120 to 60, and 90 Hz phones would draw 60 instead of 90. This is the first half of item 2 under "Frame loop and drawing work" in the rollout plan.

### P2. Divide 144 Hz and 165 Hz displays too

**Where:** `packages/host/src/cadence.ts` lines 11-16 (`target`)

**What happens:** only 120 Hz is halved, plus 90 Hz in power saving. Faster displays get no divisor, even in power saving.

| Display | Drawn per second | Drawn in power saving |
| --- | --- | --- |
| 90 Hz | 90 | 45 |
| 120 Hz | 60 | 60 |
| 144 Hz | **144** | **144** |
| 165 Hz | **165** | **165** |

A 144 Hz phone therefore draws 2.4 times as many frames as a 120 Hz phone.

**Fix:** choose a whole divisor from the measured rate: 144 to 72 and 165 to 82.5, or 48 and 55 in power saving. `observe` and `due` assume a divisor of two, so store the divisor with the target. The test "phones stay native at 45, 60, 90 and 144 Hz" in `packages/host/tests/presentation.test.ts` locks in today's behaviour and must change with it.

### P3. Stop the frame loop on still screens

**Where:** `packages/host/src/pump.ts` lines 97-159, `packages/platform/src/frames.ts` line 75

**What happens:** a paused run draws nothing but still runs the full pump on every display callback. At 120 Hz that measured 0 draws, 120 pump frames and 120 UI snapshots a second.

A covered results screen goes further. The clock, 120 Hz sim ticks and audio device all continue. A test in `packages/host/tests/cadence.test.ts` expects this. The sim itself is cheap: 0.3 µs a tick on the perk screen and 3.6 µs averaged over 20 s of play on this Mac. The wakeups and audio output are the likely cost.

**Fix:**

- While paused with nothing left to draw, drop the frame listener. Wake on resume, resize, asset completion, GPU recovery and practice.
- On results, stop ticking once the report covers the stage and its last sounds finish.
- Keep the upload queue's wake path. The paused pump services it today.

**Visual effect:** none. This is item 3 of the same plan section.

### P4. Let the title cartoon settle

**Where:** `games/fury/src/ui/matinee/projector.ts` lines 15-27, `games/fury/src/ui/matinee/film.tsx` lines 18-33

**What happens:** the film advances at 24 poses a second. Each pose re-renders the SVG scene through React and repaints it. It stops only when the player pauses it or opens a menu, so an untouched title animates indefinitely. A 120 Hz phone also wakes 120 times a second to show 24 poses.

**Fix:** after one or two full loops without input, stop on a good pose and resume on the next touch. While it plays, use a timer near 24 Hz that requests one frame per pose.

**Visual effect:** the opening is unchanged. Only a title left alone goes still. The plan's target is an idle title at no more than 15% of combat's incremental power.

### P5. Give decorative CSS loops an end

**Where:** `games/fury/src/ui/cameos/` (`curtain.css`, `pieces.css`, `mugshots.css`, `trinkets.css`), `games/fury/src/ui/paper/` (`demo.css`, `gum.css`, `repair.css`)

**What happens:** these files hold infinite animations for menu, perk and results artwork. `installed.css` pauses them only while the app shell covers the page. Reduced motion turns them off.

The three opening perk demos matter most. `demo.css` (lines 46-53) animates shapes inside an SVG, which browsers often repaint instead of moving as a finished layer. The perk screen can stay open for minutes.

**Fix:** use a finite count, about three to five loops, and end on the resting pose. Replay on focus or touch. Start with the perk demos and results portraits.

### P6. Connect the weather shader to the quality tier

**Where:** `games/fury/src/view/arena/arena.ts` lines 211-219, `games/fury/src/view/fx/world-atmosphere.ts` lines 233-271

**What happens:** `WorldAtmosphere.update` accepts reduced motion and a density. It lowers detail below 1 and skips the draw below 0.55. The only caller always passes `false` and `1`, so neither path runs. In the first six worlds this is a high-precision shader across the whole sky, drawn even at tier 3 and in power saving. Weather also keeps moving under reduced motion.

**Fix:** pass the device's motion setting. Keep density 1 at tiers 0 and 1. Try 0.7 at tier 2 and 0 at tier 3, and compare still frames first.

**Visual effect:** none at tiers 0 and 1. Tier 2 also applies in power saving, so check that look. `SkyStrip` and the water spray already hide from tier 2.

### P7. Let a fully muted game release audio output

**Where:** `games/fury/src/audio/audio.ts` lines 177-184, `packages/audio/src/device.ts` lines 328-332

**What happens:** turning off music and effects sets gains to zero. The low-latency audio context keeps running, along with the compressor and 2× oversampled limiter, because it also drives the game clock.

**Fix:** measure first. If the saving is real, start fully muted runs on the page clock with the context suspended. Changing clocks mid-fight is riskier, so apply it at the next level start. Unmuting must resume audio inside the player's tap.

### P8. Pace practice kicks like the fight

**Where:** `games/fury/src/practice.ts` lines 282-291

**What happens:** resting practice draws about 20 times a second. A live kick or performance draws on every callback, so a 120 Hz phone draws practice at twice the fight's rate. P1 fixes this where Android honours the request. Otherwise, share `PresentationCadence`.

### P9. Skip replay hashes in production

**Where:** `packages/core/src/log.ts` lines 63-96, `packages/host/src/level.ts` line 183

**What happens:** every level records inputs and events and hashes the full state every 120 ticks. The hash took 0.10 ms at the median and 0.37 ms at worst on this Mac. I found no production code that reads the log.

**Fix:** record only in development, tests and replays. The battery gain is small. The benefit is one less chance of a late frame each second.

## Check before changing

These were not confirmed as problems:

- **GPU loss in the background.** The 3 s recovery deadline in `packages/render/src/restore.ts` lines 209-220 keeps running while the page is hidden. Two failures within 60 s end the run. Test a backgrounded phone that loses its context.
- **YouTube saves during a pause.** `apps/web/src/playables/environment.ts` lines 29-48 holds a save requested while paused until the page is visible. Elapsed time could be lost if YouTube closes the page first. Check the platform rule before changing it.
- **Watching a spectator run.** No keep-awake request exists, so the phone may sleep during a long run. That also saves battery, so it is a product choice.
- **Always-on background blur.** `games/fury/src/view/shaders/backdrop.ts` samples the distant scenery four times per pixel at every tier. Baking it could save GPU work, but the scenery moves and the look is deliberate. Profile it first.

## Suggested order

1. B1, then B4's test. Both are small.
2. P1 and P2 together, then record power on a 120 Hz and a 144 Hz Android phone.
3. P3, then P4 and P5. Compare idle title, pause and results before and after.
4. P6 with side-by-side stills at tiers 2 and 3.
5. B2, B5 and B3.
6. P7 only if a phone trace shows a saving. P8 and P9 when nearby code is open.

None of these should change combat results, difficulty or `RULES`.

## What was checked

- **Read closely:** host, platform, audio, assets and React packages; most of core and render; Fury's session, scene, main views, shaders, audio, saves and main screens; the mobile, desktop, web and Playables shells.
- **Sampled only:** individual enemy, special, footwork and scenery animations, most combat rules, and the rig and physics internals. This review does not clear those areas.
- **Tests run:** the host cadence and presentation tests and the desktop save tests. All 29 passed.
- **Scripts run:** display cadence at seven refresh rates, paused frame counts, audio interruption at three moments, failed web saves, damaged desktop files, and sim step and hash timing.
- **Not run:** full `pnpm verify`, browser specs, GPU benchmarks and physical devices.
