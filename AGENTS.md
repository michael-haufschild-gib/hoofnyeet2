# Agent guide

Hoof & Yeet: Hind Legs of Fury, a two-button rhythm brawler, moving onto Kiln, the engine workspace in `packages/`. Engine code goes in `packages/<p>/src` (map below). Fury lives in `games/fury` (sim, views, sound, save and React screens; `games/fury/AGENTS.md`); the engine-grade code it kept from the original game waits in `games/fury/src/legacy` for the package that replaces it. Before editing a package, read its `src/index.ts` TSDoc, its `tests/` and its `AGENTS.md`. Root code imports a package by relative path to its `src/index.ts`, never deeper. Deleted code of the original game is in git at the quarry commit in `tooling/quarry.json`: `git show 2db1d57:<path>`; docs cite it as `quarry:<path>`.

## Commands

- Inner loop: `pnpm verify:diff` (the pre-commit hook), `pnpm test -- <file>`, `pnpm e2e --affected`, `pnpm typecheck`, `pnpm lint`.
- Before stopping: `pnpm verify` in the background (under 8 min; every step runs even after a failure), then read `.logs/latest/verify-summary.json` and the failed steps' logs. One full run at a time: a second fails on `.logs/verify.lock`.
- `pnpm golden` replays Fury's goldens. `pnpm vrt` compares stills in Docker. Browser specs build into `dist-e2e` and serve on a free port in 4300-4399; set `E2E_OUT_DIR` and `E2E_PORT` for parallel runs. Never stop a dev server you did not start (the user's `pnpm dev`).
- `pnpm gates:list` prints every gate, cap, scope and exemption. Run `pnpm gates:sync` after editing `tooling/gates/manifest.json`. `pnpm kiln new package <name> --purpose "…"` scaffolds a package with its manifest entry. `pnpm bench -- core` counts GC scavenges.
- TypeScript scripts run as `node --import tsx <file>`.
- Failures print [AGENT FIX]: do it. Never raise a baseline, loosen lint config, add an exemption, or hand-edit a golden or snapshot.

## Map

Written by `pnpm gates:sync` from the manifest; edit the manifest, never the table.

<!-- gates:map -->

| Path                    | Layer | May import                                                          | Agent notes                      |
| ----------------------- | ----- | ------------------------------------------------------------------- | -------------------------------- |
| `packages/core`         | 0     | -                                                                   | `packages/core/AGENTS.md`        |
| `packages/rig`          | 1     | @kiln/core                                                          | `packages/rig/AGENTS.md`         |
| `packages/assets`       | 1     | @kiln/core                                                          | `packages/assets/AGENTS.md`      |
| `packages/physics`      | 1     | @kiln/core, @dimforge/rapier2d-deterministic-compat                 | `packages/physics/AGENTS.md`     |
| `packages/audio`        | 2     | @kiln/core, @kiln/assets                                            | `packages/audio/AGENTS.md`       |
| `packages/render`       | 2     | @kiln/core, @kiln/assets, pixi.js                                   | `packages/render/AGENTS.md`      |
| `packages/platform`     | 2     | @kiln/core                                                          | `packages/platform/AGENTS.md`    |
| `packages/rig-pixi`     | 3     | @kiln/core, @kiln/rig, @kiln/render, pixi.js                        | `packages/rig-pixi/AGENTS.md`    |
| `packages/rig-physics`  | 3     | @kiln/core, @kiln/rig, @kiln/physics                                | `packages/rig-physics/AGENTS.md` |
| `packages/host`         | 4     | @kiln/core, @kiln/assets, @kiln/audio, @kiln/render, @kiln/platform | `packages/host/AGENTS.md`        |
| `packages/react`        | 5     | @kiln/core, @kiln/host, react, react-dom                            | `packages/react/AGENTS.md`       |
| `packages/testkit`      | T     | any package (tests only)                                            | `packages/testkit/AGENTS.md`     |
| `games/<g>/src/sim`     | game  | @kiln/core                                                          | -                                |
| `games/<g>/src/rigs`    | game  | @kiln/core, @kiln/rig, sim/types                                    | -                                |
| `games/<g>/src/content` | game  | @kiln/core, sim/types                                               | -                                |
| `games/<g>/src/save`    | game  | @kiln/core, sim/types                                               | -                                |
| `games/<g>/src/view`    | game  | any                                                                 | -                                |
| `games/<g>/src/audio`   | game  | any                                                                 | -                                |
| `games/<g>/src/ui`      | game  | any                                                                 | -                                |
| `games/<g>/src/legacy`  | game  | any                                                                 | -                                |

<!-- /gates:map -->

## Invariants

- Pure code (tag `pure`: core, rig, a game's sim, rigs, save and content, and the Fury files the manifest tags): Math only abs, ceil, floor, round, trunc, sign, sqrt, min, max, imul, fround, clz32, PI; no `**`, Infinity, NaN, Date, performance, timers, async or crypto; use `@kiln/core#dmath` and `@kiln/core#stream` [ast-grep:kiln-pure] [ast-grep:kiln-pure-pow] [ast-grep:kiln-pure-nonfinite] [depcruise:sim-pure]
- Fury's outcome is a function of seed and logged input: taps, picks and rerolls (`'L' | 'R' | {pick: n} | 'X'`) reach the sim only through `games/fury/src/session.ts#FurySession`, one step per `games/fury/src/sim/tuning.ts#STEP`; sim code reads no wall clock [ast-grep:kiln-pure] [gate:golden]
- An outcome change is alone in its commit: bump `RULES` in `games/fury/src/sim/tuning.ts` to the next value in `tooling/gates/approved-rules.json`, then `pnpm golden:record`. An unintended drift is a determinism bug: bisect to its first bad tick [gate:golden]
- State is plain JSON data: no class instances, Map, Set, functions or non-finite numbers; a game's sim declares no `class` and keeps Map and Set types in its `sim/types` [ast-grep:kiln-sim-class] [ast-grep:kiln-sim-collections] [test:packages/core/tests/hash.test.ts]
- Views draw the state they are handed and read no clock or dice of their own: time from the caller's frame, randomness from a seeded stream keyed by what is drawn [ast-grep:kiln-view] [ast-grep:no-math-random]. Only view code (tag `view`) imports pixi.js, only UI code (tag `ui`) imports React [depcruise:pixi-confined] [depcruise:react-confined]
- Ownership: only `packages/render` creates GPU resources (applications, renderers, render textures, filters, Ticker), only `packages/audio` an AudioContext, only `packages/platform` touches window and document listeners, storage, rAF and navigator, and only the loaders fetch. Fury's current owners are in the manifest `exempt` list until their wave; the list only shrinks [ast-grep:kiln-gpu-owner] [ast-grep:kiln-audio-owner] [ast-grep:kiln-platform-owner] [ast-grep:no-raw-fetch] [gate:exemptions]
- Layering: a package imports only what its map row lists, through each entry; packages never import a game or `app/`; shipped code never imports `tests/`, `tooling/`, the testkit, devDependencies or Node built-ins [gate:architecture]
- Functions whose TSDoc says `@hot` allocate nothing: no `new`, object, array or template literals, closures, spread, map, filter or slice [oxlint:kiln/hot-no-alloc]
- Every exported `*Port` interface has a fake exported by `@kiln/testkit`, added in the same change [gate:port-has-fake]
- Saves go through `games/fury/src/save/save.ts#readFurySave` and `games/fury/src/save/save.ts#writeFurySave` with `games/fury/src/save/save.ts#furyStorage` [ast-grep:no-raw-storage]; a format change ships a migration and an old-save fixture test (none exists yet)
- Assets: reuse what `public/` holds; never delete, rename or re-encode a file there, and add no image or sound unless the user asks. Every media request Fury makes is inventoried [gate:asset-inventory]
- `games/fury/src/legacy` keeps only what Fury's closure reaches; delete a file Fury stops importing [gate:closure]
- Caps, with floors in `tooling/lint/anti-tamper.mjs` that the manifest may only undercut: 350 code lines and 500 lines in all per file, 85 per function, cognitive complexity 10, 20 source files per folder [gate:lint-config-integrity] [gate:file-size] [gate:folder-structure]
- npm versions are exact; shared ones are `catalog:` entries in pnpm-workspace.yaml, which keeps minimumReleaseAge. Add or upgrade a dependency only when the task says so [gate:check-wiring]
- Files matching the manifest `generated` globs (goldens, vectors, the baselines in `.guardrails/` and `.ast-grep/lint-baseline.json`) come only from their manifest generator. A moved file re-keys its baseline entries with `tooling/guardrails/ratchet.mjs` `--rename <old> <new>` [gate:generated-fresh] [gate:ast-grep-ratchet]
- Export names are unique across the workspace [gate:unique-exports]; every export has TSDoc [oxlint:kiln/require-tsdoc]; no suppression comment of any check [oxlint:kiln/no-lint-suppression]
- Tests name subject, input and result in a sentence, assert specific values, and are never skipped or snapshotted [oxlint:kiln/require-test-description] [oxlint:kiln/no-shallow-assertions] [oxlint:kiln/no-disabled-tests] [oxlint:kiln/no-snapshot-assertions]; browser specs wait for conditions, never time, and move a held run with `games/fury/tests/browser/fury-fixtures.ts#seekTick` [ast-grep:no-wait-for-timeout]
- Production builds carry no `__fury` or `__kiln` debug handle [gate:check-dist]
- A package's `AGENTS.md` (at most 40 lines, contracts the code cannot show) is due by its manifest `agents` wave; agent docs name files and symbols, never line numbers [gate:gates:check] [gate:doc-refs]
- Fury directives, the user's standing rules: no beat-driven resizing and no brightness pulsing (players see flicker); levels about 30 s; no life meter and no one-hit kill, damage shows as a red vignette; Again restarts the same level; rampage is earned with yeets and lasts; nothing spawns from nowhere or out of sight [test:games/fury/tests/fury-run.test.ts] [test:games/fury/tests/fury-rules.test.ts] [test:games/fury/tests/fury-fairness.test.ts] [test:games/fury/tests/directives.test.ts]. Flicker has no test yet: playtest it (read-only playtest subagents are welcome).

## One way

| Need                                | Use                                                                                                                                                                                                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Randomness                          | `@kiln/core#stream` and `@kiln/core#nextRandom`, keyed by what the draw decides; `@kiln/core#random` for one seed                                                                                                                                                 |
| Engine-stable math                  | `@kiln/core#dmath`                                                                                                                                                                                                                                                |
| Sim time and input                  | `games/fury/src/session.ts#FurySession` (audio clock, fixed step, tap, pick, reroll); a new sim: `@kiln/core#Runner` on a `@kiln/core#ClockPort`                                                                                                                  |
| Replays and hashes                  | `@kiln/core#InputLogRecorder`, `@kiln/core#replay`, `@kiln/core#stateHash`; Fury's goldens: `games/fury/tests/support/golden.ts`                                                                                                                                  |
| Drawing                             | Pixi 8 Graphics chains on the layers of `games/fury/src/view/stage.ts#FuryStage`                                                                                                                                                                                  |
| Textures                            | `games/fury/src/view/art.ts#FuryArt`                                                                                                                                                                                                                              |
| Shaders                             | extend a filter in `games/fury/src/view/shaders/`, on the vertex stages and `proceduralProgram` of `games/fury/src/legacy/render/`; no other file may create one until `packages/render` can [ast-grep:kiln-gpu-owner]; mesh shaders in `games/fury/src/view/fx/` |
| Tweens                              | `@kiln/core#ease`                                                                                                                                                                                                                                                 |
| Text                                | `games/fury/src/view/popups.ts#Popups`, set in `games/fury/src/view/popups.ts#DISPLAY_FONT`                                                                                                                                                                       |
| Sound                               | `games/fury/src/audio/sound.ts#FurySound`, ids in `games/fury/src/audio/sound.ts#FURY_SOUNDS`, bundled files in `games/fury/src/audio/ids.ts#AUDIO_IDS`                                                                                                           |
| UI and screens                      | React in `games/fury/src/ui` (screens in `games/fury/src/ui/fury-app.tsx`), styles in `games/fury/src/ui/fury.css`, dynamic values as CSS custom properties; a new state table: `@kiln/core#machine`                                                              |
| Attacker motion                     | `games/fury/src/sim/combat/paths.ts#placeEnemy`                                                                                                                                                                                                                   |
| Media bytes                         | `games/fury/src/legacy/assets/load-step.ts#mediaBytes`; art through `games/fury/src/legacy/render/asset-loading.ts#ArenaArtwork`                                                                                                                                  |
| Lifetimes, watched values, failures | `@kiln/core#createScope`, `@kiln/core#signal`, `@kiln/core#Result`                                                                                                                                                                                                |
| Test clock, GC counts               | `@kiln/testkit#ManualClock`, `@kiln/testkit#scavenges`                                                                                                                                                                                                            |

## Library truth

Read the installed types, not memory: Pixi 8.23 in `node_modules/pixi.js/lib/index.d.ts` (v7 idioms fail [ast-grep:kiln-shipped]), React 19 in `node_modules/@types/react`, Rapier 0.20 (`@dimforge/rapier2d-deterministic-compat`) only inside `packages/physics`.

## Style

- Units are seconds, px and radians unless a name ends in Ms, Samples or Tick.
- State: closed unions instead of boolean flags; never store what can be derived. Tests drive the real sim or package and never mock the unit under test.
- Comments say why, never what or what you did [oxlint:kiln/no-redundant-comment] [oxlint:kiln/no-commented-out-code] [oxlint:kiln/no-deferred-work-comments].
- Extend the seams that exist (`games/fury/src/sim/sim.ts#stepFury`, `games/fury/src/session.ts#FurySession`, `games/fury/src/audio/sound.ts#FurySound`, `games/fury/src/save/save.ts`) before adding a layer: no single-implementation interfaces, factories, pass-through wrappers or unused options.
- Shipped code has no `as`, no `!`, no raw `string` ids, no swallowed errors and no inline styles [ast-grep:no-type-assertion] [ast-grep:no-non-null-assertion] [ast-grep:no-raw-string-id] [ast-grep:no-silent-catch] [ast-grep:no-inline-style-declarations].
