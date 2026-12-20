import { FOOTWORK } from '../../src/sim/footwork.ts';
import { mobileStream } from './people.mjs';
import { thumbOf } from './thumbs.mjs';

const SWAP = { L: 'P', R: 'S', P: 'L', S: 'R' };
// One-based book entries. A fixed, memorised order is independent of the seed.
const EIGHT = [2, 6, 12, 17, 5, 19, 8, 11];
const SEVENTEEN = [...EIGHT, 18, 21, 23, 24, 29, 30, 33, 38, 39];
const ELEVEN = [23, 28, 29, 24, 25, 33, 34, 30, 35, 38, 39];
const TWENTY = [...ELEVEN, 19, 6, 5, 11, 4, 7, 8, 9, 12];
const THUMBS = {
  moves: EIGHT,
  keyboard: false,
  pace: 7.25,
  burst: 7.25,
  floorMs: 83,
  kicks: 11,
  specialEvery: 0,
  repeatMs: 166,
  minRepeatMs: 142,
  minTravelMs: 150,
  travelMs: 240,
  pairMs: 16,
  slip: 0.05,
  miskey: 0.005,
};
const SPRINT = {
  ...THUMBS,
  keyboard: true,
  pace: 8.6,
  burst: 13,
  floorMs: 65,
  kicks: 13,
  slip: 0.032,
  miskey: 0.003,
  pairMs: 11,
};

/** Sensitivity cases, not population estimates. Movement and lift limits apply even during bursts. */
export const BLIND_HANDS = {
  mash: { ...THUMBS, pace: 8.5, moves: [], specialEvery: 16 },
  frantic: { ...SPRINT, pace: 10, moves: [], specialEvery: 16 },
  two: { ...THUMBS, moves: [2, 19] },
  thumbs: THUMBS,
  strict: { ...THUMBS, minRepeatMs: 166, minTravelMs: 240 },
  tired: { ...THUMBS, pace: 6.5, burst: 6.5, slip: 0.11, miskey: 0.01 },
  quick: { ...THUMBS, travelMs: 180 },
  keys: { ...THUMBS, keyboard: true },
  sprint: SPRINT,
  expert: { ...SPRINT, moves: ELEVEN },
  touring: { ...THUMBS, moves: SEVENTEEN },
  touringFast: { ...SPRINT, keyboard: false, travelMs: 180, moves: SEVENTEEN },
  touringKeys: { ...THUMBS, keyboard: true, moves: SEVENTEEN },
  pro: { ...SPRINT, moves: TWENTY },
  peak50: { ...SPRINT, burst: 16, floorMs: 50, moves: TWENTY },
};

function scatter(roll) {
  return 2 * (roll() + roll() + roll() - 1.5);
}

function finger(pad, keyboard) {
  if (keyboard) return 'LPRS'.indexOf(pad);
  return thumbOf(pad);
}

function hand(carry) {
  return { last: -500, pad: '', effort: carry };
}

function effort(h, at) {
  return h.effort * Math.exp(-Math.max(0, at - h.last) / 10000);
}

// Hand travel is noisy before any browser rounds to ticks. Never clip a missed
// deadline or delay a key until the game is willing to accept a new command.
function reach(tape, pad) {
  const { roll, style, hands, at } = tape;
  const slot = finger(pad, style.keyboard);
  const h = hands[slot];
  const travel = !!h.pad && h.pad !== pad;
  const typical = travel ? style.travelMs : style.repeatMs;
  const offset = (travel ? 18 : 14) * scatter(roll);
  const delay = (typical + offset) * (1 + 0.085 * effort(h, at));
  const minimum = travel ? style.minTravelMs : style.minRepeatMs;
  return { pad, slot, earliest: h.last + Math.max(minimum, delay) };
}

function stroke(tape, contact, at, paired) {
  const { roll, style, hands, downs } = tape;
  const { slot, pad } = contact;
  const h = hands[slot];
  const cost = ((h.pad === pad ? 1 : 1.22) * 0.23) / style.pace;
  h.effort = Math.min(1, effort(h, at) + cost * (style.keyboard ? 1.5 : 1));
  h.pad = pad;
  h.last = at;
  const holdMs = 50 + 33 * roll();
  const latency = 58 + 4 * scatter(roll);
  downs.push({ at, received: at + latency, holdMs, pad, slot, paired });
  tape.at = at;
}

function spelling(tape, key, command) {
  const { roll, style } = tape;
  const pads = [...key];
  for (let i = 0; i < pads.length; i++) {
    if (command && roll() < style.miskey) pads[i] = SWAP[pads[i]];
  }
  if (pads.length === 2 && roll() < 0.5) pads.reverse();
  return pads;
}

function word(tape, key, command) {
  const { roll, style, hands, at } = tape;
  const load = hands.reduce((sum, h) => sum + effort(h, at), 0) / hands.length;
  const pace =
    (1000 / (command ? style.burst : style.pace)) * (1 + 0.17 * load);
  const jitter = command ? 0.09 : 0.15;
  const gap = pace * (1 + scatter(roll) * jitter);
  const contacts = spelling(tape, key, command).map((pad) => reach(tape, pad));
  const skew =
    contacts.length === 2 ? Math.abs(scatter(roll) * style.pairMs) : 0;
  let start = at + Math.max(style.floorMs, gap);
  for (const [index, c] of contacts.entries())
    start = Math.max(start, c.earliest - index * skew);
  for (const [index, c] of contacts.entries())
    stroke(tape, c, start + index * skew, index === 1);
}

// A memory slip swaps one solo kick or leaves a long hesitation before the finish.
function fumble(tape, keys) {
  const { roll, style } = tape;
  if (roll() >= style.slip) return false;
  const kick = keys.findIndex((key) => key === 'L' || key === 'R');
  if (kick === -1 || roll() < 0.4) return true;
  keys[kick] = keys[kick] === 'L' ? 'R' : 'L';
  return false;
}

function combo(tape, number) {
  const keys = FOOTWORK[number - 1].notes.map((note) => note.key);
  const hesitate = fumble(tape, keys);
  for (const [index, key] of keys.entries()) {
    if (hesitate && index === keys.length - 1)
      tape.at += 185 + tape.roll() * 110;
    word(tape, key, true);
  }
}

// A blind player tries SPECIAL periodically, regardless of whether gold is ready.
function kicks(tape) {
  const { style, roll } = tape;
  for (let i = 0; i < style.kicks; i++) {
    if (roll() < 0.96) tape.right = !tape.right;
    word(tape, tape.right ? 'R' : 'L', false);
    tape.kicks++;
    if (style.specialEvery && tape.kicks % style.specialEvery === 0)
      word(tape, 'S', false);
  }
}

/** Generate all physical downs before choosing a game seed. Never read a frame, clock, cue or outcome. */
export function blindPresses(style, person, attempt = 0, sample = 'tour') {
  if (
    !(
      style.kicks > 0 &&
      style.floorMs >= 50 &&
      style.pace > 0 &&
      style.burst > 0
    )
  )
    throw new Error(
      'Expected positive rates and distinct presses at least 50 ms apart',
    );
  const roll = mobileStream('blind', sample, person, attempt);
  const tape = {
    style,
    roll,
    downs: [],
    right: person % 2 === 1,
    kicks: 0,
    hands: Array.from({ length: style.keyboard ? 4 : 2 }, () =>
      hand(attempt ? 0.65 : 0),
    ),
    at: 1200 + scatter(roll) * 97 + (attempt ? 3000 : 0),
  };
  let sequence = 0;
  while (tape.at < 120000) {
    if (style.moves.length)
      combo(tape, style.moves[sequence++ % style.moves.length]);
    kicks(tape);
  }
  return tape.downs;
}
