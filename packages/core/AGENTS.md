# @kiln/core

Layer 0: the determinism kit and the primitives every layer shares. It imports nothing and never touches the DOM, timers, async or npm packages. The API reference is the TSDoc of `packages/core/src/index.ts`; the tests in `packages/core/tests` show each contract at work.

## Contracts the code cannot show at a glance

- Pure code (core, rig, every game's sim, rigs, save and content) calls `@kiln/core#dmath`, never Math.sin and kin, whose last bits differ between engines; no `**`, Infinity or NaN either [ast-grep:kiln-pure] [ast-grep:kiln-pure-pow] [ast-grep:kiln-pure-nonfinite].
- Randomness is derived where it is used, from stable keys: `stream(seed, 'game:what', level)`. A stream kept in state is re-keyed at every checkpoint boundary, so a resumed run equals a continuous one. Labels never contain `#`.
- `@kiln/core#stateHash` refuses what is not plain JSON data and names its path. 'legacy' mode (Infinity hashed as "∞") exists for Fury until its state drops Infinity; set it once on `SimDef.hash`, never per call.
- dmath's bits are pinned by `packages/core/tests/fixtures/dmath-vectors.json`. Regenerate it with `node --import tsx packages/core/tests/support/dmath-vectors.ts` only for an intended dmath change, alone in its commit [test:packages/core/tests/dmath-vectors.test.ts].
- Input reaches a sim only through `@kiln/core#Runner` as logged actions. An action's tick is the step that applies it, before that step advances. A paused run drops input, pause() drops the queue, and the gesture that resumes or starts a run is consumed [test:packages/core/tests/runner-inputs.test.ts].
- frame() returns the same result object every frame, and onTick's event list is reused every tick: read them, never keep them.
- A frame never catches up more than `DEFAULT_STALL.rebaseS` (30 ticks at 120 Hz); longer gaps skip time, and a gap over 1 s or a third skip in 10 s pauses with reason 'stall'. The host reseeks music on 'rebased' [test:packages/core/tests/runner-stall.test.ts].
- Record live runs with `@kiln/core#InputLogRecorder` and check them with `@kiln/core#replay`: checks at tick 0 after create and every `CHECK_EVERY` ticks. A mismatch is a determinism bug: bisect to its tick [test:packages/core/tests/log.test.ts].
- Functions whose TSDoc says `@hot` (Runner.frame and its queue, the ease curves) allocate nothing [oxlint:kiln/hot-no-alloc]; `pnpm bench -- core` holds them to at most 2 scavenges per 100k steps.
- `@kiln/core#createScope`: own each resource in the scope whose lifetime matches it. Whatever reaches a disposed scope is freed at once, so a late load cannot leak.
- Every `*Port` interface needs a fake in `packages/testkit/src`; ClockPort's is ManualClock in `packages/testkit/src/fakes/clock.ts` [gate:port-has-fake].
