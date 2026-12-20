import assert from 'node:assert/strict';
import { FOOTWORK } from '../../src/sim/footwork';
import type { FootCode, FootPad } from '../../src/sim/types/footwork';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';

function pad(letter: string | undefined): FootPad {
  if (letter === 'L' || letter === 'R' || letter === 'P' || letter === 'S')
    return letter;
  assert.fail('Missing physical key');
}

/** Advance the stamped fight without dropping a slot between presses. */
export function waitForSlot(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}

/** Perform a printed command at a third of a second per beat up to its final SPECIAL. */
export function leadToFinal(s: FuryState, code: FootCode) {
  const figure = FOOTWORK.find((item) => item.code === code);
  if (!figure) assert.fail('Missing test performance');
  const from = s.step;
  for (const cue of figure.notes) {
    waitForSlot(s, from + 20 * cue.slot);
    if (cue.key === 'S') return;
    const held = pad(cue.key[0]);
    const down = held === 'S' ? 'sDown' : held;
    if (cue.key.length === 1) playButtons(s, down);
    else playButtons(s, down, { key: pad(cue.key[1]), held });
    if (cue.key === 'SP') playButtons(s, 'sUp');
  }
}
