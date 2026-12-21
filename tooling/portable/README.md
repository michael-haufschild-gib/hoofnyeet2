# Fury replay parity

Run from workspace root with existing Node dependencies. Building uses workspace TypeScript. Replaying also needs the official macOS Luau 0.749 executable. Set `FURY_LUAU` to its absolute path. [Runtime checks](parity/execute.mjs) pin the public archive and verify the executable before launch. Neither command downloads tools.

```sh
pnpm build:portable
pnpm test:parity
```

Both commands accept `--rules N` to require a specific approved revision. Otherwise the tutorial recording selects the revision. Source, approved rule and every gameplay recording must agree. Rebuild after changing compiler, source or recording bytes.

The build writes declarations, source map, static export catalog and Luau modules under ignored `work/portable/release-RN/`. The test checks that stage against a fresh projection without changing it. Independent Kiln JS replay checks the original inputs and goldens. Luau returns lossless numeric state and ordered events for comparison at tick zero, each checkpoint and each partial tail. The historical Daily recording remains in the corpus. Retry and simultaneous attack probes are separate.

Read `work/portable/parity-RN.json` after success. On state or event drift, inspect `first-difference-RN.json` beside it for tick, field path, inputs and stream keys. This diagnostic runs the Luau CLI. It does not exercise Roblox Studio or package a player.

Run `node tooling/portable/cli.mjs clean` to remove only the current revision’s intact generated stage and matching results. Add `--rules N` for another revision. Cleanup rejects changed files and unrecognized entries. Inspect them before retrying.
