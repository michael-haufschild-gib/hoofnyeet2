# @kiln/testkit

Layer T: what the packages' tests share. It may import any package; shipped code never imports it [depcruise:testkit-dev-only]. The API reference is the TSDoc of `packages/testkit/src/index.ts`; `packages/testkit/tests` shows each contract at work on the walk sim of `packages/testkit/tests/support/walk-sim.ts`.

## Contracts the code cannot show at a glance

- `packages/testkit/src/index.ts#packageContractProblems` holds every package to its layer table there: a package added to the manifest needs its row in that table first [test:packages/testkit/tests/contract.test.ts].
- The source imports packages by relative path to their entries and no npm package: fast-check, Playwright and pixi.js are root dependencies, not testkit's, so `@kiln/testkit#arb` takes a plan fast-check drew (`plans.map(arb.log(sim))`) instead of building the arbitrary, `@kiln/testkit#sceneProbe` reads any Container through its own `@kiln/testkit#ProbeContainer` shape, and the Playwright helpers live beside the spec in `packages/testkit/tests/browser/harness.ts` [depcruise:kiln-npm-testkit].
- `@kiln/testkit#playSim` calls the bot after create and after every step; what it returns is logged at the next tick, as InputLog format 1 logs an action at the step that applies it. A bot reads the state and never changes it.
- `@kiln/testkit#checkGolden` places a drift only at the check that sees it (every `@kiln/core#CHECK_EVERY` ticks). Pass the build the golden was recorded with as `reference`, or call `@kiln/testkit#divergence`, to get the exact first tick and state path. The same sim given twice to divergence exposes hidden state outside the sim state [test:packages/testkit/tests/golden.test.ts].
- `@kiln/testkit#bootstrap` seeds its resampling with the key, so an interval is the same on every machine; `@kiln/testkit#sweep` keys each field `<sim id>:<field>` [test:packages/testkit/tests/sweep.test.ts].
- Property tests use a fixed fast-check seed and 100 runs in verify [test:packages/testkit/tests/arb.test.ts].
- Fakes of `@kiln/core` ports go in `packages/testkit/src/fakes`, one file per area, shaped like their ports; ManualClock in `packages/testkit/src/fakes/clock.ts` is ClockPort's [gate:port-has-fake].

## Fixture game

- `@kiln/testkit#metronome` is the fixture game for host and React tests: every GameDef member of design section 3.2 but the scene, on the performance clock. A test gives the scene as `@kiln/testkit#MetronomeProbe` presenters, which record each call in a shared journal and can throw on a chosen frame. Its catalog holds two files public/ ships, checked against their sizes [test:packages/testkit/tests/metronome-game.test.ts].
- `@kiln/testkit#metronomeTaps` pressed at their times reach the state `@kiln/testkit#metronomeBot` reaches, at any display rate [test:packages/testkit/tests/metronome-sim.test.ts]; a host cadence test holds the host to the same hash.

## Browser fixtures

- The e2e build (`tooling/e2e/vite.config.ts`) adds `tooling/e2e/harness.html`, which mounts `packages/<p>/tests/browser/fixtures/<name>.ts` at `/tooling/e2e/harness.html?fixture=<p>/<name>`. A fixture default-exports a `@kiln/testkit#FixtureMount`; the spec opens it with `openFixture` and calls its handle with `callFixture`, both in `packages/testkit/tests/browser/harness.ts`.
- Handles take and return JSON only: arguments and results cross into the page as JSON, so pass text for a value JSON cannot carry intact.
- Specs wait for conditions, never time [ast-grep:no-wait-for-timeout]. Run browser specs one at a time on this machine: `pnpm e2e -- --project=chromium packages/testkit/tests/browser/harness.spec.ts`.

## Goldens and stills

- `tooling/golden` checks, records and updates a game's goldens through its runner (`tooling/golden/runner.ts#GoldenRunner`; Fury's is `games/fury/scripts/fury-golden.mjs`, replaying through `games/fury/tests/support/golden.ts` with the strict hash) and imports no game code, because the gate fixtures copy `tooling/` alone.
- `pnpm golden:update --game fury --reason "<why>"` re-records only after an approved RULES bump in `tooling/gates/approved-rules.json`, refuses a drop in stops, runs `games/fury/tests/fury-fairness.test.ts` and the balance sweep, and stamps each header; `pnpm golden` checks the stamp. `golden:record` refuses goldens of another rules value.
- `pnpm vrt:update --game fury --reason "<why>"` re-records the stills only after an approved VIEW_RULES bump; `tooling/e2e/view-rules.json` holds the value the committed stills were recorded at. It starts Docker, which the user does not run locally: ask before re-recording.
