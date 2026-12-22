# YouTube Playables rehearsal

The Playables build has its own entry point and stores progress in YouTube. It uses the same combat rules and artwork as the browser edition. Keep the ZIP local until the channel owner has reviewed the content and the rights to every image, name, recording and piece of music. [YouTube’s content requirements](https://developers.google.com/youtube/gaming/playables/certification/requirements_trustsafety) cover a general audience aged 13 and up. Check the violence, language and references in context. A successful technical check makes no claim about suitability.

## Build and test locally

Run from the repository root.

```sh
pnpm build:player --target youtube
pnpm build:player audit --target youtube
node --import tsx tooling/build/playables/smoke.mjs
```

The first command writes `output/youtube/app/hoof-and-yeet.zip`. Its root contains `index.html`. The audit reproduces the archive and checks the contents against a separate receipt in `output/youtube/receipt.json`. Keep the receipt with the originating revision. Only the ZIP is a portal candidate.

The [pause callback](https://developers.google.com/youtube/gaming/playables/reference/sdk#onpause) can be the last event. During that callback the player offers the current checkpoint if the writer is idle and the complete payload fits the [64 KiB final flush](https://developers.google.com/youtube/gaming/playables/certification/requirements_integration). Delivery on exit is best effort. The game still saves at milestones. A busy writer, an uncertain prior delivery or a larger payload must wait for resume. No acknowledgements advance play while paused.

The local test serves that archive under a path in a cross-origin iframe. It intercepts the SDK URL with a local stand-in. Use it to catch absolute asset paths, unintended external requests, premature readiness, accidental origin storage, input leaking through an interruption, mute errors and cloud read failures. A standalone page without the SDK cannot play this edition.

The guest uses [YouTube’s published Content Security Policy](https://developers.google.com/youtube/gaming/playables/reference/test_suite_guide) on the index response. Its sandbox allows scripts, same-origin access and pointer lock. Each engine first checks that a separate throwaway page blocks a data URL script. Every violation by the game fails the rehearsal. Inspect the reported directive, blocked resource and source location before changing any game references. Keep the policy in sync with the guide.

The [hosted SDK Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite) can [load a game from localhost](https://developers.google.com/youtube/gaming/playables/certification/revisionhistory). That separate step runs remote code in the game page. Get the owner's approval first and use only the unpacked candidate with synthetic saves.

The fresh run reports milliseconds since the game frame began navigating. It marks the loader, the first usable menu, the arena’s live Pause control, the first trusted HOOF press and the call that starts the matching kick or swing recording. That last mark confirms the game answered. Speaker output is disconnected. Local timings include automation and depend on system load.

Compare the startup estimate at the menu with the separate total through the first kick. Counts include requests for game files only. The estimate uses gzip for text and WebAssembly and the existing bytes for compressed media. A local ZIP test serves uncompressed responses. The portal can use different caching, compression and delivery.

## What to verify in a private preview

Use an authorized channel in the [Playables Developer Portal](https://developers.google.com/youtube/gaming/playables/developer_portal). Test in desktop and mobile browsers and in YouTube for Android and iOS. Start a new run, change the individual sound settings, earn a perk, leave, then open on a second device and continue. Check a new save, an existing save, a slow network and a failed read. Try again must recover a saved career. Playing without saving must preserve the original. If the initial cloud read hangs, offer recovery after 12 uninterrupted seconds. Only the player decides to retry or continue without saving. No save write uses that timer.

1. Check the [SDK lifecycle](https://developers.google.com/youtube/gaming/playables/certification/requirements_integration). Expect one `firstFrameReady` on the visible loader and one `gameReady` when controls are available. Cover the page during a download and a busy fight. Check for sound, input, new requests or simulation progress while paused. Resume through YouTube and verify the player's own music and effects choices survive a host mute.
2. Check the [input and layout rules](https://developers.google.com/youtube/gaming/playables/certification/requirements_design). Play with touch, mouse and keyboard. Rotate during a fight, open a nested menu and close it with Escape. Confirm that YouTube can still handle Escape.
3. Measure delivery in the [platform test suite](https://developers.google.com/youtube/gaming/playables/certification/requirements_stability). The compressed startup payload must stay below 30 MiB and should stay below 15 MiB. Aim for an interactive title in under five seconds. Record the worst observed JavaScript heap and check the 512 MB limit on an extended run. The local compression estimate cannot establish portal transfer size or device memory use.

## Rehearse a rollback

1. Before replacing a tested build, retain its ZIP and receipt together in a private, versioned location outside `output/youtube`. Record the source revision and ZIP SHA-256 separately. Keep the candidate pair too. Before reuse, compare `shasum -a 256 app/hoof-and-yeet.zip` in each retained directory with both the recorded hash and `receipt.json`’s `stamp.playables.digest`. Stop on a mismatch.
2. In an authorized private preview, use one test account. Bank a career on the previous build and record the level, perks and sound setting. Open the candidate, continue and change the setting. Reopen the exact previous ZIP with that same save and confirm the new setting and progress survive. Check the candidate again. Test an older save separately to catch repeated migration.
3. If the earlier build can’t read newer progress, verify that **Try again** preserves it and **Play without saving** stays unsaved after a settings change. Return to the compatible build and check the original progress. Block the rollback if data would be lost or players could no longer continue. Never reset or downgrade a save to force a revert.
