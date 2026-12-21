import { hashSeed, random } from '../../../../packages/core/src/index.ts';
import { STEP } from '../../src/sim/tuning.ts';

/** Sim ticks in one second. */
export const MOBILE_HZ = Math.round(1 / STEP);

// Population assumptions, not measurements. Ranges describe two-thumb bursts,
// not a uniform target for a whole round. A draw outside the middle 80% is a tail.
const PEOPLE = {
  supercasual: {
    min: 4,
    max: 6.5,
    slip: 0.24,
    knows: 0,
    react: 0.36,
    jitter: 0.35,
    stop: 0.22,
    pair: 0.15,
    pulse: 0.7,
  },
  regular: {
    min: 5,
    max: 7.5,
    slip: 0.18,
    knows: 2,
    react: 0.27,
    jitter: 0.29,
    stop: 0.14,
    pair: 0.1,
    pulse: 0.84,
  },
  enthusiast: {
    min: 6,
    max: 8.5,
    slip: 0.11,
    knows: 0.7,
    react: 0.21,
    jitter: 0.23,
    stop: 0.08,
    pair: 0.06,
    pulse: 0.91,
  },
  speedrunner: {
    min: 7,
    max: 10,
    slip: 0.05,
    knows: 1,
    react: 0.16,
    jitter: 0.16,
    stop: 0.035,
    pair: 0.025,
    pulse: 0.97,
  },
};

/** Available mobile cohort names in report order. */
export const MOBILE_COHORTS = Object.keys(PEOPLE);

/** Reproducible player randomness independent of game draws. */
export function mobileStream(...parts) {
  return random(hashSeed(['mobile', ...parts].join('/')));
}

function awareness(options) {
  const sight = options.sight ?? 'feel';
  const delayMs = options.delayMs ?? 60;
  if (!['feel', 'ideal', 'rings'].includes(sight))
    throw new Error('Invalid sight model');
  if (!(delayMs >= 0 && delayMs <= 500))
    throw new Error('Invalid feedback delay');
  const normal = sight === 'feel';
  const simple = {
    supercasual: 0.36,
    regular: 0.31,
    enthusiast: 0.27,
    speedrunner: 0.23,
  };
  return {
    sight,
    delayMs,
    react: normal ? simple[options.cohort] : PEOPLE[options.cohort].react,
    missCue: options.missCue ?? 0.15,
  };
}

function devices(options) {
  const { cohort, hz } = options;
  if (!Object.hasOwn(PEOPLE, cohort))
    throw new Error('Unknown mobile cohort ' + cohort);
  if (![30, 40, 60, 120].includes(hz))
    throw new Error('Choose 30, 40, 60 or 120 Hz');
  const sameMs = options.sameMs ?? 166;
  const moveMs = options.moveMs ?? Math.max(240, sameMs);
  if (!(sameMs >= 100 && moveMs >= sameMs && moveMs < 1000))
    throw new Error('Invalid same-thumb spacing');
  return { sameMs, moveMs };
}

function pacedPlay(person, options) {
  if (!options.paced) return false;
  if (!['speedrunner', 'enthusiast'].includes(person.cohort)) return false;
  if (person.sight !== 'feel' || options.adapt)
    throw new Error('Paced play uses feel and its own fallback');
  return true;
}

function techniques(person, options) {
  const runner = person.cohort === 'speedrunner';
  const paced = pacedPlay(person, options);
  if (options.stamped || paced) person.stamped = true;
  if (paced) person.paced = true;
  if (options.chain && (runner || paced)) person.chain = true;
  if (!runner) return;
  if (options.setlist || options.pinch) person.setlist = true;
  if (options.pinch) person.pinch = true;
}

/** One person's correlated capabilities and tastes, preserved across stops and retries. */
export function mobilePerson(options) {
  const { cohort, participant, hz } = options;
  const defaults = PEOPLE[cohort];
  const { sameMs, moveMs } = devices(options);
  const frame = MOBILE_HZ / hz;
  const roll = mobileStream('participant', cohort, participant);
  const rate =
    defaults.min + ((defaults.max - defaults.min) * (roll() - 0.1)) / 0.8;
  const familiarity =
    defaults.knows === 0.7 ? 0.55 + 0.3 * roll() : defaults.knows;
  const lead = roll() < 0.5 ? 0 : 1;
  const fatigue = 0.16 + 0.04 * roll();
  const person = {
    ...defaults,
    ...awareness(options),
    cohort,
    orientation: options.orientation ?? 'portrait',
    participant,
    sameMs,
    moveMs,
    tempo: options.tempo ?? 'live',
    hz,
    frame,
    lead,
    knows: options.knows ?? familiarity,
    rate: options.rate ?? rate,
    slip: options.slip ?? defaults.slip,
    pressError: options.pressError ?? 0,
    fatigue: options.fatigue ?? fatigue,
    effort: 0.92 + 0.16 * roll(),
    snap: (t) => frame * Math.round(t / frame),
  };
  techniques(person, options);
  validatePerson(person);
  return person;
}
function validatePerson(person) {
  const { tempo, knows, rate, participant, orientation } = person;
  if (orientation !== 'portrait' && orientation !== 'landscape')
    throw new Error('Choose portrait or landscape');
  if (!['live', 'title', 'ride'].includes(tempo))
    throw new Error('Choose live, title or ride tempo');
  if (!Number.isInteger(participant) || participant < 0)
    throw new Error('Invalid participant');
  if (!Number.isFinite(rate) || rate <= 0)
    throw new Error('Invalid burst rate');
  validateKnowledge(knows);
  validateProbabilities(person);
}
function validateKnowledge(knows) {
  const full = Number.isInteger(knows) && knows > 1;
  if (!(knows >= 0 && knows <= 1) && !full)
    throw new Error('Use a proportion or a whole move count');
}
function validateProbabilities(person) {
  if (person.fatigue === 1) throw new Error('Fatigue must be below one');
  for (const key of ['slip', 'pressError', 'fatigue', 'missCue']) {
    const x = person[key];
    if (!(x >= 0 && x <= 1)) throw new Error('Invalid ' + key);
  }
}
