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
- New runs offer levels 1, 16 and 25. Free Play visits levels 1–200 without replacing the active tour. Continue uses the server session’s saved seed. Closing the server clears progress.
- The rehearsal uses an internal clock and has no audible soundtrack. Studio must support editable images and the local image memory budget. Audio playback, durable profiles, real client and server operation, device input and performance need separate validation in Studio.

The CLI compares ordered inputs, state, event and checkpoint hashes and final summaries from the linked modules against independent JavaScript replay. It also checks natural retry sequences, input overlap, saves, startup with service doubles, and every script in the Rojo XML. The [test harness](scripts/linked.luau) stays outside the place. `audit` checks the retained file inventory and XML without rebuilding or launching Studio.

Use `pnpm build:roblox clean` before rebuilding the same revision. It removes only intact, recognized local outputs for that revision. Add `--rules N` to select an older output. Run `node tooling/portable/cli.mjs clean` separately to retire the [portable stage](../../tooling/portable/README.md).
