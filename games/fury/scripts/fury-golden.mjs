#!/usr/bin/env node
/**
 * Fury's golden logs (games/fury/tests/golden/fury) and the determinism
 * vectors (games/fury/tests/fixtures/{rng,hash}-vectors.json). Run with
 * node --import tsx:
 *
 *   check                 replay every golden and check its header stamp,
 *                         list each one that drifts and exit 1 if any does
 *   record [--out <dir>]  re-record goldens and vectors into <dir> (default
 *                         games/fury/tests/) as golden/fury/*.json and
 *                         fixtures/*.json; into games/fury/tests/ only while every golden was recorded at
 *                         the current RULES and still replays (an outcome
 *                         change goes through golden:update)
 *   checkpoints           rewrite games/fury/tests/fixtures/fury-checkpoints.json, the
 *                         frozen starts of the resumed goldens (moves them)
 *
 * It also exports `runner`, Fury's side of tooling/golden/runner.ts, which
 * golden:update (tooling/golden/update.ts) re-records through.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { RULES } from '../src/sim/tuning.ts';
import { hashSeed, random } from '../../../packages/core/src/index.ts';
import {
  collectorBot,
  perfectBot,
  quitterBot,
  recordFury,
  rerollBot,
  sloppyBot,
  whiffBot,
} from '../tests/support/fury-bot.ts';
import {
  canonicalJson,
  checkFuryGolden,
  decodeVector,
  fnv1a,
  HZ,
  replayFury,
  StateShapeError,
  stateHash,
  writeGenerated,
} from '../tests/support/golden.ts';
import {
  checkGoldens,
  keepStamps,
  recordRefusal,
} from '../../../tooling/golden/check.ts';
import { readGoldens } from '../../../tooling/golden/runner.ts';

const TESTS = resolve(import.meta.dirname, '../tests');
const GOLDENS = join(TESTS, 'golden/fury');
const CHECKPOINTS = join(TESTS, 'fixtures/fury-checkpoints.json');
const BALANCE = 'games/fury/scripts/fury-balance.mjs';

/** Resumed goldens start here: guest bosses, the sun, laps 2 and 3, the eve of overtime, overtime, its second lap. */
const STOPS = [8, 11, 12, 24, 35, 36, 48];

const BOTS = {
  perfect: () => perfectBot,
  reroll: () => rerollBot,
  sloppy: (bot) => sloppyBot(bot.seed),
  whiff: (bot) => whiffBot(bot.seed),
  quitter: (bot) => quitterBot(bot.tick),
};

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Goldens in recording order; `until` is the stop that ends one, null = death. */
function recipes() {
  const { checkpoints } = readJson(CHECKPOINTS);
  const resume = (stop) => {
    const from = checkpoints.find((c) => c.stop === stop);
    if (!from) throw new Error('no checkpoint at stop ' + stop);
    return { seed: from.seed, resume: from };
  };
  const perfect = (name, options, until) => ({
    name,
    bot: { name: 'perfect', until },
    options,
  });
  const again = (earlier) => ({
    seed: earlier.state.seed,
    resume: earlier.state.checkpoint,
  });
  return [
    perfect('perfect-11-l4', { seed: 11 }, 4),
    ...[11, 2024, 90210].map((seed) =>
      perfect(`perfect-${seed}-l8`, { seed }, 8),
    ),
    {
      name: 'sloppy-2024',
      bot: { name: 'sloppy', seed: 7, until: 3 },
      options: { seed: 2024 },
    },
    {
      name: 'whiff-stop35',
      bot: { name: 'whiff', seed: 3, until: 36 },
      options: resume(35),
    },
    {
      name: 'reroll-90210',
      bot: { name: 'reroll', until: 3 },
      options: { seed: 90210 },
    },
    {
      name: 'death-stop08',
      bot: { name: 'quitter', tick: 1200, until: null },
      options: resume(8),
    },
    {
      name: 'again-stop08',
      bot: { name: 'perfect', until: 9, after: 'death-stop08' },
      options: (done) => again(done.get('death-stop08')),
    },
    perfect('daily-2026-12-16', { seed: hashSeed('fury-daily:2026-12-16') }, 2),
    perfect('tutorial-11', { seed: 11, tutorial: true }, 1),
    ...STOPS.map((stop) =>
      perfect(
        `resume-stop${String(stop).padStart(2, '0')}`,
        resume(stop),
        stop + 1,
      ),
    ),
  ];
}

function play(recipe, done) {
  const options =
    typeof recipe.options === 'function'
      ? recipe.options(done)
      : recipe.options;
  const { until } = recipe.bot;
  const stop = (s) => until !== null && s.stop >= until;
  const recording = recordFury(
    options,
    BOTS[recipe.bot.name](recipe.bot),
    stop,
  );
  const header = {
    format: 1,
    game: 'fury',
    rules: RULES,
    hz: HZ,
    options,
    engine: { sim: 'lib/fury', stateHash: 'legacy' },
  };
  const log = { header, inputs: recording.inputs, end: recording.end };
  const run = replayFury({ ...log, checks: [] });
  const legacy = { nonFinite: 'legacy' };
  if (stateHash(recording.state, legacy) !== stateHash(run.state, legacy))
    throw new Error(
      `[AGENT FIX]: ${recipe.name} replays to another state than it was recorded in; ` +
        'recordFury (games/fury/tests/support/fury-bot.ts) and replayFury (games/fury/tests/support/golden.ts) ' +
        'must apply inputs at the same ticks in the same order.',
    );
  const golden = { header, bot: recipe.bot, summary: run.summary, ...log };
  return { recording, golden: { ...golden, checks: run.checks } };
}

/** Draws of random(seed) as uint32 (draw * 2^32), and hashSeed of awkward strings. */
function rngVectors() {
  const seeds = [0, 1, 11, 2024, 4294967295];
  const texts = [
    '',
    'a',
    ' ',
    '\u0000',
    'fury-daily:2026-12-16',
    'fury-daily:2027-01-01',
    'hoof-v9-2026-12-16',
    'hoof-v9-2027-02-28',
    '2026-12-16:0:1234.5',
    '2026-12-16:12:98765.43210000001',
    'fury:twist#11#3',
    'fury:offer#4294967295#36#2',
    'é',
    '日本語',
    '\u{1F600}',
    '\u{1F601}',
    'a\u{1F600}b',
    '\ud800',
    'The quick brown fox jumps over the lazy dog',
    'x'.repeat(256),
  ];
  return {
    about:
      "@kiln/core random and hashSeed, which must stay bit copies of the original game's at the quarry commit. " +
      'hashSeed hashes the first UTF-16 unit of each code point, so the two emoji collide.',
    random: seeds.map((seed) => {
      const draw = random(seed);
      const u32 = Array.from({ length: 1000 }, () => draw() * 4294967296);
      return { seed, u32 };
    }),
    hashSeed: texts.map((text) => ({ text, value: hashSeed(text) })),
  };
}

const T = (tag) => ({ $: tag });

const HASHES = [
  ['null', null],
  ['booleans', [true, false]],
  ['negative zero', T('-0')],
  [
    'numbers',
    [0, -123, 0.1 + 0.2, 1e21, 1e-7, 2 ** 53, 5e-324, 1.7976931348623157e308],
  ],
  ['escapes', 'quote " backslash \\ slash / tab \t nul \u0000 del \u007f'],
  ['non-ASCII units', ['é', '日本', '\u{1F600}', '\ud800', '\uffff']],
  [
    'sorted keys',
    { b: 1, a: 2, B: 3, 10: 4, 9: 5, é: 6, '\uffff': 7, '\u{1F600}': 8, '': 9 },
  ],
  ['nested', { z: [1, { y: null, x: [true, 'v'] }], a: {}, m: [] }],
  [
    'undefined keys skipped',
    { a: T('undefined'), b: 1, c: { d: T('undefined') } },
  ],
  ['negative zero inside', { x: T('-0'), list: [T('-0'), 0] }],
];
const LEGACY = [
  [
    'legacy infinities',
    { up: T('Infinity'), down: T('-Infinity'), list: [T('Infinity')] },
  ],
  ['legacy finite unchanged', { mendAt: 6.5, excused: { '-1': 0, 1: 0.5 } }],
];
const ERRORS = [
  ['Infinity refused', { a: { b: [1, T('Infinity')] } }, 'throw'],
  ['-Infinity under an odd key', { '-1': T('-Infinity') }, 'throw'],
  ['NaN refused even in legacy', { n: T('NaN') }, 'legacy'],
  ['Map', { m: T('Map') }, 'throw'],
  ['Set', { s: T('Set') }, 'legacy'],
  ['class instance', { d: T('Date') }, 'throw'],
  ['function', { f: T('function') }, 'throw'],
  ['undefined array item', { list: [T('undefined')] }, 'throw'],
  ['array hole', { list: [1, T('hole'), 3] }, 'throw'],
  ['undefined root', T('undefined'), 'throw'],
  ['spaced key path', { 'a b': { c: T('NaN') } }, 'throw'],
];

function pathOf(value, mode) {
  try {
    canonicalJson(decodeVector(value), mode);
  } catch (error) {
    if (error instanceof StateShapeError) return error.path;
    throw error;
  }
  throw new Error('expected a StateShapeError for ' + JSON.stringify(value));
}

/** The §3.1 stateHash, spelled out as data. */
function hashVectors() {
  const hashOf = ([name, value], mode) => {
    const decoded = decodeVector(value);
    const canonical = canonicalJson(decoded, mode);
    return {
      name,
      mode,
      value,
      canonical,
      hash: stateHash(decoded, { nonFinite: mode }),
    };
  };
  const fnv = ['', 'a', 'foobar', '∞', '\u{1F600}', '\u0000', 'x'.repeat(300)];
  return {
    about:
      'tests/support/golden.ts stateHash, which @kiln/core must reproduce. ' +
      'A {"$": tag} input stands for a value JSON cannot hold; see decodeVector.',
    fnv: fnv.map((text) => {
      const h1 = fnv1a(text);
      const h2 = fnv1a(text, (h1 ^ 0x9e3779b9) >>> 0);
      return {
        text,
        h1: h1.toString(16).padStart(8, '0'),
        h2: h2.toString(16).padStart(8, '0'),
      };
    }),
    hashes: [
      ...HASHES.map((entry) => hashOf(entry, 'throw')),
      ...LEGACY.map((entry) => hashOf(entry, 'legacy')),
    ],
    errors: ERRORS.map(([name, value, mode]) => ({
      name,
      mode,
      value,
      path: pathOf(value, mode),
    })),
  };
}

/** Every golden recorded afresh by its recipe, by name, in recording order. */
function playGoldens() {
  const done = new Map();
  const goldens = new Map();
  for (const recipe of recipes()) {
    const { recording, golden } = play(recipe, done);
    done.set(recipe.name, recording);
    goldens.set(recipe.name, golden);
  }
  return goldens;
}

async function writeGoldens(goldens, dir) {
  for (const [name, golden] of goldens)
    await writeGenerated(join(dir, name + '.json'), golden);
}

/** Fury's golden runner (tooling/golden/runner.ts#GoldenRunner). */
export const runner = {
  game: 'fury',
  rules: RULES,
  rulesSource: 'games/fury/src/sim/tuning.ts#RULES',
  dir: GOLDENS,
  names: () => recipes().map((recipe) => recipe.name),
  play: playGoldens,
  replayProblems: checkFuryGolden,
  write: writeGoldens,
  eventTypes: (golden) =>
    replayFury(golden).events.map(([tick, ev]) => [tick, ev.type]),
  head: ['packages/core/src', 'games/fury'],
  fairness: ['games/fury/tests/fury-fairness.test.ts'],
  balance: {
    args: [BALANCE, '--json', '--seeds', '200', '--out'],
    seeds: 200,
    baseline: join(GOLDENS, 'balance.json'),
  },
};

async function record(out) {
  const stored = readGoldens(runner);
  const refusal = resolve(out) === TESTS ? recordRefusal(runner, stored) : null;
  if (refusal) {
    console.error(refusal);
    return 1;
  }
  const goldens = playGoldens();
  keepStamps(goldens, stored, RULES);
  await writeGoldens(goldens, join(out, 'golden/fury'));
  await writeGenerated(join(out, 'fixtures/rng-vectors.json'), rngVectors());
  await writeGenerated(join(out, 'fixtures/hash-vectors.json'), hashVectors());
  console.log(
    `recorded ${goldens.size} goldens and 2 vector files into ${out}`,
  );
  return 0;
}

/** A perfect campaign from seed 11 that grabs the perks behind the rare events. */
async function checkpoints() {
  const bot = collectorBot(['defib', 'helmet', 'bees', 'beans']);
  const found = [];
  let resume = null;
  for (let stop = 0, deaths = 0; stop < Math.max(...STOPS);) {
    const run = recordFury({ seed: 11, resume }, bot, (s) => s.stop > stop);
    resume = run.state.checkpoint;
    if (run.state.phase === 'dead') {
      deaths += 1;
      if (deaths > 30) throw new Error('the campaign is stuck at stop ' + stop);
      continue;
    }
    stop = run.state.stop;
    if (STOPS.includes(stop)) found.push(resume);
  }
  await writeGenerated(CHECKPOINTS, {
    about:
      'Frozen level starts for the resumed goldens, written by scripts/fury-golden.mjs ' +
      `checkpoints at rules ${RULES}.`,
    checkpoints: found,
  });
  console.log(`wrote ${found.length} checkpoints`);
  return 0;
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: TESTS } },
  });
  const COMMANDS = {
    check: () => checkGoldens(runner, resolve(TESTS, '../../..')),
    record: () => record(values.out),
    checkpoints,
  };
  const command = COMMANDS[positionals[0] ?? ''];
  if (!command) {
    console.error(
      'usage: fury-golden.mjs check | record [--out <dir>] | checkpoints',
    );
    process.exitCode = 2;
  } else process.exitCode = await command();
}
