import assert from 'node:assert/strict';
import test from 'node:test';
import { Runner } from '../../../../packages/core/src/index';
import { InputChords } from '../../../../packages/platform/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { FURY_CHORDS } from '../../src/input';
import { furySim } from '../../src/sim/def';
import { FOOTWORK, type FootPad } from '../../src/sim/footwork';
import {
  PracticeFingers,
  advancePractice,
  earnedSide,
  practicePress,
  practiceTick,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

const figure = FOOTWORK[0] ?? assert.fail('Missing starter');

interface Timing {
  readonly gapMs?: number;
  readonly releaseFirst?: boolean;
  readonly offsetMs?: number;
  readonly epochMs?: number;
  readonly openingMs?: number;
}

function ending(
  hz: number,
  { gapMs, releaseFirst, offsetMs = 0, epochMs = 0, openingMs = 190 }: Timing,
) {
  const hands = new PracticeFingers();
  const keys = new InputChords(FURY_CHORDS);
  const clock = new ManualClock(epochMs);
  const state = furySim.create({ seed: 11 }, []);
  state.stop = 19;
  const runner = new Runner(furySim, state, { clock, stall: 'play-on' });
  let trial: PracticeTurn = { mode: 'ready' };
  // Each cadence paints at 2229⅔ ms, before the last possible partner.
  let next = epochMs + 29 + 2 / 3;
  const drawUntil = (ms: number) => {
    while (next < ms) {
      clock.ms = next;
      runner.frame(() => {});
      trial = advancePractice(figure, trial, practiceTick(next));
      next += 1000 / hz;
    }
  };
  const press = (key: FootPad, ms: number) => {
    drawUntil(ms);
    const interruption = keys.interruption(ms);
    if (interruption) runner.input(interruption, ms);
    runner.input(keys.press(key, key === 'S' ? 'sDown' : key, ms), ms);
    const edge = hands.down(key, key, ms) ?? assert.fail('Held key');
    trial = practicePress(figure, trial, edge);
  };
  const lift = (key: FootPad, ms: number) => {
    drawUntil(ms);
    const release = keys.release(key);
    if (release) runner.input(release, ms);
    hands.up(key);
  };

  const at = epochMs + 2200 + offsetMs;
  press('L', at - 710);
  lift('L', at - 645);
  press('L', at - 710 + openingMs);
  lift('L', at - 710 + openingMs + 55);
  press('P', at - 185);
  lift('P', at - 120);
  press('S', at);
  if (releaseFirst) lift('S', at + 1);
  if (gapMs !== undefined) press('P', at + gapMs);
  if (!releaseFirst) lift('S', at + 92);
  if (gapMs !== undefined) lift('P', at + 100);
  drawUntil(at + 166);
  const live = state.meter.special?.footwork?.side ?? null;
  return { live, practice: earnedSide(figure, trial) };
}

void test('POWER within 33 ms cancels a provisional finish even with a draw and SPECIAL release between the two downs', () => {
  assert.equal(FURY_CHORDS.gapMs, 33);
  for (const hz of [30, 60, 120]) {
    for (const epoch of [0, 50_000_000]) {
      for (const release of [false, true]) {
        for (const offset of [0, 3])
          assert.deepEqual(
            ending(hz, {
              gapMs: 33,
              releaseFirst: release,
              offsetMs: offset,
              epochMs: epoch,
            }),
            {
              live: null,
              practice: null,
            },
          );
      }
    }
  }
});

void test('a POWER down past 33 ms leaves the earned solo SPECIAL intact even inside the fourth simulation tick', () => {
  for (const offset of [0, 0.15, 3, 5]) {
    for (const release of [true, false])
      assert.deepEqual(
        ending(30, { gapMs: 33.01, releaseFirst: release, offsetMs: offset }),
        {
          live: -1,
          practice: -1,
        },
      );
  }
});

void test('the physical 350 ms deadline breaks a roll even when both stamps quantize to a 42 tick gap', () => {
  assert.equal(FURY_CHORDS.sequenceMs, 350);
  for (const hz of [30, 60, 120]) {
    for (const epochMs of [0, 50_000_000]) {
      const take = (openingMs: number) =>
        ending(hz, { openingMs, epochMs, offsetMs: 3 });
      assert.deepEqual(take(350), { live: -1, practice: -1 });
      assert.deepEqual(take(350.01), { live: null, practice: null });
    }
  }
});
