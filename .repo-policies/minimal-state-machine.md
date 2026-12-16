# Policy: Minimal State Representation

Reject boolean soup (`isLoading && !hasError && isReady`) where a closed union makes invalid states unrepresentable; the brawl already uses a `phase` union in `FuryState` (lib/fury/types.ts).

Reject derived state stored separately when it can be computed from canonical state, such as a view field the presenter could derive from `FuryState` each frame.

Simulation state stays a pure function of seed, inputs and the fixed step: no wall-clock reads or `Math.random()` inside it.
