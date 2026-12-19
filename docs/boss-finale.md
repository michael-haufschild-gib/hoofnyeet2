# The last kick

A good win leaves three things clear even on a muted phone. I saw the bastard coming. I did something clever. I broke it.

## What players should see

The arena can be absolutely filthy for the whole fight. Save one sight for the instant the **last** boss loses. Buttercup kicks a hole in the world. The feed breaks into a screaming two-colour comic print, the boss buckles against it and a winged golden horseshoe punches through. A mouth with two enormous horse teeth starts laughing. It gets more divine and more wrong as the tour continues.

No ordinary kill, rampage, helper, nuke, last heart, death or first victim of a duet gets that treatment. If a nuke kills both bosses, they share one miracle. If a cake wins, follow that exact cake from the shoe into the Jawbreaker's mouth. The hero of that shot is the cake.

## Why this sequence

- **Show whose fault it was.** A [preregistered experiment with 1,699 players](https://hcirxiv.org/2024.chi.757/) found that tying feedback to performance helped motivation. Turning up the amount of feedback hurt it in that experiment. A block, return and fatal return should read differently even from the back row.
- **Build anticipation in play.** In [Music Matters](https://ieee-cog.org/2019/papers/paper_106.pdf), changing music in a rising-tension game shifted the tension people reported. Keep the recorded boss groove. Each windup, counter and cracked plate should have a distinct sound. The winning input interrupts the groove and starts the strain immediately.
- **Let the heel bite.** [An analysis of impact in action games](https://arxiv.org/abs/2208.06155) calls out the contributions of sound, hit stop and camera handling. [An experiment on a 3D launch](https://ken.ieice.org/ken/paper/20230315OCSt/eng/) suggests testing contact on the scale of a tenth of a second. That scene is different from Fury. Keep the shoe and victim together briefly while the mane, soundtrack, scenery and input continue.
- **Keep the promise, vary the punchline.** [Research on surprise in music](https://pubmed.ncbi.nlm.nih.gov/31708393/) found that the effect of a surprising chord depends on what a listener could predict. This suggests a design to try. Keep the downbeat and shape of the payoff familiar, change the joke inside it. Let the Combine cough up its victims. Let the Pianomancer eat his own tomato.
- **Measure satisfaction directly.** [Music listeners who experienced chills](https://pubmed.ncbi.nlm.nih.gov/21217764/) showed different patterns during anticipation and peak pleasure. [Berridge and Kringelbach](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/) distinguish wanting, liking and learning. We can't infer chemical release from a button press or a playtest. Ask whether the ending felt earned and whether the player can tell what they did.

## Music

The fighting track fades on the winning input. One recorded fanfare starts as the sky tears open fully. A player should recognize the win after hearing the first half second with the screen covered.

[Square Enix describes how a familiar fanfare marks a hard-won victory](https://www.square-enix-games.com/en_AU/news/satisfying-moments). The [Eon Altar audio team describes changing the music when battle ends and using a short cue on defeat](https://www.gamedeveloper.com/audio/video-game-audio-under-the-hood-eon-altar-music-system-). Fury uses its own recordings for both jobs. The title and combat loops play from the decoded bank. The win plays once at its recorded pitch, on the music channel. The hit, squeal, bell, coins and judges use the effects channel. Turning either channel off leaves the other intact.

## Fight direction

| Beat | What Buttercup can do | What the game gives back |
| --- | --- | --- |
| Entrance | Take a breath or keep mashing | Clear the first line of attack. Put the name on the armour. Give the actor the stage to demonstrate its weapon on a victim. |
| First attack | Kick it back, miss or burn it with a special | Follow the actual prop to contact. A return goes into the shooter's face. An interception dies in front of the muzzle. A miss stays dangerous. |
| Exchange | Choose a side and time a hoof as the boss commits | Break a visible plate, kick the mechanism off its axis and hear the prop connect. The next attack remains readable. |
| Last plates | Choose between a precise return, a trick, a banked SPECIAL or a well-timed AUTO | Let the mechanism wobble and the lane stay clear. Make its urgent warning audible above the groove. A properly aimed nuclear double kill keeps the full payoff. |
| Duet | Finish one, then turn for the other | Local burst for the first, keep the groove and the other threat live. Reserve the full finish for the last one. |

## Winning shot

Times are design targets from the decisive input at 120 Hz. They are tuning choices. The sim owns the outcome on the first tick. No input, damage or prize waits for presentation.

| Time | Picture | Sound |
| --- | --- | --- |
| 0 | Smash in toward the real contact. The backdrop rips open on the struck side. | Cut off the outgoing combat effects. Hit with a hoof or weapon and start the squeal on the same tick. |
| 0–100 ms | Compress the heel and victim together, keep the pony alive. | The recorded squeal climbs under the impact. |
| 100–500 ms | A perfect return travels to a moving joint. Crumple the boss, then stretch it past breaking. | Hit the receiver at contact. Wind the spring tight, with no silent edit. |
| 500 ms | Break the body on a single downbeat. The gold shoe spreads its wings through the hole. | The slam, pop and win recording hit together. |
| 625–900 ms | Parts rain down, winnings spill out of the wreck. The audience reacts to the mess. | Bell, coin, crowd. Each gets an attack of its own. |
| 1.25–1.65 s | Judges barge in. Buttercup takes the floor. | The stamp lands over the fanfare. |
| 1.65–3.45 s | Show one total, explain the grade's share and let any new hat have a readable beat. | Let the judges answer. Only sound a hat that was earned. |
| 3.45 s | Open the perk choices. Again still means the same level after a loss. | Leave space for the next choice. |

## Escalation

Start with a recognizable gold shoe and a pair of snapping wings. Add the blood-red crown, staring eye and horse grin in stages. By level 20 give the thing a second set of wings and its own orbit of teeth. The last stretch can get biblical. Increase the size of the joke and the complexity of its motion within one silhouette. Leave the sky bright. No screen-wide strobe, bobbing HUD, permanent vignette or replay button.

## Playtest

1. Compare the same seeds, loadouts and winning inputs before and after. Include a direct kick, a shot return, an intercept, a solar finale, a single survivor of a duet, a double kill, a slow phone, muted music, muted effects and a pause mid-flight.
2. Look at 320px portrait and 568px landscape first. A viewer should be able to follow the prop to its owner and pick out the decisive hit with the soundtrack muted. With the picture hidden they should hear one build and one release.
3. Check decoded buffers, actual device source starts and output energy around the winning frame. A network wait, a missed draw, a stolen sound, a silent edit and a deliberately stretched contact require different fixes.
4. For human sessions, counterbalance the old and new order. Ask without hinting what hit the boss, which input mattered, when the win became certain, what felt slow, and how satisfying and earned the win felt on separate seven-point scales. Repeat after several fights. A bot can check fairness, action windows and payouts. Only players can judge the punchline.
