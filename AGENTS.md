# Agent guide

Hoof & Yeet: Hind Legs of Fury, a button-mashing brawler on Kiln, the engine workspace in `packages/`. Engine code goes in `packages/<p>/src` (map below). Fury lives in `games/fury` (sim, rigs, views, sound, save and React screens; `games/fury/AGENTS.md`) and runs on `@kiln/host`. The map's `games/<g>/src/legacy` row is a gate scope with nothing left in it: add nothing there. Before editing a package, read its `src/index.ts` TSDoc, its `tests/` and its `AGENTS.md`. Root code imports a package by relative path to its `src/index.ts`, never deeper. Deleted code of the original game is in git at the quarry commit in `tooling/quarry.json`: `git show 2db1d57:<path>`; docs cite it as `quarry:<path>`, and `.claude/skills/port-from-quarry/SKILL.md` says what to port and where.

## Shared checkout, cleanup and commands

- Work on local `main` in the original checkout. This applies to every subagent. Give each worker separate files to own and coordinate commits. Do not create branches, worktrees, clones or scratch copies of the repository.
- Check `git status` before editing, staging or cleaning. Preserve other people's changes, local plans, credentials, source assets and running services. Stage only files owned by the task.
- Keep test data in memory and reuse one build and preview. For targeted visual reviews use `FURY_GALLERY=1 pnpm e2e <spec>`. For a local failure trace append `--trace retain-on-failure`. Keep both off for full local runs.
- Clean up as you go. Each worker removes its own temporary files, captures, traces and obsolete builds after use. Keep concise results and requested deliverables. Before handing back, check disk use, `git status` and `git worktree list`. Never run a blanket clean.
- Inner loop: `pnpm verify:diff` (the pre-commit hook), `pnpm test -- <file>`, `pnpm e2e --affected`, `pnpm typecheck`, `pnpm lint`. Run TypeScript scripts with `node --import tsx <file>`.
- Before stopping: `pnpm verify` in the background (every step runs even after a failure), then read `.logs/latest/verify-summary.json` and the failed steps' logs. One full run at a time: a second fails on `.logs/verify.lock`.
- `pnpm golden` replays Fury's goldens. Browser specs build into `dist-e2e` and serve on a free port in 4300-4399 (`E2E_OUT_DIR`, `E2E_PORT`); run one browser command at a time on this machine. CI runs code checks, unit tests, replays and the production build only. Keep all browser checks, including asset inventory, local. Never run `pnpm vrt` or refresh reference images without explicit approval. Never stop a dev server you did not start (the user's `pnpm dev`).
- `pnpm gates:list` prints every gate, cap, scope and exemption. Run `pnpm gates:sync` after editing `tooling/gates/manifest.json`. `pnpm kiln new package <name> --purpose "…"` scaffolds a package with its manifest entry. `pnpm bench -- core` counts GC scavenges.
- Failures print [AGENT FIX]: do it. Never raise a baseline, loosen lint config, add an exemption, or hand-edit a golden or snapshot.

## Map

Written by `pnpm gates:sync` from the manifest; edit the manifest, never the table.

<!-- gates:map -->

| Path                    | Layer | May import                                                                                                                          | Agent notes                      |
| ----------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `packages/core`         | 0     | -                                                                                                                                   | `packages/core/AGENTS.md`        |
| `packages/rig`          | 1     | @kiln/core                                                                                                                          | `packages/rig/AGENTS.md`         |
| `packages/assets`       | 1     | @kiln/core                                                                                                                          | `packages/assets/AGENTS.md`      |
| `packages/physics`      | 1     | @kiln/core, @dimforge/rapier2d-deterministic-compat                                                                                 | `packages/physics/AGENTS.md`     |
| `packages/audio`        | 2     | @kiln/core, @kiln/assets                                                                                                            | `packages/audio/AGENTS.md`       |
| `packages/render`       | 2     | @kiln/core, @kiln/assets, pixi.js                                                                                                   | `packages/render/AGENTS.md`      |
| `packages/platform`     | 2     | @kiln/core                                                                                                                          | `packages/platform/AGENTS.md`    |
| `packages/rig-pixi`     | 3     | @kiln/core, @kiln/rig, @kiln/render, pixi.js                                                                                        | `packages/rig-pixi/AGENTS.md`    |
| `packages/rig-physics`  | 3     | @kiln/core, @kiln/rig, @kiln/physics                                                                                                | `packages/rig-physics/AGENTS.md` |
| `packages/host`         | 4     | @kiln/core, @kiln/assets, @kiln/audio, @kiln/render, @kiln/platform                                                                 | `packages/host/AGENTS.md`        |
| `packages/react`        | 5     | @kiln/core, @kiln/host, react, react-dom                                                                                            | `packages/react/AGENTS.md`       |
| `packages/testkit`      | T     | any package (tests only)                                                                                                            | `packages/testkit/AGENTS.md`     |
| `games/<g>/src/sim`     | game  | @kiln/core                                                                                                                          | -                                |
| `games/<g>/src/rigs`    | game  | @kiln/core, @kiln/rig, sim/types                                                                                                    | -                                |
| `games/<g>/src/content` | game  | @kiln/core, sim/types                                                                                                               | -                                |
| `games/<g>/src/save`    | game  | @kiln/core, sim/types                                                                                                               | -                                |
| `games/<g>/src/view`    | game  | any                                                                                                                                 | -                                |
| `games/<g>/src/audio`   | game  | any                                                                                                                                 | -                                |
| `games/<g>/src/ui`      | game  | any                                                                                                                                 | -                                |
| `games/<g>/src/legacy`  | game  | any                                                                                                                                 | -                                |
| `apps/desktop/src`      | app   | @game/fury, Kiln entries, pixi.js, react, react-dom                                                                                 | -                                |
| `apps/mobile/src`       | app   | @game/fury, Kiln entries, @capacitor/android, @capacitor/app, @capacitor/core, @capacitor/haptics, @capacitor/ios, react, react-dom | -                                |
| `apps/roblox/src`       | app   | @game/fury, Kiln entries                                                                                                            | -                                |
| `apps/web/src`          | app   | @game/fury, Kiln entries, react, react-dom                                                                                          | -                                |

<!-- /gates:map -->

## Invariants

- Pure code (tag `pure`: core, rig, a game's sim, rigs, save and content, and the Fury files the manifest tags): Math only abs, ceil, floor, round, trunc, sign, sqrt, min, max, imul, fround, clz32, PI; no `**`, Infinity, NaN, Date, performance, timers, async or crypto; use `@kiln/core#dmath` and `@kiln/core#stream` [ast-grep:kiln-pure] [ast-grep:kiln-pure-pow] [ast-grep:kiln-pure-nonfinite] [depcruise:sim-pure]
- Fury's outcome is a function of seed and logged input: presses of `games/fury/src/input.ts#FURY_INPUT` (stamped at their time) and the perk screen's `games/fury/src/game.ts#FuryCommand` (on the next frame's tick) reach `games/fury/src/sim/def.ts#furySim` only as `games/fury/src/sim/def.ts#FuryAction` values the host's Runner logs, one step per `games/fury/src/sim/tuning.ts#STEP`; sim code reads no wall clock [ast-grep:kiln-pure] [gate:golden]
- An outcome change is alone in its commit: bump `RULES` in `games/fury/src/sim/tuning.ts` to the next value in `tooling/gates/approved-rules.json`, then `pnpm golden:update --game fury --reason "<why>"`. An unintended drift is a determinism bug: bisect to its first bad tick [gate:golden]
- State is plain JSON data: no class instances, Map, Set, functions or non-finite numbers; a game's sim declares no `class` and keeps Map and Set types in its `sim/types` [ast-grep:kiln-sim-class] [ast-grep:kiln-sim-collections] [test:packages/core/tests/hash.test.ts]
- Views draw the state they are handed and read no clock or dice of their own: time from the caller's frame, randomness from a seeded stream keyed by what is drawn [ast-grep:kiln-view] [ast-grep:no-math-random]. Only view code (tag `view`) imports pixi.js, only UI code (tag `ui`) imports React [depcruise:pixi-confined] [depcruise:react-confined]
- Ownership: only `packages/render` creates GPU resources (applications, renderers, render textures, filters, Ticker), only `packages/audio` an AudioContext, only `packages/platform` touches window and document listeners, storage, rAF and navigator, and only the loaders fetch. Fury's current owners are in the manifest `exempt` list until their wave; the list only shrinks [ast-grep:kiln-gpu-owner] [ast-grep:kiln-audio-owner] [ast-grep:kiln-platform-owner] [ast-grep:no-raw-fetch] [gate:exemptions]
- Physics only draws: no sim, rig or save imports `@kiln/physics` or `@kiln/rig-physics`, nothing they report feeds an outcome, and Rapier loads through `@kiln/physics#loadPhysics` when a level is built, never on the title [depcruise:sim-pure] [depcruise:rapier-confined] [test:games/fury/tests/browser/physics.spec.ts]
- Layering: a package imports only what its map row lists, through each entry; packages never import a game or anything in `apps/`; shipped code never imports `tests/`, `tooling/`, the testkit, devDependencies or Node built-ins [gate:architecture]
- Functions whose TSDoc says `@hot` allocate nothing: no `new`, object, array or template literals, closures, spread, map, filter or slice [oxlint:kiln/hot-no-alloc]
- Every exported `*Port` interface has a fake exported by `@kiln/testkit`, added in the same change [gate:port-has-fake]
- Saves: a game's `@kiln/core#SaveSchema`, stored by `@kiln/platform#openStore` (Fury's is `games/fury/src/save/save.ts#FURY_SAVE`, parsed by `games/fury/src/save/save.ts#parseFurySave`) [ast-grep:no-raw-storage]; a format change bumps its version and ships `migrate[old]` with an old-save fixture test
- Assets: reuse what `public/` holds; never delete, rename or re-encode a file there, and add no image or sound unless the user asks. Every media request Fury makes is inventoried [gate:asset-inventory]
- Caps, with floors in `tooling/lint/anti-tamper.mjs` that the manifest may only undercut: 350 code lines and 500 lines in all per file, 85 per function, cognitive complexity 10, 20 source files per folder [gate:lint-config-integrity] [gate:file-size] [gate:folder-structure]
- npm versions are exact; shared ones are `catalog:` entries in pnpm-workspace.yaml, which keeps minimumReleaseAge. Add or upgrade a dependency only when the task says so [gate:check-wiring]
- Files matching the manifest `generated` globs (goldens, vectors, the baselines in `.guardrails/` and `.ast-grep/lint-baseline.json`) come only from their manifest generator. A moved file re-keys its baseline entries with `tooling/guardrails/ratchet.mjs` `--rename <old> <new>` [gate:generated-fresh] [gate:ast-grep-ratchet]
- Export names are unique across the workspace [gate:unique-exports]; every export has TSDoc [oxlint:kiln/require-tsdoc]; no suppression comment of any check [oxlint:kiln/no-lint-suppression]
- Tests name subject, input and result in a sentence, assert specific values, and are never skipped or snapshotted [oxlint:kiln/require-test-description] [oxlint:kiln/no-shallow-assertions] [oxlint:kiln/no-disabled-tests] [oxlint:kiln/no-snapshot-assertions]; browser specs wait for conditions, never time, and move a held run with `games/fury/tests/browser/fury-fixtures.ts#seekTick` [ast-grep:no-wait-for-timeout]
- Production builds carry no `__fury` or `__kiln` debug handle [gate:check-dist]
- A package's `AGENTS.md` (at most 40 lines, contracts the code cannot show) is due by its manifest `agents` wave; agent docs name files and symbols, never line numbers [gate:gates:check] [gate:doc-refs]
- Keep Fury’s difficulty frozen at the R102 balance (`games/fury/src/sim/tuning.ts#RULES`). Preserve enemy and boss stats, spawns, hit windows, player damage, progression, perks and ability timing across builds. Treat balance findings as observations until the user explicitly reopens tuning. Spectators and test players must use the same rules. Keep the following Fury directives in force. No beat-driven resizing and no brightness pulsing (players see flicker); levels about 30 s; no life meter and no one-hit kill, damage shows as a red vignette; Again restarts the same level; rampage is earned with yeets and lasts; nothing spawns from nowhere or out of sight [test:games/fury/tests/fury-run.test.ts] [test:games/fury/tests/fury-rules.test.ts] [test:games/fury/tests/fury-fairness.test.ts] [test:games/fury/tests/directives.test.ts]. Playtest for flicker.

## One way

- Randomness: `@kiln/core#stream` and `@kiln/core#nextRandom`, keyed by what the draw decides; `@kiln/core#random` for one seed. Engine-stable math: `@kiln/core#dmath`. Tweens: `@kiln/core#ease`.
- Running a game: `@kiln/host#createHost` plays a `@kiln/host#GameDef` with the Runner on the audio clock, stamped input from its ActionMap, cues, save, screens and outcomes. `games/fury/src/game.ts#startFury` starts Fury and hands its prepared assets to the run. A sim alone: `@kiln/core#Runner` on a `@kiln/core#ClockPort`.
- Views: a `@kiln/host#Presenter` ticks with the sim and draws at the frame's alpha. Fury's views are one presenter, `games/fury/src/view/scene.ts#FuryScene`, adapting `games/fury/src/session.ts#FurySession`, which moves them once a frame by the ticks it stepped (at most `@kiln/host#LEGACY_MAX_DT`): add Fury views there, drawn with Pixi 8 Graphics chains on the layers of `games/fury/src/view/stage.ts#FuryStage`.
- Replays and hashes: `@kiln/core#InputLogRecorder`, `@kiln/core#replay`, `@kiln/core#stateHash`; Fury's goldens: `games/fury/tests/support/golden.ts`.
- Textures: `games/fury/src/view/art.ts#FuryArt`; the pony's coats are skins baked by `@kiln/rig-pixi#bake` (`games/fury/src/view/pony/coats.ts`). Media bytes use `@kiln/assets#AssetLoader` and `@kiln/assets#mediaUrl`. Keep the shared opening groups in `games/fury/assets.json` and regenerate with `node tooling/assets/catalog.mjs games/fury`. `games/fury/src/media.ts#FURY_CATALOG` gives previews and Play the same versioned file keys.
- Shaders: `@kiln/render#definePass`, used through `RenderHost.passes.use` (as `games/fury/src/view/shaders/aura.ts` does) or `@kiln/render#unownedPass` where no render host reaches; mesh shaders in `games/fury/src/view/fx/` on `@kiln/render#MESH_VERTEX`, `@kiln/render#unitQuad` and `@kiln/render#warmMesh`. The pixi Filters in `games/fury/src/view/shaders/` are exempt until their wave: add none [ast-grep:kiln-gpu-owner].
- Text: `games/fury/src/view/popups.ts#Popups`, set in `games/fury/src/view/popups.ts#DISPLAY_FONT`.
- Sound: `games/fury/src/audio/cues.ts#FURY_CUES`, the cue table the host plays: a rule per sim event whose sound the event decides, named cues that views play through `games/fury/src/audio/player.ts#FuryCues`, arrivals planned ahead onto the beat. Ids in `games/fury/src/audio/ids.ts#FURY_SOUNDS`, bundled files in `games/fury/src/audio/ids.ts#AUDIO_IDS`, music `games/fury/src/audio/music.ts#FuryMusic`, mix and buzz `games/fury/src/audio/audio.ts#FuryAudio`.
- UI and screens: React in `games/fury/src/ui` (screens in `games/fury/src/ui/fury-app.tsx`) on `@kiln/react#useHost`, `@kiln/react#useSignal` and `@kiln/react#useCommand`; styles in `games/fury/src/ui/fury.css`, dynamic values as CSS custom properties; a new state table: `@kiln/core#machine`.
- Attacker motion: `games/fury/src/sim/combat/paths.ts#placeEnemy`.
- The pony: rig `games/fury/src/rigs/pony.ts#PONY`, clips `games/fury/src/rigs/pony-moves.ts#PONY_MOVES` and `games/fury/src/rigs/pony-acts.ts#PONY_ACTS`, live layer `games/fury/src/rigs/pony-layer.ts#ponyPoseLayer`; `games/fury/src/view/pony/moves.ts#PonyMoves` picks what plays, `games/fury/src/view/pony-view.ts#PonyView` draws it with `@kiln/rig-pixi#RigView`.
- Scenery: `games/fury/src/view/arena/parallax.ts#Scenery`, each world's painting with its parallax layers.
- Ragdolls and flung bodies: `games/fury/src/view/gore.ts#Gore` on `games/fury/src/view/pony/ragdoll.ts#GoreWorld` and `games/fury/src/view/pony/ragdoll.ts#PonyRagdoll` (`@kiln/rig-physics#Ragdoll`); death gags in `games/fury/src/view/deaths.ts#stageDeath`.
- Lifetimes, watched values, failures: `@kiln/core#createScope`, `@kiln/core#signal`, `@kiln/core#Result`. Test clock, GC counts: `@kiln/testkit#ManualClock`, `@kiln/testkit#scavenges`; device fakes in `packages/testkit/src/fakes`.

## Libraries and style

Read the installed types. Pixi 8.23 in `node_modules/pixi.js/lib/index.d.ts` (v7 idioms fail [ast-grep:kiln-shipped]), React 19 in `node_modules/@types/react`, Rapier 0.20 (`@dimforge/rapier2d-deterministic-compat`) only inside `packages/physics`.

- Units are seconds, px and radians unless a name ends in Ms, Samples or Tick.
- State: closed unions instead of boolean flags; never store what can be derived. Tests drive the real sim or package and never mock the unit under test.
- Comments say why, never what or what you did [oxlint:kiln/no-redundant-comment] [oxlint:kiln/no-commented-out-code] [oxlint:kiln/no-deferred-work-comments].
- Extend the seams that exist (`games/fury/src/sim/sim.ts#stepFury`, `games/fury/src/game.ts#startFury`, `games/fury/src/session.ts#FurySession`, `games/fury/src/audio/cues.ts#FURY_CUES`, `games/fury/src/save/save.ts`) before adding a layer: no single-implementation interfaces, factories, pass-through wrappers or unused options.
- Shipped code has no `as`, no `!`, no raw `string` ids, no swallowed errors and no inline styles [ast-grep:no-type-assertion] [ast-grep:no-non-null-assertion] [ast-grep:no-raw-string-id] [ast-grep:no-silent-catch] [ast-grep:no-inline-style-declarations].
