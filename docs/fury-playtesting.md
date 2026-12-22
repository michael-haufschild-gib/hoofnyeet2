# Can you ride the wave?

**Keep the crowd impossible to count. Give the player one thing to control.** A couple of kicks turn a sheep into a missile. A practiced phrase buys a few seconds to breathe. You can miss, recover the rhythm and bring down the next roof without finding a particular enemy.

The [mobile career runner](../games/fury/scripts/players/README.md) sends finger presses through the game's chord mapper and the 120 Hz simulation. No agent picks a hit grade, forces a card into the shop or awards itself a win. These are simulated visits. They can expose an impossible reach, a cheap strategy or a dead spot. Only people can say whether a joke landed or they felt in control.

## Four different reasons to play

These are **test settings**. The tap ranges describe the middle 80% of modeled bursts across both thumbs. Real sustained rates fall as hands get tired, change pads, wait for a pair or take a break. A player can have fast hands and still want to mash.

| Style | What a good run gives them | Burst taps/s | Familiar POWER moves | Slip per phrase | Notice interval · response |
| --- | --- | ---: | --- | ---: | ---: |
| Supercasual | Unwind, make a mess and find the next ridiculous death | 4–6.5 | None | 24% if taught | 1.10 s · 360 ms |
| Regular | See the next world and pull off a favorite joke again | 5–7.5 | First two earned | 18% | 0.83 s · 310 ms |
| Enthusiast | Steer the fight, try new attacks and spare their thumbs | 6–8.5 | First 55–85% earned, rounded up | 11% | 0.62 s · 270 ms |
| Speedrunner | String together a route, save a bad split and beat a personal best | 7–10 | All earned after rehearsal | 5% | 0.43 s · 230 ms |

A phrase slip changes a kick or delays the finish. Five percent slips **doesn't guarantee 95% successful moves**. A late thumb can break an otherwise correct pair. A correct move can hit nothing. A lucky PERFECT during rampage tells us little about aim.

### What the player sees

- **Feel** is the default. Both hands follow habits and learned groups. No enemy identity, target selection, future chart, arrival ring or exact cooldown. The model knows the phase and when the big show is on. It estimates recovery from its previous shows, remembers a SWITCH warning and can lose its place. Immediate notice of large state changes favors a rehearsed player.
- A glance at SPECIAL can fail 15% of the time. No glances mid-phrase. After noticing, the model pays a variable reaction delay and 60 ms of combined display and touch latency. The demolition target can change sides before an answer lands. A learned sequence runs from memory between decisions.
- **Ideal** reads READY and the resting list accurately. **Rings** also sees precisely when the next visible marker arrives. These controls tell us what perfect feedback might buy. Exclude both when deciding how hard to make a level.
- Presses cost at least 166 ms to repeat a pad with one thumb and 240 ms to relocate it. Each finger must lift. Travel and timing vary with the chosen phone frame. A pair costs two downs. Each thumb accumulates effort per press, more when moving. Ten idle seconds shed about 63% of residual load. Compare with zero fatigue and longer reaches.

## What informed these settings

There is no measured tap-rate distribution for Fury. Treat each number above as a hypothesis. These experiments give useful bounds and failure modes.

| Evidence | Use in Fury |
| --- | --- |
| Thirty participants typing with both thumbs averaged 178 ms for a repeated letter, 289 ms for the same thumb and 243 ms alternating. [Jiang et al.](https://userinterfaces.aalto.fi/how-we-type-mobile/resources/how_we_type_mobile.pdf#page=6) A different maximum-effort phone task averaged 249 taps in 30 seconds with the index and middle fingers of one hand. [Barrios et al.](https://vs.inf.ethz.ch/publ/papers/lilianab-CHI202020-MotorFatigability.pdf#page=6) | Model travel, repetition and alternation separately. These games use four familiar pads, little search and two hands. Sweep 4–10/s and report achieved downs/s. |
| In a 30-second maximal tapping task, the fastest and slowest five-second windows differed by about 17%. [Heimhofer et al.](https://www.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2024.1427336/full) Different finger experiments found less slowing at lower effort and recovery with longer breaks. [Bächinger et al.](https://www.research-collection.ethz.ch/server/api/core/bitstreams/de29688e-55b3-486a-922c-185faab9e528/content#page=4) | Vary full-load slowing from 16–20%. Carry effort between waves and retries. Compare taps before and after a show, a verdict and a break. |
| On a handheld simple detection task, 13 people's median times averaged 212 ms after latency correction. [Touchscreen vigilance](https://journals.sagepub.com/doi/pdf/10.1177/0018720816688394#page=3) A different iPad task reported 287 ms simple and 408 ms choice. [Burke et al.](https://pubmed.ncbi.nlm.nih.gov/26933140/) Display and touch contributed 35–140 ms across 26 devices. [Phone timing measurements](https://pmc.ncbi.nlm.nih.gov/articles/PMC9918597/) | Delay reactions to new cues. Apply device delay once. Do not charge a full choice reaction to each stroke of a familiar rhythm. |
| One month of phone practice on **two** six-action sequences took success from 46% to 75%. That study used four fingers on one hand. [Mobile motor habits](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2019.02850/full) Practiced cued sequences can stay fast even after uncued recall deteriorates. [Ariani and Diedrichsen](https://diedrichsenlab.org/pubs/Ariani_JNeuroPhys_2019.pdf) | The full book represents a highly rehearsed ceiling. Compare first attempt, assisted replay and next-day recall. Never count an unlock as proof someone learned the move. |
| Players describe both playful repetition and accomplishment as reasons to relax. [Mella et al.](https://eprints.whiterose.ac.uk/id/eprint/198161/1/Gaming_for_Post_Work_Recovery_Mella_et_al_2023_accepted.pdf) In a 1,699-player study, feedback tied to success increased perceived impact and curiosity. More variety didn't extend voluntary playtime. [Kao et al.](https://people.csail.mit.edu/dkao/pdf/3613904.3642656.pdf) | Ask players what **they caused**. A satisfied exit after one perfect splat counts separately from a frustrated exit after six deaths. |
| In a 93-player runner experiment, intense arcs with pauses improved reported flow over steady adaptive demand. Enjoyment and flow had different patterns. [Baumann et al.](https://www.uni-trier.de/fileadmin/fb1/prof/PSY/PGA/unterlagen/BaumannL%C3%BCrigEngeser_Flow_MOEM_2016.pdf) | Compare player-chosen breathers with forced downtime. Measure control, absorption, enjoyment and fatigue separately. Completion time cannot measure flow. |

## When does a move pay off? · rules 108

**Learned moves give the thumbs a break.** In simulated level 40 wins, a player alternating at a target of ten presses per second used 263 physical presses on average. A player with up to six moves used 146. Across the first three attempts, time in gaps of at least one second with both thumbs up grew from 3.35% to 19.08%. The players averaged 8.10 and 4.23 presses per combat second respectively, including their rests. A chord counts as two presses.

### Hitting the wall

The table compares a player aiming for 7.25 alternating presses per second with one who knew up to six commands. We also ran slow and fast alternation at targets of five and ten presses per second. Players tried SPECIAL on noticing gold. We varied reaction time around 270 ms, added 60 ms of feedback delay and gave players a 15% chance of missing a glance. They could accidentally repeat a side. None planned from enemy positions. Each comparison starts at the same checkpoint with earned equipment.

| Level | Starts | First wins, alternating | First wins, learned | Wave one · s | Wave two · s | Boss · s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 8 | 8 | — | 9.6 | 12.0 | 7.8 |
| 10 | 8 | 8 | — | 12.6 | 12.8 | 7.7 |
| 20 | 11 | 11 | 11 | 13.3 | 13.2 | 6.8 |
| 25 | 14 | 14 | 14 | 12.8 | 13.6 | 8.5 |
| 30 | 14 | 10 | 13 | 14.8 | 16.6 | 6.9 |
| 35 | 13 | 6 | 12 | 15.6 | 15.2 | 8.0 |
| 40 | 22 | 5 | 13 | 12.6 | 12.4 | 8.1 |
| 48 | 9 | 1 | 8 | 12.5 | 12.5 | 11.9 |
| 56 | 9 | 1 | 7 | 12.3 | 11.8 | 9.6 |

Wave and boss times average the winning attempts at the 7.25 target. Level 4 brought the first enemy into reach after 1.80 seconds, down from 3.80 on level 3. Through three attempts, all 145,427 charted entrants crossed their edge within one step of schedule. Attacks killed 254 on that same step. That check alone cannot tell us how much players saw. Level 24 ran longer than its neighbors. The two waves took 26.74 seconds, then the bosses added 18.32.

The four playing styles supplied 681 matched starts across 17 levels. Some early routes had identical conditions before the first perk choice, leaving 657 distinct combinations of style and starting state. First wins rose from 480 under rules 102 to 491 under 108. Both reached 660 by attempt three. The 7.25 player cleared every listed start within four attempts. One slow player on level 56, seed 37442017, needed twelve tries with first-card perks. Switching to the 7.25 player at the ninth entry gave a win in 199 presses with the same gear.

### Four fresh tours at two sampling rates

We held back four seed and participant pairs for these tours. Each player ran each course at 30 and 60 Hz with the same approach to picking perks, a limit of eight attempts per level and no mid-run coaching. The effort figures include unsuccessful attempts. These controlled runs cannot estimate how often real players will finish.

| Player | Last level cleared across eight runs | Presses per combat second | Combat time in long rests |
| --- | ---: | ---: | ---: |
| Supercasual | 36–47 | 4.07 | 4.0% |
| Regular | 43–84 | 4.90 | 18.6% |
| Enthusiast | 104–140 | 3.27 | 48.7% |
| Speedrunner | 200 in all eight | 3.55 | 47.9% |

Repeat the first course with the [career runner](../games/fury/scripts/players/README.md). The other seed, participant and perk combinations are `2122091083 39493 shell`, `3654026037 46989 crew` and `3540455607 11725 rage`.

```sh
node --import tsx games/fury/scripts/players/run.mjs \
  --cohort=all --seeds=3307769793 --participant=25111 --pick-style=first \
  --levels=200 --tries=8 --hz=30,60 --sight=feel --from-memory --pinch --paced --stamped
```

### The third kick

A helmet marked ×3 takes two clangs and a kick. In a level 40 match against Tennis Doc, shifting one return 33 ms earlier used to cost the player a heart and the fight. Replaying those exact taps after the crowded-turn fix left the winner with two hearts either way. A clean single stayed PERFECT. A miss or a second enemy entering reach can still make the timing decisive.

From level 49, stay on the cracked helmet and Buttercup has up to 25 ticks (208 ms) to finish. Turning or missing with the other leg can shorten the reply. At a 166 ms minimum repeat, the old 17 ticks (142 ms) ruled out every same-thumb finish we tested on the opening riders in levels 98 and 200. Now 308 of 364 schedules work at 98 and 152 of 297 at 200. Most of the others run into another attacker.

We checked seed 11 on levels 98, 129 and 200 in six layouts with 20 ticks between clangs and 25 before the last press. The hoof, contact marker and enemy met on all 54 strikes. Waiting one more tick cost two hearts. Another enemy can still hit after a successful kick.

### A crowded screen at 129 and 200

In Free Play we compared 17 input profiles on the same 48 seeds at 30 and 60 Hz on both levels. The new helmet rule added one first win across those 3,264 matched starts. Neither mash pattern won a first attempt. The faster one still got six of the 96 level 200 starts through by the eighth try.

| Hand | Level 129 first wins | Level 200 first wins | Level 200 within eight attempts |
| --- | ---: | ---: | ---: |
| Enthusiast with six paced moves | 38 | 23 | 58 |
| Enthusiast with twelve | 79 | 42 | 83 |
| Speedrunner with twelve | 87 | 73 | 96 |
| Speedrunner with the book | 95 | 93 | 96 |
| Same book with 20% phrase slips and 2% wrong keys | 75 | 69 | 95 |

Each row has 96 starts per level. The twelve-move enthusiast’s median first win on 200 took 50.32 seconds of combat, including 25.67 against the bosses. Those wins took a median 126 physical presses and ten chords. A simulation shows which inputs can win. Learning the book and repeating those inputs under pressure still need human playtests.

### What the longer route rewards

The next wave arrives sooner when the player clears space. On two other routes, we compared all 322 entrances from levels 40 through 200 using the same controls with spawn acceleration on and off. With twelve practiced moves and clean inputs, 312 pairs reached the boss on both first attempts. The player got there **3.59 seconds sooner** on average. Thirty-eight saved at least five seconds. Across the 320 pairs won within three attempts, the saving including retries averaged 3.45 seconds. Aiming for five seconds on every level would cut into approach warnings and the gaps players use to rest.

From level 101, boss fights give a quarter of the usual bonus protection for varying moves. The move still protects through its last strike plus a full second. Standard SPECIAL and wave protection stay intact. Across four matched tours with the full move book, Buttercup finished 309 of 400 late boss encounters without taking a hit, down from 386 in the earlier test build. The players averaged 3.37 presses per combat second in those late fights on each build. All four tours with 5% phrase slips and no separate key errors also finished. Limiting the same practiced players to twelve moves produced finishes at 139, 200, 180 and 200 with 231 late deaths between them. The larger repertoire made a long run more reliable. The game never checks how many moves a player has learned.

## Run a fair comparison

1. Hold the course seed, person, orientation, input rate and buying style fixed. Change one setting. Start at level 1 and earn every pick. Use a saved door for a controlled comparison of one encounter.
2. Inspect first tries and retries separately by level. Report how many entrants reached each band. Hitting a trial limit means we stopped observing. It tells us nothing about whether someone would have quit.
3. Split waves and bosses. Count physical presses, intervals of at least one second with both hands up, switches, interrupted attempts, recognised phrases, paid attacks, first damage and where deaths happen. For SPECIAL show time between paid activations in eligible combat, including losing attempts. Report the share below ten seconds alongside the mean. Long late gaps can hide constant early launches.
4. Compare zero, two, eight and all earned moves on the **same hands**. Check what happens if the player ignores the Pause suggestion, misses cues, takes longer to switch pads or buys a different perk. A good route should buy relief even when it saves little time.
5. Keep whole player IDs and seeds aside before tuning. Replaying 120 frames from the same attempt adds no independent participants. Inspect a failing tape before changing difficulty.

The following three studies used earlier versions of the pilot. Current timing comes from the modeled player. The old `--tempo` options are report labels only. Music never decides whether a command succeeds.

### First comparison · rules 83

Portrait at 30 and 60 Hz, seeds 1019 and 71389, simulated people 5–7 per style. Twelve careers per row, up to ten attempts per stop, target level 45. All used the rehearsed 160 BPM spacing. Speedrunners used the prepared pair technique. Other players used their default habits.

| Style | First wins / levels entered | Losses | Cleared 45 | Combat downs/s | Mean SPECIAL gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Supercasual | 189/448 | 795 | 5/12 | 4.39 | 16.1 s |
| Regular | 346/523 | 414 | 9/12 | 4.78 | 16.4 s |
| Enthusiast | 454/521 | 198 | 9/12 | 4.09 | 14.7 s |
| Speedrunner | 530/540 | 16 | 12/12 | 5.11 | 11.9 s |

One supercasual stalled after level 13. The rehearsed players got repeated short SPECIAL gaps, 982 of 1,555 below ten eligible seconds. Check both ends of the curve. A complete route can look healthy while its opening punishes beginners or floods experts with gold.

```sh
node --import tsx games/fury/scripts/players/run.mjs \
  --cohort=all --participant=5 --participants=3 --seeds=1019,71389 \
  --hz=30,60 --levels=45 --tries=10 --tempo=title --pinch \
  --orientation=portrait --out=/tmp/fury-careers.json
```

### First-tour recovery · rules 84

With the same hands and courses, early recovery from kicking and double damage against a repeating boss on levels 4–12 got all twelve supercasual pilots through level 30. On the first three levels the boss plays as before. Watch for **KICKS ×2** over the boss after its whole routine repeats.

| Style | First wins / levels entered | Losses | Cleared 45 |
| --- | ---: | ---: | ---: |
| Supercasual | 289/467 | 511 | 2/12 |
| Regular | 362/538 | 399 | 10/12 |
| Enthusiast | 457/528 | 194 | 8/12 |
| Speedrunner | 530/540 | 15 | 12/12 |

Getting further before the first wall changes the equipment and physical fatigue brought into later encounters. The opener improved. The drop from five supercasual finishers to two needs a larger trial around levels 30–45. The simulation cannot tell us who would have enjoyed retrying.

### Count by feel · rules 85

Leave the music on or off. The first button starts the phrase anywhere. A switch to the boss recording cannot move the finish. At more than 172 BPM, three equally spaced boxes across two beats allow more time for a thumb to travel between pads. At 208.8 BPM each box grows from 144 to 192 ms. That still takes practice.

**Matched runs.** Three modeled speedrunners, two phone cadences, two course seeds. Same finger travel, route, 5% phrase slip setting, missed glances and fatigue in each comparison. No reaction to individual attackers. Every pilot cleared levels 41–120 under each condition. Each row below covers those same 960 clears, charging failed attempts to the level that caused them.

| Count | Downs per clear | Combat seconds per clear | Recognised phrases | Deaths | Combat time in hand rests ≥1 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Two boxes per song beat | 136.4 | 35.76 | 9,064/12,856 | 135 | 34.7% |
| Three per two beats above 172 BPM | 110.3 | 33.01 | 9,112/9,669 | 8 | 36.6% |
| Fixed title rhythm at 160 BPM | 112.8 | 33.08 | 9,309/9,842 | 12 | 37.1% |

Across all twelve pairs the slower count on fast music cost fewer presses than following every half beat. The average saving was about 26 downs per level, or 19%. The two steadier approaches finished within 0.1 seconds of each other on average. The result suggested giving players room to keep their own pace, even on mute.

Across the full tour, 12/12 runners reached and beat level 200 on either steadier count. They died 70 times with the adaptive count and 58 with the title rhythm. Two runners got through on strict half beats. The other ten hit the trial limit between levels 123 and 170. **Nobody cleared 200 without dying.** The same three hands appear in every row, so these are controlled comparisons of execution and recovery. Real completion rates remain unknown.

```sh
for tempo in live ride title
do
  node --import tsx games/fury/scripts/players/run.mjs \
    --cohort=speedrunner --participant=6 --participants=3 \
    --seeds=9973,27521 --hz=30,60 --levels=200 --tries=10 \
    --tempo="$tempo" --pinch --orientation=portrait --from-memory \
    --out="/tmp/hoof-music-$tempo.json"
done
```

The music clock uses the track’s stored original tempo, entry point and current speed. An offline check compared the onset patterns in five frequency bands of all ten tracks to that grid. Estimated tempos agreed within 0.1 BPM. Some of the strongest accents fall between beats. The game follows the shared grid, so a loud cymbal or a quiet section cannot change the count. No microphone or audio analysis runs on the phone.

### Blind play at levels 129 and 200 · rules 100

Can a player survive without spotting a single opponent? We recorded each input sequence before loading a fight. Each row pairs the same 16 hands with the same 24 Free Play seeds on both rule sets. Reproduce the [blind test](../games/fury/scripts/players/README.md#play-without-reading-the-fight) with `--people=16 --courses=24 --attempts=3 --sample=nightwatch`.

| Level | Hands and learned moves | First try, rules 99 | First try, rules 100 | Within three tries, rules 100 |
| ----: | --- | ---: | ---: | ---: |
| 129 | Frantic alternation | 0 | 1 | 1 |
| 129 | Two thumbs, 2 moves | 73 | 84 | 168 |
| 129 | Two thumbs, 8 moves, tired | 17 | 215 | 335 |
| 129 | Two thumbs, 8 moves, strict travel | 28 | 284 | 371 |
| 200 | Frantic alternation | 1 | 1 | 4 |
| 200 | Two thumbs, 8 moves, strict travel | 1 | 63 | 210 |
| 200 | Fast keyboard, 8 moves | 292 | 87 | 196 |
| 200 | Fast keyboard, 20 moves | 267 | 309 | 382 |

Each cell counts clears out of 384. The strict two-thumb hands needed at least 240 ms to change pads on the same thumb. They averaged 5.97 presses per second at level 129 under rules 100. Each new input now has 350 ms, with a 33 ms limit inside a pair. Beyond level 20 the increase in enemy speed is 10% smaller. Past level 100 repeated deaths no longer strip the final guard. Late in the tour a used move takes longer to recover. These results measure all those changes together.

A recording can stick to an eight-move rotation without getting lost. Test that part with people. In particular, check whether a player who has drilled the first few pages can recover from a missed chord and find their next opening without looking down.

### Can I start another move straight away? · rules 102

Yes. The next sequence can start on the first simulation step after a launch. Its final input counts while the first attack is still playing. A second command can face the other way, and the first move keeps its own contacts. Each move has its own cooldown.

We paired every legal thumb order with every other one in a controlled level 197 fight. Each trial started with a full SPECIAL. The second sequence began one step after the first launched. The two fingers of a chord landed four simulation ticks apart. This tests recognition under overlap. It does not estimate how quickly people can play.

| Gap between steps | Different moves launched | Launched before the first show ended | Same move refused on cooldown | Accidental SPECIAL spends |
| --- | ---: | ---: | ---: | ---: |
| 100 ms | 85,436 | 85,436 | 3,368 | 0 |
| 167 ms | 85,436 | 84,668 | 3,368 | 0 |

At the slower pace, 768 second sequences finished after the first show had ended. All fired on their scheduled confirmation step. The [chain test](../games/fury/tests/chains/chain.test.ts) checks all 2,450 distinct ordered pairs at 100 ms and all 298 finger orders following a starter at 167 ms.

### Chaining moves · rules 101

We replayed the same blind inputs with the earlier move still fighting when a second move starts. The second move can protect Buttercup and land its own hits. The longer protection wins. Repeating a move on cooldown still fails.

| Level | Hands and learned moves | First try, rules 100 | First try, rules 101 | Within three tries, rules 101 |
| ----: | --- | ---: | ---: | ---: |
| 129 | Frantic alternation | 1 | 1 | 1 |
| 129 | Two thumbs, 2 moves | 84 | 84 | 168 |
| 129 | Two thumbs, 8 moves, tired | 215 | 215 | 335 |
| 129 | Two thumbs, 8 moves, strict travel | 284 | 286 | 371 |
| 200 | Frantic alternation | 1 | 1 | 4 |
| 200 | Two thumbs, 8 moves, strict travel | 63 | 64 | 210 |
| 200 | Fast keyboard, 8 moves | 87 | 86 | 193 |
| 200 | Fast keyboard, 20 moves | 309 | 357 | 384 |

At level 200 the 20-move recordings gained 48 first tries out of 384 while the eight-move recordings lost one. The larger repertoire averaged 8.70 presses per second. Its winning attempts used ten different moves on average. Those recordings can remember twenty moves under pressure. Check with experienced players how many they can actually carry into a fight.

### Pace and recovery over a whole tour · rules 101

A trained runner can trade rest for speed. Across **60 paired tours**, chaining finished combat faster in every pair. Letting each move finish won without a death 53 times, against 33 for chaining. Both approaches cleared level 200 every time with retries. These simulated runners had rehearsed every earned move.

The main comparison used seed 41887, participants 72–89, portrait, 30 and 60 Hz. Each row follows the same 18 pairs of thumbs twice. Presses and fight time include failed attempts. Rest means both thumbs were up for at least one continuous second during combat. Recognition measures correct launches among completed attempts, including strikes that missed.

| Runner strategy | Cleared 200 | Deaths | Presses per clear | Combat seconds per clear | Rest | Recognition |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Wait for the show | 36/36 | 3 | 170.6 | 49.19 | 48.3% | 95.6% |
| Chain once when rested | 36/36 | 27 | 196.3 | 44.76 | 29.8% | 95.0% |

On two other courses, 71933 and 163819, participants 72–77 tried both rates again. Runners incurred 4 deaths waiting and 21 chaining across the 24 additional pairs. **Enthusiasts** with partial repertoires finished 0/24 waiting and 11/24 chaining. The eleven finishers knew 31–41 moves and died 66–134 times. Twelve losses on any one level ended the trial. Only people can tell us whether they’d keep trying that long.

At 30 Hz, one frame lasts longer than the 33 ms allowed inside a pair. Using individual timestamps instead of rounding to a frame took runner recognition with constant chaining from 86.1% and 93.9% at 30 and 60 Hz to 94.7% and 94.6%. In 36 enthusiast trials to level 46, 12 finished with frame rounding, 22 with individual timestamps and 35 after waiting for both thumbs and switching moves after repeated misses. These corrections affect the **test player**. The game uses the same 350 ms rolling window and 33 ms pair limit at every refresh rate.

[Repeat the comparison](../games/fury/scripts/players/README.md#space-the-moves-or-chain-them). For human testing, try resting after each launch and then chaining once per opening. Ask which felt better before showing the clock.

### Where the first wall sits · rules 101

**Level 37 stopped half the remaining casual runs.** In the same 34 supercasual tours, eight beat level 36 on their first visit. Nobody did that at 37. Seventeen ran out of attempts there. Median grunt speed held at 693 world units per second in the replay sample. Overtime took away a heart and several routes to recover. The first wave could send two armored attackers together. Five supercasual pilots took damage in the opening 2.5 seconds of level 36, against 22 on level 37.

Each row follows six modeled hands on three routes, at 30 and 60 Hz. Each row has 36 tours. The same hands play each course twice. The experiment stops after twelve losses on one level. The game still allows another try. The last two columns cover levels 40–45 and include failed attempts. One simultaneous pair counts as two presses. Rest counts hands-off stretches of at least one second.

| Approach | Beat 29 | Beat 36 | Beat 40 | Beat 45 | Deaths in observed play | Presses per win | Combat at rest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Supercasual | 36 | 34 | 7 | 6 | 1,909 | 576 | 3% |
| Regular | 36 | 36 | 31 | 20 | 1,017 | 431 | 19% |
| Enthusiast | 34 | 30 | 13 | 12 | 1,419 | 130 | 50% |
| Speedrunner | 36 | 21 | 11 | 11 | 1,013 | 259 | 24% |
| Enthusiast with rehearsed pairs | 36 | 36 | 36 | 36 | 78 | 120 | 55% |
| Speedrunner with rehearsed pairs | 36 | 36 | 36 | 36 | 3 | 120 | 53% |

**Timing the first pair changed the result.** The basic speedrunner kept trying #03. One thumb started POWER before the other could travel from YEET to SPECIAL. In 18 of 25 failed tours every plan on the final level was the same move. Even at 60 Hz, 10,598 of 11,355 pairs landed more than 33 ms apart. A faster player who repeats the same mistake can lose earlier than a player who sticks with two simple moves.

The rehearsed pilot waits for both thumbs, schedules the two presses between glances and switches after two unsuccessful attempts. The runner also learns which thumb starts a pair and keeps an order of moves in memory. Those changes work together. With a 5% chance of a phrase slip, 10,190 of 11,053 completed phrases launched the intended attack and 9,990 earned contact or a save. These numbers describe simulated execution. Learning and recall still need human tests.

**Gold gets scarcer.** The supercasual pilot averaged 8, 13, 17, 28 and 39 eligible combat seconds between payments across levels 1–9, 10–19, 20–29, 30–39 and 40–45. Count time when a target is alive or due, including retries. Only count pairs of payments in the same tour and level band. Only ten of the original 36 supercasual tours entered level 40.

To repeat from the repository root, run the first command for all four styles. Run the second for the same advanced hands with rehearsed pairs.

```sh
node --import tsx games/fury/scripts/players/run.mjs --cohort=all --participant=72 --participants=6 --seeds=41887,71933,163819 --hz=30,60 --orientation=portrait --levels=45 --tries=12 --sight=feel --from-memory
node --import tsx games/fury/scripts/players/run.mjs --cohort=enthusiast,speedrunner --participant=72 --participants=6 --seeds=41887,71933,163819 --hz=30,60 --orientation=portrait --levels=45 --tries=12 --sight=feel --from-memory --paced --pinch
```

### What a bigger move book buys · rules 101

Twelve matched simulated careers per row used the same shopping and retry rules. Each started on the farm with an empty book. The limit was the first 8, 20 or 32 moves as they became available, or everything earned. The player could lose up to twelve times at one level. A clean finish means beating level 200 without any deaths.

| Learned moves | Follow-up | Finished | Clean finishes | Deaths | Presses per win | Combat seconds per win |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 8 | Wait | 0/12 | 0 | 918 | 194.8 | 61.37 |
| 8 | Chain | 0/12 | 0 | 632 | 214.8 | 52.73 |
| 20 | Wait | 7/12 | 0 | 454 | 178.7 | 54.42 |
| 20 | Chain | 12/12 | 0 | 229 | 197.4 | 47.49 |
| 32 | Wait | 12/12 | 1 | 36 | 168.6 | 49.40 |
| 32 | Chain | 12/12 | 2 | 24 | 192.3 | 44.68 |
| Everything earned | Wait | 12/12 | 10 | 2 | 169.0 | 48.92 |
| Everything earned | Chain | 12/12 | 8 | 9 | 194.1 | 44.68 |

The fastest two rows tied on time. Learning the remaining pages still gave the player more chances to finish on one life. With the whole book, chaining saved 11.85 to 15.74 minutes of fighting in each matched tour and cost between 4,470 and 5,642 extra presses. Players who let a move finish had both thumbs up for 47.9% of combat time. Chaining reduced that to 29.7%.

Each rate includes failed attempts. Compare time and effort across rows that finished the same stretch. The eight-move player never cleared level 174. A different set of six pairings even finished with twelve moves and chains, losing 36 to 62 lives each. No minimum book size follows from this exercise. A real player also has to remember the moves.

To repeat, use the [paced comparison](../games/fury/scripts/players/README.md#space-the-moves-or-chain-them) with `--participants=3`, first `--participant=72 --seeds=71933`, then `--participant=75 --seeds=163819`. Set `--knows` to 8, 20, 32 or 1 (all earned). Each case runs at 30 and 60 Hz. Compare the same hands with and without `--chain`. The two courses award move 50 at levels 184 and 201 respectively.

### Can a runner leave out the hard pages?

Six matched hands tried six different selections. Four repeated an earlier full-book run and two tried a new course. All six runners could finish without a death using the first 45 moves. Leaving out all six moves with at least four pairs still gave four clean tours. Leaving out twelve difficult moves cost 14 deaths between levels 160 and 200 and two earlier deaths. Between levels 160 and 200 the full book earned the Fresh bonus on 93% of paid moves. The twelve omissions brought that down to 6.5%.

| Pages used as earned | First wins at levels 160–200 | Deaths there | Presses per win | Combat seconds per win |
| --- | ---: | ---: | ---: | ---: |
| First 38 | 243/246 | 3 | 181.84 | 55.50 |
| First 44 | 245/246 | 1 | 185.09 | 55.71 |
| First 45 | 246/246 | 0 | 186.41 | 55.94 |
| All | 246/246 | 0 | 185.64 | 55.74 |
| Omit six | 244/246 | 2 | 185.15 | 56.64 |
| Omit twelve | 233/246 | 14 | 187.17 | 57.79 |

The hands were 72 and 73 on seed 71933, 75 and 76 on 163819, 74 and 77 on 834743. The first of each pair ran at 30 Hz and the second at 60 Hz. Follow the paced comparison without chaining. For the omissions, exclude pages 28, 35, 40, 43, 45 and 50 from the pilot's choices. For twelve, also exclude 29, 30, 33, 34, 38 and 49. Keep the game's earned roster intact.

### A second chance at level 37 · rules 102

At level 37, Buttercup gives up healing, her defibrillator and one heart. On a full tour, losing four times at the same stop from 37 through 39 unlocks a second step of retry help. The fifth attempt gives one more heart, another three quarters of a beat of protection after damage and a lift in AUTO charge from 1.15× to 1.30× on qualifying kicks below a five-hit combo. The first four attempts, shorter circuits and levels 40 onward keep their previous rules.

Forty simulated players tried six unseen courses from the farm. Each had twelve attempts per level. One of the 24 supercasual players stalled at level 31 in both runs. All four players who rehearsed pairs won every fight from 37 through 41 on the first try.

| Players and rules | Cleared 36 | 37 | 38 | 39 | 40 | 41 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Supercasual · 101 | 23 | 15 | 9 | 9 | 9 | 8 |
| Supercasual · 102 | 23 | 20 | 15 | 13 | 11 | 10 |
| Regular · 101 | 12 | 12 | 11 | 11 | 11 | 11 |
| Regular · 102 | 12 | 12 | 12 | 11 | 11 | 11 |

**The first attempt was still brutal.** Only one supercasual player won immediately at level 37. Six who had stalled managed to continue. One who had made it through before now stalled. A longer fight changes the next attack, the player's fatigue and the gear they take into the next level. At level 40, only one of thirteen supercasual entrants won on their first try. These paired samples show how individual runs diverge. They are too small for population estimates.

To reproduce this panel, use the [play-by-feel commands](#where-the-first-wall-sits--rules-101) with `--levels=41 --participant=201 --participants=1 --seeds=24317 --hz=30`. Set index `i` to the participant number minus 201. Alternate 30 Hz for even indices and 60 Hz for odd ones. Use course index `(i + floor(i / 6)) % 6` from `[24317, 61561, 89431, 137323, 207563, 266359]`. Run supercasual indices 0–23, regular 0–11, enthusiast 0 and 3, and speedrunner 7 and 10. Only the last two styles use `--paced --pinch`.

### Can I buy my way through a long run? · rules 102

**Defensive perks saved retries.** Both returning-player simulations still got ten levels further by taking the first offer. The four practiced runs all cleared level 100. Even the best of those died along the way.

The test ran **twenty simulated careers** with an independent input policy on the unchanged game. Each row tries two courses from level one, with the same hand and course playing both shopping rules. The run ends after winning level 100 or losing ten times on one level. The two numbers in each shop column are the highest levels cleared on each course. First wins count all first attempts, including levels where the player eventually stopped. A rest means both thumbs were up for at least a second during a fight.

| Hands | First offer | Defense | First wins, both shops | Combat taps/s | Rest, first / defense |
| --- | --- | --- | ---: | ---: | ---: |
| Comfortable alternation | 42, 48 | 48, 50 | 123/192 | 4.25 | 0% / 0% |
| Frantic alternation | 75, 60 | 81, 75 | 146/295 | 7.74 | 0% / 0% |
| Random sides | 36, 39 | 36, 39 | 104/154 | 5.57 | 0% / 0% |
| Returning, first six moves | 72, 88 | 62, 78 | 200/304 | 4.45 | 17.0% / 15.9% |
| Practiced, all earned moves | 100, 100 | 100, 100 | 354/400 | 4.86 | 22.8% / 22.3% |

Take the shorter run in each pair and compare only the levels both cleared. This gives **640 matched clears per shop**, with all retries on those levels included. Defense cut deaths in nine pairs out of ten. Fewer deaths can also mean arriving at the next fight with different hand fatigue and a different kit.

| Same stretch | First offer | Defense |
| --- | ---: | ---: |
| First wins | 445 | 472 |
| Deaths | 419 | 329 |
| Combat presses | 183,896 | 174,196 |
| Hits taken | 2,563 | 2,320 |
| Timed protection | 55.0% | 54.7% |
| Wave / boss seconds | 24,966 / 9,038 | 23,066 / 8,931 |
| Seconds without a live enemy | 1,730 | 1,558 |

**The worst reversal came at level 79 on the second course.** Both returning runs arrived with three hearts, opened with move six and hit the same first ten pads. The run taking the first offer cleared in 145 presses with two hits. The defensive run lost ten times, eight before the boss, spending 729 presses and taking 30 hits. The shrimp struck 129 ticks into the wave on seven retries. The shops had diverged at level 19. The two hands also arrived with different loads and their seventh presses landed two ticks apart. You can’t blame this on one card.

Across **2,357 attempts**, 12 of the 20 careers cleared level 56 and six did it on their first try. Of 1,028 deaths, 715 came during waves and 313 during bosses. There were 1,012 retries. Across 54,351 wave seconds and 19,036 boss seconds the field was empty 5.22% of the time, though just 0.08% had neither a live enemy nor another due. Timed protection includes active moves, their guard and recovery after damage. It excludes single-use protection.

**How the comparison worked**

- Pair seed 37442017 with hand 7441 at 30 Hz and seed 37442083 with hand 7442 at 60 Hz. Keep offers, progress, demolition and retries in the real campaign. The second shop prefers `defib`, `helmet`, `lifering`, `ghostly`, `honk`, `udder`, `flush`, then `tailwind`. Fall back to slot one. This changed 65 of its 503 picks.
- The first three patterns try SPECIAL every 16 kicks. The other two rotate earned moves and glance for gold and big effects between attempts. Nobody reads individual enemies. Each thumb waits at least 166 ms to repeat and 240 ms to change pads. Of 5,342 intended pairs, 248 missed the 33 ms window. Tap rates count both fingers and include rest.
- Modeled effort carries through the whole session and eases during menus. A pick averaged 2.28 seconds and Again took 2.71 seconds before the countdown. These 43–119 minute simulations measure the policy. Have people try the returning route to find out whether they can recover their hands and change a losing opener.

### Do the same moves work on a controller? · rules 102

**A controller can report both kicks yet miss a two-button move.** At level 41, a simulated player pressed HOOF and YEET 25.77 ms apart. The controller reported the second press and first release together. Their shared timestamp made the gap look like 36.58 ms, outside the 33 ms limit. The next two presses were POWER and SPECIAL. Assquake fired with the original timing and with a 32 ms pair on the same delayed simulation tick. With the controller's timestamp it missed that launch.

We replayed the twenty careers through the game's input handlers with simulated devices. Touch, keyboard and mouse with either scroll direction each reproduced all 407,275 presses in order on their original ticks. We then sampled the same inputs as a standard controller would and counted how often a recognized pair split into two presses. We excluded pairs whose final report fell beyond the end of the fight.

| Time available to the game | Pairs lost at 30 Hz | Pairs lost at 60 Hz |
| --- | ---: | ---: |
| Last change reported by the controller | 29 / 5,068 | 8 / 5,072 |
| Only the time of the frame | 1,899 / 5,068 | 476 / 5,072 |

At 30 Hz, two consecutive frames are 33.33 ms apart. With no device timestamp, even a very tight pair can straddle that boundary. Test real controllers at both rates and check whether the browser reports timestamps before attributing misses to the player's hands. We stopped the level 41 comparison at the launch, with the same health and score in all three cases.

### Does controller timing change a whole run? · rules 102

**Finishes alone hid the cost of retries.** We ran each of the 20 cases three more times. With individual touch timestamps or the controller’s latest button timestamp, 12 of 20 cleared level 56 and four cleared 100. With only frame time, 11 cleared 56 and three cleared 100. One practiced run stopped after ten losses on level 94.

Each simulated player reacted to the last frame they saw and bought from their own offers. Effort built up with taps and eased during breaks. We compared levels from 20 through the last one all three runs cleared in each case, up to 56. A move counts once when it hits or saves a heart. Plans include interrupted attempts.

| On those same levels | Touch | Controller timestamp | Frame time only |
| --- | ---: | ---: | ---: |
| Returning, scoring moves per 100 plans | 43.9 | 43.1 | 38.8 |
| Returning, deaths | 93 | 88 | 102 |
| Practiced, scoring moves per 100 plans | 43.6 | 43.3 | 42.0 |
| Practiced, deaths | 42 | 35 | 61 |

Across these two play styles, losing the controller timestamp raised deaths from 62 to 111 on the 30 Hz course and lowered them from 61 to 52 on the 60 Hz course. Each course had a different hand model. Try both rates with the same people, controllers and course before drawing a conclusion about refresh rate.

## Ask people after the fight

Start uncoached. Let people stop when they want. Ask what they came for before introducing a strategy. A short, satisfied visit is a valid outcome. Keep attempts with breaks, failures and abandoned routes in the notes.

- **First visit.** Let them play on their own phone. Which hit did they mean to land? What made them laugh? Why did they stop? Did they notice gold in time to spend it?
- **First move.** Show one short phrase. Give a second try without the card and a later return from memory. Ask which input they thought went wrong. Check whether the hands actually overlap on pairs. Record the time spent looking up a move.
- **Long run.** Counterbalance two similar earned stretches with sound on and muted. Swap the order for the next person. Include a boss track change and a recovery from a missed phrase. Compare where players rested, how they found their place and whether they needed to read individual enemies.
- **Personal best.** Compare a no-reset run and a fast split against the same person's previous attempts. Ask separately how automatic play felt, how absorbed they were, how much say they had in the outcome and whether their thumbs wanted a break. Stop at discomfort.

Use volunteered sessions and local input traces only. Record phone model, orientation, frame rate, speaker or headphone path and prior practice. No automatic collection ships with the game.
