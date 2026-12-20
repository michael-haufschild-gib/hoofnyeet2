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

- **Feel** is the default. Both hands follow habits and learned groups. No enemy identity, target selection, future chart, arrival ring or exact cooldown. The model knows the phase, current tempo and when the big show is on. It estimates recovery from its previous shows, remembers a SWITCH warning and can lose its place. It still gets the exact tempo value and immediate notice of large state changes. Those assumptions favor a rehearsed player.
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

## Run a fair comparison

1. Hold the course seed, person, orientation, input rate and buying style fixed. Change one setting. Start at level 1 and earn every pick. Use a saved door for a controlled comparison of one encounter.
2. Inspect first tries and retries separately by level. Report how many entrants reached each band. Hitting a trial limit means we stopped observing. It tells us nothing about whether someone would have quit.
3. Split waves and bosses. Count physical presses, intervals of at least one second with both hands up, switches, interrupted attempts, recognised phrases, paid attacks, first damage and where deaths happen. For SPECIAL show time between paid activations in eligible combat, including losing attempts. Report the share below ten seconds alongside the mean. Long late gaps can hide constant early launches.
4. Compare zero, two, eight and all earned moves on the **same hands**. Check what happens if the player ignores the Pause suggestion, misses cues, takes longer to switch pads or buys a different perk. A good route should buy relief even when it saves little time.
5. Keep whole player IDs and seeds aside before tuning. Replaying 120 frames from the same attempt adds no independent participants. Inspect a failing tape before changing difficulty.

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

Across all twelve pairs the slower count on fast music cost fewer presses than following every half beat. The average saving was about 26 downs per level, or 19%. The two steadier approaches finished within 0.1 seconds of each other on average. Keep the title count available to someone who plays muted or wants one rhythm the entire time.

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

## Ask people after the fight

Start uncoached. Let people stop when they want. Ask what they came for before introducing a strategy. A short, satisfied visit is a valid outcome. Keep attempts with breaks, failures and abandoned routes in the notes.

- **First visit.** Let them play on their own phone. Which hit did they mean to land? What made them laugh? Why did they stop? Did they notice gold in time to spend it?
- **First move.** Show one short phrase. Give a second try without the card and a later return from memory. Ask which input they thought went wrong. Check whether the hands actually overlap on pairs. Record the time spent looking up a move.
- **Long run.** Counterbalance two similar earned stretches with sound on and muted. Swap the order for the next person. Include a boss track change and a recovery from a missed phrase. Compare where players rested, how they found their place and whether they needed to read individual enemies.
- **Personal best.** Compare a no-reset run and a fast split against the same person's previous attempts. Ask separately how automatic play felt, how absorbed they were, how much say they had in the outcome and whether their thumbs wanted a break. Stop at discomfort.

Use volunteered sessions and local input traces only. Record phone model, orientation, frame rate, speaker or headphone path and prior practice. No automatic collection ships with the game.
