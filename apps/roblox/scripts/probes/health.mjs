import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { compareText } from '../../../../tooling/portable/source.mjs';
import { tree, repo, home, json, pretty } from '../sources.mjs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { report } = tree();
import {
  furySim,
  importGameSource,
} from '../../../../tooling/portable/runtime.mjs';
import { literal } from '../../../../tooling/portable/parity/names.mjs';
const { FURY_SAVE } = await importGameSource('games/fury/src/save/save.ts');
const { bankFuryRun, furyOutcome } = await importGameSource(
  'games/fury/src/progress.ts',
);
const exercises = [];
const peak = {},
  evidence = {},
  visits = new Set(),
  events = new Set(),
  cast = {},
  reports = [];
let ticks = 0,
  edges = 0;
function high(key, value, name, tick) {
  if (!(key in peak) || value > peak[key]) {
    peak[key] = value;
    evidence[key] = { name, tick };
  }
}
function replay(name) {
  const file = json(join(repo, 'games/fury/tests/golden/fury', name));
  const eventsNow = [],
    history = [],
    fly = [],
    words = [],
    residents = {};
  const s = furySim.create(file.header.options, eventsNow);
  const opening = file.header.options;
  const free = name.startsWith('daily-');
  const initial = { ...FURY_SAVE.fresh(), run: opening.resume ?? null };
  const rows = [];
  let save = initial;
  let i = 0;
  for (let tick = 0; tick <= file.end; tick++) {
    const actions = [];
    if (tick > 0) {
      while (file.inputs[i]?.[0] === tick) actions.push(file.inputs[i++][1]);
      eventsNow.length = 0;
      furySim.step(s, actions, eventsNow);
      ticks++;
    }
    edges += actions.length;
    census({ name, tick, actions, eventsNow, s, residents });
    pressure({ name, tick, actions, history });
    save = observe({
      eventsNow,
      save,
      s,
      free,
      rows,
      tick,
      fly,
      words,
    });
    effects(name, tick, fly, words);
  }
  assert.equal(i, file.inputs.length, name);
  assert.equal(s.tally.score, file.summary.score, name);
  exercises.push({
    name,
    initial,
    opening,
    free,
    inputs: file.inputs,
    endTick: file.end,
    rows,
    score: file.summary.score,
  });
  reports.push({
    name,
    end: file.end,
    stops: Object.keys(residents).map(Number),
  });
}
for (const row of report.stamp.logs) replay(row.name);
assert.equal(ticks, report.totals.ticks);
assert.equal(events.size, report.totals.recordedEventTypes);
const plus = (n, amount) => Math.ceil((n + amount) / 4) * 4;
const pools = {
  actors: plus(peak.actors, 12),
  loot: plus(peak.flight84, 4),
  popups: plus(peak.notes54, 4),
  effects: 32,
};
const counts = {
  graph: report.graphDigest,
  ticks,
  edges,
  events: [...events].sort(compareText),
  peak,
  pools,
  evidence,
  levels: visits.size,
  reports,
};
counts.cast = Object.fromEntries(
  Object.entries(cast).map(([level, actors]) => [
    level,
    [...actors].sort(compareText),
  ]),
);
writeFileSync(join(home, 'work/health.json'), pretty(counts));
writeSummary({
  ticks,
  edges,
  events: events.size,
  peak,
  pools,
  levels: visits.size,
});
const { FOOTWORK } = await importGameSource('games/fury/src/sim/footwork.ts');
const { moveTargets } = await importGameSource(
  'games/fury/src/ui/moves/rehearsal.ts',
);
const targets = Object.fromEntries(
  FOOTWORK.map((figure) => [figure.code, moveTargets(figure)]),
);
const x = { scripts: exercises, events: counts.events, pools, ticks, targets };
writeFileSync(
  join(home, 'work/exercises.luau'),
  'local J=require("./cli/Fury/shared/js")\nreturn ' +
    literal(JSON.parse(JSON.stringify(x))) +
    '\n',
);

function census({ name, tick, actions, eventsNow, s, residents }) {
  high('edges', actions.length, name, tick);
  high('events', eventsNow.length, name, tick);
  high('enemies', s.enemies.length, name, tick);
  high('missiles', s.missiles.length, name, tick);
  high('actors', s.enemies.length + s.missiles.length, name, tick);
  const stop = String(s.stop);
  const actors = (cast[stop] ??= new Set());
  for (const e of s.enemies) actors.add(e.actor);
  for (const e of s.missiles) actors.add(e.actor);
  visits.add(s.stop);
  residents[stop] = true;
}
function pressure({ name, tick, actions, history }) {
  if (actions.length) history.push([tick, actions.length]);
  while (history.length && history[0][0] <= tick - 30) history.shift();
  if (actions.length)
    high(
      'edges30',
      history.reduce((n, row) => n + row[1], 0),
      name,
      tick,
    );
}
function mark(ev, tick, fly, words) {
  if (ev.type === 'kill') fly.push(tick);
  if (
    [
      'kill',
      'hit',
      'kick',
      'block',
      'special',
      'super',
      'combo',
      'hurt',
    ].includes(ev.type)
  )
    words.push(tick);
}
function effects(name, tick, fly, words) {
  while (fly.length && fly[0] <= tick - 84) fly.shift();
  while (words.length && words[0] <= tick - 54) words.shift();
  high('flight84', fly.length, name, tick);
  high('notes54', words.length, name, tick);
}

function observe({ eventsNow, save, s, free, rows, tick, fly, words }) {
  for (const ev of eventsNow) {
    events.add(ev.type);
    const result = furyOutcome(ev);
    if (result && !free) {
      save = bankFuryRun(save, s, result === 'death');
      rows.push({ tick, save });
    }
    mark(ev, tick, fly, words);
  }
  return save;
}
