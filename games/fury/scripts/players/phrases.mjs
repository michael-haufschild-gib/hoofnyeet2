import {
  TITLE_TRACK,
  trackBeat,
  rollingBeat,
} from '../../src/sim/chart/music.ts';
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

function stroke(notes, person, roll, t, cell) {
  const keys = [...cell];
  // Free the left thumb first on YEET pairs and the right on SPECIAL pairs.
  const lead = person.pinch ? Number(cell.includes('S')) : person.lead;
  if (keys.length === 2 && thumbOf(keys[0]) !== lead) keys.reverse();
  for (const [i, pad] of keys.entries()) {
    const stagger = i ? person.snap(roll() * MOBILE_HZ * 0.033) : 0;
    notes.push({ at: t + stagger, pad, pair: keys.length === 2 && i === 0 });
  }
}

// A slip changes a real note, not the recogniser's result. An execution
// still has to survive the placement scatter and finger reuse constraints.
function miss(notes, person, roll) {
  const swing = notes.find((n) => n.pad === 'L' || n.pad === 'R');
  if (roll() < 0.6 && swing) swing.pad = swing.pad === 'L' ? 'R' : 'L';
  else notes.at(-1).at += person.snap(0.19 * MOBILE_HZ);
}

// In rehearsal a player can spot an L–P–L or P–L–P group on the page.
// Borrow 50 ms of the preceding rest and keep the final S on the count.
function leadIn(notes, index, prior) {
  const note = notes[index];
  if (note.key === 'S') return 0;
  if (!index || note.slot === notes[index - 1].slot + 1) return prior;
  const left = notes
    .slice(index, index + 4)
    .map((n) => n.key)
    .join('')
    .replace(/[RS]/g, '');
  return left.includes('LPL') || left.includes('PLP') ? 0.05 * MOBILE_HZ : 0;
}

// Count early once. Rounding the offset first turns 50 ms into 67 at 30 Hz.
function landing(person, aim, lead) {
  if (person.pinch) return person.snap(aim - lead);
  return person.snap(aim) - person.snap(lead);
}

function afterRest(person, score, i) {
  return person.pinch && i > 0 && score[i].slot > score[i - 1].slot + 1;
}

function tempoFor(choice, beat) {
  if (choice === 'title') return trackBeat(TITLE_TRACK, 1);
  return choice === 'ride' ? rollingBeat(beat) : beat;
}

/** Schedule a human attempt at the printed score. Only the game can recognise it. */
export function mobilePhrase(index, at, beat, person, roll, load, mistake) {
  const tempo = tempoFor(person.tempo, beat);
  const figure = FOOTWORK[index];
  const half = tempo * MOBILE_HZ * 0.5 * (1 + 0.009 * scatter(roll));
  const notes = [];
  const noise = MOBILE_HZ * precision[person.cohort] * (1 + 0.4 * load);
  let lead = 0;
  for (const [index, n] of figure.notes.entries()) {
    if (person.setlist) lead = leadIn(figure.notes, index, lead);
    const error = n.slot ? noise * scatter(roll) : 0;
    const t = landing(person, n.slot * half + error, lead);
    const first = notes.length;
    stroke(notes, person, roll, at + t, n.key);
    if (afterRest(person, figure.notes, index))
      notes[first].space = person.snap(1.5 * half + error);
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
