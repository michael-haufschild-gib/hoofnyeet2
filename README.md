# Hoof & Yeet: Hind Legs of Fury

A three-button rhythm brawler for the browser. Smash both lanes of livestock to bits. Die and go again from the same level, perks intact.

Coding agents: read `AGENTS.md` first.

## Play

Node.js 24 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` serves through [Portless](https://github.com/vercel-labs/portless). Run `pnpm exec portless get hoofnyeet2` to see the URL again. Progress stays in this browser on this origin.

| Action  | Keyboard     | Mouse           | Touch      |
| ------- | ------------ | --------------- | ---------- |
| HOOF    | ←, A or F    | Left button     | Left half  |
| SPECIAL | ↑ or W       | Press the wheel | Gold key   |
| YEET    | →, S, D or J | Right button    | Right half |

Left-clicking a drawn key also presses it. On portrait phones, SPECIAL spans the bottom row under both kick buttons. Land five kicks to turn it gold. Assquake, Dung Fu and Meat Copter rotate in that order. A move that hits nothing stays banked.

The pink RAGE bar starts Rampage automatically. Fill the orange AUTO bar and the next kick fires the weapon named in it. Hit the glowing spots for PERFECT combos and watch the arrows under the horse for finishers.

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
pnpm vrt           # pixel stills against games/fury/tests/browser/__screenshots__, in CI's vrt job only
pnpm verify        # every gate but the stills: format, types, lint, ratchets, tests, build, browser specs
```

`pnpm exec playwright install chromium firefox webkit` once before `pnpm e2e`.

## Artwork and sound

Credits and generation records are in [asset provenance](docs/asset-provenance.md). Masters live in `assets/`; `scripts/prepare-*.mjs` and `scripts/audio/` derive the files in `public/` from them; the original game's atlas pipeline is in the quarry (`quarry:scripts/prepare-arcade.mjs`).
