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

| Action  | Keyboard     | Mouse           | Controller     | Touch      |
| ------- | ------------ | --------------- | -------------- | ---------- |
| HOOF    | ←, A or F    | Left button     | Left shoulder  | Left half  |
| POWER   | ↓ or E       | Click POWER     | Left trigger   | Blue key   |
| SPECIAL | ↑ or W       | Press the wheel | Bottom face    | Gold key   |
| YEET    | →, S, D or J | Right button    | Right shoulder | Right half |

**Start kicking** and **New run** offer three starting points. **From start** opens level 1. **Give me a challenge** enters level 16 with random perks. **Give me a stroke** enters level 25 with perks and the POWER moves your run would have earned. Both shortcuts start at zero points and mark the clock as a partial run. **Keep kicking** and **Daily massacre** still take their usual routes.

On a portrait phone, SPECIAL spans the row below both kicks. Turn sideways or play on desktop and it sits between HOOF and YEET. From level 20, POWER takes the left half of that centre space. Click any pad to press it. To change keyboard bindings, press Escape and open **Controls**.

- **POWER** unlocks when you clear level 19. The first of [50 power moves](docs/fury-moves.md) takes four taps of **HOOF → HOOF → POWER → SPECIAL**. Another move unlocks every two to five levels. Open **Moves** on the title screen or in Pause to watch and practise. Press in order with up to 200 ms between taps. Paired buttons can land up to 33 ms apart in either order. Your next correct opener starts a fresh try even during Replay. Each move rests for 14 seconds of combat. POWER moves work with an empty gold meter. Pressing POWER and SPECIAL together never spends the charge.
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
