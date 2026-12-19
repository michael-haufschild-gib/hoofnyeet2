# @kiln/host

Layer 4 over @kiln/core, @kiln/assets, @kiln/audio, @kiln/render and @kiln/platform: the page's one host, the runs it plays, the presenter loop and the lifecycle table. The API reference is the TSDoc of `packages/host/src/index.ts`; `packages/host/tests` runs the real host on the device fakes (`packages/host/tests/support/rig.ts`: FakePlatform, FakeRenderHost, AudioEngine on FakeAudioContext, AssetLoader on FakeMedia) and the testkit's metronome.

## Contracts the code cannot show at a glance

- One host per page and one run at a time: `@kiln/host#createHost` makes the devices for one catalog, and start() refuses a game of another and disposes the run before it. Node tests call `@kiln/host#assembleHost` with fakes; never mock the host.
- The host's frame listener is the page's only animation frame callback; Pixi's ticker is pumped by RenderHost.render and requests none. Frames stop while the page hides [test:packages/host/tests/browser/raf.spec.ts].
- Audio unlocks inside the gesture's DOM handler: the host hands `audio.device.unlock` to InputPort.onGesture itself, before any action of that gesture [test:packages/host/tests/unlock.test.ts].
- Every page, device and run event goes through `@kiln/host#hostReducer`, and the run carries out the effects in order. Change behaviour in its table and its rows, never beside it [test:packages/host/tests/reducer-lifecycle.test.ts] [test:packages/host/tests/reducer-run.test.ts].
- Run.pause('loading') holds the Runner between levels while the last cue finishes. Run.resume('loading') clears that hold alone, even while hidden [test:packages/host/tests/pause-race.test.ts].
- A player or device pause lasts until Run.resume, which the UI calls inside a gesture's handler so audio resumes there. A bare gesture never resumes. Run.restart (Again) resumes a suspended or interrupted device the same way, also on the result screen [test:packages/host/tests/again.test.ts]. 'hidden' and 'pagehide' bank the run once per hide (settle 'hidden'), flush the save and write the resume record. A pagehide marks the exit clean in every phase [test:packages/host/tests/run.test.ts].
- The host drops no input: actions go to the Runner, which drops and counts only those given while paused or stamped in a skipped span, and the press that resumes; KilnHandle.dropped reads the count [test:packages/host/tests/run.test.ts].
- A replay is not the player's run: it banks into Run.save only and writes no save, resume record or haptics. Host.start and Run.restart refuse a log of another game, rules, rate or options, and a check that parts from the log fails the run ('frame', no retry) [test:packages/host/tests/replay.test.ts].
- A run is banked more than once ('hidden', then its level's end or 'quit'): GameDef.settle must bank only what it has not banked yet.
- `@kiln/host#GameDef` outcome maps sim events: 'level' banks and plays on; 'death' and 'final' bank, end the run, move the flow 'end' and clear the resume token.
- A frame that throws (presenters, ui, the sim) fails the run ('frame', retry) after banking 'quit' and storing the save; its frames stop. Retry is Run.restart [test:packages/host/tests/frame-failure.test.ts].
- With HostOptions.debug (DEV and e2e) the host hashes the sim state around the frame phase every 30 frames and fails the run when a presenter's frame or GameDef.ui wrote it [test:packages/host/tests/frame-failure.test.ts].
- Live input is stamped, not frame-quantised: the same taps log the same InputLog at 20, 60 and 144 Hz display cadence [test:packages/host/tests/cadence.test.ts].
- Presenters are owned by render.scope('run') and disposed with it at Run.dispose; render.scope('level') is disposed at every Again, and presenters get reset(s). Keep per-level resources in the level scope.
- Randomness: event cues draw from stream(seed, 'cue:<type>', tick, index) and are keyed '<type>:<tick>:<index>'; a named cue draws from stream(seed, 'cue:<cue>', hashSeed(key)) with the key its caller gives (CuePlayer.play); views draw from TickInfo.rng, stream(seed, 'view:<label>', tick, ...keys). The seed is hashSeed(stateHash(options)), so Again draws the same.
- The boot record lives under 'kiln:boot': a token left unclean less than RESUME_POLICY.offerMs ago is offered as Host.resumed, two such boots in a row start at tier 3, and ten seconds of play clear the count [test:packages/host/tests/boot.test.ts].
- window.__kiln exists only in DEV and e2e builds, set only by `packages/host/src/debug.ts#exposeKiln` (manifest tag owns-debug-handle) [ast-grep:kiln-platform-owner].
