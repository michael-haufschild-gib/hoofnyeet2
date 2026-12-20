# Hoof & Yeet: Hind Legs of Fury

A four-button rhythm brawler for the browser. Smash both lanes of livestock to bits. Die and try the same level again, perks intact. The world comes back first. After a three-second countdown, kick on **GO**.

Coding agents: read `AGENTS.md` first.

## Play

Node.js 24 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` serves through [Portless](https://github.com/vercel-labs/portless). Run `pnpm exec portless get hoofnyeet2` to see the URL again. Progress stays in this browser on this origin.

| Action  | Keyboard     | Mouse           | Controller     | Touch      |
| ------- | ------------ | --------------- | -------------- | ---------- |
| HOOF    | ←, A or F    | Left button     | Left shoulder  | Left half  |
| POWER   | ↓ or E       | Click POWER     | Left trigger   | Blue key   |
| SPECIAL | ↑ or W       | Press the wheel | Bottom face    | Gold key   |
| YEET    | →, S, D or J | Right button    | Right shoulder | Right half |

Click any drawn key to press it. On portrait phones the two kicks sit above POWER and SPECIAL. In landscape and on desktop, HOOF and POWER sit on the left, SPECIAL and YEET on the right.

- **POWER** lets you play [50 power moves](docs/fury-moves.md). Start with four steady taps of **HOOF → HOOF → POWER → SPECIAL**. No gold charge needed. Open **Moves** from the title screen or Pause to watch, slow down and practise the command. Pressing POWER and SPECIAL together never spends the gold charge.
- **SPECIAL** turns gold as soon as 20 kicks land. Each connected kick fills one quarter of a tooth. Time and misses leave the charge alone. It draws from unlocked moves at random between debuts. No back-to-back repeats. A clean miss keeps the move banked. It lights back up when a target arrives or another kick lands. Buttercup is invincible during the move and for one second after.
- **RAGE** fills on PERFECT kicks, tricks and chain kills. A broken combo costs no Rage. A full bar starts Rampage automatically. Fill it on the winning blow and you get all nine seconds next round.
- **AUTO** fires the weapon named in the orange bar on your next kick once full. Continue and Again keep your charge and any loaded weapon.
- **Tin hats** learn to brace at level 25. If you swing at air, watch for WAIT beside that hoof. Smash the other side until the arrow comes back. When a boss is **1 KICK AWAY**, finish the bastard yourself.

Supported: WebGL2 in Chrome and Edge 111, Firefox 114, Safari and iOS 16.4 or newer (`platform-support.json`).

## Build

```sh
pnpm build
pnpm preview
```

Serve `dist/` at the site root over HTTPS. Send `index.html` with `Cache-Control: no-cache`, cache `/assets/` as immutable, and keep query strings in cache keys: art and sound URLs carry `?v=<hash>` revisions.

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
