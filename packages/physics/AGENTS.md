# @kiln/physics

Layer 1: rigid bodies on the deterministic Rapier build, loaded lazily. Presentation only: a sim never imports it [depcruise:sim-pure], and nothing it reports feeds an outcome. The API reference is the TSDoc of `packages/physics/src/index.ts`; the tests in `packages/physics/tests` show each contract at work.

## Contracts the code cannot show at a glance

- Reach Rapier only through `@kiln/physics#loadPhysics`. Its import() is what keeps Rapier's 140 KB of JS and 1.5 MB of WebAssembly out of every chunk the title loads; no other file imports `@dimforge/*` or `packages/physics/src/world.ts` [depcruise:rapier-confined] [test:packages/physics/tests/load.test.ts].
- A failed load (offline, the 20 s deadline, a compile error) rejects, and the next loadPhysics() starts afresh: show the failure and offer a retry, never cache it [test:packages/physics/tests/load.test.ts].
- Equal calls in equal order give equal hash() in every Node process (no browser-engine test yet); read() and contacts() never change it. Drive spawn, motor and impulse from sim ticks, never from frame time, and step every second sim tick with no per-frame cap: a cap makes the pixels depend on the display rate [test:packages/physics/tests/determinism.test.ts].
- despawn() hides a body from read() and the cap at once; the next step() removes it and its joints first, in spawn order, so the order of despawn calls never changes a hash. Calls with its id fail after that step [test:packages/physics/tests/despawn.test.ts].
- Bound the cost at spawn: maxBodies from `@kiln/physics#bodyBudget` (64 desktop, 32 mobile, halved at tier 3). spawn throws at the cap, so despawn the oldest debris (and draw it as a sprite) first [test:packages/physics/tests/world.test.ts].
- Units are px, s, rad and kg; density is kg/m² with 1 m = unitsPerMetre px, impulses kg·px/s. Pick unitsPerMetre near a typical body's size: Rapier's tolerances assume bodies about 1 m across. Values come back at f32 precision [test:packages/physics/tests/world.test.ts].
- Hulls thinner than 2% of their length are refused: Rapier cannot build them and traps on coincident points [test:packages/physics/tests/world.test.ts].
- Motors are acceleration-based on the body's own inertia, so a limb pinned at one end answers about twelve times softer than a wheel on its centre: a limb needs about k = 1000, d = 200 where a wheel settles with k = 400, d = 40 [test:packages/physics/tests/motor.test.ts].
- At most 16 layers (`@kiln/physics#MAX_LAYERS`); bit i is the i-th key, and two layers collide when either lists the other [test:packages/physics/tests/layers.test.ts].
- free() every world: WebAssembly memory never shrinks, so a leaked world is lost for the page's life. Loading reserves 4 MiB once [test:packages/physics/tests/memory.test.ts].
- read, step, motor, impulse and contacts are @hot and allocate nothing themselves; Rapier's bindings still make a typed-array view per value they copy out. `pnpm bench -- physics` holds a 64-body tick to at most 20 scavenges per 10k steps (`packages/physics/tests/bench/physics.bench.ts`).
- The build serves the WebAssembly as one hashed file through `tooling/vite/wasm-asset.ts#wasmAsset`, which pins the wasm's sha256 and the loader's shape. On a Rapier upgrade, check that the new wasm needs no WebAssembly feature beyond bulk memory, non-trapping float-to-int and sign extension (Safari 15, below the iOS 16.4 floor), then re-pin [test:tooling/vite/tests/wasm-asset.test.ts].
