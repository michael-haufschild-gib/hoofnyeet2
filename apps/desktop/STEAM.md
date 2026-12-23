# Private Steam rehearsal

Use the stock [desktop build](README.md) to verify offline play first. The Steam switch adds a reviewed native binding and the game’s licensed redistributable to a separate staging area. No command here submits a build or changes a live Steam account.

## Prepare one depot

Build from the same revision for both systems. Use the Electron ZIPs listed in the [desktop instructions](README.md#rehearse-an-installed-layout). Set `FURY_STEAM_CONFIG` to an absolute path **outside the repository**. The private JSON needs the six required fields below. Only `packs` is optional.

| Field      | Value                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| `appId`    | The product’s numeric Steam App ID. Valve’s Spacewar test ID 480 is rejected.                                          |
| `version`  | The release number as three dot-separated integers, e.g. `1.0.0`.                                                      |
| `overlay`  | `native` for universal macOS. Compare `composition`, `legacy` and `native` on Windows.                                 |
| `runtime`  | Absolute path to the authorized x64 `steam_api64.dll` or universal `libsteam_api.dylib`.                               |
| `sha256`   | Independently reviewed lower-case digest of that redistributable.                                                      |
| `packages` | Absolute path to the private directory with the registry archives below.                                               |
| `packs`    | Optional absolute path to the private [content directories](PACKS.md). Omit this field to keep the base catalog empty. |

Use the immutable archives for `steamworks-ffi-node@0.12.0`, `koffi@3.5.0`, and `@koromix/koffi-{darwin-arm64,darwin-x64,win32-x64}@3.5.0`. Keep the filenames produced by `npm pack --ignore-scripts`. Staging verifies the exact registry hashes and keeps the required JS, native dispatchers and licenses. Keep credentials, install scripts, test overrides and app-ID text files out of the depot.

```sh
pnpm build:player --target desktop
pnpm build:player audit --target desktop
target=darwin-universal
pnpm package:steam --target "$target"
node tooling/desktop/cli.mjs audit --steam --target "$target"
```

For Windows use `target=win32-x64` with its own config and stock ZIP. Keep the receipt and the whole runtime tree in `output/desktop-steam/<target>/`. To remove a verified rehearsal, use `node tooling/desktop/cli.mjs clean --steam --target "$target"`. The stock offline build stays in `output/desktop-dev/`. When a separate content pack is present, the same Steam receipt covers both the game in `runtime/` and the pack trees in `depots/`. A modified file in either prevents cleanup. The receipt proves the unsigned tree only. Sign the reviewed binaries, inventory the signed result and repeat installed tests. Retain the last working depot and a copy of its test profile for the rollback exercise.

### Optional depot layout

Choose bundled or separate delivery per [pack manifest](PACKS.md). For a separate package, point the content depot at the contents of `depots/<DLC AppID>/`. Its `packs/` folder goes next to the Windows game executable or beside the signed Mac application. Keep the technical SteamPipe depot number separate from the DLC App ID. The game uses the trusted catalog in `app/package.json` and verifies membership, version and content on access. Updating a pack requires releasing its new catalog in the base game too.

The current native binding exposes installation checks. The game refreshes a populated catalog at launch, when focus returns and when the overlay closes. It rechecks licenses about every 15 seconds while active. An empty catalog schedules no content scans.

## Prepare award files

Run `node --import tsx tooling/desktop/steam/achievements.mjs --icons` from the repository root. Review the two CSVs, `icons.txt` and the 50 PNG files in `output/steam-review/review`. Omit `--icons` for a spreadsheet review without the artwork. The tool refuses an existing folder. Keep each verified export with its candidate. Supplying `--app-id` and the assigned numeric ID gives the directory and files partner-specific names. The exporter works offline.

Check each of the 25 achievement names, the English descriptions, the 50 icon filenames and [the import format](https://partner.steamgames.com/doc/features/achievements/ach_guide). The icon export uses existing game art. Review each color and grayscale pair at 64 px against a dark background. Confirm the rights to use each image in the store before submission. Only the two combo milestones and the best score milestone have matching progress fields. Lifetime kills cannot measure a one-run feat. Confirm each stat’s type, range and permissions before reviewing the import preview. Preserve existing entries and any other languages. A review export contains no approval to change the live game.

## Configure the partner dashboard

1. In [Stats and Achievements](https://partner.steamgames.com/doc/features/achievements), create the 25 achievement API names from `apps/desktop/main/awards.mjs#CAMPAIGN_ACHIEVEMENTS`. Each key matches one [rap sheet entry](../../games/fury/src/sim/gear/feats.ts). Use its English name and blurb. Check both locked and unlocked art in the client before approving. Unlocking is based on a saved feat. Crossing another player’s level in **I wanna watch** earns nothing.
2. Create client-written integer stats `STAT_KILLS`, `STAT_BEST_COMBO`, `STAT_BEST_SCORE` and `STAT_LEVELS_CLEARED`. Use zero defaults and increasing personal records, up to 2,147,483,647. Verify that replaying a checkpoint leaves prior records intact. Compare the client display after reconnecting, closing and reopening. The wrapper reports local acceptance of writes. Confirm server delivery from another machine.
3. For [Steam Auto-Cloud](https://partner.steamgames.com/doc/features/cloud), use Windows root `WinAppDataRoaming`, subdirectory `Hoof and Yeet/profiles/steam/{64BitSteamID}`, exact filename `progress.kv`, recursion off. Set **Root OS** to `[Cross-Platform]` and map that same slot to `MacAppSupport` via a root override. Leave **Dynamic Cloud Sync** off. The game reads progress at launch and checks each write against disk. It cannot yet accept [a replacement file during a suspended session](https://partner.steamgames.com/doc/api/ISteamRemoteStorage#GetLocalFileChangeCount). Test the Windows path under Proton. Keep sound, key bindings, boot recovery, partial writes, offline profiles and Chromium state on their original device. Choose Cloud quotas against the largest tested save plus migration headroom.
4. In Community → Rich Presence load [the English tokens](steam-presence.txt). The game publishes only a page token and level. In [Steam’s presence tester](https://steamcommunity.com/dev/testrichpresence) check the title, ordinary play, boss, pause, bonus, spectator mode and verdict. Check the level number after a destruction round. [Valve documents the fallback and substitution rules](https://partner.steamgames.com/doc/api/ISteamFriends#richpresencelocalization).

### Recovery and notifications

Check fresh install after unlocking an achievement on a second computer. If Steam has already supplied the unlocked list when the disk read completes, those stamps can reappear even with only this device’s sound preferences left. No level, loadout or score is inferred. An old save still gets its normal migration. A slow Steam result never holds the title open or moves between accounts. Reopen the player after Steam reconnects to repeat this reconciliation.

Try a live first crossing of 25 and 75 combo and a score of 500,000. [Progress notifications](https://partner.steamgames.com/doc/api/ISteamUserStats#IndicateAchievementProgress) require matching partner ranges of 0–50, 0–150 and 0–1,000,000 respectively. At most one halfway alert is requested for a single saved update. Reopening a save, reconnecting and already earning the achievement should all be quiet. Check visibility with the overlay enabled, then disable it and confirm the game stays responsive.

## How the overlay starts

The main process loads Steam before creating the game window. In native mode the pinned helper creates a Metal or OpenGL surface at the first visible, loaded window. Steam can [initially report no overlay](https://partner.steamgames.com/doc/api/ISteamUtils#IsOverlayEnabled) until it hooks the renderer. Waiting on that flag before creating the surface can stall startup of the overlay. The helper copies frames, including when the client never activates Shift+Tab. Measure this cost on each supported GPU. The composition and legacy Windows builds never create the additional surface.

The Steam callback pump keeps running during a pause. An idle window requests a redraw only when Steam asks for one. Closing the overlay cannot override a manual pause, a hidden or minimized window or a pending save. Losing access to the overlay leaves the game playable. Neither Steam nor its native helpers load in an ordinary offline build.

## Installed acceptance

When Steam reports [Big Picture mode](https://partner.steamgames.com/doc/api/ISteamUtils#IsSteamInBigPictureMode), the game starts fullscreen. In **Free Play** and **I wanna watch**, change the level with the D-pad and shoulders or activate the number itself. Tapping the number requests Steam’s [floating numeric keyboard](https://partner.steamgames.com/doc/api/ISteamUtils#ShowFloatingGamepadTextInput). Check 1 and 200, dismiss and reopen the keyboard, dock at a different scale and open and close the overlay. The keypad must leave the number visible. The dial and controller work even if Steam declines to open the keyboard.

- Launch from Steam and from the executable. Check the current account and App ID before the first save. Change users during a pending load, while a previous save drains and while a failed-save prompt is open. The game hides the old view and closes. Check that returning from the old prompt cannot restore it. Verify the next user never receives the earlier player’s save or achievements. Switch users on the same machine, borrow the base game where supported, go offline, return online and test launch without a client. A separate offline game must leave the Steam campaign unchanged.
- Save after a fight on Windows and advance on Mac. Disconnect one, change the same run on both, reconnect and verify the Cloud conflict choice. Test interrupted writes and a newer save. Record the chosen checkpoint, sound switches, key bindings and any conflicting revisions before and after. A blocked save needs review before proceeding.
- Wait on the title for 30 seconds. Use Shift+Tab there, in a crowded level, during a manual pause and on the perk tray. Trigger a real achievement notification. Check focus and sound on return. Repeat ten Alt+Tab cycles, minimize and restore, toggle fullscreen, cancel a quit and check overlay alignment after resizing. Compare idle CPU, dropped frames and texture readbacks with the same run and GPU. See [Steam Overlay](https://partner.steamgames.com/doc/features/overlay).
- On Windows 11 test Intel, AMD, NVIDIA and a hybrid laptop at 100% and 150%. Check for stale or doubled frames. Compare the in-process GPU variant with the DirectComposition fallback. Verify the signed universal build on Apple silicon and Intel. Review [Valve’s macOS entitlement guidance](https://partner.steamgames.com/doc/store/application/platforms) before signing. The Steam-specific permissions belong only on the appropriate signed targets. Preserve the Electron renderer sandbox and context isolation.
- On [Steam Deck](https://partner.steamgames.com/doc/steamhardware/compat) start with a standard gamepad layout and no keyboard emulation. Navigate the entire flow from title to replay and back, unplug and reconnect, and switch between touch and pad. Verify both shoulders, both chord partners, the bottom face button, controller labels, the deck keyboard if text entry requires it, suspend and resume, and readable glyphs at 1280 × 800. Check the smallest required text at 30 cm. Aim for 12-pixel character height and flag anything below nine.
- The base game ships complete. The launch catalog contains no paid content. Before any pack is offered, test entitlement, missing files, incompatible manifests, locale fallback, offline access, uninstall, reinstall and interrupted progress writes in a private branch of the partner dashboard. Keep save data for an absent pack and verify the base game still opens.

Record the tested commit, platform, package digest, signature, store configuration revision, device and observed outcome with each result. Approval, pricing, content review, signing and publication require the respective release owner.
