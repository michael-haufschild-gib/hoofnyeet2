import { FOOTWORK } from '../../src/sim/footwork.ts';
import { MOBILE_HZ } from './people.mjs';
import { thumbOf } from './thumbs.mjs';

const scatter = (roll) => (roll() + roll() + roll() - 1.5) * 2;
const precision = {
  supercasual: 0.024,
  speedrunner: 0.009,
  enthusiast: 0.016,
  regular: 0.021,
};

// A learned gesture can continue between looks at the screen.
function duration(person, ticks) {
  return person.stamped ? ticks : person.snap(ticks);
}

function stroke(notes, person, roll, t, cell, noise) {
  const keys = [...cell];
  // Free the left thumb first on YEET pairs and the right on SPECIAL pairs.
  const lead = person.pinch ? Number(cell.includes('S')) : person.lead;
  if (keys.length === 2 && thumbOf(keys[0]) !== lead) keys.reverse();
  for (const [i, pad] of keys.entries()) {
    const stagger = i ? duration(person, Math.abs(noise * scatter(roll))) : 0;
    notes.push({ at: t + stagger, pad, pair: keys.length === 2 && i === 0 });
  }
}

// A slip hits the other leg or costs a fresh reaction before the finish.
function miss(notes, person, roll) {
  const swing = notes.find((n) => n.pad === 'L' || n.pad === 'R');
  if (roll() < 0.6 && swing) swing.pad = swing.pad === 'L' ? 'R' : 'L';
  else notes.at(-1).at += person.snap(person.react * MOBILE_HZ);
}

/** Schedule a human attempt. Keep the old song argument for callers, with no effect on the player's timing. */
export function mobilePhrase(index, at, _beat, person, roll, load, mistake) {
  const figure = FOOTWORK[index];
  const rate = person.rate * (1 - person.fatigue * load);
  const interval = (MOBILE_HZ / rate) * (1 + 0.009 * scatter(roll));
  const notes = [];
  const noise = MOBILE_HZ * precision[person.cohort] * (1 + 0.4 * load);
  let next = at;
  for (const { key } of figure.notes) {
    const last = notes.at(-1);
    if (last) {
      const gap = duration(person, interval + noise * scatter(roll));
      next = last.at + Math.max(person.stamped ? 1 : person.frame, gap);
    }
    stroke(notes, person, roll, next, key, noise);
  }
  const slip = roll() < person.slip;
  if (slip) miss(notes, person, roll);
  if (person.pressError) miskeys(notes, person.pressError, mistake);
  return { index, code: figure.code, notes, slip, cursor: 0 };
}

function miskeys(notes, chance, mistake) {
  const other = { L: 'P', P: 'L', R: 'S', S: 'R' };
  for (const note of notes) {
    if (mistake() >= chance) continue;
    note.pad = other[note.pad];
    note.error = true;
  }
}
