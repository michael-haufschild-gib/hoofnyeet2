# Hoof & Yeet: Hind Legs of Fury

Buttercup kicks with her back legs. Tap HOOF to kick left and YEET to send the other side flying. Land enough hits and SPECIAL lights up. You start with three buttons. POWER joins the brawl at level 20.

Coding agents: read `AGENTS.md` first.

## Play

Node.js 24 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` serves through [Portless](https://github.com/vercel-labs/portless). Run `pnpm exec portless get hoofnyeet2` to see the URL again. Progress stays in this browser on this origin.

| Action  | Keyboard | Mouse             | Controller     | Touch      |
| ------- | -------- | ----------------- | -------------- | ---------- |
| HOOF    | A or ←   | Left click        | Left shoulder  | Left half  |
| POWER   | S or ↓   | Scroll either way | Left trigger   | Blue pad   |
| SPECIAL | W or ↑   | Middle click      | Bottom face    | Gold pad   |
| YEET    | D or →   | Right click       | Right shoulder | Right half |

**Start kicking** and **New run** offer three starting points. **From start** opens level 1. **Give me a challenge** starts at level 16 with random perks. **Give me a stroke** starts at level 25 with perks and the POWER moves you would have earned. Both shortcuts start at zero points and mark the clock as a partial run. **Keep kicking** resumes your saved run.

**Free Play** lets you jump to any level from 1 to 200 with that level’s perks and moves. Your level and run clocks start at zero. Free Play leaves your campaign save alone and ends when you leave.

On a vertical phone, SPECIAL takes the row below both kicks. On a wide screen it sits between them. From level 20, POWER takes the left half of that space. A left click on a pad always presses that pad. To rebind either key or the mouse action for any button, open **Controls → Keyboard & mouse** on the title screen or in Pause.

- **POWER** unlocks at level 20. Try **HOOF → HOOF → POWER → SPECIAL**. You have up to **350 ms after each press** for the next one. For a pair, press both buttons within **33 ms** in either order. Open **Moves** to watch or practise. The first press starts your next try, even during the animation.
- **Chain moves** by starting a different one immediately. Keep turning and kicking while the first move lands. Each move protects Buttercup through its last hit and for at least one more second. Each has its own cooldown of 14 seconds of combat, rising to 24 by level 200. You earn another of the [50 moves](docs/fury-moves.md) every two to five levels. A sequence works with an empty meter. A POWER + SPECIAL pair never spends gold.
- **SPECIAL** takes 5 kicks on the Farm. The [cost per charge](docs/fury-moves.md#when-the-grin-turns-gold) rises in steps to 50 kicks at level 200. The five gold teeth show how close you are. Time and misses leave the charge alone. It draws from unlocked moves at random between debuts. No back-to-back repeats. A clean miss keeps the move banked. It lights back up when a target arrives or another kick lands. Buttercup is invincible during the move and for one second after.
- **RAGE** fills on PERFECT kicks, tricks and chain kills. A broken combo costs no Rage. A full bar starts eight seconds of Rampage. Disco Fever makes it twelve. Honey can add up to four more. Fill the bar on the winning blow and the next round saves it for your first hit.
- **Again** restarts the same level with your perks intact and RAGE and SPECIAL empty. Watch the world return, count down from three and kick on **GO**.
- **AUTO** fires the weapon named in the orange bar on your next kick once full. Continue and Again keep your charge and any loaded weapon.
- **Tin hats** learn to brace at level 25. If you swing at air, watch for WAIT beside that hoof. Smash the other side until the arrow comes back. When a boss is **1 KICK AWAY**, finish the bastard yourself.

Supported: WebGL2 in Chrome and Edge 111, Firefox 114, Safari and iOS 16.4 or newer (`platform-support.json`).

## Build

```sh
pnpm build
pnpm preview
```

The browser entry lives in [apps/web](apps/web/src/main.tsx). Both `pnpm build` and `pnpm build:player --target web` use the root `index.html` and write the same `dist/` folder. Run `pnpm --filter @app/web typecheck` to check the player and its dependencies.

Serve `dist/` at the site root over HTTPS. Keep the same origin so players can continue their saved runs. Send `index.html` with `Cache-Control: no-cache` and cache `/assets/` as immutable. Keep query strings in cache keys because art and sound URLs carry `?v=<hash>` revisions.

### Offline desktop player

Run `pnpm build:player --target desktop` to assemble the local game and `pnpm build:player audit --target desktop` to check it against a fresh build. See [desktop launch and save checks](apps/desktop/README.md) for the pinned runtime and the separate rehearsal profile. For a private Steam rehearsal, provide the [approved release inputs](apps/desktop/STEAM.md) and run `pnpm package:steam --target win32-x64` or `pnpm package:steam --target darwin-universal`. These commands stage unsigned files on this machine.

### Installed mobile players

Run `pnpm build:mobile` to sync the same game to the private iOS and Android projects. Use `pnpm build:mobile audit` to verify both copies. See [mobile builds and interruption tests](apps/mobile/README.md) for device requirements, storage and offline checks.

### YouTube Playables

Run `pnpm build:player --target youtube` to assemble a local Playables ZIP. The [Playables rehearsal](apps/web/PLAYABLES.md) covers archive verification, cloud saves, host interruptions and testing inside YouTube.

### Local Roblox Studio build

Follow the [tool setup and Studio checks](apps/roblox/README.md) on an Apple Silicon Mac. The [Luau replay runner](tooling/portable/README.md) checks the same recording set as the browser rules. Once that passes, `pnpm build:roblox` writes a private place under `output/roblox/`. Run `pnpm build:roblox audit` to check its contents. Saves last for the server session. The rehearsal runs silently and exits outside Studio.

### Check local builds

Run `node tooling/build/release/review.mjs` to compare the local players, wrappers and optional store packages with their source files. The [release review](tooling/build/release/README.md) explains missing or stale evidence and the device, signing and rollback checks still needed before publication.

## Test

```sh
pnpm test          # unit tests (node:test)
pnpm golden        # Fury's golden replays in games/fury/tests/golden/fury
pnpm e2e           # browser specs in chromium, firefox and webkit
pnpm verify        # format, types, lint, ratchets, tests, build, browser specs
```

CI runs code checks, unit tests, replays and the production build. Run `pnpm exec playwright install chromium firefox webkit` once before local `pnpm verify`, which also checks asset requests and runs the full three-browser suite. Screenshot comparisons stay outside both.

## Artwork and sound

Credits and generation records are in [asset provenance](docs/asset-provenance.md). Masters live in `assets/`; `scripts/prepare-*.mjs` and `scripts/audio/` derive the files in `public/` from them; the original game's atlas pipeline is in the quarry (`quarry:scripts/prepare-arcade.mjs`).
