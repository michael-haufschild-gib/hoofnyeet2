# Fury launch, play and power measurements

Run commands from the repository root. Keep browser jobs sequential on a shared machine, including other worktrees, end-to-end tests and verification. The player runs on a temporary loopback server with a new Playwright browser context for every pair. It never reads or changes your browser's saves.

## Compare two builds

```sh
pnpm bench:launch --scenario first,live --screen phone --cache pair --trace
pnpm bench:launch --scenario resume-stop08,death-stop08 --screen desktop --cache cold
pnpm bench:play --scenario double-thumb-stop11,resume-stop48 --screen side --trace
pnpm bench:launch --scenario first --net slow --screen mini --cache cold --trace
pnpm bench:launch --scenario resume-stop08 --recovery --trace
pnpm bench:play --scenario tour --screen phone --trace
```

Use identical options and pinned builds on both sides. Capture at least 30 cold and 30 warm starts per path and reference device for a release comparison. For a repeatable browser trial, set the observed device and power mode and run, for example,

```sh
pnpm bench:launch --runs 30 --scenario first,live --device lab-mac --power-mode mains --engine chromium --net fast --hz 60 --check
```

- `first` starts the tutorial and replays a left kick at tick 515. `live` sends two separate presses through the browser, checks Buttercup's pose after each one and resumes from Pause. Touch profiles tap the left lane. Desktop uses the keyboard.
- `tour` plays seed 11 from the tutorial to the last knockout and verdict on the 24-stop route. Buttercup takes the first perk on each tray and spends SPECIAL as enemies approach. Use `bench:play` for the full run. Each listed stop includes the opening tick, first wave, boss, clear, current gear and fired specials.
- `--reference <prior folder>/scenarios.json` checks each requested scenario against an earlier run before building. It rejects differences in rules, opening state, save, timing landmarks and scripted inputs. Live trials compare the launch setup. Their physical press times remain observations.
- `--recovery` runs two extra cold launches with `resume-stop08`. One backs out of New run before continuing. The other blocks the horse torso until the retry prompt. Both must retain the checkpoint, resume and land the recorded hit. See `recovery.json` and the two `recovery-*` results. These tabs run separately from the cache and cadence comparisons. Request interception disables browser caching.
- The other scenarios take their names from the Fury golden recordings, including `special-777` and `reroll-90210`. The player restores an encoded save, records the title choice, then uses the recorded options and input ticks. `death-stop08` runs through Again and checks the retry checkpoint.
- The historical `daily-2026-12-16` recording opens Free Play and selects level 1. The private benchmark pins its original seed before the title loads. The launch check requires Free Play, the original seed, no tutorial and no checkpoint. Earlier runs through the calendar menu are incompatible with this path.
- Launch defaults to a 10-second sample and both cache states. Play runs through the recording by default, cold. `--seconds` can bound the sample. The first scripted hit and the Again check take precedence. A short run may lack a complete ten-second window.
- `--cache warm` primes a fresh context with a cold navigation. Each page gets a new audio graph and a reset save. A failed cold start prevents a warm measurement. The report counts that absence.
- Screens are `mini` (320 × 568), `phone` (390 × 844), `side` (844 × 390), `tablet` (768 × 1024) and `desktop` (1280 × 720). Touch uses a 2× pixel ratio, desktop 1×.
- `--hz` sets the expected gameplay presentation rate for pacing. `--display-hz` sets the display rate used for the input budget and defaults to `--hz`. Use `--hz 60 --display-hz 120` when drawing every other 120 Hz callback. Neither flag changes the display.
- Chromium supports `--net fast` (20 Mbit/s, 60 ms), `--net slow` (5 Mbit/s, 150 ms) and `--cpu` slowdown. Both network profiles use a 2 Mbit/s uplink. macOS Chromium can request `--graphics metal`. Firefox and WebKit use the default graphics path and local network.

## Read a run

Each command prints a fresh directory under `output/bench-fury`. Keep the run directory with the revision under review. A dirty checkout needs its patch for reproduction.

| File                            | What to compare                                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `environment.json`              | Revision, dirty tree, host, browser, rules, command settings and simulated viewport                       |
| `build.json`                    | Untouched shipping files and separately instrumented files, in bytes and gzip transfer sizes              |
| `scenarios.json`                | Saves, input logs, first reachable target and reference impact and boss ticks                             |
| `<scenario>-<run>-<cache>.json` | Milestones, input delivery, frame distributions, music clock, memory, resources and errors                |
| `*.trace.json`                  | With `--trace`, raw resources, timing rows, actions, poses and mixer observations                         |
| `summary.json`                  | Separate distributions by path and cache state with requested samples, failures, gaps and exceeded limits |

The two temporary build trees are removed after the job. Only the instrumented build gets measurement hooks. `album` reports cumulative responses by milestone. Check `inFlight` before interpreting a small number. `body` counts observed uncached bytes. `unconfirmed` counts ended requests with status zero or a server or client error. `unconfirmedBody` shows their part of `body`. A cancelled song can still cost the full download. `transferSize` includes the browser's header estimate. `cachedBody` tracks reuse. `shippingBody` substitutes the matching release file's encoded size for full responses and retains the observed cost of partial and unconfirmed transfers. Changed chunk hashes require a unique match by role. Ambiguous matches stay unknown. Decode, upload and first use have separate counts.

Each result's `dependencies` table names the release file and its raw and compressed sizes. It records when each file was first requested, decoded, uploaded and read or played. A backdrop might have `1.pick` for its request and `2.intro` for its first draw request. A null stage means that event was unobserved. The per-file table counts distinct files. Use `entries` for requests, cache hits and actual network bytes.

Each of the five horseshoe rivets marks one complete media set. In a trace, compare `mediaSet1` through `mediaSet5` with `play` and `kit`. For the deliberately broken download, keep the failed attempt’s marks separate. Only `retrySet1` through `retrySet5` count after `retry`. A completed ticket must precede the first controllable frame.

Times use milliseconds since navigation unless labeled as durations. A draw ends at submission and the next animation callback provides the presentation estimate. Trace `rows` contains unpaused stage submissions. Each row gives callback time, work start, simulation, governor, scene, UI and render durations, work end, sim tick, run index, quality tier and uninterrupted segment.

Trace `maintenance` uses those same columns followed by the reason (`capped`, `covered`, `paused` or `pausedDraw`) and the number of preceding unpaused submissions. `callbacks` counts both sets of rows. A final paint on pause is a `pausedDraw`. Pauses and opaque overlays break pacing intervals. Within each uninterrupted window, work on capped callbacks counts toward the next picture’s main-thread budget. `frames.maintenance` also reports durations by reason across the whole trace, including work after the last picture.

In `live`, follow browser input with `physical`, `due`, `actions` and `poses`. The input proxy `checks.input95Ms` uses `nextFrameMs`, from the event timestamp to the start of the next stage submission after a changed pose in the same uninterrupted run. Its limit is three display periods, 25 ms on a 120 Hz panel even at 60 fps. This estimate skips capped callbacks. A physical response measurement still needs evidence of visible scanout. Recorded actions check deterministic delivery.

Audio onset combines scheduling, mixer and output latency estimates. Measuring acoustic delay or audible gaps needs a recording. Memory peaks reflect tracked game resources. Each MP3 counts once in `encodedAudioPeak` until its final owner releases it. Decoded samples count separately in `audioPeak`. One overrun of either limit fails the group. Browser and driver allocations can add overhead. Compare work counts, bytes, pressures and equivalent frames alongside timings on a shared host. Headless results cannot qualify actual display, battery, thermal or touch performance.

Treat the 3 MiB cold Farm download through first control as a stretch goal. The summary keeps the full measured distribution and overrun count in `checks.controlWire`, then lists any overrun in `stretch`. A larger download alone never fails `--check`. Unknown file sizes and incomplete evidence still fail it.

For a release decision, measure p95 time to a visible, controllable arena on each reference phone. The project aims for 3 s cold at 20 Mbit/s with 60 ms RTT and 400 ms from the warm title. Use at least 30 cold and 30 warm launches per path on each device. Confirm a real tap changes Buttercup’s pose, check the first hit separately and keep the complete fight loaded before control. Desktop phone emulation is a diagnostic.

Launch errors and absent trials fail the command. `--check` also fails incomplete evidence and exceeded limits in `above`. Check individual samples even when a p95 passes. Missing and failed trials stay visible in their own group.

## Compare energy on a device

```sh
pnpm bench:power --baseline old.json --candidate new.json --check
```

Supply two measured JSON files. Use distinct build IDs, identical device controls, the same input log, and three trials per build with unique IDs. Disable profiling. Use an external meter or the device energy counter. Capture a static screen and a settled title separately. Record 20 one-minute gameplay bins and a hidden interval for each trial.

Version 2 records two rates. Set `hz` to 60 for the game. Set `displayHz` to the phone’s observed display mode, such as 60, 90 or 120. A game drawing every other refresh on a 120 Hz panel still has 3,600 gameplay opportunities per minute. Keep the same display mode across the six trials. If it changes, recapture at a fixed rate. For version 1, keep the original file and re-export as version 2 only when the original logs identify the display rate. Otherwise repeat the measurement. Never infer panel refresh from game frames.

| Object                   | Required fields                                                                                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capture                  | `version` 2, `profiling` false, `hz` 60, `displayHz`, `build`, `target`, `device`, `runtime`, `source`, `powerMode`, `log`, `network`, `startThermal`, `brightnessPercent`, `volumePercent`, `trials` |
| Trial                    | `id`, `staticScreen`, `settledTitle`, `minutes`, `hidden`                                                                                                                                             |
| Static or title interval | `seconds`, `joules`                                                                                                                                                                                   |
| Minute                   | `joules`, `frames`, `missed`, `cpuPercent`, `gpuPercent`, `temperatureC`, boolean `throttled`                                                                                                         |
| Hidden interval          | `seconds`, `frames`, `audio`, `requests`                                                                                                                                                              |

Targets are `web`, `desktop`, `ios`, `android` and `roblox`. Sources are `external-meter` and `energy-counter`. Report positive total joules for each measured interval and minute. The tool subtracts the static reading. Use a measured temperature in °C and independent occupancy readings. Missing readings need a new measurement. Hidden activity uses integer counts. Preserve the original meter recordings with the exported inputs.

Use the same temperature probe, location and workload order throughout. The report compares the first five and last five minutes of each build. CPU, GPU and temperature readings use the median of three trial means for each window. Compare the same window between builds, since later fights may demand more work on both. The hottest minute and total throttled minutes include all 60 observations per build so a single hot run stays visible. Each trial identifies the first throttled minute, if any. Retain the raw readings when checking these signals.

The comparison subtracts each trial's static joules per minute before taking medians. Candidate gameplay must use at most 80% of baseline gameplay. Divide candidate median title draw by candidate median gameplay draw for the 15% title limit. Both boundaries are inclusive and checked before rounding. A below-static title reading appears in `belowStatic` as a noise warning. A negative title median fails the comparison for either build. Repeat that measurement.

Both builds must sustain cadence with less than 1% missed frames. Each minute must account for 3,600 frame opportunities within 1%. Candidate hidden activity must be zero. The command saves both inputs and a per-minute summary alongside every individual failure.

## Diagnose a change in handset cadence

This separate, offline comparison cannot qualify a release. It reads two physical captures and prints JSON to stdout. It rejects `--check`. Keep using the matched 60 fps command above for release decisions.

```sh
node tooling/bench/fury/handset.mjs --baseline before.json --candidate after.json
```

1. Use the same phone, OS, screen resolution, runtime, input log, volume, brightness, network, power mode and starting thermal state. Alternate two distinct builds. Collect the same three complete trials per build as above, with one static measurement per trial in that arm’s display mode. Retain meter readings and frame evidence. Keep profiler runs separate.
2. Use the table above with `version` set to the string `"handset-1"`, `target` set to `android` or `ios`, and two additional booleans `music` and `effects` for the in-game switches. For a muted comparison set both to false on both builds and leave system volume fixed. Keep the original recordings. Never relabel a diagnostic for release.
3. Record each build’s stable observed panel mode in `displayHz` (at least 60) and intended presentations per second in `hz` (45 through `displayHz`). Verify the actual callback cadence and presentation schedule independently. A hint or the panel’s maximum is insufficient. Count delivered game frames and misses against the intended slots. Exclude deliberate skips. Never derive the target from delivered fps. If a mode changes within an arm, repeat under stable conditions.
4. For a seamless hint, compare the observed modes even if both arms draw 60 fps. A change from 120 to 60 Hz at 60 fps keeps 3,600 gameplay slots per minute. For a presentation change, hold panel mode fixed. At 144 callbacks/s, 72 and 48 fps have 4,320 and 2,880 slots per minute. At 165, 82.5 and 55 fps have 4,950 and 3,300. Compare each against its own prior build in the same power mode. Run Battery Saver separately.
5. Read `changedRates` and the two `arms` in baseline, candidate order. Compare `grossJoulesPerMinute` for whole-device gameplay and `joulesPerMinute` above each trial’s static draw. Both use medians of trial rates. Static subtraction can hide a panel saving. Check individual cadence, missing slots, heat, throttling, hidden activity and below-static noise before interpreting the difference. A change in both panel and gameplay rates measures their combined effect.
