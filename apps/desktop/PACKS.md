# Optional desktop content

The base game includes every current level. The shipping catalog starts empty. No DLC, test unlock, sales screen or second copy of the game is required.

## Author and stage

Use the Steam build's optional private `packs` setting for an absolute canonical directory containing one subdirectory per pack ID. Omit the setting for the base build. Keep author files, test inputs and staging outputs outside the release source.

Each directory contains exactly one UTF-8 `pack.json` and the data files it lists. Use regular files with no executable bits or links. Unknown fields and undeclared inputs fail staging.

| Manifest field   | Contract                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`         | Integer 1                                                                                                                                                             |
| `id`             | Directory name, lowercase ASCII starting with a letter, then letters, digits, underscores or hyphens, at most 63 characters. Reserve `base` and Windows device names. |
| `appId`          | Unique positive uint32 DLC App ID, distinct from the base App ID                                                                                                      |
| `delivery`       | `bundled` or `depot`                                                                                                                                                  |
| `version`        | Positive integer content revision                                                                                                                                     |
| `minGameVersion` | Minimum compatible desktop version in numeric major.minor.patch form                                                                                                  |
| `files`          | Array of relative paths in stable display order, including English and at least one asset                                                                             |

Use a unique lowercase filename stem for each file, following the ID alphabet with digits also allowed first. Reserve `title`. Never repurpose a shipped `pack:stem` ID. Recognized data includes

- `levels/<stem>.json` with exactly `id` equal to `pack:stem` and a positive integer `order`. These describe selector entries. Any new gameplay semantics belong in the base game.
- `art/<stem>.webp` for themes and `audio/<stem>.mp3` for music. Check actual playback and image quality separately. Staging checks container signatures and file identity.
- `strings/<locale>.json` with exactly `id` equal to `pack:locale` and a `text` object. Supply plain, nonempty labels for `pack:title` and every non-language asset ID, with identical keys in every translation. Use lowercase locale filenames such as `en`, `es` and `es-419`. Selection tries an exact match, the language, then English.

The builder calls `stagePacks(source, gameVersion, baseAppId)` in `tooling/desktop/steam/packs.mjs`. Ship its trusted catalog in the base build. It pins both manifest and files by length and SHA-256. Bundled data goes under `resources/app/packs/<id>/`. Local separate-depot entries are staged under `output/desktop-steam/<target>/depots/<DLC AppID>/packs/<id>/`. Map each to the appropriate SteamPipe depot separately. Install that tree at the game's install root outside any signed Mac bundle. The depot ID and DLC App ID have different roles. Release updated pins with every content revision.

## Entitlement and recovery

Bind `desktopPacks` in main to one account and its own profile. Call `refresh()` on launch, return to foreground, overlay close and installation events. For an active catalog, `refresh('licenses')` checks ownership and installation without reading verified files on every idle poll. A changed grant requires full validation. `list()`, `select(id, locale)` and requests also recheck on use. Call `invalidate()` before changing accounts, drain `progress.close()` and recreate against the new profile.

Steam ownership gates both delivery modes. A depot also needs Steam's installation signal. A future selector can display the base catalog's IDs and use these states

- `ready` permits translated selection and verified same-origin reads.
- `locked` indicates no current entitlement. `waiting` indicates an owned pack with installation or files missing.
- `invalid`, `incompatible` and `unavailable` indicate damage, an old player or missing account evidence. Keep base play available.

Read labels as plain text. Use only returned URLs through the existing asset loader. The desktop protocol verifies the full file even for range requests and disables caching of revocable data. On loss of access, discard decoded optional media and select the base defaults for the level, theme and music. Never erase saved choices. An unavailable selection or progress read returns `{ id: 'base' }`.

Call `progress.read(id)` before writes. Pass its revision and updated `{ completed, art, music }` to `progress.save(id, revision, data)`. Completed level IDs accumulate. Art and music use IDs or null. A blocked write needs a fresh read. Profile-local `.packs/<id>/progress.kv` uses its own schema, account, content revision and atomic replacement. Reinstallation and restored family access read that same slot. A newer or foreign record stays untouched. If enabling Cloud for pack saves, map these individual per-account slots explicitly and keep temporary files and backups local. Verify a second device, interrupted installs, refunds and account switching before release.

## Future store integration

Keep preview text for locked content in the base player. Resolve store actions in main from an allowlisted catalog ID after an explicit click. When the overlay is unavailable, keep ordinary play and local refresh working without forcing a browser launch. Configure separate DLC achievement sets, stats and boards for each pack. Check current entitlement before reporting them. Use localized presence tokens for active content and restore the base presence on fallback. None of these steps introduces a checkout path or changes base completion.
