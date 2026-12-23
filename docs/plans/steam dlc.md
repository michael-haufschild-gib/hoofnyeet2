DLC for our Electron game: from zero to launch
Dec 21, 2026 · @michael
At a glance
A DLC is a separate Steam product attached to our game: Steam sells it on its own store page, and the game unlocks its content when it sees the player owns it. For a casual Electron game, the sturdiest design is to make every DLC a data-only content pack, with one code path that works whether the pack is owned or not.
The model we recommend
• Packs are data, not code. A DLC is levels, art, audio and JSON in a fixed pack format. The game’s code already knows how to load any pack.
• Small packs ship inside the base build and are unlocked by an ownership check. Large packs get their own depot that only owners download. Steam supports both (Steamworks: DLC).
• One entitlement module in the main process decides what is unlocked. The rest of the game only asks it.
• Saves never break when a pack disappears, which happens after a refund, an uninstall, or when a family member’s borrowed copy ends.
• No currencies or tradeable items in DLC. Valve warns these invite fraud and belong in in-game purchases instead.
From idea to launch
1.  Product picks the pack, its price and its store copy, and briefs art.
2.  Development builds the content in the pack format, behind the ownership check.
3.  Steamworks setup: create the DLC app, add it to packages, add a depot if needed, fill in the store page.
4.  Valve reviews the store page (typically 3 to 5 business days; submit at least 7 days before launch) and the build (Steamworks: Release Process).
5.  Release with the button in Steamworks, together with the game update that carries the pack, and announce it.
The Launch process section has the full timeline, and “Who does what” assigns each step.
DLC types that fit a casual game
Level packs and cosmetic packs fit a casual game best: they add clear value, reuse existing systems, and never make the base game feel cut down. Season passes and anything currency-like are poor fits for a small team.
Type	Example for us	Effort	Notes
Level or world pack	40 new puzzles in a new setting	Medium	The core DLC for a casual game. Needs level design, art and QA
Cosmetic pack	Board themes, card backs, music sets	Low	No gameplay effect, so no balance risk
New mode or expansion	A relaxed endless mode, a story chapter	High	Biggest value; may touch code, so plan it with the base game
Supporter pack	Wallpapers, art book, thank-you badge	Low	Content that never appears in game is allowed (Steamworks: DLC)
Free DLC	A seasonal event pack	Low to medium	Gives the game a new entry in DLC lists; nothing to refund
Soundtrack	Game music as MP3	Low	Not a DLC: Steam uses a separate soundtrack app type, and MP3 files are mandatory (Steamworks: Soundtracks)
Season pass	All packs released this year	High	One purchase covers current and future DLC, so we commit publicly to future content and dates (Steamworks: Season Passes)
What not to sell as DLC
• In-game currency, consumables or tradeable items. Valve advises against these in DLC because of fraud risk; they belong in in-game purchases (Steamworks: DLC).
• Content cut from the base game. Valve notes that DLC available on day one can make players feel content was held back.
• Paid difficulty shortcuts such as “skip 10 levels” or extra hints. Paying players tend to resent them, and pay-to-progress mechanics are a target of the EU’s proposed Digital Fairness Act.
Pricing
Valve sets no rule for DLC prices. Price each pack by how much play it adds compared with the base game, set prices per currency rather than relying on conversion, and keep the launch discount within Valve’s limits (see Product playbook).
How DLC works on Steam
Each DLC is its own small Steam app: it has an App ID, a store page and a price, but its files and builds are managed inside the base game. Ownership is what the game checks; installation is a separate question.
The building blocks
• App ID. Created from the base game’s “All Associated Packages, DLC, Demos And Tools” page with “Add New DLC”. It is not created with an app credit, so it does not cost a new Steam Direct fee; a Steam Community answer confirms the same (Steam Community).
• Packages. A DLC must be added to the right packages, such as Steam Store, Developer Comp and Beta Test, before anyone can own it.
• Depots. A DLC’s App ID doubles as its depot ID, and all DLC depots live in the base game’s depot list. Extra depots, for example per language, are created in the base game’s SteamPipe settings and linked to the DLC.
• Ownership. A desktop game checks it on the player’s machine. Games with their own server can also verify it through Valve’s Web API.
All of the above comes from Valve’s DLC documentation (Steamworks: DLC).
Two ways to deliver the content
	Content in the base build (“unlock key”)	Content in its own depot
Who downloads it	Every player	Only owners
How the game checks	DLC installed = owned, since files are always there	Owned and files present
Best for	Small packs: levels, themes	Large packs: hours of audio or video
Downside	Base download grows; files are on every disk	Download step, install progress, missing-files states
By default a purchased DLC downloads automatically. A DLC can instead be set to download on demand, started by the game. Steam only downloads new DLC content when the player has the newest game version.
Rules that shape the plan
• Reviews. Store pages and builds are reviewed by Valve before release, each with its own checklist (Steamworks: Review Process).
• Coming Soon. New products must show a Coming Soon page for at least two weeks before release (Steamworks: Release Options). Valve’s DLC pages do not say whether this applies to DLC for a game that is already out, so check the DLC’s own checklist in Steamworks and plan for the two weeks.
• Refunds. Players can refund a DLC within 14 days of purchase if they have played the game less than two hours since buying it, and the DLC was not consumed, modified or transferred (Steam refunds).
• Family Sharing. It is on by default for games and DLC, so borrowed copies come and go (Steamworks: Steam Families).
Where players find DLC
The base game’s store page lists up to five DLCs, with one highlighted, and links to a DLC browse page Steam creates automatically. The player’s library page features DLC released since they last played (Steamworks: DLC Visibility).
Game architecture for DLC
Design the base game so that a DLC is only new data plus one ownership answer. New mechanics ship in a free game update for everyone; the DLC only unlocks content that uses them. This keeps a single build, tested by every player.
[widget]
Ownership from Steam, the files on disk and the catalog meet in one service; level select, the content loader and saves only read its answer.
1. Everything is a content pack
The base game itself is pack base. Every DLC is another pack with the same layout and a manifest:
{
  "id": "forest",
  "dlcAppId": 3456780,
  "version": 2,
  "minGameVersion": "1.4.0",
  "levels": ["forest:001", "forest:002", "forest:003"],
  "themes": ["forest-board"],
  "achievementPrefix": "ACH_FOREST_"
}
• Namespaced IDs. Every level, theme and string is prefixed with its pack (forest:001), so packs never collide and saves stay readable.
• Same loader for all packs. No if (forestOwned) branches scattered through gameplay code.
• minGameVersion lets a pack refuse to load on an older game build, instead of crashing.
2. One entitlement service
A single module in the main process answers “which packs does this player own?”. Everything else asks it.
• Steam is the only source of truth. Ask Steam at every launch and when a DLC finishes installing. Do not keep our own ownership file on disk: refunds and fraud reversals must take effect. Valve notes it catches most fraudulent purchases within 48 hours, so checks at launch keep us current (Steamworks: DLC).
• Pluggable sources. Behind the same interface: Steam ownership, a developer override for test builds, and later other stores.
• Three states per pack: owned and ready, owned but not yet downloaded (own-depot packs only), not owned.
3. A catalog that shows locked packs
The content registry lists every pack the game knows, owned or not. Level select and an in-game “More content” screen show locked packs with a preview and a “View in store” button that opens that DLC’s store page.
4. Saves that survive a missing pack
• Store progress per pack, keyed by pack ID, with a schema version.
• When a pack is not owned, lock it but never delete its progress: the player may rebuy it, reinstall it or regain a borrowed copy.
• If the selected theme or music comes from a pack that is no longer owned, fall back to the default at load time.
5. Steam features per pack
• Achievements. Put each DLC’s achievements in an achievement set restricted to that DLC. These sets do not count toward base-game completion, stay hidden until the DLC is out, and Steam will not unlock them for non-owners (achievements guide).
• Stats, leaderboards and Rich Presence. Add per-pack stats and boards, and a Rich Presence token for the new setting.
• Strings. Each pack carries its own translations, so a pack can ship without a full game localization pass.
Implementation in Electron
Put packs outside the asar archive, keep a catalog of every pack in the base game, and compute each pack’s state from Steam. Code examples use steamworks-ffi-node, as in our Steam features guide.
Folder layout
resources/
  app.asar                 game code (never touched by DLC)
  packs/
    base/
      catalog.json         every pack: id, dlcAppId, name, preview, releaseDate
      pack.json
    forest/                shipped in the base build, or installed by the DLC's depot
      pack.json
      levels/ art/ audio/ strings/
• Packs live outside app.asar. A DLC depot adds loose files to the install folder; it cannot change files inside the archive. With electron-builder, copy packs with extraResources ({ "from": "packs", "to": "packs" }) and read them from process.resourcesPath.
• Own-depot packs are left out of the base build. In the SteamPipe build script, map the pack folder to resources/packs/forest in the DLC’s depot.
• The catalog lives in the base pack, so locked packs can be shown even when their files are not on disk.
Pack state from Steam
// main/packs.js
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { steam, steamOn } from './steam.js';

const PACKS_DIR = app.isPackaged ? path.join(process.resourcesPath, 'packs') : path.join(app.getAppPath(), 'packs');
const DEV_UNLOCK_ALL = !app.isPackaged && process.env.UNLOCK_ALL_PACKS === '1';
const catalog = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, 'base', 'catalog.json'), 'utf8'));

function filesPresent(pack) {
  return fs.existsSync(path.join(PACKS_DIR, pack.id, 'pack.json'));
}

// 'ready' | 'downloading' | 'locked' | 'comingSoon'
export function packState(pack) {
  if (pack.id === 'base') return 'ready';
  const owned = DEV_UNLOCK_ALL || (steamOn && steam.apps.isSubscribedApp(pack.dlcAppId));
  if (!owned) return Date.now() < Date.parse(pack.releaseDate) ? 'comingSoon' : 'locked';
  return filesPresent(pack) ? 'ready' : 'downloading';
}

export function allPackStates() {
  return catalog.packs.map((pack) => ({ ...pack, state: packState(pack) }));
}
• isSubscribedApp and isDlcInstalled return their answer immediately (they are synchronous) in steamworks-ffi-node (apps docs), so they can run whenever a menu opens.
• Load a pack’s files only when its state is ready, and check its minGameVersion first.
Buying and unlocking without a restart
// main process
ipcMain.handle('packs:list', () => allPackStates());

ipcMain.handle('packs:openStore', (event, packId) => {
  const pack = catalog.packs.find((p) => p.id === packId);
  if (!pack) return;
  if (steamOn && steam.overlay.isOverlayEnabled()) steam.overlay.activateGameOverlayToStore(pack.dlcAppId);
  else shell.openExternal(`steam://store/${pack.dlcAppId}`);
  watchForChanges(event.sender); // the purchase happens outside the game
});

function watchForChanges(webContents, everyMs = 5000, forMs = 10 * 60 * 1000) {
  let last = JSON.stringify(allPackStates());
  const timer = setInterval(() => {
    const now = JSON.stringify(allPackStates());
    if (now !== last) webContents.send('packs:changed', JSON.parse(now));
    last = now;
  }, everyMs);
  setTimeout(() => clearInterval(timer), forMs);
}
Steam sends a “DLC installed” callback when a download finishes, but steamworks-ffi-node’s docs only mention it in passing, without an API. Re-checking state for a few minutes after the store opens, and at every launch, covers the gap.
For own-depot packs set to download on demand, call steam.apps.installDLC(pack.dlcAppId) when the player picks a downloading pack, and show a “Downloading” state until the files appear.
Test builds
UNLOCK_ALL_PACKS=1 electron . unlocks every pack on a developer machine. The check on app.isPackaged keeps it out of release builds.
Product playbook
Product owns what each pack is, when it ships and how it is priced and shown. The main levers on Steam are the base game’s DLC list, the launch discount and timing with seasonal sales.
Roadmap
• Plan packs before launch, ship them after. Valve notes that DLC on day one can make players feel content was cut from the base game (Steamworks: DLC). Launch with a complete game and announce what comes next.
• Pair each DLC with a free update. New mechanics and fixes go to everyone in the same release, which keeps reviews of the base game warm and gives a reason to announce.
• Track three numbers per pack: the share of base-game owners who buy it, refunds, and the DLC’s own reviews.
Pricing and discounts
Valve’s discount rules apply to each DLC as its own product (Steamworks: Discounting):
• Launch discount (optional): 10 to 40% off, running 7 to 14 days from release; Valve suggests 10 to 15%. It must be set up before release.
• No other discount for 30 days after release, after a price increase, or after a previous discount. Seasonal sales are exempt.
• Standard discounts run 1 to 14 days at 10 to 95% off.
• Discount the base game and DLC together in sales, at different percentages if needed. Bundle discounts stack on top of each product’s own discount.
Store page
Each DLC has its own store page: description, capsule images, screenshots and price, reviewed by Valve before it goes live. Show the content clearly in screenshots, and say in the first line that the base game is required.
Getting it seen
• Base game page. It shows up to five DLCs, in the order we choose, with one highlighted. Highlight the newest pack, or the next upcoming one to collect wishlists (Steamworks: DLC Visibility).
• DLC browse page and library. Steam builds a DLC browse page for the game, and players’ library pages feature DLC released since they last played.
• Followers. Following from the DLC browse page counts as following the game, so release announcements reach followers’ activity feeds.
• Bundle. Once there are two or more packs, offer a “Complete” bundle of the game and all DLC.
Launch process
The fixed parts of the schedule are Valve’s: the store page review, the Coming Soon period and the release button. Nothing goes live on its own; someone must press Release.
[widget]
The store page needs approval before the Coming Soon period starts, and the build needs approval before release. Valve’s DLC pages do not say whether the two-week Coming Soon rule applies to DLC for a released game, so plan for it until the DLC’s checklist shows otherwise.
Step by step
1.  Decide the pack (product): content, price, launch discount, target date. Set the date at least three weeks out to leave room for review and Coming Soon.
2.  Create the DLC in Steamworks (developer): “Add New DLC” on the base game, add it to the Steam Store, Developer Comp and Beta Test packages, and add a depot if it is an own-depot pack (Steamworks: DLC).
3.  Build the content (design, art, developer) in the pack format, and add the pack to catalog.json with its releaseDate, so a game update can ship before release and show the pack as Coming soon until then.
4.  Fill in the store page (product, art): description, capsules, screenshots, price and launch discount. Mark it ready for review: review typically takes 3 to 5 business days, and Valve asks for at least 7 days before the intended date (Steamworks: Release Process).
5.  Post as Coming Soon (product) once approved, and highlight the upcoming DLC on the base game’s page to collect wishlists.
6.  Ship the game update (developer) a few days before release, with the pack listed as Coming Soon in game. Own-depot packs: upload the DLC depot content to a beta branch first.
7.  Complete the build checklist (developer) and get the build approved.
8.  Release (product): press Release App, then Publish. Approved products never release automatically.
9.  Check live (QA): buy the DLC on a clean account, confirm it unlocks without a restart, and post the release announcement.
10.  Watch the first 30 days (product): launch discount, refunds, reviews. The next discount can start 30 days after release (Steamworks: Discounting).
Testing DLC
Test every pack in each ownership state, not just “owned”. Most DLC bugs appear when a pack is missing, removed or not yet downloaded.
Switching ownership on a test machine
The team owns every DLC through the Developer Comp package. To test other states, start Steam with -console and use (Steamworks: DLC):
• licenses_for_app <dlcAppId> to find the package that grants the DLC
• disable_license <packageID> to behave as if it is not owned
• enable_license <packageID> to restore it; restarting Steam also restores it
The game’s Properties, DLC tab in the Steam client shows what the account owns and has installed. Keep one test account that owns only the base game.
Test matrix
Scenario	How to set it up	Expected result
Not owned	disable_license	Pack shown locked with preview and store button; none of its files are loaded
Bought in game	Open the store from the game and buy on the test account	Pack unlocks within minutes, without a restart
Owned at launch	Normal start	Pack ready, progress shown
Removed after playing	Play the pack, then disable_license	Pack locked, progress kept, its theme falls back to default
Owned again	enable_license	Progress is back
Owned, not downloaded (own-depot packs)	Uninstall it in Properties, DLC	Shows “Downloading”; picking it starts the download
Before release date	Date before releaseDate, account without the DLC	Shows “Coming soon” with a wishlist link
Game too old for the pack	Pack with a higher minGameVersion	Pack is skipped with a message; no crash
Offline	Steam in offline mode	Same states as online
Steam Deck	Install the beta branch on a Deck	Store page opens, pack loads, controls work
Family Sharing	Borrow the game and DLC from a family account	Pack works while borrowed and locks cleanly when it is not
Also check that a DLC’s achievements unlock for owners and never for non-owners.
After launch
A released DLC keeps needing care: fixes to its content, a place in sales and bundles, and clean handling of refunds.
Updating a pack
• Packs in the base build update with every game build.
• Own-depot packs update by uploading new content to the DLC’s depot, which lives in the base game’s depot list. Steam only downloads new DLC content for players on the newest game version, so release pack fixes together with a game build (Steamworks: DLC).
• Never renumber or reuse level IDs. Saves point at them. Add new levels with new IDs and raise the pack’s version.
Sales and bundles
• Put the DLC in Steam’s seasonal sales together with the base game. Seasonal sales are exempt from the 30-day discount cooldowns (Steamworks: Discounting).
• A price increase blocks any discount for 30 days; a price decrease does not.
• From the second pack on, offer a “Complete” bundle. Bundle discounts stack on top of each product’s own discount.
Refunds and fraud
• Players can refund a DLC within 14 days if they have played the game less than two hours since buying it (Steam refunds). Because our packs hold no consumables, a refund simply locks the pack again, and its progress stays in the save.
• Steam catches most fraudulent purchases within 48 hours, and ownership checks at each launch pick up the reversal.
Support
The most common ticket will be “I bought it but it is still locked”. Give support a short script: check the game’s Properties, DLC tab in Steam; restart Steam; for own-depot packs, check the download finished; then verify game files.
Retiring a pack
If a DLC is ever taken off sale, it must keep working for everyone who owns it. Keep its catalog entry and files in every future build.
Who does what
Product owns the decision, the date and the store; development owns the pack format, the entitlement code and the Steamworks setup; QA signs off on every ownership state.
Role	Owns	Delivers for each DLC
Product manager	What the pack is, price, date, launch discount	Pack brief, price per currency, store copy, release go/no-go, presses Release
Game designer	Content and progression	Levels or modes in the pack format, per-pack achievements and stats
Developer	Pack format, loader, entitlement service, builds	Catalog entry, depot and build scripts, DLC app and packages in Steamworks, game update
Art and audio	Look and sound of the pack	In-game assets, achievement icons, store capsules and screenshots
Marketing and community	Getting it seen	Coming Soon announcement, DLC highlight on the base game page, release post, sale plan
QA	Release readiness	Test matrix passed on PC and Steam Deck, live purchase check on release day
Support	Player issues after release	“Bought but locked” script, refund questions
Common pitfalls
Most DLC failures are architecture decisions made too late: pack files inside the app archive, ownership cached locally, or progress tied to a pack being present.
Pitfall	What happens	Fix
Pack files inside app.asar	A DLC depot cannot add content; every pack needs a full app update	Keep packs as loose files in resources/packs
New mechanics only in the DLC build	Two code paths, one barely tested	Ship code in a free update for everyone; DLC is data
Ownership saved to disk	Refunds and fraud reversals never lock the pack	Ask Steam at every launch
Progress deleted when a pack is missing	Players who rebuy, reinstall or borrow lose progress	Lock the pack, keep its progress
Level IDs renumbered	Saves point at the wrong levels	Namespaced, permanent IDs
DLC missing from Developer Comp or Beta Test packages	The team cannot test it	Add it to every package when creating it
Steamworks changes not published	The client does not know about new depots	Publish after every change
Pack visible in game before its store page	“View in store” leads nowhere	releaseDate in the catalog; Coming Soon page first
Store page submitted late	Release slips	Submit at least 7 days ahead; allow for two weeks of Coming Soon
Launch discount forgotten	No discount allowed for 30 days after release	Set it before pressing Release
Waiting for an automatic release	Nothing goes live	Someone presses Release App on the day
Currency or tradeable items in DLC	Fraud risk, per Valve	Sell those as in-game purchases, or not at all
DLC on day one with content held back	Players feel the base game was cut	Launch complete; announce DLC later
Sources
Valve documentation
• Downloadable Content (DLC) and DLC Visibility
• Season Passes and Game Soundtracks
• Release Process, Release Options and Review Process
• Discounting
• Achievements guide
• Steam Families
• Steam refund policy
Libraries and community
• steamworks-ffi-node: apps and DLC
• Steam Community: DLC and the Steam Direct fee
Related: Document covers library setup, the preload bridge and other Steam features.