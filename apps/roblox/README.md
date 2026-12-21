# Local Roblox Studio rehearsal

Build from the workspace root on an Apple Silicon Mac with the workspace Node version and dependencies, Python 3 and two local tools. Set `FURY_LUAU` to the absolute path of the official macOS Luau 0.749 executable and `FURY_ROJO_ARCHIVE` to the absolute path of the official `rojo-7.8.1-macos-aarch64.zip`. [Luau](../../tooling/portable/parity/execute.mjs) and [Rojo](scripts/link.mjs) are pinned by digest. The commands run offline and use no account or installer.

```sh
pnpm build:portable
pnpm test:parity
pnpm build:roblox
pnpm build:roblox audit
```

All three commands accept `--rules N` to require a particular approved revision. Rebuild the portable graph and replay after source, tool or recording changes. The place builder requires a matching successful replay. It projects the additional input, save and presentation bindings, samples the original rigs and move performances, and packs local artwork from the game’s source assets. Only the compiled runtime and Studio adapters ship inside the place.

Open `output/roblox/RN/Fury-RN-Studio.rbxlx` with the matching number in Roblox Studio and choose **Play** for one player. Both entry scripts exit outside Studio. Keep the file and the accompanying receipts local. The place contains original artwork and has no published asset IDs.

- Kick with A and D or the side arrows. W or Up uses SPECIAL. S or Down uses POWER after its first unlock at level 20. P pauses. Touch the pads or use a controller.
- New runs offer levels 1, 16 and 25. Free Play visits levels 1–200 without replacing the active tour. Continue uses the saved seed. By default progress stays in memory until the server closes.
- The rehearsal uses an internal clock and ships silent. Studio must support editable images and the local image memory budget. Audio playback, durable profiles, real client and server operation, device input and performance need separate validation in Studio.

The CLI compares ordered inputs, state, event and checkpoint hashes and final summaries from the linked modules against independent JavaScript replay. It also checks natural retry sequences, input overlap, saves, startup with service doubles, and every script in the Rojo XML. The [test harness](scripts/linked.luau) stays outside the place. `audit` checks the retained file inventory and XML without rebuilding or launching Studio.

**Optional private audio rehearsal.** Default place has no approved audio IDs and makes no audio requests. For recordings already cleared for the private test experience, add a folder named `FuryAudio` under `ReplicatedFirst` before Play. Give it Number attribute `UniverseId` matching positive `game.GameId` and String attribute `Release` matching `stage.json`’s `media` digest. Add one Configuration per approved recording, named for its `media.json` audio `id`. Set these attributes on each.

- `AssetId` and `Revision` are positive integer Numbers identifying the approved recording and its reviewed revision.
- `Digest` is the String SHA-256 of the matching source in `media.json`. `Lead` and `Tail` are Numbers giving measured extra padding in seconds, each from 0 to 0.5.

Remove the folder to disable audio. Invalid or duplicate mappings disable the whole list. The client checks [loaded duration and loop position](https://create.roblox.com/docs/reference/engine/classes/Sound) and skips failed recordings. Confirm permissions, revision and recording identity in Studio. Duration alone cannot verify hosted content. CLI tests use local doubles only.

**Optional private profile rehearsal.** Use only a separate private test experience with [Studio API access](https://create.roblox.com/docs/cloud-services/data-stores#enable-studio-access). Never enable this on a live experience. Before Play, set two attributes on `ServerScriptService.Fury` — Boolean `PrivateTestProfiles` to `true` and Number `TestUniverseId` to its positive `game.GameId`. Remove both to return to memory. Only positive user IDs use `Fury_Studio_Rehearsal_v1` in scope `PrivateTest`.

The server [checks both request budgets](https://create.roblox.com/docs/cloud-services/data-stores/error-codes-and-limits), retries pending settlements and allows 15 seconds to drain on exit. After an outage use **Retry save** or **Play unbanked**. Unconfirmed progress can be lost. CLI checks use doubles and never contact Roblox.

Use `pnpm build:roblox clean` before rebuilding the same revision. It removes only intact, recognized local outputs for that revision. Add `--rules N` to select an older output. Run `node tooling/portable/cli.mjs clean` separately to retire the [portable stage](../../tooling/portable/README.md).
