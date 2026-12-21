# Playing a mobile career

See the [playtest guide](../../../../docs/fury-playtesting.md) for research, cohort settings, comparisons and interpretation. Run a practiced two-thumb route from the repository root. Include the trace to reconstruct every input.

```sh
node --import tsx games/fury/scripts/players/run.mjs \
  --cohort=speedrunner --participant=2 --seeds=11 --hz=60 \
  --levels=200 --tries=30 --same-ms=166 --move-ms=200 \
  --setlist --guide --out=/tmp/tour.json --trace=/tmp/tour.jsonl
```

The default thumb takes 240 ms to change pads. The example tests a faster 200 ms reach. Both can finish a HOOF to POWER switch within the 350 ms allowance. Fatigue, a hesitant press or a split pair can still break the move. With `--adapt`, two complete misses send the pilot to a different learned move or back to ordinary kicks.

The **setlist** is an optional speedrunner strategy. Other cohorts keep their usual habits. To compare it with the same hands holding each pair together and changing after two misses, replace `--setlist` with `--adapt --together`.

- Know the printed moves in order. With `--guide`, check Pause → Moves at each door. Try the selected page once if you know it and it is ready. Resume counting from the page you tried. Stay on the next page when you travel. On Again, start from the page you brought into that level.
- Without a usable suggestion, from level 41 reserve **Bench Press** (#02) for your first POWER attempt. Tap **YEET · YEET · POWER · SPECIAL**. Skip it when unearned, unpracticed or still resting. Resume the numbered rotation, skipping resting moves and #02 for the rest of that level.
- After a complete attempt that misses, move ahead one page. This takes precedence over `--adapt`. Regular gold still takes priority whenever available.
- Bring both thumbs to each printed pair and lift before the next box. Consecutive boxes have no required rests. Start the next box within 350 ms of the last down.
- The pilot plans each gap from burst rate, current effort and placement noise, then rounds to a phone frame. A late thumb shifts the next planned press. Real fingers must lift and meet their repeat and travel limits. Extra delays can break the move. A slip can hit the opposite leg or add another reaction before SPECIAL.

### Start the next move early

Add `--chain` to try a speedrunner who starts the next learned move while the previous POWER is still on stage. Without it, the runner waits for the show to end. The runner reacts to the launch, lifts both thumbs and follows the same reach, fatigue and mistake settings. A noticed gold SPECIAL still takes priority between phrases. An ordinary SPECIAL holds off new plans until it finishes.

The `chained` count measures plans started during POWER. A slow, interrupted or missed phrase can start there without launching a second show in time. The trace marks these plans individually.

### Space the moves or chain them

Run the same level 1–200 tour with and without `--chain`. This keeps perception tied to the screen refresh rate and gives learned presses individual timestamps.

```sh
node --import tsx games/fury/scripts/players/run.mjs \
  --cohort=speedrunner --participant=72 --participants=18 --seeds=41887 \
  --hz=30,60 --levels=200 --tries=12 --sight=feel --pinch --from-memory --paced
```

- **`--stamped`** sends remembered taps between screen updates. A slow reach delays the remaining taps. Compare with neither flag to see the influence of screen rounding.
- **`--paced`** includes those timestamps. Enthusiasts and speedrunners wait for both thumbs before trying a pair. Two completed attempts without a response sideline that move until the next level, even across Again. The player tries a familiar short move or goes back to kicking. Use feel without `--adapt`.
- **`--paced --chain`** allows one follow-up while a POWER move is visible if the model’s hand load is below 80% at launch. The player rests through the second show. That threshold represents a play style we want to test.

For the other two courses, use `--seeds=71933,163819 --participants=6 --cohort=enthusiast,speedrunner`. For the shorter enthusiast comparison, keep the original course and participants, set `--cohort=enthusiast --levels=46`, and compare no timing flag, `--stamped`, and `--paced`.

### Play by feel

`--sight=feel` is the default. The player sees the big shows, estimates recoveries and checks for gold occasionally between phrases. No arrival rings. Try `--delay-ms=110` or `--miss-cue=0.3` to model delayed reactions and missed glances. Music can help a human find a rhythm. The game checks only the ordered presses and their rolling deadlines. Existing commands can still pass `--tempo=live`, `--tempo=ride` or `--tempo=title`. These labels remain in reports and have no effect on planned inputs.

For controls, `--sight=ideal` gives exact READY and move rests. `--sight=rings` also targets visible arrivals. Speedrunners in those two controls default to consulting Pause. Use `--from-memory` to remove the suggestion or `--guide` to include it in feel trials. A lookup counts two taps for Pause and Resume. Explicit `--guide` with `--setlist` or `--pinch` counts four taps for Pause, Moves, Back and Resume. Each lookup assumes 1.4–3.7 seconds of reading. Compare both conditions to separate that rest from time spent playing.

### Close the pair

Use `--pinch` for a rehearsed setlist. On a pair, let the left thumb lead YEET and SPECIAL lead POWER. The model aims to keep the first pad down for roughly 80 ms. A quick lift is also legal. Both downs must be within 33 ms. With legacy frame rounding at 30 Hz, a modeled pair must land in the same frame because samples are 33⅓ ms apart. Use `--stamped` or `--paced` for events between draws.

The live input tracker handles the pilot's downs and lifts. Once POWER unlocks, a solo SPECIAL waits four simulation ticks for a possible pair even if the finger has lifted. A gap over 350 ms records a cancellation before the new press. The gap after a pair starts at its second down.

Pairing stays off on the three-button layout and during demolition. The player waits for visible GO and stops striking when the result appears. In feel mode, spotting the opening panel and switching sides both take time. Thumb fatigue carries across the bonus and recovers during breaks. The estimated wait to reuse a POWER move advances only during waves and boss fights. A saved bonus comes before the first Moves lookup.

## Reading the results

Try `--hz=30,60`, `--knows=8`, `--knows=0` or `--press-error=0.005` one at a time on the same seeds. `--knows=1` means the whole earned book. Larger whole numbers cap practice at that many entries. New moves always have to unlock.

Compare first deaths, first wins, total retries, paid moves and actual presses. At the default 5% slip setting, a free timing decision can miss and a planned sequence can contain an error. Recognition also depends on physical execution. A valid performance may still miss every enemy. The PERFECT count measures the game's kick grades. None of these numbers prescribes a win chance. The attempt limit ends a trial when reached.

The trace records each down and up, logged action, planned figure and earned checkpoint. Choose `--orientation portrait` (390 × 844, default) or `--orientation landscape` (844 × 390) independently of the frame rate. Tap coordinates come from the three controls before level 20, the four controls from then on, and the two demolition pedals on bonus rounds. Both views use the same thumb timings. Vary movement delay separately to test longer reaches. Use the action's simulation step for replay, since the career tick also counts menu time.

## Play without reading the fight

Use the blind test when enemies, cues and even the meter become impossible to follow. Each recording contains two minutes of physical downs and lifts. It is finished before it sees a course. The same recording runs against each seed. Only the choice to try again depends on the outcome.

```sh
node --import tsx games/fury/scripts/players/blind-report.mjs \
  --levels=129 --profiles=mash,frantic,two,thumbs,tired,strict,quick,keys,sprint \
  --people=12 --courses=20 --attempts=3 --sample=turnpike

node --import tsx games/fury/scripts/players/blind-report.mjs \
  --levels=200 --profiles=frantic,thumbs,keys,sprint,touring,touringKeys,touringFast,expert,pro,peak50 \
  --people=12 --courses=20 --attempts=3 --sample=turnpike
```

- `mash` and `frantic` alternate sides, occasionally double up and try SPECIAL every 16 kicks. The other profiles try a fixed rotation from memory with kicks between phrases. Use `--moves=2,6,12,17,5,19,8,11` to choose the numbered pages yourself. A locked page on any seed invalidates that comparison.
- `thumbs` and `keys` use the same eight pages and nominal pace. One thumb covers HOOF and POWER, the other covers YEET and SPECIAL. The keyboard has one finger per key. `strict` requires 166 ms to repeat and at least 240 ms to switch pads on one thumb. `quick` aims for 180 ms switches. `tired` slows down and makes more mistakes. `two` knows only pages 02 and 19.
- The advanced groups use eight (`sprint`), eleven (`expert`), seventeen (`touring`, `touringKeys`, `touringFast`) or twenty (`pro`, `peak50`) pages. Distinct presses are at least 83 ms apart for standard play, 65 ms for bursts and 50 ms only for the fastest bursts. A two-button chord uses two fingers and two downs. The real input code decides whether they landed within 33 ms.
- Both the 350 ms gap and the 33 ms pair tolerance use continuous event timestamps. No input snaps to a beat, frame or legal window. Finger travel, lifting, slips, latency variation and accumulated effort can break a phrase. This test uses the simulation without rendering. A separate test runs the same stamped recording through the real Runner at 30, 60 and 120 Hz.

Each JSON line describes one group and level. The game supplies a legal Free Play kit for each seed. `first` counts first clears and `eventually` counts clears within the attempt limit, including first clears. A retry uses the game's checkpoint, countdown and penalties. `unfinished` counts attempts that reached the observation limit. Timing, press rate and move counts are medians across first attempts. Fields starting with `winning` include first-try winners only.

These are deliberately blind simulations. They test whether a fixed motor pattern can survive. They cannot tell you whether someone can learn it, keep it up across a tour or enjoy it. Change `--sample` to reserve new hands and courses for validation.
