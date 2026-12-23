# Local release review

Run `node tooling/build/release/review.mjs` at a quiet workspace root after local packaging. This offline reader prints JSON to stdout. It does not create a build, change an output, start a player, inspect saves or contact a service.

Exit 0 means a clean main checkout and the checked local inventories agree. Exit 1 means a dirty or changed checkout, a different branch, missing required files or inconsistent evidence. `promotion` stays `blocked` in both cases. The commit, content tree, public revision, rules and save schema describe the checkout at review time. None establishes which commit built existing files.

| Row                        | What the reader can substantiate                                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web                        | Current dist route revision and public media bytes. A changed JS bundle gets a different ID. There is no trusted expected bundle ID here. The latest launch trace stays separate even at matching HEAD.                                   |
| macOS and Windows          | Private Electron target, pinned ZIP identity in the receipt, local runtime tree and embedded player bytes. `builtOn` describes the builder. Runtime reassembly from vendor archives remains a separate check.                             |
| Steam for Windows or macOS | Optional private rehearsal. Checks the complete desktop receipt, unchanged player, launcher additions, pinned binding files, observed SDK digest and each declared pack at its actual destination.                                        |
| Android and iOS            | Capacitor sync, native template and renderer bytes plus per-project version and build metadata. Installed splits and archives need their own evidence.                                                                                    |
| Mobile release             | Optional prepared projects with the original player and sync receipt, expected edits, settings fingerprint, renderer, version and two build numbers. An AAB or XCArchive requires a separate artifact audit.                              |
| Roblox                     | Offline Studio place, retained source lists, stage and media links, portable receipt, compiler inputs and comparison. Run the owner's full audit separately for XML readback. An added Studio input invalidates the retained source list. |
| YouTube                    | When the output exists, validate its ZIP, member checksums, SDK order, envelope limits and public bytes. `largeMembers` counts files at or above 512 KiB for review. Compressed startup needs its own measurement.                        |

`stale-player-sources` means the recorded input fingerprint differs from the installed player builder's current source list and bytes. `stale-studio-sources` means the Studio input list changed or a recorded input no longer matches the tracked file. `stale-runtime-parent` and `stale-sync-parent` flag a different whole player receipt. Review the original records locally. Keep existing tested artifacts intact.

Before promotion, independently link the exact build commit and tag, target package and architecture, retained symbols, tool and binding versions, physical qualification, approvals and a tested recovery pair. Exercise upgrade and rollback with synthetic profiles, confirming newer saves survive. Restore web HTML with lazy routes, Steam app with depot branch, or Roblox place with asset IDs while old sessions finish. Halt a mobile rollout and issue a higher build from the last known good source.

## Optional local packages

The reader inspects each existing `output/desktop-steam` target independently. `steamMacOS` and `steamWindows` are separate from the stock rows. A matching observed stock sibling gives `sibling: matched` after removing only the inspected Steam additions in memory and restoring the original manifest. Missing or older stock gives `not-compared` on that row. The stock row still reports its own state. An unknown staging directory blocks the review. A failed binding or launcher comparison survives a resealed receipt. Run the packaging owner's audit to compare the approved SDK, archive inputs, exact catalog and deployment settings. A digest by itself provides no vendor or ownership assurance.

When changing bindings, independently regenerate the pair in `steam.mjs` from the local SRI-pinned registry tarballs, never from an installed tree. Pass an absolute private package directory in `PINNED_PACKAGES` and run this from the root after reviewing the pins. The two targets together select all five archives.

```sh
node --input-type=module - <<'JS'
import { storeModules } from './tooling/desktop/steam/modules.mjs'
import { compareText } from './tooling/portable/source.mjs'
import { digest, pretty } from './tooling/portable/identity.mjs'
for (const target of ['win32-x64', 'darwin-universal']) {
  const files = storeModules(target, process.env.PINNED_PACKAGES)
  const rows = [...files].map(([path, bytes]) => [path, digest(bytes)])
  rows.sort(([a], [b]) => compareText(a, b))
  console.log(target, rows.length, digest(pretty(rows)))
}
JS
```

Keep each full `app/` path in the hash. Reproduce both targets in the private staging rehearsal before accepting a new tuple. No binding package directory, game ID, SDK configuration, private release settings file or signing identity is required by this reader.

When `output/mobile-release` exists, `mobileRelease` checks its source receipt and independently derives the settings fingerprint from the projects. Run the owner's mobile release audit separately to compare the external settings, plugins and exact generated edits. Unsigned artifacts, signing and installation are separate checks.

Run `node --test --test-concurrency=1 tooling/build/tests/release*.test.mjs` for the focused fixtures.
