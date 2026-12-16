# Policy: No Premature Abstractions

Reject single-implementation interfaces, factories, speculative strategy or plugin layers, unused options or flags, and pass-through wrappers that add indirection without hiding real complexity or decoupling a real boundary.

The brawl already has its seams: `stepFury` (lib/fury/sim.ts) for the rules, `FurySession` (lib/fury/session.ts) for clock, input and drawing, `FurySound` (lib/fury/audio/sound.ts) for audio, and lib/fury/save.ts for persistence. Extend those before adding a layer.

Flag a new module that could collapse into its only caller without hurting testability, or that exists for fewer than three real callers.
