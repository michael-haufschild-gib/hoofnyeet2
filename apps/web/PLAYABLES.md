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

The local test serves that archive under a path in a cross-origin iframe. It intercepts the SDK URL with a local stand-in. Use it to catch absolute asset paths, unintended external requests, premature readiness, accidental origin storage, input leaking through an interruption, mute errors and cloud read failures. A standalone page without the SDK cannot play this edition.

The fresh run reports milliseconds since the game frame began navigating. It marks the loader, the first usable menu, the arena’s live Pause control, the first trusted HOOF press and the call that starts the matching kick or swing recording. That last mark confirms the game answered. Speaker output is disconnected. Local timings include automation and depend on system load.

Compare the startup estimate at the menu with the separate total through the first kick. Counts include requests for game files only. The estimate uses gzip for text and WebAssembly and the existing bytes for compressed media. A local ZIP test serves uncompressed responses. The portal can use different caching, compression and delivery.

## What to verify in a private preview

Use an authorized channel in the [Playables Developer Portal](https://developers.google.com/youtube/gaming/playables/developer_portal). Test in YouTube on desktop, Android and iOS. Start a new run, change the individual sound settings, earn a perk, leave, then open on a second device and continue. Check a new save, an existing save, a slow network and a failed read. Try again must recover a saved career. Playing without saving must preserve the original. If the initial cloud read hangs, offer recovery after 12 uninterrupted seconds. Only the player decides to retry or continue without saving. No save write uses that timer.

1. Check the [SDK lifecycle](https://developers.google.com/youtube/gaming/playables/certification/requirements_integration). Expect one `firstFrameReady` on the visible loader and one `gameReady` when controls are available. Cover the page during a download and a busy fight. Check for sound, input, new requests or simulation progress while paused. Resume through YouTube and verify the player's own music and effects choices survive a host mute.
2. Check the [input and layout rules](https://developers.google.com/youtube/gaming/playables/certification/requirements_design). Play with touch, mouse and keyboard. Rotate during a fight, open a nested menu and close it with Escape. Confirm that YouTube can still handle Escape.
3. Measure delivery in the [platform test suite](https://developers.google.com/youtube/gaming/playables/certification/requirements_stability). The compressed startup payload must stay below 30 MiB and should stay below 15 MiB. Aim for an interactive title in under five seconds. Record the worst observed JavaScript heap and check the 512 MB limit on an extended run. The local compression estimate cannot establish portal transfer size or device memory use.

Rehearse reverting the build in a private preview with the same account. Confirm that a newer save stays protected when an older player cannot read it. Do not overwrite it to force a rollback.
