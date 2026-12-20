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
  finishPractice,
  practicePress,
  practiceTick,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

const figure = FOOTWORK[0] ?? assert.fail('Missing starter');

function ending(hz: number, gapMs: number, offsetMs = 0, epochMs = 0) {
  const hands = new PracticeFingers();
  const keys = new InputChords(FURY_CHORDS);
  const clock = new ManualClock(epochMs);
  const state = furySim.create({ seed: 11 }, []);
  state.stop = 19;
  const runner = new Runner(furySim, state, { clock, stall: 'play-on' });
  const beat = state.grid.beat;
  let trial: PracticeTurn = { mode: 'ready' };
  // Both rates paint at 2263 ms, just before the final possible overlap.
  let next = epochMs + 29 + 2 / 3;
  const drawUntil = (ms: number) => {
    while (next < ms) {
      clock.ms = next;
      runner.frame(() => {});
      trial = advancePractice(figure, trial, practiceTick(next), beat);
      next += 1000 / hz;
    }
  };
  const press = (key: FootPad, ms: number) => {
    drawUntil(ms);
    runner.input(keys.press(key, key === 'S' ? 'sDown' : key, ms), ms);
    const edge = hands.down(key, key, ms, beat) ?? assert.fail('Held key');
    trial = practicePress(figure, trial, edge);
  };
  const lift = (key: FootPad, ms: number) => {
    drawUntil(ms);
    const release = keys.release(key);
    if (release) runner.input(release, ms);
    if (hands.up(key)) trial = finishPractice(trial);
  };

  const at = epochMs + 2200 + offsetMs;
  press('L', at - 560);
  lift('L', at - 495);
  press('L', at - 370);
  lift('L', at - 305);
  press('P', at - 185);
  lift('P', at - 120);
  press('S', at);
  press('P', at + gapMs);
  lift('S', at + 92);
  lift('P', at + 100);
  drawUntil(at + 166);
  const live = state.meter.special?.footwork?.side ?? null;
  return { live, practice: earnedSide(figure, trial) };
}

void test('a draw just before POWER lands cannot retire the held SPECIAL early in practice at 30 or 60 Hz', () => {
  for (const hz of [30, 60]) {
    for (const epoch of [0, 50_000_000]) {
      for (const gap of [65, FURY_CHORDS.gapMs]) {
        assert.deepEqual(ending(hz, gap, 0, epoch), {
          live: null,
          practice: null,
        });
        assert.deepEqual(ending(hz, gap, 3, epoch), {
          live: null,
          practice: null,
        });
      }
    }
  }
});

void test('POWER landing after the physical gap leaves a solo SPECIAL earned on the same or the next step', () => {
  for (const offset of [0, 3, 5])
    assert.deepEqual(ending(30, 66.671, offset), { live: -1, practice: -1 });
});
