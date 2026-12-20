# Playing a mobile career

See the [playtest guide](../../../../docs/fury-playtesting.md) for research, cohort settings, comparisons and interpretation. Run a practiced two-thumb route from the repository root. Include the trace to reconstruct every input.

```sh
node --import tsx games/fury/scripts/players/run.mjs \
  --cohort=speedrunner --participant=2 --seeds=11 --hz=60 \
  --levels=200 --tries=30 --tempo=title --same-ms=166 --move-ms=240 \
  --setlist --guide --out=/tmp/tour.json --trace=/tmp/tour.jsonl
```

The **setlist** is an optional speedrunner strategy. Other cohorts keep their usual habits. To compare it with the same hands holding each pair together and changing after two misses, replace `--setlist` with `--adapt --together`.

- Know the printed moves in order. With `--guide`, check Pause → Moves at each door. Try the selected page once if you know it and it is ready. Resume counting from the page you tried. Stay on the next page when you travel. On Again, start from the page you brought into that level.
- Without a usable suggestion, from level 41 reserve **Bench Press** (#02) for your first POWER attempt. Tap **YEET · YEET · POWER · SPECIAL**. Skip it when unearned, unpracticed or still resting. Resume the numbered rotation, skipping resting moves and #02 for the rest of that level.
- After a complete attempt that misses, move ahead one page. This takes precedence over `--adapt`. Regular gold still takes priority whenever available.
- Bring both thumbs to a printed pair and release before the next box. A held POWER can turn a solo SPECIAL into a pair. In a dense left-thumb passage after a rest, start the group a little early and land SPECIAL on the count. The pilot looks for HOOF–POWER–HOOF or POWER–HOOF–POWER in the next four printed cues. It borrows 50 ms, rounded to the phone frame, until the next gap or finish.
- The player still has to land each press and spend each cover window in real combat. Timing noise, slips, finger travel, the selected tempo and the phone frame all apply. A burst-rate setting controls ordinary kicks. A printed pair costs two downs.

### Play by feel

`--sight=feel` is the default. The player hears the tempo, sees the big shows, estimates rests and checks for gold occasionally between phrases. No arrival rings. Try `--delay-ms=110` or `--miss-cue=0.3` to test delayed reactions and missed glances. Use `--tempo=live` for two boxes per beat, `--tempo=ride` to switch to three boxes over two beats above 172 BPM, or `--tempo=title` to keep the familiar 160 BPM spacing. Each phrase follows the tempo heard on the first press.

For controls, `--sight=ideal` gives exact READY and move rests. `--sight=rings` also targets visible arrivals. Speedrunners in those two controls default to consulting Pause. Use `--from-memory` to remove the suggestion or `--guide` to include it in feel trials. A lookup counts two taps for Pause and Resume. Explicit `--guide` with `--setlist` or `--pinch` counts four taps for Pause, Moves, Back and Resume. Each lookup assumes 1.4–3.7 seconds of reading. Compare both conditions to separate that rest from time spent playing.

### Close the pair

Use `--pinch` for a rehearsed setlist. On a pair, let the left thumb lead YEET and SPECIAL lead POWER. Keep both pads down together for a moment. Lift before the next box. After a dash, leave at least a box and a half between touches, even if the last one ran late.

The model aims to hold the first pad for at least 80 ms. It counts each rest from the last box played, with the same placement noise. It rounds the early entry and intended landing together, so the 50 ms head start can fall either side of a phone frame. It preserves both physical speed limits and the chance of playing a wrong note.

## Reading the results

Try `--hz=30,60`, `--knows=8`, `--knows=0` or `--press-error=0.005` one at a time on the same seeds. `--knows=1` means the whole earned book. Larger whole numbers cap practice at that many entries. New moves always have to unlock.

Compare first deaths, first wins, total retries, paid moves and actual presses. At the default 5% slip setting, a free timing decision can miss and a planned sequence can contain an error. Recognition also depends on physical execution. A valid performance may still miss every enemy. The PERFECT count measures the game's kick grades. None of these numbers prescribes a win chance. The attempt limit ends a trial when reached.

The trace records each down and up, logged action, planned figure and earned checkpoint. Choose `--orientation portrait` (390 × 844, default) or `--orientation landscape` (844 × 390) independently of the frame rate. Tap coordinates come from the three controls before level 20, the four controls from then on, and the two demolition pedals on bonus rounds. Both views use the same thumb timings. Vary movement delay separately to test longer reaches. Use the action's simulation step for replay, since the career tick also counts menu time.
