# Steam features for our Electron game: developer guide

Dec 21, 2026 · @michael

## At a glance

Start with achievements, stats and Steam Cloud. They build on what the game already has and need little code. Then add the overlay, Steam Deck support and Rich Presence; leaderboards and trading cards are extras once the core works.

| Feature | What players get | Effort | Priority |
| --- | --- | --- | --- |
| Achievements | Unlock pop-ups, a showcase on their profile, global unlock percentages | Low | Must have |
| Stats | Progress on achievements, such as 7 of 10 puzzles solved | Low | Must have |
| Steam Cloud | Saves that follow them to any PC or Steam Deck | Low | Must have |
| Steam Overlay | Shift+Tab menu, unlock toasts, store and invite pages inside the game | Medium | Should have |
| Controllers and Steam Deck | Play from the sofa or a handheld; a Deck compatibility badge on the store page | Medium | Should have |
| Rich Presence | Friends see what they are doing, such as “Level 12, daily puzzle” | Low | Should have |
| Leaderboards | Rankings against friends and everyone else | Medium | Nice to have |
| Trading cards | Collectible cards, badges, emoticons and profile backgrounds | Low | Nice to have |
| Remote Play Together | Online play for a local co-op mode, with no netcode | Low | Nice to have |
| Workshop, online multiplayer, in-game purchases, inventory | Mods, matchmaking, paid items | High | Skip for now |

The overlay needs extra work in Electron; that is covered in Doc.

## Before you start

Every feature in this guide goes through the Steam client on the player’s machine. The game reaches it through the Steamworks SDK, wrapped in a Node library that runs in Electron’s main process.

*Diagram: The game page never talks to Steam directly (How Steam plugs into our Electron game)*

Game code calls a small bridge; the main process does the Steam work through the Steam client, which syncs with Valve’s servers using the settings we publish in Steamworks.

### Steamworks setup

- **Configure, then publish.** Achievements, stats, cloud quotas and leaderboards are set up on the app’s Steamworks admin pages. Nothing goes live until you publish, and the client can take up to 10 minutes, or a Steam restart, to pick changes up ([Steamworks: Steam Cloud](https://partner.steamgames.com/doc/features/cloud)).
- **Test App ID.** Before you have an App ID, use 480 (Valve’s Spacewar sample). Its achievements and stats are not ours, so move to our own ID as soon as it exists.
- **Ownership.** Steam initialization fails when the Steam client is not running, when the logged-in account does not own the app, or when the app is not fully set up ([Steamworks API overview](https://partner.steamgames.com/doc/sdk/api)). Give every developer and tester a key for the app.
- **`steam_appid.txt` is for development only.** Valve says not to ship it, because its presence makes the relaunch-through-Steam check always say no ([Steamworks API overview](https://partner.steamgames.com/doc/sdk/api)).

### Pick one library

| Library | Covers | Watch out for |
| --- | --- | --- |
| [steamworks-ffi-node](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/README.md) | Achievements with progress pop-ups, int and float stats, leaderboards, cloud, Rich Presence, overlay, friends, input, Workshop, DLC; Steamworks SDK 1.64 | Newer project; Node 18+; you run the callback loop yourself; several folders must be unpacked from the asar archive |
| [steamworks.js](https://raw.githubusercontent.com/ceifa/steamworks.js/main/client.d.ts) | Achievements, integer stats, cloud, Rich Presence, overlay dialogs, input, Workshop, lobbies; runs callbacks for you 30 times a second | No leaderboards, no achievement progress pop-ups, no float stats |
| [greenworks](https://github.com/MadSpyxFR/greenworks) | Cloud, achievements, Workshop | Native addon built per Electron version; guides often pin old Electron releases |

Use one library for everything rather than loading two that each start Steam. The examples here use **steamworks-ffi-node**, because it is the only one that covers every feature in this guide. If we only need achievements, stats and cloud, steamworks.js is a fine choice with similar calls.

### Wire it into Electron

Start Steam once in the main process, before any window exists, so the overlay can hook the window’s graphics. The game page talks to Steam only through a small, allow-listed bridge in a preload script; keep `contextIsolation` on. The library’s own docs say to initialize only in the main process and reach it from the page over IPC ([steamworks-ffi-node README](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/README.md)).

```js
// main/steam.js
import { app } from 'electron';
import SteamworksSDK from 'steamworks-ffi-node';

export const APP_ID = 480; // Spacewar while testing; replace with our App ID
export const steam = SteamworksSDK.getInstance();
export let steamOn = false;

export function startSteam() {
  // Packaged build started from the .exe: Steam relaunches it, so quit now.
  // Skipped in development, where we run `electron .` outside Steam.
  if (app.isPackaged && steam.restartAppIfNecessary(APP_ID)) {
    app.exit(0);
    return;
  }
  steamOn = steam.init({ appId: APP_ID });
  if (!steamOn) {
    console.warn('Steam unavailable: Steam features are off for this session');
    return;
  }
  setInterval(() => steam.runCallbacks(), 100); // Valve asks for at least once a second
  app.on('before-quit', () => steam.shutdown());
}
```

```js
// main/main.js
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { startSteam, steam, steamOn } from './steam.js';

startSteam(); // before any window is created

ipcMain.handle('steam:unlock', async (_event, id) => {
  if (!steamOn || !ACHIEVEMENT_IDS.has(id)) return false; // allow-list, see Achievements
  return steam.achievements.unlockAchievement(id);
});

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    webPreferences: { preload: path.join(import.meta.dirname, 'preload.cjs'), contextIsolation: true },
  });
  win.loadFile('index.html');
});
```

```js
// main/preload.cjs
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('steam', {
  unlockAchievement: (id) => ipcRenderer.invoke('steam:unlock', id),
  setStat: (name, value) => ipcRenderer.invoke('steam:setStat', name, value),
  setPresence: (state) => ipcRenderer.invoke('steam:presence', state),
  syncAchievements: (ids) => ipcRenderer.invoke('steam:syncAchievements', ids),
  submitScore: (board, score) => ipcRenderer.invoke('steam:submitScore', board, score),
  scores: (board, view) => ipcRenderer.invoke('steam:scores', board, view),
});
```

In game code, call `window.steam?.unlockAchievement('ACH_FIRST_WIN')`. The `?.` keeps web and other-store builds working when there is no Steam bridge.

For packaging, unpack `steamworks-ffi-node`, `koffi`, `@koromix` and `steamworks_sdk/redistributable_bin` from the asar archive (`asarUnpack` in electron-builder, `asar.unpack` in Electron Forge).

## Achievements

The game already decides when an achievement is earned, so the Steam work is to define the same list in Steamworks and call unlock at the moment the game already awards it. The other two jobs are to backfill achievements earned before the Steam build, and to test.

### What they are

Each Steam achievement is defined per app in the Steamworks achievements editor ([achievements guide](https://partner.steamgames.com/doc/features/achievements/ach_guide)):

- **API name**: the ID the code passes, such as `ACH_FIRST_WIN`. This is the contract between game and Steam.
- **Display name and description**: shown to players, localizable.
- **Achieved and unachieved icons**: 256×256 PNG recommended, 64×64 minimum, square. The editor can generate the grey unachieved icon.
- **Progress stat and range** (optional): a stat whose value Steam shows as progress, such as 7 of 10.
- **Visibility**: Visible, or Spoiler to hide details until unlocked.

Unlocks show as an overlay pop-up, on the player’s profile, and in global unlock percentages. An app that Valve has not yet vetted can have 100 achievements; the limit then rises to 5,000.

### How to implement

1. **Export our list.** Turn the game’s achievement definitions into Steamworks’ CSV format and bulk-import them, together with a localization CSV. Name icon files `<API_NAME>_ACHIEVED.png` and `<API_NAME>_UNACHIEVED.png` for bulk upload. Nothing is saved until you click “Save imported data”, then publish.
2. **Keep one mapping file** shared by the game and the main process, so IDs cannot drift:

```js
// shared/achievements.js
export const ACHIEVEMENTS = {
  firstWin: 'ACH_FIRST_WIN',
  tenPuzzles: 'ACH_TEN_PUZZLES',
  perfectDay: 'ACH_PERFECT_DAY',
};
export const ACHIEVEMENT_IDS = new Set(Object.values(ACHIEVEMENTS));
```

3. **Unlock where the game already awards.** One extra line in the existing award function:

```js
// game code: the function that already awards achievements
function awardAchievement(key) {
  if (save.achievements[key]) return;
  save.achievements[key] = true;                     // existing logic
  showAchievementToast(key);                         // existing in-game toast
  window.steam?.unlockAchievement(ACHIEVEMENTS[key]); // new
}
```

In steamworks-ffi-node, `unlockAchievement` also uploads the change, so no separate store call is needed ([achievement docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/ACHIEVEMENT_MANAGER.md)).

4. **Backfill on launch.** Players who earned achievements before the Steam build, or offline, should get them on Steam. After loading the save, send the earned IDs to the main process:

```js
// main process
ipcMain.handle('steam:syncAchievements', async (_event, earnedIds) => {
  if (!steamOn) return;
  for (const id of earnedIds) {
    if (!ACHIEVEMENT_IDS.has(id)) continue;
    if (!(await steam.achievements.isAchievementUnlocked(id))) {
      await steam.achievements.unlockAchievement(id);
    }
  }
});
```

Also go the other way: if Steam shows an achievement the local save lacks, for example after a reinstall, mark it earned locally.

5. **Show progress at milestones.** For count-based achievements, call `steam.achievements.indicateAchievementProgress('ACH_TEN_PUZZLES', 5, 10)` at meaningful points such as halfway. Valve suggests milestones, not every step, because each call shows a pop-up ([Steamworks: Stats and Achievements](https://partner.steamgames.com/doc/features/achievements)).

### How to test

- Unlock each achievement once from a debug menu and check the overlay pop-up and the app’s achievements page.
- Reset between runs: start Steam with `steam.exe -console`, then use `achievement_clear <appid> <API name>` or `reset_all_stats <appid>`. In code, `resetAllStats(true)` also clears achievements; keep it behind a developer-only flag.
- Play offline, unlock something, go online. Steam caches unlocks locally and uploads them later ([Steamworks: Stats and Achievements](https://partner.steamgames.com/doc/features/achievements)).
- Log in as a second Steam account on the same PC and confirm the first account’s achievements are not backfilled into it.

### Watch out for

- **Never rename an API name.** On re-import, a renamed API name becomes a new achievement and the old one’s data is removed. Deleted achievements cannot simply be re-added; archive them instead, and stop awarding them in code.
- **Shared PCs.** The backfill trusts the local save, so key save files by Steam ID. Otherwise one sibling’s progress unlocks achievements on another’s account.
- **Release checklist.** Turn on “Steam Achievements” under Supported Features, give every achievement a name in each configured language, and give each one an icon.
- **Double toasts.** With the overlay working, players see Steam’s pop-up and ours. Keep the in-game achievements screen, and consider skipping our toast when Steam is on.
- **Content.** Valve asks for all-ages-appropriate names and icons.

## Stats

Stats are numbers Steam keeps per player, such as puzzles solved or best streak. We need them for any count-based achievement, so that Steam can show progress like 7 of 10.

### What they are

- **Types**: integer, float, and average-rate (for things like points per hour).
- **Rules set in Steamworks**: minimum and maximum, increment-only, and a maximum change per update. Valve asks for tight bounds on any stat that feeds global totals, because players can tamper with them ([Steamworks: Stats and Achievements](https://partner.steamgames.com/doc/features/achievements)).
- **Aggregated stats**: Steam can sum a stat across all players, which allows a community counter such as “players have solved 3 million puzzles”.
- **Offline and multi-device**: Steam caches stats locally, uploads them when back online, and keeps the value with more progress when two machines disagree.

### How to implement

1. Define each stat in Steamworks with an API name (for example `STAT_PUZZLES_SOLVED`), a type and its rules, then publish.
2. Link count-based achievements to their stat through the achievement’s Progress Stat and range. Valve’s guide says the stat displays progress; it does not say the stat unlocks the achievement, so keep unlocking it in code ([achievements guide](https://partner.steamgames.com/doc/features/achievements/ach_guide)).
3. Update the stat at checkpoints, such as the end of a puzzle or level:

```js
// main process
const STAT_NAMES = new Set(['STAT_PUZZLES_SOLVED', 'STAT_BEST_STREAK']);

ipcMain.handle('steam:setStat', async (_event, name, value) => {
  if (!steamOn || !STAT_NAMES.has(name) || !Number.isInteger(value)) return false;
  return steam.stats.setStatInt(name, value);
});
```

```js
// game code, when a puzzle is solved
save.stats.puzzlesSolved += 1;
window.steam?.setStat('STAT_PUZZLES_SOLVED', save.stats.puzzlesSolved);
if (save.stats.puzzlesSolved >= 10) awardAchievement('tenPuzzles');
```

4. At launch, read Steam’s value with `steam.stats.getStatInt(...)` and keep the higher of it and the local count. Otherwise a player on a second PC would send a lower number, which an increment-only stat rejects.

### How to test

- Solve puzzles and check the progress bar on the app’s achievements page.
- Reset with `reset_all_stats <appid>` in the Steam console between runs.
- Play on two PCs, or the same PC with the local save deleted, and confirm the count never goes down.

### Watch out for

- **Upload frequency.** In steamworks-ffi-node, every `setStatInt` call also uploads to Steam ([stats docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/STATS_MANAGER.md)). Call it at checkpoints, not on every tap; Valve recommends storing at checkpoints or level changes.
- **Keep totals consistent.** Derive totals from their parts, for example games played = games won + games lost, rather than counting them separately.
- **Resetting everyone.** There is no global wipe. Valve’s workaround is a version stat: when it differs from the version in code, reset that player’s stats.
- **Permissions.** A progress stat must exist before the achievement that uses it, with the same “set by” permission (client, for us).

## Steam Cloud

Steam Cloud copies save files between a player’s machines, including a Steam Deck. For a small JSON save, the Cloud API is the simplest route in Electron; Auto-Cloud needs no code but needs path mapping per operating system.

### What it is

There are two ways to use it ([Steamworks: Steam Cloud](https://partner.steamgames.com/doc/features/cloud)):

- **Steam Cloud API**: the game writes and reads named files through Steam. Files are kept separate per Steam user automatically.
- **Steam Auto-Cloud**: no code. You list folders and file patterns in Steamworks, and Steam syncs matching files when the game starts and exits.

Both need a byte quota and a file-count quota per user, set on the Steam Cloud settings page and then published.

### Before either: get saves out of browser storage

If the game saves to `localStorage` or IndexedDB, move the save to a JSON file first. Chromium keeps those stores as database files inside Electron’s `userData` folder, next to caches and cookies. They are not safe to copy between machines as files.

### Option A: Cloud API (recommended for us)

```js
// main process
const CLOUD_FILE = 'save.json';

function cloudOn() {
  return steamOn && steam.cloud.isCloudEnabledForAccount() && steam.cloud.isCloudEnabledForApp();
}

export async function writeSave(save) {
  save.savedAt = Date.now();
  const json = JSON.stringify(save);
  await writeLocalSave(json); // always keep a local copy
  if (cloudOn()) steam.cloud.fileWrite(CLOUD_FILE, Buffer.from(json));
}

export async function readSave() {
  const local = await readLocalSave(); // null if missing
  let cloud = null;
  if (cloudOn() && steam.cloud.fileExists(CLOUD_FILE)) {
    const { data } = steam.cloud.fileRead(CLOUD_FILE);
    if (data) cloud = JSON.parse(data.toString('utf8'));
  }
  // The player may have turned Cloud off and on again: keep the newer save
  if (!cloud) return local;
  if (!local) return cloud;
  return cloud.savedAt >= local.savedAt ? cloud : local;
}
```

In steamworks-ffi-node, file contents are `Buffer`s, not strings ([cloud docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/CLOUD_MANAGER.md)).

### Option B: Auto-Cloud

Electron’s `app.getPath('userData')` maps to these Auto-Cloud roots:

| OS | Electron `userData` | Auto-Cloud root |
| --- | --- | --- |
| Windows | `%APPDATA%\<AppName>` | AppDataRoaming |
| macOS | `~/Library/Application Support/<AppName>` | AppSupport |
| Linux | `~/.config/<AppName>` | Home, plus `.config` in the path |

Write saves to `userData/saves/<steamId>/` (`steam.getStatus().steamId` gives the ID). In Steamworks, set the root to AppDataRoaming for all operating systems, the subdirectory to `<AppName>/saves/{64BitSteamID}` and the pattern to `*.json`. Then add root overrides for macOS and Linux. Without overrides, saves are split by platform and do not follow players from PC to Deck.

### How to test

- In the Steam console, run `testappcloudpaths <AppId>` and `set_spew_level 4 4`, then launch and quit the game. Check `logs/cloud_log.txt` in the Steam folder. Reset both commands to 0 afterwards.
- Play on PC A, quit, launch on PC B or a Deck: progress must be there.
- Edit the save on two machines while one is offline, to see Steam’s conflict prompt and what the game loads after each choice.
- Turn Steam Cloud off for the game in its Steam properties, play, turn it back on, and confirm progress is not lost.

### Watch out for

- **Never sync the whole `userData` folder.** It holds Chromium caches, cookies and GPU caches. Sync only the save folder and pattern.
- **Do not sync machine settings** such as resolution or full-screen; keep them in a separate, unsynced file.
- **Finish writing before quitting.** Auto-Cloud uploads after the game exits, so flush the save in `before-quit`, and write to a temp file then rename it so a crash never leaves half a save.
- **Small files.** Keep saves small, and split data by how often it changes so unchanged data is not re-uploaded.
- **Shared PCs.** Use the Steam ID in local paths too, so two accounts on one PC never share a save.

## Leaderboards

Leaderboards rank one score per player per board. For a casual game, a friends view and daily boards give players a reason to come back. They need steamworks-ffi-node, since steamworks.js has no leaderboard API.

### What they are

From Valve’s leaderboard docs ([Steamworks: Leaderboards](https://partner.steamgames.com/doc/features/leaderboards)):

- Up to 10,000 boards per game, one entry per player per board, no cap on players.
- Scores are 32-bit integers. Each entry can carry up to 64 extra integers as details, such as moves used.
- **Sort**: highest on top or lowest on top. **Display**: number, seconds or milliseconds, used only for formatting on the Steam Community.
- **Community Name**: required for the board to appear on the game’s Community Hub.
- **Trusted writes**: when on, players’ clients cannot post scores; only our server can, through Valve’s Web API.

### How to implement

Create permanent boards in Steamworks, under Stats & Achievements, Leaderboards. Create dated boards such as `daily_2026-12-21` from code. Cache each board’s handle, because finding a board is a network call.

```js
// main process. Values of steamworks-ffi-node's Leaderboard* enums:
const SORT_DESC = 2, DISPLAY_NUMERIC = 1, KEEP_BEST = 1;
const REQ_GLOBAL = 0, REQ_AROUND_USER = 1, REQ_FRIENDS = 2;

const handles = new Map();

async function boardHandle(name) {
  if (!handles.has(name)) {
    const info = await steam.leaderboards.findOrCreateLeaderboard(name, SORT_DESC, DISPLAY_NUMERIC);
    if (!info) return null;
    handles.set(name, info.handle);
  }
  return handles.get(name);
}

ipcMain.handle('steam:submitScore', async (_event, board, score) => {
  if (!steamOn || !Number.isInteger(score)) return null;
  const handle = await boardHandle(board);
  return handle ? steam.leaderboards.uploadLeaderboardScore(handle, score, KEEP_BEST) : null;
});

ipcMain.handle('steam:scores', async (_event, board, view) => {
  const handle = steamOn ? await boardHandle(board) : null;
  if (!handle) return [];
  const entries =
    view === 'friends' ? await steam.leaderboards.downloadLeaderboardEntries(handle, REQ_FRIENDS, 0, 0)
    : view === 'me' ? await steam.leaderboards.downloadLeaderboardEntries(handle, REQ_AROUND_USER, -4, 5)
    : await steam.leaderboards.downloadLeaderboardEntries(handle, REQ_GLOBAL, 1, 10);
  return entries.map((e) => ({ steamId: e.steamId, rank: e.globalRank, score: e.score }));
});
```

Each entry carries a Steam ID, global rank, score and details ([leaderboard docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/LEADERBOARD_MANAGER.md)). Look up display names through the library’s friends API before showing them.

### How to test

- Post scores from two or three test accounts that are Steam friends, then check the friends, around-me and top-10 views in game.
- Post a worse score with `KEEP_BEST` and confirm the board keeps the better one.
- Open the game’s Community Hub to check boards that have a Community Name.
- Valve’s leaderboard docs do not cover clearing a board, so test on boards named `dev_...` and delete them in Steamworks before launch.

### Watch out for

- **Cheating.** Scores sent from the client can be faked. That is usually fine for a casual game; for boards with prizes, turn on trusted writes and post scores from a server.
- **Settings on existing boards.** `findOrCreateLeaderboard` ignores sort and display settings when the board already exists. Change them in Steamworks.
- **Integer limits.** Scores must fit in a 32-bit integer, up to about 2.1 billion.
- **Details are replaced** on every upload, not merged.
- **Offline play.** Uploads need a connection. Queue the best unsent score and retry later.

## Rich Presence

Rich Presence is the line under a player’s name in their friends’ lists, such as “Level 12, Daily puzzle”. It takes a few lines of code and one localization file, and it is free advertising to every friend who sees it.

### What it is

A player has a small set of key/value pairs that Steam shows to friends ([ISteamFriends reference](https://partner.steamgames.com/doc/api/ISteamFriends)):

- **`steam_display`**: names a localization token. Steam shows that token’s text in each viewer’s own language.
- **Our own keys**, such as `level` or `mode`, which tokens insert with `%level%`.
- **`status`**: text shown in the friends list’s game-info dialog.
- **`connect`** (multiplayer only): turns on a Join button for friends.

Keys can be up to 64 characters and values up to 256. Valve’s reference gives both 20 and 30 as the key limit, so stay well under 20.

### How to implement

1. **Write the token file.** One file can hold several languages:

```
"lang"
{
  "english"
  {
    "tokens"
    {
      "#Menu"          "In the menu"
      "#Playing"       "Level %level%, {#Mode_%mode%}"
      "#Mode_daily"    "Daily puzzle"
      "#Mode_classic"  "Classic"
    }
  }
}
```

Steam first fills in `%mode%`, then looks up the resulting token, so `{#Mode_%mode%}` becomes “Daily puzzle” in English and the matching text in other languages.

2. **Upload it** in Edit Steamworks Settings, Community tab, Rich Presence. Only the languages in the uploaded file are overwritten.
3. **Set the keys on screen changes:**

```js
// main process
ipcMain.handle('steam:presence', (_event, state) => {
  if (!steamOn) return;
  const rp = steam.richPresence;
  if (state.screen === 'menu') {
    rp.setRichPresence('steam_display', '#Menu');
    return;
  }
  rp.setRichPresence('level', String(state.level));
  rp.setRichPresence('mode', state.mode); // 'daily' or 'classic'
  rp.setRichPresence('steam_display', '#Playing');
});
```

```js
// game code
window.steam?.setPresence({ screen: 'level', level: 12, mode: 'daily' });
```

### How to test

- While the game runs, open steamcommunity.com/dev/testrichpresence logged in as the same account. It shows the resulting string and reports missing or broken tokens.
- Check how it looks in a second account’s friends list, in English and one other language.

### Watch out for

- **Nothing shows at all** if `steam_display` is not a valid token, or if a token uses a `%key%` that has not been set. Missing translations fall back to English; if English is missing too, nothing shows.
- **Key names in substitutions** may contain only letters, digits, underscores and colons.
- **One line only.** Longer strings are cut off in the friends list.
- **Update on changes,** such as a new level or screen, not every frame.

## Steam Overlay

The overlay is Steam’s in-game layer: the Shift+Tab menu, achievement and friend pop-ups, and pages we open from code, such as our store page. In Electron it needs extra setup before it appears at all; the companion doc on the overlay problem covers that.

### What it is

- **Player-opened**: Shift+Tab brings up friends, chat, guides and the web browser over the game.
- **Notifications**: achievement unlocks, progress pop-ups and friend messages.
- **Code-opened**: the store page (for DLC or a sequel’s wishlist), a web page, the friends list, an invite dialog.
- **Purchases**: Steam’s purchase-approval dialog for in-game items appears in the overlay.

### How to implement

1. Get the overlay showing in Electron first, using the fixes in the overlay doc.
2. Open pages through it, with a fallback for players who turned it off:

```js
// main process
import { shell } from 'electron';

ipcMain.handle('steam:openStore', (_event, appId) => {
  if (steamOn && steam.overlay.isOverlayEnabled()) {
    steam.overlay.activateGameOverlayToStore(appId);
  } else {
    shell.openExternal(`steam://store/${appId}`); // opens the Steam client instead
  }
});

ipcMain.handle('steam:openWeb', (_event, url) => {
  if (!/^https:\/\//.test(url)) return;
  if (steamOn && steam.overlay.isOverlayEnabled()) steam.overlay.activateGameOverlayToWebPage(url);
  else shell.openExternal(url);
});
```

3. If pop-ups cover important UI, move them with `steam.utils.setOverlayNotificationPosition(...)` and `setOverlayNotificationInset(x, y)` ([utils docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/UTILS_MANAGER.md)).
4. Valve suggests pausing single-player games while the overlay is open, using its overlay-activated callback ([Steamworks: Steam Overlay](https://partner.steamgames.com/doc/features/overlay)). steamworks-ffi-node’s overlay docs list no such event ([overlay docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/OVERLAY_MANAGER.md)), so check the version we use; for a turn-based casual game this is a nice-to-have.

### How to test

Follow the test checklist in the overlay doc. In addition, open each page from code once, with the overlay on and with it turned off in the game’s Steam properties.

### Watch out for

- **Never make the overlay essential.** Players can turn it off, and some GPUs or drivers block it. Every flow needs a path without it.
- **Allow-list URLs** the page may ask the main process to open, as above, so a bug cannot open arbitrary links.
- **Software app type.** Steam turns the overlay off by default for apps registered as Software. Register the game as a Game.

## Controllers, Steam Input and Steam Deck

The store shows every game’s Steam Deck rating, and a casual game is a natural fit for a handheld. Reaching “Verified” mostly means full controller play, readable text and an on-screen keyboard for text fields.

### What Valve checks

The rating is Verified, Playable (works, but needs some player effort such as the touchscreen), Unsupported, or Unknown (not reviewed). Deck and Steam Machine ratings are separate ([Steam Deck compatibility review](https://partner.steamgames.com/doc/steamdeck/compat)).

| Area | What Verified needs |
| --- | --- |
| Input | The default controller setup reaches all content, with no settings changes |
| Button prompts | On-screen glyphs match the controller in use; no keyboard or mouse prompts during controller play |
| Text entry | An on-screen keyboard through Steamworks’ text-entry API, or controller-only text entry |
| Performance | At least 30 fps at 800p on Deck in the default settings |
| Display | 1280×800 (preferred) or 1280×720; smallest text at least 9 px tall at 1280×800, 12 px recommended |
| Seamlessness | No warnings about unsupported OS or GPU; any launcher fully controller-navigable |

### How to implement in Electron

1. **Controller input.** Read the controller with Chromium’s Gamepad API (`navigator.getGamepads()`, standard layout). Every screen needs a visible focus, with A to confirm, B to go back and the D-pad or stick to move. A game that needs the touchscreen or mouse emulation is likely to land on Playable.
2. **Steam Input default.** In Steamworks, set the game’s Steam Input default to a gamepad configuration, so the Deck’s controls reach the game as a standard controller.
3. **Button prompts.** On a Deck, show Deck button art; elsewhere, pick Xbox or PlayStation art from the connected controller. Valve strongly recommends its Steam Input API for this; a simple glyph swap is the lighter path for a casual game.
4. **On-screen keyboard.** When a text field gains focus, open Steam’s floating keyboard over it:

```js
// main process
ipcMain.handle('steam:device', () => ({
  onDeck: steamOn && steam.utils.isSteamRunningOnSteamDeck(),
  bigPicture: steamOn && steam.utils.isSteamInBigPictureMode(),
}));

ipcMain.handle('steam:keyboard', (_event, r) => {
  if (!steamOn) return false;
  // Mode 0 = single line. Position is the text field's box in screen pixels.
  return steam.utils.showFloatingGamepadTextInput(0, r.x, r.y, r.width, r.height);
});
```

```js
// game code (add showKeyboard and device to the preload bridge)
nameInput.addEventListener('focus', () => {
  const r = nameInput.getBoundingClientRect(); // equals screen pixels in full-screen at scale 1
  window.steam?.showKeyboard({ x: r.x, y: r.y, width: r.width, height: r.height });
});
```

The function names and keyboard modes come from steamworks-ffi-node’s utils docs ([utils docs](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/UTILS_MANAGER.md)).

5. **Display.** Start full-screen with no window frame, lay out for 16:10, and check the smallest text at 1280×800.
6. **Build.** With a native Linux build, Valve tests it first and falls back to the Windows build under Proton if that does better. Electron builds for Linux easily, but older reports describe Electron apps failing to launch or take focus in Game Mode ([Steam Community](https://steamcommunity.com/app/1675200/discussions/1/4826187053916237100)), so test both builds on a real Deck.

### Requesting a review

Reviews are queued automatically, or requested through “Steam Hardware Compatibility Review” under Technical Tools, which only some partners have. The build must pass Valve’s standard build review first. Results take about a week and publish on their own; after a fix, upload a new build and ask for a re-review.

### How to test

- On a Deck in Game Mode, install from a Steam branch and play from start to finish with controls only, never touching the screen.
- Check button prompts, the keyboard on every text field, and the smallest text on a 1280×800 screenshot.
- Put the Deck to sleep mid-level, wake it, and check the game and its save.
- On a PC, play with an Xbox and a PlayStation controller, with Steam Input on and off.

### Watch out for

- **Hover-only UI.** Tooltips and hover states do not exist on a controller.
- **Keyboard prompts** such as “Press Esc” must change when a controller is in use.
- **Battery.** The overlay fix’s 60-per-second repaint timer costs power on a handheld. In Game Mode, Steam’s compositor draws the overlay, so test whether the timer can be off there.

## Features that need little or no code

These are settings and art rather than programming. Trading cards and Remote Play Together are the two worth planning for; Steam Families mostly just works.

### Trading cards and other profile items

- **What players get**: cards that drop while playing, badges for completing a set, plus emoticons and profile backgrounds.
- **Eligibility**: Steam turns profile features on automatically once a game passes a confidence metric built on sales and player engagement. Reviews, wishlists and playtime do not count ([Steamworks: Profile Features](https://partner.steamgames.com/doc/marketing/profile)). The same threshold lifts the 100-achievement limit for unvetted apps.
- **Work**: art for 5 to 15 cards; Steam adds the frame, logo and border colour, and generates a rare foil set ([Steamworks: Community Items](https://partner.steamgames.com/documentation/tradingcards)). Follow the checklist under Edit Steamworks Settings, Community, Community Items.
- **Timing**: prepare the art before launch so it can go live as soon as the game qualifies. Players who played before then still receive their cards later.

### Remote Play Together

- **What players get**: if the game has local co-op or versus on one screen, a friend can join over the internet. Only the host needs to own the game; Steam streams the picture and sends the guest’s input ([Steam: Remote Play](https://store.steampowered.com/remoteplay)).
- **Work**: the game must support two or more local players, for example two controllers. Then tick Remote Play Together under supported features in the store page’s basic info ([Steamworks: Remote Play](https://partner.steamgames.com/doc/features/remoteplay)).
- **Test first on a branch**: in Edit Steamworks Settings, Application, Steam Remote Play, enable it for a test branch and publish. Invite a friend from the friends list while the game runs.
- **Skip it** if the game is single-player only.

### Steam Families

Family Sharing is on by default for every game and DLC, and it needs no work in most cases. The exception is a game that must know when a player is using a borrowed copy, such as one that sells in-game items ([Steamworks: Steam Families](https://partner.steamgames.com/doc/features/families)). Developers can opt a game out of sharing; there is no reason to for a casual single-player game.

## Features to skip for now

These need a server, netcode or an economy design, and none of them helps a casual single-player game at launch.

| Feature | What it is | Why skip it now | Revisit when |
| --- | --- | --- | --- |
| Steam Workshop | Players publish and subscribe to user-made content | Needs a level editor and moderation | We ship a level editor |
| Online multiplayer | Lobbies, matchmaking and peer-to-peer networking | Needs netcode; testing needs two Steam accounts at once | We design an online mode |
| In-game purchases | Steam Wallet payments approved in the overlay | Needs our own server calling Valve’s Web API, plus a working overlay | We plan paid items |
| Steam Inventory | Item definitions, drops and trading | Needs an item economy design | Cosmetics become a plan |
| Steam Timelines | Markers in Steam’s own game-recording timeline | Little value for short casual sessions | Players record highlights |

DLC is the exception to this list. If we later sell level packs, each pack gets its own store page, and the game only needs to check whether the player owns it before unlocking the content.

## Testing end to end

Test in three stages: on a developer’s machine with `electron .`, from a packaged build installed through Steam, and on a clean machine or Deck that never had a development build.

### The three stages

1. **Development.** Run `electron .` with our App ID (or 480 before we have one) while the Steam client is running and logged in. steamworks-ffi-node sets the App ID for the session itself, so no `steam_appid.txt` is needed ([steamworks-ffi-node README](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/README.md)). Use a developer-only menu to unlock, reset and post test scores.
2. **Packaged build through Steam.** Upload the build to a password-protected beta branch and install it through the Steam client. Only this path tests the overlay injection, the relaunch-through-Steam check, asar unpacking and Steam Cloud as players will see them.
3. **Clean machine and Deck.** Install the same branch on a PC that never ran a development build, and on a Steam Deck. This catches files that only exist on developer machines.

### Useful tools

- **Steam console**: start Steam with `-console` for `achievement_clear`, `reset_all_stats`, `testappcloudpaths` and `set_spew_level`.
- **Rich Presence tester**: steamcommunity.com/dev/testrichpresence.
- **Second Steam account**: needed for friends leaderboards, Rich Presence as others see it, Remote Play Together and shared-PC checks.
- **Waiting for changes**: after publishing Steamworks settings, restart Steam or wait up to 10 minutes.

### Release checklist

- [ ] Supported Features list Steam Achievements, Steam Cloud, controller support and, if used, Remote Play Together
- [ ] Every achievement has a name and description in each language, and both icons
- [ ] Stats, achievements, cloud quotas and leaderboards are published
- [ ] Permanent leaderboards have a Community Name; `dev_` test boards are deleted
- [ ] Rich Presence tokens are uploaded for every language we support
- [ ] `steam_appid.txt` is not in any depot
- [ ] The developer menu (unlock, reset, test scores) is compiled out of the release build
- [ ] Steam Deck compatibility review is requested or queued
- [ ] The release build was installed from Steam on a clean PC and a Deck, and every item in this guide’s test sections passed

## Common pitfalls

Most first-time problems come from unpublished settings, packaging, and saves that are not tied to a Steam account.

| Pitfall | What you see | Fix |
| --- | --- | --- |
| Steamworks changes not published | A new achievement or stat “does not exist”; calls return false | Publish, then restart Steam or wait up to 10 minutes |
| Tester’s account does not own the app | Steam initialization fails | Give every tester a key |
| `steam_appid.txt` shipped in the build | Game runs from the .exe outside Steam; no overlay | Keep it out of every depot |
| Relaunch check run in development | `electron .` closes and Steam starts the installed copy | Only call it when `app.isPackaged` |
| Steam started in the renderer, or after the window | Crashes or no overlay | Start it in the main process before creating windows |
| Native modules inside the asar archive | Works in development, fails only when packaged | Unpack the library, `koffi`, `@koromix` and the Steam binaries |
| Whole Steam client exposed to the page | Any script in the page can call Steam | Allow-listed preload bridge with validated arguments |
| Achievement API name renamed | Players lose that achievement | Never rename; archive and add a new one |
| Stats sent on every action | Constant uploads | Send at checkpoints such as level end |
| Saves in `localStorage` or IndexedDB | Steam Cloud cannot sync them safely | Save to a JSON file |
| Whole `userData` folder synced | Large uploads full of caches | Sync only the saves folder and pattern |
| Saves not keyed by Steam ID | On a shared PC, one account’s progress unlocks another’s achievements | Use the Steam ID in save paths |
| Rich Presence token uses an unset key | Nothing shows in friends lists | Set every key a token uses before `steam_display` |
| Overlay treated as always there | Store links and purchases silently fail | Check `isOverlayEnabled()` and fall back |
| Tested only on developer machines | Players hit missing files or Deck issues | Install from a Steam branch on a clean PC and a Deck |

## Sources

Valve documentation

- [Steamworks API overview](https://partner.steamgames.com/doc/sdk/api)
- [Stats and Achievements](https://partner.steamgames.com/doc/features/achievements) and the [achievements guide](https://partner.steamgames.com/doc/features/achievements/ach_guide)
- [Steam Cloud](https://partner.steamgames.com/doc/features/cloud)
- [Leaderboards](https://partner.steamgames.com/doc/features/leaderboards)
- [Enhanced Rich Presence](https://partner.steamgames.com/doc/features/enhancedrichpresence) and the [ISteamFriends reference](https://partner.steamgames.com/doc/api/ISteamFriends)
- [Steam Overlay](https://partner.steamgames.com/doc/features/overlay)
- [Steam Deck compatibility review](https://partner.steamgames.com/doc/steamdeck/compat)
- [Profile Features](https://partner.steamgames.com/doc/marketing/profile) and [Steam Community Items](https://partner.steamgames.com/documentation/tradingcards)
- [Steam Remote Play](https://partner.steamgames.com/doc/features/remoteplay) and the [Remote Play store page](https://store.steampowered.com/remoteplay)
- [Steam Families](https://partner.steamgames.com/doc/features/families)

Libraries

- steamworks-ffi-node: [README](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/README.md), [core](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/STEAM_API_CORE.md), [achievements](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/ACHIEVEMENT_MANAGER.md), [stats](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/STATS_MANAGER.md), [cloud](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/CLOUD_MANAGER.md), [leaderboards](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/LEADERBOARD_MANAGER.md), [Rich Presence](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/RICH_PRESENCE_MANAGER.md), [overlay](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/OVERLAY_MANAGER.md), [utils](https://raw.githubusercontent.com/ArtyProf/steamworks-ffi-node/main/docs/UTILS_MANAGER.md)
- steamworks.js: [type declarations](https://raw.githubusercontent.com/ceifa/steamworks.js/main/client.d.ts)
- [greenworks](https://github.com/MadSpyxFR/greenworks)

Community reports

- [Steam Community: Electron apps in Steam Deck Game Mode](https://steamcommunity.com/app/1675200/discussions/1/4826187053916237100)
