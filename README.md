# Hoof & Yeet: Hind Legs of Fury

A two-button rhythm brawler for the browser. HOOF kicks left, YEET kicks right. Kick on the beat. Die, and go again from the same level.

Coding agents: read AGENTS.md at the repository root when it is present. Otherwise the code, its TSDoc and `tests/` are the source of truth, and `pnpm verify` is the gate.

## Play

Node.js 24 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` serves through [Portless](https://github.com/vercel-labs/portless); `pnpm exec portless get hoofnyeet2` prints the URL again. Kick left with the left half of the screen, Left arrow, A or F; kick right with the right half, Right arrow, D or J. Saves live in the browser origin.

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
pnpm golden        # Fury's golden replays in tests/golden/fury
pnpm e2e           # browser smoke and pose specs in chromium, firefox and webkit
pnpm vrt           # pixel stills in Docker, against tests/browser/__screenshots__
pnpm verify        # every gate: format, types, lint, ratchets, tests, build
```

`pnpm exec playwright install chromium firefox webkit` once before `pnpm e2e`. `pnpm vrt` needs Docker.

## Artwork and sound

Credits and generation records are in [asset provenance](docs/asset-provenance.md). Masters live in `assets/`; `scripts/prepare-*.mjs`, `scripts/art/` and `scripts/audio/` derive the files in `public/` from them.
