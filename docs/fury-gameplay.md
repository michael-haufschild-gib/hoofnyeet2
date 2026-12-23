# Hoof & Yeet · Three buttons, five hits, one hell of a mess

**HOOF kicks left. YEET kicks right. SPECIAL brings back everything you kicked.**

Kick a sheep into the fence. Kick a goose up its arse. By the fifth hit the whole front row is hanging onto the rail. Press SPECIAL and Assquake rips the fence out of the ground, passengers and all.

Keep the existing portrait, landscape and desktop controls, including simultaneous kicks, keyboard, mouse and touch. Same encounters, timing and damage everywhere. Keep two waves and a boss in roughly 30 seconds. Paths below start at `games/fury/src/`.

## 1. Put the five hits that charge SPECIAL on screen

- [ ] On each landed kick, lodge something from the victim in the fence behind that side. A dead grunt goes in arse-first. A surviving tank loses a hubcap. A deflected egg leaves a shell. A piñata sheds a coin. Let the victim finish its normal flight first.
- [ ] Kick that side again and bounce everything already wedged there one place along the fence. Whip heads backwards, buckle posts and fling hats into the next row. The old sheep gets kicked again while the hoof hits its new target.
- [ ] Use the existing five-hit charge. One connected swing adds one passenger or scrap, even if it kills a dozen. Two landed legs count twice. Whiffs never empty the fence. Keep PERFECT drives, trick finishers and AUTO working as they do now.
- [ ] At five, bow the rails towards Buttercup. Fans dig their heels in. The SPECIAL button bares five teeth. Keep the charge banked until the player uses it. Further hits shake the pile and throw spectators out of their seats.
- [ ] Keep the mess through the lull and into the boss fight. When a saved charge crosses a level boundary, let the next crowd carry the matching number of bundles in on stretchers. Wrap them in the local scenery.

**Code** · `sim/combat/kick.ts` → `connect` · `sim/combat/charge.ts` → `specialCharge` · `view/director.ts` → `dispatchBody` · `view/arena/crowd.ts` · `view/controls/special-pad.ts`. Use the existing charge as the count. Keep passenger identities visual.

## 2. Make the player decide when all hell breaks loose

- [ ] Press SPECIAL as soon as it lights to get out of trouble and start filling it again. Save it for a packed lane to throw the front victim through the rest. Show the incoming queue behind the first attacker so that choice is visible.
- [ ] The first ordinary grunt or runner killed by SPECIAL on each side becomes a line drive through up to two more enemies over 300 world units. Fold each fresh victim over the flying post. Use the existing drive rules for armour, bombs, bystanders and bosses. Only newly struck enemies take damage. The old passengers are along for the ride.
- [ ] Spend the five passengers once, on the same event that spends the charge. If the move catches nothing, let the fans drag the fence back down. If its trailing guard saves Buttercup, have the pile land on the attacker. Keep any new hits earned during the move for the next one.
- [ ] Give the opening three Specials different ways to dispose of the same pile.

| Move | What the player sets off |
| --- | --- |
| **Assquake** | Both rails tear out at once. Leave the fans sitting in midair. The first one looks down. The whole stand drops through the floor. |
| **Dung Fu** | The corn dragons inhale the passengers one by one. A returned shot comes out the other end wearing five increasingly horrified faces. If nothing gets returned, the dragons burst at the seams. |
| **Meat Copter** | Wind the bodies around the sausage blades. Each kick during the spin flings one loose in the kicked direction. Throw the rest off as it winds down. Leave one pair of legs pedalling on the belt. |

**Code** · `sim/combat/charge.ts` → `redeemSpecial` · `sim/combat/special.ts` → `clobber` · `sim/combat/strike.ts` → `launchDrive` · `sim/combat/missiles.ts` → `bowl` · `view/specials/`. Resolve drive hits in the sim. Keep every control responsive during the animation.

## 3. Make Borrowed Farm teach the whole game by exploding

Replace the first tutorial wave. Keep normal start and input handling. These times describe the pace of a run. The player's hits trigger each gag.

| From first kick | Fight | Payoff |
| --- | --- | --- |
| 0–3 s | Bring one sheep from each edge. Both wait at the hooves. Either kick works first. Allow both together. | Blow the first sheep's fleece onto the windmill. Four legs run in place. Its face looks down, then gets yanked into the fence by a strand of wool. The legs sprint away. |
| 3–8 s | Feed in three easy singles. Space them beyond the previous drive's reach. Keep ordinary kicks enough to fill SPECIAL. | Each impact turns the sail a quarter turn. Switching sides reverses it. The wool catches a post, a cow and a fan who refuses to let go of his sign. |
| 8–14 s | Show two files of grunts converging. Stagger the lead attackers by one beat. Leave both ordinary kicks and Assquake viable. | SPECIAL tears off the rotor and bowls it down the busier lane. Fighting through with kicks pulls it loose on the last kill. Roll it over the crowd. Slap the sheep into the ground on every revolution. |
| 14–21 s | Give the wreck one clear beat. Send a runner alone, then put a pair behind it. | A hen drops onto Buttercup. The next kick fires it backwards through the speed camera. The bare axle starts winding up the pelican's banner. |
| 21–30 s | Bring Commissioner Combine forward. Kick its egg away, then kick the grinder when it lunges. | Reverse the grinder on defeat. The two sheep it swallowed come out as one long sausage. The four runaway legs return, pick it up and gallop away. |

- [ ] If a chain clears a target before the fifth direct hit, let the next grunt fill the gap. Keep playing. Never wait for a particular button sequence.
- [ ] Tear off the rotor once. When Assquake does it, use the rotor as the skin of that lane's drive so the same impact cannot hit twice.

**Code** · `sim/chart/compose.ts` → `composeTutorial` · `sim/sim.ts` → `startWave`, `startBoss` · `rigs/barn/paddock.ts` · `view/scenery/windmill.ts` · `view/openers/grinder.ts` · `view/headliners/exit.ts` → `curtainCall`.

## 4. Make good mashing funny and great timing catastrophic

- [ ] **GOOD** folds the victim around the horseshoe. Keep the 50 ms contact pose. Let the face stay behind for a split second while the body takes off.
- [ ] **PERFECT** carries the victim through the queue. Give every collision its own flinch, higher bleat and spray of parts. The final body takes the sign, the post and whoever was holding it.
- [ ] **Both kicks land together.** Send the victims up opposite sides, collide them over Buttercup and put their heads back on the wrong bodies. Keep both kick results even if a finisher fires.
- [ ] **Three whiffs.** Dislocate the hind leg and crack it like a whip. The next hit snaps it home so hard a horseshoe shoots out of Buttercup's mouth. Keep normal reach and recovery.
- [ ] **Buttercup takes a hit.** Leave the egg, stamp or goose stuck to her face. Let her spit it onto the next victim. Keep the red vignette and multiple-hit survival.

### Frame the same disaster three ways

| Layout | Move the wreckage |
| --- | --- |
| Portrait | Stack passengers up the sides. Take the rotor into the sky and bring it down behind the fight. Keep the two kick pads and SPECIAL strip clear. |
| Landscape mobile | Stretch the fence along the stands. Carry the crash across the back row above the three pads. Keep the next incoming face visible above each thumb. |
| Desktop | Use the available width for longer ricochets through the crowd, radar and banner. Keep the last impact in view when the window narrows. Preserve keyboard, mouse and drawn button mappings. |

Keep the strike points fixed. Put teeth and blood on the outer glass. Show each incoming attack with a distinct pose and closing ground ring so the fight works muted. Keep the beat in enemy arrivals and follow-through. Respond immediately to every press. Keep brightness and character size steady on the beat.

**Code** · `view/director.ts` → `onHit`, `onWhiff`, `onHurt` · `view/pony/attacks.ts` · `view/players/impact.ts` · `view/stage.ts` → `fitLayout` · `view/pads.ts` → `Incoming` · `audio/cues.ts`. Use the existing layout bounds for flight paths. Leave `input.ts` and `controls.ts` alone.

## 5. Let the attacks wreck each other

| Trigger | Addition |
| --- | --- |
| Woodchipper + Rubber Bones | Bounce the bloody hay bales across Buttercup. Flatten one ordinary attacker per bale. Its occupant crawls out, sees the chipper and crawls back in. |
| Fridge + Plague of Frogs | Load the next frog drop into the fridge. Blow the door off on impact. Move those frog blasts to the opposite lane. Leave one frog in the egg tray. |
| Black Hole | Suck in evidence markers, teeth, hats and the pelican's banner. Spit the numbers back onto the bodies. Now the banner tows the pelican. |
| Crowd bomb | Let extra kicks punt the airborne survivor further up the mushroom cloud. His trousers keep falling. They land on Buttercup's head. |
| Rampage | Pull the hind legs off Buttercup's shadow. Each kick throws a giant matching kick through the back row. Roll defeated enemies into a ball behind the fight. Reverse it on side changes, flinging passengers through the scenery. |

Keep Rampage earned by yeets and lasting nine seconds before modifiers. On expiry, split the ball into two drives, one per populated half. Let the legs hit the ground running. Put the shadow's legs back on backwards.

**Code** · `sim/combat/supers.ts` · `sim/gear/gadgets.ts` · `sim/sim.ts` → `settleRampage` · `view/showrunner.ts` → `onRampage` · `view/specials/survivor.ts` · `view/supers/`.

## 6. Change what breaks in each world

After Farm, the first successful SPECIAL or first boss wound starts the wreck, whichever happens first. Keep it on screen. Feed later kicks into it.

| World | First impact | Keep kicking |
| --- | --- | --- |
| Candy Crematorium | Plug a doughnut with a body. Legs stick out both sides. | Roll up sweets until it wedges in Jawbreaker's mouth. His next bite sprays teeth into the stands. |
| Carnage Carnival | Punch a clown through the drum. Stretch his face across the skin. | Each kick beats the drum from inside. Fire him through the Pianomancer's lid on the killing blow. |
| Ministry of Horse Affairs | Trap a bare arse under the copier lid. | Print an arse per kick. Feed the paper into the Goose's swivel chair and spin him out of his wig. |
| Cheese Moon | Puncture a helmet. Rocket its occupant around on a jet of milk. | Reverse the jet on side changes. Drag an orbit of cheese, organs and mice into the saucer. |
| Afterlife Leisure Centre | Knock a skeleton out of its ghost. Both dive for the same swim ring. | Blow bones through the ring. Assemble them around a fan. Let the ghost climb in backwards. |
| Royal Flush Reef | Stick a plunger to the glass. Stretch the handle into the crowd. | Pump it with every hoof. Flush the stand through the plughole and erupt from Bidet's bowl. |
| Last Supper Club | Land a body under a cloche. Feet run away with the plate. | Stack casualties on top. Lift the lid after the fight. The Turkey is carving itself. |
| Jurassic Pork | Stuff a pig into a volcano. Leave its snout poking out. | Sneeze fossils skyward. Rain them down as one enormous skeleton with the pig's tiny head. |
| Mount Falsetto | Lodge a body in the bell as the clapper. | Swing it until the chandelier falls onto the diva. She finishes singing through the wreckage. |
| Lower Intestina | Catch a string of guts around the fence. | Tug either end to unzip the scenery. Have the friars frantically stuff it all back in. |
| Cuckoo Doomsday | Feed a body through the clock gears. | Run corpses backwards behind the fight. Dump them into the Sun's frying pan and flip breakfast into the supernova. |

- [ ] After Farm, offer Bowling Shoes, Rubber Bones and Plague of Frogs. Show the effect of each in motion. Open Candy with a pack the chosen perk can wreck. Let the first doughnut eat Farm's runaway sausage.
- [ ] Introduce Candy's tank alone, then put a grunt in front of it. Introduce Carnival's thrower alone, then put a pack in front of it. A deliberate drive can now hit the bastard at the back.
- [ ] Keep the killer in view on death. Make **Again** available after 350 ms while the gag continues. One fresh activation restarts the same level with score and perks intact. Let the full gag play if untouched.

**Code** · `view/arena/supporters.ts` → `TRACKSIDE` · `view/arena/props.ts` → `Props` · `sim/sim.ts` → `stepClear` · `ui/fury-perks.tsx` · `ui/fury-arena.tsx` → `useDeathHeld` · `ui/fury-results.tsx`.
