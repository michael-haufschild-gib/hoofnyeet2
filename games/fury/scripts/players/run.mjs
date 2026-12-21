#!/usr/bin/env node
/**
 * Run from repository root with node --import tsx games/fury/scripts/players/run.mjs
 * --cohort=all --levels=40 --seeds=11,90210 --participants=2 --hz=30,60
 * --out=/tmp/players.json. Optional --trace=/tmp/presses.jsonl writes a replay tape.
 */
import { writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { runMobileCareer } from './career.mjs';
import { MOBILE_COHORTS, MOBILE_HZ } from './people.mjs';
import { mobileField, mobileReport } from './field.mjs';

const named =
  'cohort seeds participant participants levels tries hz slip press-error fatigue rate knows pick-style out trace sight delay-ms miss-cue orientation same-ms move-ms tempo'.split(
    ' ',
  );
const options = Object.fromEntries(
  named.map((name) => [name, { type: 'string' }]),
);
options.guide = { type: 'boolean' };
options.help = { type: 'boolean', short: 'h' };
options.together = { type: 'boolean' };
options.adapt = { type: 'boolean' };
options.setlist = { type: 'boolean' };
options.pinch = { type: 'boolean' };
options.chain = { type: 'boolean' };
options.stamped = { type: 'boolean' };
options.paced = { type: 'boolean' };
options['from-memory'] = { type: 'boolean' };
const { values: v } = parseArgs({ options });

function help() {
  return [
    'node --import tsx games/fury/scripts/players/run.mjs [options]',
    'Play real 120 Hz careers. One run per cohort, course seed, person and screen rate.',
    '  --cohort all | supercasual,regular,enthusiast,speedrunner',
    '  --seeds 11,90210  --participant 0  --participants 1  --hz 30,60',
    '  --levels 40  --tries 12  --pick-style first|costume|surprise|favourites|rage|shell|crew',
    '  --orientation portrait|landscape  --out FILE for full JSON. --trace FILE for edge, step, door and phrase JSONL.',
    '  --sight feel|ideal|rings  Play by feel, instantly read READY and rests, or target exact arrivals.',
    '  --miss-cue 0.15  --delay-ms 60  Chance per glance and combined display/touch delay in feel mode.',
    'Speedrunner techniques (optional, combine freely)',
    '  --guide  Read Pause each door. Setlists open Moves and try the selected page once.',
    '  --together  Wait for both thumbs to reach each printed pair.',
    '  --adapt     Change moves after two complete attempts without a show.',
    '  --setlist   Continue the book between doors, lift between slots and save #02 for entrances.',
    '              Includes paired preparation. A miss advances immediately instead of using --adapt.',
    '  --pinch     Follow --setlist and rehearse which thumb leads each pair.',
    '  --chain     Start a new learned sequence during a visible POWER after reacting to its launch.',
    '  --from-memory  Skip the Pause hint and its two taps and reading delay.',
    'Timing and recovery comparisons',
    '  --stamped  Execute a learned phrase between glances with physical down timestamps.',
    '  --paced    Enthusiast and runner use stamped pairs and fall back after two misses.',
    '             Use feel without --adapt. With --chain, follow a show once if rested.',
    'Sensitivity overrides',
    '  --rate TAPS_PER_SECOND  --fatigue FRACTION  --same-ms 166  --move-ms 240',
    '  --knows FRACTION_OR_COUNT  --slip PROBABILITY  --press-error PROBABILITY',
    '  --tempo live|ride|title  Legacy report labels. POWER uses the player’s own pace.',
    '  A 240 ms reach leaves 110 ms for variation between adjacent same-thumb pads.',
    '  --knows 1 means every earned move. Whole values above 1 cap the learned list.',
    '  Slip applies to whole plans and timed opportunities. Press error applies per POWER down.',
  ].join('\n');
}

function number(raw, min, max, whole = false) {
  const n = Number(raw);
  if (
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    (whole && !Number.isInteger(n))
  )
    throw new Error('Invalid option ' + raw);
  return n;
}
const natural = (v, limit = 10000) => number(v, 1, limit, true);
const seedFrom = (v) => number(v, 0, 4294967295, true);
const list = (v, read) => v.split(',').map(read);
function batch() {
  const chosen = v.cohort ?? 'all';
  return {
    levels: natural(v.levels ?? 40),
    tries: natural(v.tries ?? 12),
    cohorts: chosen === 'all' ? MOBILE_COHORTS : chosen.split(','),
    seeds: list(v.seeds ?? '11', seedFrom),
    participant: seedFrom(v.participant ?? 0),
    participants: natural(v.participants ?? 1),
    rates: list(v.hz ?? '60', (n) => natural(n, MOBILE_HZ)),
    pickStyle: v['pick-style'],
    tempo: v.tempo,
    orientation: v.orientation,
    sight: v.sight ?? 'feel',
    guide: !!v.guide,
    fromMemory: !!v['from-memory'],
    together: !!v.together,
    adapt: !!v.adapt,
    setlist: !!v.setlist,
    pinch: !!v.pinch,
    chain: !!v.chain,
    stamped: !!v.stamped,
    paced: !!v.paced,
  };
}
function settings() {
  const opts = batch();
  if (v.guide && v['from-memory'])
    throw new Error('Choose Guide or From memory');
  const flags = {
    slip: ['slip', 0, 1],
    'delay-ms': ['delayMs', 0, 500],
    'miss-cue': ['missCue', 0, 1],
    fatigue: ['fatigue', 0, 0.999],
    'press-error': ['pressError', 0, 1],
    knows: ['knows', 0, 50],
    rate: ['rate', 0.1, 20],
    'same-ms': ['sameMs', 100, 999],
    'move-ms': ['moveMs', 100, 999],
  };
  for (const [key, [field, low, high]] of Object.entries(flags)) {
    if (v[key] !== undefined) opts[field] = number(v[key], low, high);
  }
  if (v.out && v.out === v.trace)
    throw new Error('Choose separate report and trace files');
  return opts;
}

function* members(o) {
  for (const cohort of o.cohorts)
    for (const seed of o.seeds)
      for (const hz of o.rates)
        for (let i = 0; i < o.participants; i++)
          yield { ...o, cohort, seed, hz, participant: o.participant + i };
}

function collect(opts) {
  const runs = [];
  const file = v.trace ? openSync(v.trace, 'w') : undefined;
  try {
    for (const player of members(opts)) {
      const stream = (kind) => (data) =>
        writeSync(
          file,
          JSON.stringify({ run: runs.length, kind, ...data }) + '\n',
        );
      if (file !== undefined)
        Object.assign(player, {
          onEdge: stream('edge'),
          onPlan: stream('plan'),
          onAction: stream('action'),
          onEntry: stream('entry'),
        });
      runs.push(runMobileCareer(player));
    }
  } finally {
    if (file !== undefined) closeSync(file);
  }
  return runs;
}
function main() {
  if (v.help) return console.log(help());
  const inputs = settings();
  const careers = collect(inputs);
  const field = mobileField(careers);
  if (v.out)
    writeFileSync(
      v.out,
      JSON.stringify({ inputs, ticksPerSecond: MOBILE_HZ, field, careers }) +
        '\n',
    );
  console.log(mobileReport(field));
}
main();
