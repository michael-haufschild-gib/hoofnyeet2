# Rehearse a browser update

Run `pnpm build`, then `node --import tsx tooling/build/web.mjs audit`. The audit compares every file in `dist/` with an independent production build, verifies the HTML references and checks media revisions, file types, WebAssembly and debug handles. A missing, stale or extra file fails the audit.

To exercise a switch locally without copying the site or publishing it, run `node --import tsx tooling/build/web.mjs preview`. Open the loopback address it prints. Use the same address and browser profile throughout this rehearsal. Keep this process running while trying the following steps.

1. Start a game, earn a perk and return to the title. Leave that tab open. Its next world can still need a lazy import.
2. After the next change, run `pnpm build` again in another terminal. Type `stage` into the original process. It verifies the new files, makes new immutable URLs available and keeps serving the first HTML. If a build reuses an immutable URL for different bytes, the entire switch is rejected.
3. Type `activate`. Open a fresh tab at the same address and check the saved run. Let the old tab continue into a world it has never loaded. Both versions must find their own chunks and media. Use one tab at a time to advance the save.
4. Type `rollback` and reload. Confirm the original HTML returns and both sets of assets still resolve. Type `quit` to release both builds.

The preview holds two versions in memory and accepts commands only from the terminal. It uses a temporary port, so a new process gets a separate browser origin. It performs no deployment. A production host still needs HTTPS, the existing player origin, the same cache behavior, a secure deploy path and its own rollback test.
