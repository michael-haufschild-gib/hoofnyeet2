# Bringing our game to Roblox: developer and product guide

Dec 21, 2026 · @michael

## At a glance

Roblox cannot run our Electron app. A Roblox version is a rebuild in Roblox Studio, scripted in Luau, that reuses our game design, level data, art and possibly some game logic. Treat it as a new game on a new platform: different engine, a younger audience, multiplayer servers by default, its own currency and stricter publishing rules.

### What this means in practice

- **Code.** Rendering, UI, input, saving and purchases are rewritten against Roblox’s APIs. Game rules can be ported. If our code is TypeScript, roblox-ts compiles TypeScript to Luau ([roblox-ts](https://roblox-ts.com/)), so pure logic modules can move over; anything touching the DOM, canvas, Node or Electron cannot.
- **Audience tiers.** Roblox splits players into Roblox Kids (5 to 8), Roblox Select (9 to 15) and Roblox (16+). Reaching anyone under 16 needs an ID-verified creator, two-step verification, a fee or subscription, and an evaluation of the game ([Roblox: Kids and Select](https://create.roblox.com/docs/production/publishing/kids-and-select)).
- **Ratings.** Every public game needs Roblox’s content questionnaire; Roblox restricts unrated games for all players ([Roblox: Content ratings](https://create.roblox.com/docs/production/promotion/content-maturity)).
- **Money.** Players pay in Robux. We cash out earned Robux through the Developer Exchange at a standard $0.0038 per Robux ([Roblox: DevEx](https://create.roblox.com/docs/production/monetization/developer-exchange)).

### Decisions to make first

1. **Audience:** launch to 16+ only, or meet the Kids and Select requirements from day one. A casual game’s natural audience is under 16, so plan for Kids and Select.
2. **Social design:** Roblox players expect to play next to friends. Decide what being in a server with others means for a single-player puzzle game.
3. **Language:** plain Luau, or roblox-ts to keep TypeScript.
4. **Business model:** free to play with passes and products is the Roblox norm.
5. **Ownership:** publish under a Roblox Community (the team’s group), not a personal account, so access and revenue belong to the company.

### Recommendation

Build a vertical slice first: one level set, saving, one badge and one purchase, published to 16+ testers. Measure how long people play and whether they come back, then decide on the full port. The rest of this guide is the checklist for that full port.

## What carries over and what we rebuild

The design, the level data, the 2D art, the audio and the strings carry over. Everything that touches the browser, Node, Electron or Steam is rebuilt with Roblox services.

| Part | Electron version today | Roblox version | Effort |
| --- | --- | --- | --- |
| Game rules | JavaScript or TypeScript modules | Luau module scripts, or TypeScript compiled by roblox-ts | Port |
| Level data | JSON files | Luau tables, or JSON decoded at load | Convert with a script |
| Rendering and UI | HTML, CSS, canvas | Roblox GUI objects for 2D, or a 3D scene | Rebuild |
| Art and audio | PNG, SVG, audio files | Uploaded Roblox assets, which Roblox moderates | Re-export and upload |
| Input | Mouse, keyboard, controller | Touch first, plus controller and keyboard | Rebuild |
| Saves | Local JSON plus Steam Cloud | Data stores on Roblox’s servers, per player | Rebuild; keep the schema |
| Achievements | Steam achievements | Badges | Map one to one |
| Leaderboards | Steam leaderboards | Ordered data stores and an in-game board | Rebuild |
| Paid content | Steam DLC | Passes (one-time) and developer products (repeatable) | Redesign |
| Players per session | One | Several per server by default | Design decision |
| Translations | Our string files | Roblox localization tables, plus automatic translation | Import |

### Keeping TypeScript with roblox-ts

roblox-ts turns TypeScript into Luau, so the team keeps static types and familiar tools such as ESLint, VS Code and Prettier ([roblox-ts](https://www.sourceforge.net/projects/roblox-ts.mirror)). It only helps with code that has no browser or Node dependencies: puzzle rules, scoring, level generation. It is a community project, and one package tracker flags its release cadence as slow, so check activity before committing ([Socket](https://socket.dev/npm/package/roblox-ts)).

Rule of thumb: if a module imports nothing from the DOM, Node or Electron, it is a candidate to port; everything else is rewritten.

## How a Roblox game is built

A Roblox game runs on Roblox’s servers and on every player’s device at the same time. The server owns the rules and the data, the client draws the screen and reads input, and the two talk through remote events. Getting this split right is most of the porting work.

*Diagram: The server decides; the client only asks and draws (Client and server roles in our Roblox game)*

The device draws and sends requests; only server scripts change game state and call Roblox’s data, purchase, badge and filtering services.

### The pieces

- **Roblox Studio** is the editor. A game (an “experience”) can hold several places.
- **Luau** is Roblox’s typed dialect of Lua.
- **Server scripts** hold the rules, saving, purchases and badges. Roblox advises keeping game logic and data in ServerScriptService, not in places clients can read ([Roblox: Security tactics](https://create.roblox.com/docs/scripting/security/security-tactics)).
- **Local scripts** run on each device: UI, input, animation.
- **Shared modules** in ReplicatedStorage: constants and level layouts the client needs. Anything here is readable by every player.
- **Remote events and functions** are the only bridge between client and server. Cheaters can fire them as often as they like, with any arguments.
- **Roblox services**: data stores for saves, the marketplace service for purchases, the badge service, localization, and a policy service that tells the game which features a player may see, such as paid random items or ads ([Roblox: Monetization](https://create.roblox.com/docs/production/monetization)).

### Our puzzle game in this model

- **Server**: holds each player’s puzzle state, checks every move, decides when a level is solved, saves progress, awards badges.
- **Client**: draws the board, sends the move the player wants to make, animates the result. It shows the move at once and corrects it if the server disagrees, so the round trip does not feel slow.
- **Why**: a client that reports “I solved level 40” must never be believed. The server re-checks it.

### Team workflow

- **Ownership**: publish under the company’s Roblox Community so access and revenue do not depend on one person.
- **Collaboration**: Studio’s Team Create now requires each collaborator to complete an age check ([Roblox DevForum](https://devforum.roblox.com/t/age-checks-to-access-chat-studio-team-create-and-links-on-roblox/4079702)).
- **Source control**: Rojo, a widely used community tool, syncs files from a Git repository into Studio; roblox-ts builds on it.
- **Publishing eligibility**: to publish or update a public game, a creator must complete ID verification or have made a real-money purchase on Roblox since 1 January 2025. This also applies when publishing for a group ([Roblox DevForum](https://devforum.roblox.com/t/new-requirements-to-publish-and-update-public-experiences/4143953)).

## Our features on Roblox

Each Steam feature has a Roblox counterpart, and all of them are called from server scripts. The two that need the most care are saving and purchases, because mistakes there lose players’ progress or money.

### Achievements become badges

- Create badges in the Creator Dashboard. Each game gets 5 free badges per 24 hours (GMT); more cost 100 Robux each ([Roblox: Badges](https://create.roblox.com/docs/production/publishing/badges)). Spread creation over a few days.
- Badges appear in the player’s inventory and profile.
- Award them from the server, and handle failures:

```lua
local BadgeService = game:GetService("BadgeService")

local function awardBadge(player, badgeId)
	local ok, err = pcall(function()
		return BadgeService:AwardBadge(player.UserId, badgeId)
	end)
	if not ok then
		warn("Badge award failed:", err)
	end
end
```

### Saves become data stores

Roblox’s data store guidance boils down to a few rules ([Roblox: Data store best practices](https://create.roblox.com/docs/cloud-services/data-stores/best-practices)):

- Keep each player’s data under one key; one key holds up to 4 MB.
- Load it when the player joins, keep a copy in server memory while they play, and save periodically; Roblox’s sample saves every 180 seconds.
- Prefer updating in place over overwriting, and retry on failure.
- Lock the session so two servers never write the same player’s data at once. Most teams use a community save module that handles locking rather than writing it themselves.

Saves live on Roblox’s servers, so progress follows the player to every device with no extra work.

### Leaderboards

Ordered data stores keep a sorted list across all servers for global rankings. Showing only friends needs a lookup of the player’s friends first; plan it as its own task.

### Paid content becomes passes and developer products

- **Passes** are bought once: a level pack, a theme set, a “supporter” pass. Check ownership on the server when the player joins.
- **Developer products** can be bought again and again: hint bundles or coins, if we sell them at all.
- We keep 70% of the Robux spent; the other 30% is Roblox’s marketplace fee ([Roblox: Monetization](https://create.roblox.com/docs/get-started/monetization)).
- Roblox does not keep a record of product purchases for us; we must store them, typically in the player’s data ([Roblox: Monetization](https://create.roblox.com/docs/production/monetization)). Grant a product only after the purchase is saved:

```lua
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")

MarketplaceService.ProcessReceipt = function(receipt)
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet -- Roblox retries later
	end
	-- 1. Skip if receipt.PurchaseId is already in the player's data
	-- 2. Grant the item and add receipt.PurchaseId to the player's data
	-- 3. Save; if saving fails, return NotProcessedYet
	return Enum.ProductPurchaseDecision.PurchaseGranted
end
```

### What we no longer build

- **Rich Presence**: the friends list already shows which game a player is in.
- **Cloud saves**: data stores are already server-side.
- **Overlay workarounds**: Roblox’s purchase prompts and menus are part of the engine.

## What Roblox players expect

On Roblox, a game is a place you visit with friends, not a program you open alone. Roblox’s home-page recommendations favour games that create deep engagement, social interaction and repeat play ([Roblox: Discovery](https://create.roblox.com/docs/discovery)), so our single-player design needs a social layer and a reason to return.

### Play together

- **A shared hub.** Players start in a small lobby where they see each other’s avatars, then step into their own puzzle. Being visible to others is the minimum social layer.
- **Friends mode.** Two to four friends solve the same board together, or race on the same daily puzzle.
- **Invites.** An in-game button to invite friends, using Roblox’s invite prompt.
- **Private servers.** Friends can play only with each other. Roblox lets us offer them free or for a monthly Robux fee ([Roblox: Monetization](https://create.roblox.com/docs/production/monetization)).
- **Text.** Any text a player types that others can see, such as a team name, must be filtered (see Safety, security and data).

### Short sessions, frequent returns

- **Daily puzzle and streaks** give a reason to come back tomorrow.
- **First minute matters.** New players should be solving within seconds of joining, with no long tutorial.
- **Progress everywhere.** Saves follow the player across phone, tablet, PC and console automatically.

### Live updates

Roblox games are expected to change often: new level sets, seasonal events, limited-time themes. Plan a content calendar before launch, and keep each update small enough to ship weekly or every two weeks. Each update also needs a publishing-eligible team member, since updates to public games have the same requirements as publishing.

## Monetization and payouts

Roblox games are free to enter and earn from passes, products and Roblox’s own payouts. For us, the natural equivalent of DLC is a pass per level pack or theme set. We keep 70% of the Robux spent and cash out through DevEx at $0.0038 per Robux, so a 100-Robux pass earns us 70 Robux, about $0.27.

### Ways to earn

| Method | What it is | Fit for us |
| --- | --- | --- |
| Passes | One-time purchase | Level packs, theme sets, a supporter pass |
| Developer products | Repeatable purchase | Only for cosmetics or gifts; avoid paid hints that skip puzzles |
| Subscriptions | Monthly benefit, in Robux or local currency | Later: e.g. full daily-puzzle archive |
| Private servers | Free, or a monthly Robux fee | Friends-only rooms |
| Paid access | Fee to enter the game | Poor fit for an unknown game on Roblox |
| Creator Rewards | Roblox pays automatically when active spenders play our game | Automatic, no work |
| Rewarded video ads | Player watches an ad for a reward | Once we pass the eligibility bar |

Sources: [Roblox: Monetization](https://create.roblox.com/docs/production/monetization), [Roblox: Monetize your games](https://create.roblox.com/docs/monetize-experiences).

- **Revenue share.** Creators generally keep 70% of what they sell for Robux in their game, and up to 90% of real-money sales such as paid access ([Roblox: Earning on Roblox](https://create.roblox.com/docs/production/earning-on-roblox)).
- **Managed pricing** combines regional pricing and automatic price optimization for passes and products; opt in per item.
- **Creator Rewards** replaced Roblox’s engagement-based payouts in July 2025 ([Roblox DevForum](https://devforum.roblox.com/t/introducing-creator-rewards-earn-more-by-growing-the-community/3777628)).
- **Roblox Plus** replaced Premium for new sign-ups in April 2026. Creators earn when Plus subscribers spend time in their paid private servers, capped at 100 Robux per subscriber ([Roblox DevForum](https://devforum.roblox.com/t/introducing-roblox-plus/4567894)).

### Rules for selling

- **Honest offers.** Discounts must be real, urgency claims such as “almost sold out” must be true, and Roblox asks creators to avoid pushy language with minors ([Roblox: Monetization](https://create.roblox.com/docs/production/monetization)).
- **Paid random items** (prize wheels, chests, eggs, including ones bought with Robux-bought currency) must show every possible outcome and its numerical odds before purchase. Where Roblox’s policy service marks them restricted for a player, that player must not be able to use them ([Roblox: Paid random items](https://create.roblox.com/docs/production/monetization/paid-random-items)). Our recommendation: none at all.
- **Ads.** Rewarded video requires a creator who is 13+, ID-verified and uses two-step verification, and a public game with at least 2,000 unique monthly visitors and no free-form building or AI interaction ([Roblox DevForum](https://devforum.roblox.com/t/rewarded-video-ads-are-now-available-to-all-ads-eligible-creators/4063278)). Roblox’s May 2026 ad policy opened some age-appropriate formats to all ages, so check current rules for under-13 players before designing ad rewards ([Roblox DevForum](https://devforum.roblox.com/t/new-advertising-policies-standards/4527365)).

### Cashing out (DevEx)

- The creator must be 13+ and have at least 30,000 earned Robux ([Roblox: Earning on Roblox](https://create.roblox.com/docs/production/earning-on-roblox)).
- Standard rate: $0.0038 per earned Robux, so 30,000 Robux pays $114 ([Roblox: DevEx](https://create.roblox.com/docs/en-us/production/monetization/developer-exchange.md)).
- A higher rate for adult US players applies only to games meeting specific avatar and gameplay criteria; it does not fit a casual puzzle game.
- With the game owned by our Roblox Community, Robux land in the group’s funds; plan who in the company holds the DevEx-verified account.

## Requirements to go live

There is no store review like Steam’s. Instead, Roblox gates who may publish, who may play (by content rating and audience tier), and moderates continuously after launch. For a casual game the key gate is the Kids and Select evaluation, because that is where most of our audience is.

### 1. Accounts

- **Publishing eligibility.** To publish or update a public game, the publishing creator must have completed ID verification or made a real-money purchase on Roblox since 1 January 2025. This also applies when publishing for a group ([Roblox DevForum](https://devforum.roblox.com/t/new-requirements-to-publish-and-update-public-experiences/4143953)).
- **Team Create** needs an age check for each collaborator.
- **Two-step verification** on every account with access to the game, and on the account that owns the Roblox Community.

### 2. Content rating

- Every public game needs Roblox’s content questionnaire. Unrated games have their playability restricted for all players. The questionnaire also generates IARC ratings shown in some regions ([Roblox: Content ratings](https://create.roblox.com/docs/production/promotion/content-maturity)).
- It asks about violence, fear, gambling, language, crude humour, digital purchases, player communication, private servers, user creation and more. Passes and developer products count as digital purchases.
- Inaccurate answers lead to moderation notices, removed ratings and, if repeated, action against the game and account.
- Ratings decide reach: **Minimal** and **Mild** games can reach Roblox Kids (5 to 8) and Select (9 to 15); **Moderate** reaches Select and 16+.
- A November 2026 change lets a game with no age-restricted content reach players 16+ by answering a single question instead of the full questionnaire, available in most regions ([Roblox DevForum](https://devforum.roblox.com/t/a-simpler-path-to-publish-plus-invite-early-testers/4930524)).

### 3. Reaching players under 16

| Requirement | Roblox Kids (5 to 8) | Roblox Select (9 to 15) | Roblox (16+) |
| --- | --- | --- | --- |
| Age-checked creator account | Yes | Yes | Yes |
| ID-verified creator | Yes | Yes | Age verification only |
| Two-step verification | Yes | Yes | No |
| Fee or subscription | Refundable per-game fee, or Roblox Plus or Premium for 2+ months | Same | None |
| Evaluation | Yes | Yes | No |
| Ratings allowed | Minimal, Mild | Minimal, Mild, Moderate | All except Restricted |

Source: [Roblox: Kids and Select](https://create.roblox.com/docs/production/publishing/kids-and-select).

- **Fee.** Roblox introduced a 1,000 Robux publishing fee ([Roblox DevForum](https://devforum.roblox.com/t/roblox-kids-and-select-global-launch-upcoming-updates-to-eligibility-ads-manager-and-expedited-review/4685717)). It is refunded 90 days after the game becomes eligible, or 90 days after payment if it never does, unless the game is removed for severe violations. An expedited review costs 50,000 Robux.
- **Evaluation.** The game first runs for age-checked players 16+. Roblox checks that its players are real and engaged, reviews moderation reports and gameplay, and completes evaluation after 100 unique plays by highly engaged, age-checked users within 60 days. Track progress under Publish Settings, Manage Audience.
- **Implication for launch:** we need a 16+ audience that plays seriously before younger players can see the game. Plan marketing for that first phase.

### 4. Policies the game must follow

- **Community Standards and Terms of Use**, including no third-party IP we do not own.
- **Text filtering** of all player-typed text others can see; games without it are removed until fixed ([Roblox: Text filtering](https://create.roblox.com/docs/ui/text-filtering)).
- **No social media links** in games; Roblox announced it would prohibit creators from posting them ([Roblox newsroom](https://corp.roblox.com/newsroom/2025/11/roblox-requires-age-checks-limits-minor-and-adult-chat)).
- **Chat only through Roblox’s chat system.** Players need an age check to chat. If Roblox detects conversation through other text features, it temporarily limits the game’s text features for at least 24 hours ([Roblox: Temporary text limits](https://create.roblox.com/docs/ja-jp/ui/temporary-limits)).
- **Paid random items and advertising** rules from the Monetization section.

## Safety, security and data

On Roblox some players will try to cheat, and Roblox moderates games for unsafe text. Both are handled the same way: the server decides, and the server filters.

### Never trust the client

Roblox assumes cheaters fully control their own device: they can read our client scripts, change local state, and fire remote events at any rate with any arguments ([Roblox: Security tactics](https://create.roblox.com/docs/scripting/security/security-tactics)). Roblox’s own threat-model questions are a good checklist for every remote: what if the client sends any value, and what if it sends it 1,000 times a second?

```lua
-- Server script: validate every move before applying it
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local MakeMove = ReplicatedStorage.Remotes.MakeMove

local lastMoveAt = {}

MakeMove.OnServerEvent:Connect(function(player, x, y)
	-- 1. Types and ranges
	if typeof(x) ~= "number" or typeof(y) ~= "number" then return end
	if x % 1 ~= 0 or y % 1 ~= 0 or x < 1 or x > 8 or y < 1 or y > 8 then return end
	-- 2. Rate limit: at most 10 moves a second
	local now = os.clock()
	if lastMoveAt[player] and now - lastMoveAt[player] < 0.1 then return end
	lastMoveAt[player] = now
	-- 3. Apply only if legal on the server's copy of the board
	local puzzle = activePuzzles[player]
	if puzzle and puzzle:isLegal(x, y) then
		puzzle:apply(x, y)
		if puzzle:isSolved() then onSolved(player, puzzle) end
	end
end)

Players.PlayerRemoving:Connect(function(player)
	lastMoveAt[player] = nil
end)
```

- Badges, saves, purchases and leaderboard scores are only ever written by the server, from the server’s own state.
- Keep rules and solutions in ServerScriptService. Level layouts can be shared with clients; solutions cannot.

### Filter all player text

- Roblox filters its own chat, but we are responsible for any other text players type that others can see, such as team names. Stored text must be filtered again when it is shown ([Roblox: Text filtering](https://create.roblox.com/docs/building-and-visuals/ui/text-filtering)).
- Use `TextService:FilterStringAsync(text, authorUserId)`, then the broadcast variant for text everyone sees, or the per-user variant for one viewer.
- Filtering also blocks personal information such as phone numbers. If Roblox finds a game showing unfiltered text, it removes the game until filtering is added ([Roblox: Text filtering](https://create.roblox.com/docs/ui/text-filtering)).
- Limit editable text to one submission per player per minute, so it cannot work as a side channel for chat.

### Data stores in production

- Respect request limits: data stores are throttled per game, so batch saves instead of saving on every move.
- Make purchases idempotent: store each receipt’s purchase ID with the player’s data, so a retried receipt never grants twice.
- Set up processing of “right to be forgotten” requests, which Roblox forwards when a player asks for their data to be deleted ([Roblox: Data store best practices](https://create.roblox.com/docs/nl-nl/cloud-services/data-stores/best-practices)).
- Version the save schema so old saves can be migrated.

### Moderation tools

The Safety section of the Creator Dashboard gives an overview of reports, and the Ban API removes disruptive players with a stated reason ([Roblox: Safety](https://create.roblox.com/docs/safety)).

## Devices and performance

Our Electron game was designed for a PC screen with a mouse. On Roblox, most sessions are played on phones ([Roblox: Mobile input](https://create.roblox.com/docs/input/mobile)), and the same player may continue later on a PC or console ([Roblox: Cross-platform development](https://create.roblox.com/docs/projects/cross-platform)). Design touch-first, then make sure mouse and controller work equally well.

### Input

- Every action must work with touch, mouse and keyboard, and a controller. Roblox’s Input Action System lets us define an action once, such as “select tile”, and bind it to all three ([Roblox: Cross-platform development](https://create.roblox.com/docs/projects/cross-platform)).
- Tiles and buttons must be big enough for thumbs; drag gestures need a tap alternative.
- On consoles, show the right button icons for each controller.

### Layout

- Size UI by percentage of the screen, but adapt layouts for small, medium and large screens; a size that works on a phone becomes huge on a 4K TV.
- Keep important UI out of the bottom corners on phones, where Roblox’s default controls sit ([Roblox: Position and size UI objects](https://create.roblox.com/docs/ui/cross-platform-design)).
- Respect players’ text-size and UI-scale settings ([Roblox: Adaptive design](https://create.roblox.com/docs/production/publishing/adaptive-design)).

### Performance

- Test on an old, low-memory phone early. Keep textures small, reuse UI elements instead of creating new ones each move, and avoid work every frame when nothing changes.
- Short load times matter more than on PC: load the hub first and stream level sets as they are needed.

### Testing tools

Studio’s Device Emulator and Controller Emulator simulate phones, tablets and controllers ([Roblox: Cross-platform development](https://create.roblox.com/docs/projects/cross-platform)). Still test on real phones and at least one console before launch.

### Consoles

Roblox runs on PlayStation and Xbox. On PlayStation, child accounts can only buy content with suitable age ratings and within spending limits set by a parent ([Roblox: PlayStation FAQ](https://en.help.roblox.com/hc/ar/articles/19816103303572-PlayStation-FAQ)), so a clean, low content rating helps there too.

## Discovery and launch

Most players find games on Roblox’s Home page, and its recommendations rank games by how well they keep the players who arrive there. Launch is therefore a sequence, not a day: test privately, open to 16+, earn access to younger players, then keep updating.

*Diagram: Younger players only see the game after it proves itself with 16+ players (Roblox launch phases and gates)*

The evaluation for Kids and Select runs while the game is public for 16+; the numbers come from Roblox’s Kids and Select page.

### How recommendations work

- **Home is the main door.** Roblox says Home is where the vast majority of players find games, and that strong Day 1 retention makes a game more likely to be recommended ([Roblox: Acquisition](https://create.roblox.com/docs/production/analytics/acquisition)).
- **Two stages.** The Recommended for You sort first retrieves candidate games, then ranks them. Ads, search, charts, friends and sharing can speed up a game’s consideration, but how much it is shown afterwards depends on the engagement and retention of players who came from Recommended for You ([Roblox: Discovery](https://create.roblox.com/docs/discovery)).
- **Paid traffic does not count.** Engagement, retention and spending of players first acquired through ads are excluded from the ranking signals ([Roblox: Discovery FAQ](https://create.roblox.com/docs/discovery-faq)). Ads can start the flywheel; they cannot replace a game people return to.
- **Small games are not penalized.** Ranking looks at engagement per player, not total engagement ([Roblox: Discovery](https://create.roblox.com/docs/production/promotion/discovery)).
- **Long-term retention weighs more** after Roblox’s 2026 changes to the algorithm ([Roblox newsroom](https://about.roblox.com/newsroom/2026/06/optimizing-discovery-great-games-reach-millions-players-roblox)).
- **Watch it in Creator Analytics,** under Acquisition, Home Recommendations.

### Before going public

- [ ] Rating questionnaire completed accurately
- [ ] Custom icon and thumbnails; one creator guide reports a custom 16:9 thumbnail has been required for Home recommendations since October 2026 ([Earnaldo](https://earnaldo.com/blog/how-roblox-recommends-games))
- [ ] All player-visible text filtered on the server
- [ ] Saving and loading tested with simulated data store failures and two servers at once
- [ ] Every pass and product tested, including a retried receipt
- [ ] Analytics events for the first minutes of play, to see where new players leave
- [ ] Tested on a low-end phone, a tablet, a PC and a console
- [ ] Translations imported
- [ ] Ban and report handling ready
- [ ] First month of updates planned

## Who does what

The product owner decides audience, business model and the go/no-go; the developer owns the rebuild, the server rules and everything that touches player data or money.

| Area | Product owner | Developer |
| --- | --- | --- |
| Go/no-go | Decides after the vertical slice, on Day 1 retention and session data | Builds the slice and its analytics events |
| Accounts and ownership | Creates the company’s Roblox Community; picks who is ID-verified and who cashes out | Turns on two-step verification and age checks; sets up Team Create and source control |
| Content rating | Answers the questionnaire accurately | Lists every feature that affects the answers: purchases, text, private servers |
| Under-16 audience | Pays the fee or subscription; plans how to reach engaged 16+ players during evaluation | Tracks evaluation progress in the Creator Dashboard |
| Monetization | Chooses passes and prices; rules out paid random items | Implements purchases, receipts and ownership checks |
| Social layer | Decides hub, co-op and invite scope | Builds servers, invites and private servers |
| Safety | Owns policy compliance and responses to moderation | Text filtering, server validation, bans, data deletion requests |
| Store presence | Icon, thumbnails, description, translations | Imports translations, tests on all devices |
| Live updates | Content calendar and events | Update pipeline and data migrations |
| Analytics | Defines targets: Day 1 and Day 7 retention, session length, conversion | Sends events and builds dashboards |

## Common pitfalls

The costliest mistakes are treating the port as a re-skin, trusting the client, and planning a launch to children before the game has passed Roblox’s evaluation.

| Pitfall | What happens | Fix |
| --- | --- | --- |
| Planning to wrap the Electron app | Not possible on Roblox | Budget a rebuild; reuse design, data, art and pure logic |
| Game rules running on the client | Cheaters unlock every level and badge | Server decides; validate every remote event |
| Unfiltered player text | Game removed until filtering is added | Filter all player-visible text on the server |
| Questionnaire skipped or answered loosely | Game unplayable, or moderated | Complete it accurately; update it when features change |
| Launching to under-16s on day one | Not allowed before evaluation | Plan a 16+ phase with real, engaged players |
| Game owned by a personal account | Company loses access if the person leaves | Publish under the company’s Roblox Community |
| Saving on every move, no session lock | Throttling and lost progress | Save periodically; lock sessions; retry failures |
| Granting a purchase before saving it | Lost or duplicated purchases | Record the purchase ID, save, then confirm |
| PC-first UI | Unusable on phones, where most sessions happen | Design touch-first; test on a low-end phone |
| Paid random items | Odds disclosure rules, regional restrictions, regulator attention | Do not sell them |
| Buying ads to boost Home recommendations | Ad-acquired players do not count for ranking | Use ads to seed; fix retention first |
| Social media links in the game | Prohibited | Use Roblox’s own community features |
| All badges created on launch day | Only 5 free per day per game | Create them over the weeks before launch |
| Pushy offers aimed at children | Breaches Roblox rules and draws EU scrutiny | Honest prices and no false urgency |
| One person holds every verification | Publishing stops when they are away | At least two eligible, verified publishers |

## Sources

Roblox Creator Hub

- [Roblox Kids and Select](https://create.roblox.com/docs/production/publishing/kids-and-select) and [Content ratings](https://create.roblox.com/docs/production/promotion/content-maturity)
- [Monetization](https://create.roblox.com/docs/production/monetization), [Monetization overview](https://create.roblox.com/docs/get-started/monetization), [Monetize your games](https://create.roblox.com/docs/monetize-experiences) and [Earning on Roblox](https://create.roblox.com/docs/production/earning-on-roblox)
- [Developer Exchange](https://create.roblox.com/docs/en-us/production/monetization/developer-exchange.md) and [Paid random items](https://create.roblox.com/docs/production/monetization/paid-random-items)
- [Badges](https://create.roblox.com/docs/production/publishing/badges) and [Data store best practices](https://create.roblox.com/docs/cloud-services/data-stores/best-practices)
- [Security tactics](https://create.roblox.com/docs/scripting/security/security-tactics), [Text filtering](https://create.roblox.com/docs/ui/text-filtering), [Temporary text limits](https://create.roblox.com/docs/ja-jp/ui/temporary-limits) and [Safety](https://create.roblox.com/docs/safety)
- [Cross-platform development](https://create.roblox.com/docs/projects/cross-platform), [Mobile input](https://create.roblox.com/docs/input/mobile), [Position and size UI objects](https://create.roblox.com/docs/ui/cross-platform-design) and [Adaptive design](https://create.roblox.com/docs/production/publishing/adaptive-design)
- [Discovery](https://create.roblox.com/docs/discovery), [Discovery FAQ](https://create.roblox.com/docs/discovery-faq) and [Acquisition analytics](https://create.roblox.com/docs/production/analytics/acquisition)

Roblox announcements

- [New requirements to publish and update public experiences](https://devforum.roblox.com/t/new-requirements-to-publish-and-update-public-experiences/4143953)
- [Kids and Select global launch](https://devforum.roblox.com/t/roblox-kids-and-select-global-launch-upcoming-updates-to-eligibility-ads-manager-and-expedited-review/4685717) and [A simpler path to publish](https://devforum.roblox.com/t/a-simpler-path-to-publish-plus-invite-early-testers/4930524)
- [Age checks for chat, Team Create and links](https://devforum.roblox.com/t/age-checks-to-access-chat-studio-team-create-and-links-on-roblox/4079702) and [age checks and social media links](https://corp.roblox.com/newsroom/2025/11/roblox-requires-age-checks-limits-minor-and-adult-chat)
- [Creator Rewards](https://devforum.roblox.com/t/introducing-creator-rewards-earn-more-by-growing-the-community/3777628), [Roblox Plus](https://devforum.roblox.com/t/introducing-roblox-plus/4567894) and [Rewarded video eligibility](https://devforum.roblox.com/t/rewarded-video-ads-are-now-available-to-all-ads-eligible-creators/4063278)
- [New advertising policies](https://devforum.roblox.com/t/new-advertising-policies-standards/4527365) and [Discovery and long-term retention](https://about.roblox.com/newsroom/2026/06/optimizing-discovery-great-games-reach-millions-players-roblox)
- [PlayStation FAQ](https://en.help.roblox.com/hc/ar/articles/19816103303572-PlayStation-FAQ)

Community and tools

- [roblox-ts](https://roblox-ts.com/), [roblox-ts overview](https://www.sourceforge.net/projects/roblox-ts.mirror) and [package activity](https://socket.dev/npm/package/roblox-ts)
- [How Roblox recommends games (Earnaldo)](https://earnaldo.com/blog/how-roblox-recommends-games)
