# Hoof & Yeet · Game design review

## December 21 · playing by feel

**A speedrunner should be able to ride the blur.** Learn a few phrases, learn how long each buys you, and choose when to kick through the fireworks or rest. A first-time masher should still get a spectacular result from ordinary kicks. Keep the mess. Give the player a clear start, contact and payoff for the thing they caused.

**Let the music carry the chaos.** Buttercup can nod along and incoming crowds can follow the track. Players enter a [POWER move](fury-moves.md) whenever they want. Each press gives up to **350 ms** for the next. Two presses within **33 ms** form a pair. Let Buttercup kick again the instant a move starts. The player can also take their thumbs off while the attack finishes.

**Give both thumbs a reason to learn.** In [216 simulated tours](fury-playtesting.md#where-the-first-wall-sits--rules-101), every supercasual player beat level 29 and six of 36 beat level 45. Level 37 was the pinch point. Rehearsed runners could keep both thumbs off the glass for 53% of combat at levels 40–45. The same hands chasing speed kept fumbling move #03. Have people try that move on their phones. Watch whether the second thumb is still travelling when the first starts the pair.

**The payoff has to survive a second attack.** Kick during the first gag, start the next move and look for three things on mute. Buttercup should turn immediately. The first prop should still hit the enemy it was aimed at. An automatic weapon should leave the player's punchline on screen. Check that on a narrow phone, after a rotation and with reduced motion.

**Keep the choice between speed and rest.** In [twelve matched runs](fury-playtesting.md#what-a-bigger-move-book-buys--rules-101), chaining with the full book saved roughly 12–16 minutes of fighting over 200 levels. It also cost several thousand more presses. Let the player decide whether a faster finish is worth the effort.

## Earlier review · December 19 · rules 55

The findings below describe that build. Its scores, button layout and recommendations are historical.

**The funniest thing in Fury is watching a sheep realise it has become ammunition. Let the player set up the joke.** I’d recommend this build for a dirty two-minute arcade break. I’d hold the paid release until the opening grade, the jump at level 25 and the purpose of overtime are fixed.

Review of the December 19 build, rules 55. I judged two visits. Someone sees a few seconds on a phone and plays uncoached, often muted. Someone else opens an old save after dinner and wants another twenty minutes. The three buttons, obscene jokes, ridiculous violence and frantic pace belong in both.

## What to protect

- **Buttercup turns her arse towards the victim.** Direction, personality and contact are one gesture. At 320 × 568 the fight keeps 70% of the height. Two giant kick targets sit above a full-width SPECIAL. Touching either side of the arena also works. Keep simultaneous kicks, quick reversal and the sound of a hit distinguishable from a miss.
- **Five kicks make a promise you can see.** On a fresh Farm, teeth fill the button, it turns gold, then Meat Copter minces a whole line of animals. That sequence explains the game in a few seconds. Keep the bank, miss refund, one second of protection afterwards and no Rage drain. Keep helpers as accomplices.
- **The best perks rewrite the next joke.** Bowling Shoes sends a body farther down a file. Rubber Bones makes it come back. Candy changes its opening formation to suit the pick. This is a stronger reason to take a card than another percentage bonus. [First offers and formations](../games/fury/src/sim/chart/opening.ts)
- **The boss has a punchline.** Combine makes sausage out of the supporting cast. The winged horseshoe and comic burst belong to the kill. Keep this visual exclusive. A returned egg, a bank caught midair and a final hoof on a boss all make the same buttons mean different things.
- **Again respects a short visit.** Level and build survive. A daily score and the Rap Sheet give an optional second goal. Keep an easy exit after each verdict and a clean return to the mischief.

## Priorities at rules 55

| Priority | Visible problem | Change I would prioritise | Acceptance check |
| --- | --- | --- | --- |
| 1 · First contact | Farm, seed 11. At eight alternating presses per second, 25 misses before the first hit at 4.33 s. A flawless rest of the round could earn at most 15 raw marks. B needs 38. | Get the first pair running during the intro. Aim for contact by 2 s after control. Let warm-up kicks animate without sentencing the player. Keep five separate connections, an unhurried approach and the desktop key hint. | Both portrait and keyboard can earn S after playing around before the first sheep. Zero duplicate arrivals. A blind mash through the whole round still loses style. |
| 2 · The missing middle | An exact eight-press pattern took **zero damage in 408 first attempts** through level 24. Only **2 of 51** first attempts on levels 25–27 went untouched. | Let an occasional existing tin hat shrug off one rushed hoof around level 17. It wobbles, the other side stays live, and the next clean kick sends it through the queue. Increase this lesson gradually. Keep a full fight’s worth of victims. | A first-time player can explain a clang and change one tap. Check that ordinary mashers still get the escalating slaughter and can recover. |
| 3 · The busy middle of the screen | On a small phone a full hat stack, flaming kit, a guest boss, a trick prompt and two text jokes compete with the approaching shot. The giant Sun covers the moving machinery at the Omelette Dome. | Give the incoming face and the back hoof first claim on the lane. Keep a prop attached from windup through release. Park scenery clear of its own gag. Let a lower-priority caption wait or expire. | Freeze at anticipation, contact and payoff on a 320 px phone. The player can point to the threat, which hoof to use and what flew where, muted. |
| 4 · The overtime boss | Across levels 37–72, rapid play lost 146 of 576 first attempts. The wave killed 89, escorts killed 54 and a boss or its shot killed **3**. | Give one opening shot a visible time clock. Let a clean return punch it through the boss, clock it out and pay a score bonus. Retain the ordinary kick and SPECIAL escapes. Reuse the lesson from level 17. | More losses attributable to a visible boss attack, skilled route still reliable, retries still easier. A good return ends the gag sooner. |
| 5 · The dead wallet | In all 24 long runs, the first empty perk deck arrived between levels 55 and 57. The game then goes straight to travel. Coins continue piling up after the only sink, rerolling, is gone. | Let the last perk close the shop theatrically. Turn future piggy-bank catches into score opportunities. Keep the fast trip. Make level 36 a satisfying story ending with a clear reason to continue. | A returning player knows what the next bank is worth and what personal feat to beat. No extra screen between fights. |

The grade calculation lives in [rank](../games/fury/src/sim/gear/rank.ts). Each miss costs three of at most 90 marks. With 18 misses a B is already impossible before perks. The problem is **when judgement starts**. Timing should still buy a better verdict.

## What to add

**First choice — let me cause the catastrophe.** Keep the gold button ready as soon as it fills. As several targets line up, let the pigs notice, look down the queue and try to climb off it. A player in danger can fire immediately. A player who waits a fraction longer can collapse the whole line, bounce a bank and take the boss’s teeth with it. Let the physical pile show the opportunity. No second meter.

There is already a reason to wait. I replayed 85 full overtime rounds from matched starts at the same eight taps per second on levels 37, 42, 48, 55 and 58. Withholding SPECIAL lost 39. Firing on gold lost 22. Waiting for two nearby bodies or one at close range lost 12. The last policy fired 681 times versus 791 on gold. This is a useful strategy to make visible. The simulation can read distance exactly. A person has to see the opportunity through the feathers.

**Early prototype result.** A scratch version of the overtime clock moved fatal boss blows from 3 to 56 of 576 rapid first attempts. Total losses rose from 146 to 192. Cue followers moved from 23 to 26 losses out of 288. All runs reached level 72. Promising, provided a person can see why that shot mattered. It remains outside this build.

**Next choice — make overtime a rematch worth remembering.** After Brenda’s verdict, a former victim returns to collect damages. Show a dented prop from its original demise, teach one new interaction, then combine it with a familiar partner. For example, the Postmaster stamps an airborne bank “RETURN TO SENDER”. HOOF returns it now for safety. Time the next YEET and the envelope hits the guest, rains coins and earns a bigger verdict. Letting it drop only loses the bonus. First try this with one bank, one boss and no second simultaneous demand.

**Later experiment — a short personal dare.** In the existing results line show what the player just did and one nearby record, such as “3 catches. That pig owes you 4.” Carry it onto Continue until beaten. A strong late visit becomes “I finally made Granny eat her own dentures twice.” Cut the dare if it needs a separate menu or starts steering everyone into one build.

## What I would cut or decline

- Keep all three buttons. Borrow hypercasual immediacy and clarity. Preserve the ability to turn, juggle, bank and counter with two thumbs. [Voodoo’s design perspective](https://www.gameanalytics.com/blog/voodoo-guide-mobile-game-design-keep-things-simple)
- Cut extra pre-play confirmations on a fresh game. Retain the desktop controls as a short pre-fight overlay the first real press can dismiss and play through. Protect an existing checkpoint when replacing it. [Apple’s onboarding guidance](https://developer.apple.com/app-store/onboarding-for-games/) and [Andersen et al.](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/) support teaching in context and varying instruction with complexity.
- Resist a fourth resource, shrinking windows, forced high tap rates, automatic slaughter, extra shake, sky darkening, fences, stands and a clip button. Keep wild effects tied to visible outcomes. A [CHI feedback experiment](https://people.csail.mit.edu/dkao/pdf/3613904.3642656.pdf) found that indiscriminate amplification could obscure competence. This is a reason to test cause and effect in Fury, never a guarantee of retention.
- Keep the skillful lower-rate route viable. [Xbox’s input guidance](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) explains the barriers of compulsory rapid presses. Treat an optional comfort input as a separate accessibility experiment.

## The twenty-minute test

| Simulated visit | What changes | What should pull me back |
| --- | --- | --- |
| First minute | Five hits, a spectacular move, a grinder and a perk | “What happens if I pick the ricochet?” |
| About 9 minutes | Level 13, a second circuit and bigger crowds | “Can I keep both banks up while that idiot throws eggs?” |
| About 14–15 minutes | Level 20, satellite booking | “Will it break the whole scene?” |
| About 20–24 minutes | Levels 27–30, helmets and paired bosses | “Can I let one hoof recover and kick the other bastard?” |
| About 30 minutes | Level 37, overtime and retired safety perks | “Can I clock the boss out with its own shot?” Proposed. |
| About 45–50 minutes | Most builds have exhausted the shop | “Can I beat the record with this ridiculous build?” Needs a visible answer. |

**Verdict on difficulty.** Keep the new level-30 pressure. In a wider 32-seed comparison, four rapid patterns lost 210 of 768 first attempts at levels 28–33 under rules 54 and 285 under rules 55. Two cue-following policies cleared 576 of 576 first attempts across levels 28–36 under rules 55. They also make different perk choices. The result supports a learnable route, without establishing a human win rate.

## Before asking people to pay

Give new players a phone with sound off. Watch the first minute without coaching. Ask which action filled SPECIAL and what cost them the grade. Ask returning players to point out the dangerous shot before it lands, then deliberately return it. After a break, open the same save and see if they can name a goal worth one more round. Test on actual older phones, including simultaneous presses, pause, audio recovery and heat. A high frame average on a loaded development Mac cannot answer these questions.

**Evidence.** Held browser runs at 320 × 568 and 1280 × 720. An additional 17-seed simulation compared eight alternating presses per second with a slower cue reader and replayed selected starts with different SPECIAL policies. The long-run sample used four seeds, six policies, 1,728 clears and 2,013 attempts through level 72. Visit times include scripted choices and failed play, exclude download and sitting on the death screen. These are deterministic playtests, with no human retention, purchase or virality data. The time clock is an isolated prototype. The returning debtor and record dare are design proposals.
