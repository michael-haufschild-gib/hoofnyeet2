import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  encodeSave,
  InputLogRecorder,
} from '../../../packages/core/src/index.ts';
import {
  defaultFurySave,
  FURY_SAVE,
} from '../../../games/fury/src/save/save.ts';
import { kickable } from '../../../games/fury/src/sim/combat/kick.ts';
import { furySim } from '../../../games/fury/src/sim/def.ts';

import {
  recordFury,
  specialBot,
} from '../../../games/fury/tests/support/fury-bot.ts';

const TUTORIAL = { seed: 11, tutorial: true };
const TRACE_INPUTS = [[515, 'L']];
const FREE_REPLAY = 'daily-2026-12-16';
const NAMED = new Set([
  'tutorial-11',
  'double-thumb-stop11',
  'death-stop08',
  'again-stop08',
  'whiff-stop35',
  'special-777',
  'resume-stop08',
  'resume-stop11',
  'resume-stop12',
  'resume-stop24',
  'resume-stop35',
  'resume-stop36',
  'resume-stop48',
  FREE_REPLAY,
  'reroll-90210',
  'sloppy-2024',
  'perfect-11-l4',
  'perfect-11-l8',
  'perfect-2024-l8',
  'perfect-90210-l8',
]);

function stepInputs(tick, inputs, start, recorder) {
  const batch = [];
  while (inputs[start + batch.length]?.[0] === tick) {
    const value = inputs[start + batch.length][1];
    recorder.input(tick, value);
    batch.push(value);
  }
  return batch;
}

function levelSnapshot(state) {
  const { seed, stop, checkpoint, route, phase, tally, perks } = state;
  return structuredClone({
    seed,
    stop,
    checkpoint,
    route,
    phase,
    score: tally.score,
    perks,
  });
}

function retryLevel(state) {
  return levelSnapshot(
    furySim.create({ seed: state.seed, resume: state.checkpoint }, []),
  );
}

function tourSource() {
  const { inputs, end, state } = recordFury(
    TUTORIAL,
    specialBot,
    (s) =>
      s.stop === s.route.length - 1 &&
      (s.phase === 'pick' || s.phase === 'travel'),
    120 * 60 * 30,
  );
  if (state.phase === 'dead')
    throw new Error('Tour ended early at stop ' + state.stop);
  return { options: TUTORIAL, inputs, end };
}

function stage(stops, state, tick, events) {
  const { stop, route, phase } = state;
  const entry = (stops[stop] ??= {
    start: stop === 0 ? 0 : tick,
    place: route[stop],
    perks: [...state.perks],
    moves: [],
  });
  if (phase === 'wave' || phase === 'boss' || phase === 'clear')
    entry[phase] ??= tick;
  for (const e of events) {
    if (e.type === 'special' && e.stage === 'fire') entry.moves.push(e.id);
  }
}

function landmarks(first, state, events, tick) {
  if (!first.reachable && state.enemies.some((e) => kickable(state, e, e.side)))
    first.reachable = tick;
  if (!first.impact && events.some((e) => e.type === 'hit'))
    first.impact = tick;
  if (!first.boss && state.phase === 'boss') first.boss = tick;
}

/** First opportunity to kick and first impact, calculated by the shipping sim. */
function timeline(options, inputs, end, stops) {
  const events = [];
  const state = furySim.create(options, events);
  const opening = levelSnapshot(state);
  const recorder = new InputLogRecorder(furySim, options, state, events);
  let at = 0;
  const first = { reachable: 0, impact: 0, boss: 0 };
  for (let tick = 1; tick <= end; tick++) {
    const batch = stepInputs(tick, inputs, at, recorder);
    at += batch.length;
    events.length = 0;
    furySim.step(state, batch, events);
    recorder.stepped(tick, state, events);
    if (stops) stage(stops, state, tick, events);
    landmarks(first, state, events, tick);
  }
  return { log: recorder.log(), ...first, opening, state };
}

function source(name) {
  if (name === 'tour') return tourSource();
  if (name === 'live' || name === 'first')
    return { options: TUTORIAL, inputs: TRACE_INPUTS, end: 1500 };
  if (!NAMED.has(name)) throw new Error('Unknown launch path ' + name);
  const path = 'games/fury/tests/golden/fury/' + name + '.json';
  const replay = JSON.parse(readFileSync(path, 'utf8'));
  const { header, inputs, end } = replay;
  if (header.rules !== furySim.rules)
    throw new Error('Recording out of date ' + name);
  return { options: header.options, inputs, end, replay };
}

/** Recreate the save separately. Verify the title chose the right checkpoint before feeding a recorded log. */
export function profileScenario(name) {
  const { options, inputs, end, replay } = source(name);
  const stops = name === 'tour' ? [] : undefined;
  const timelineOfRun = timeline(options, inputs, end, stops);
  const run = options.resume ?? null;
  const save = options.tutorial
    ? null
    : encodeSave(FURY_SAVE, {
        ...defaultFurySave(),
        runs: 1,
        tutorialDone: true,
        run,
      });
  return {
    name,
    options,
    save,
    key: FURY_SAVE.key,
    freeLevel: name === FREE_REPLAY ? 1 : undefined,
    end,
    hz: furySim.hz,
    rules: furySim.rules,
    stops,
    opening: timelineOfRun.opening,
    restart: name === 'death-stop08' ? retryLevel(timelineOfRun.state) : null,
    reachable: timelineOfRun.reachable,
    impact: timelineOfRun.impact,
    boss: timelineOfRun.boss,
    replay: name === 'live' ? undefined : (replay ?? timelineOfRun.log),
  };
}

function workload(scenario) {
  const {
    rules,
    hz,
    freeLevel,
    options,
    opening,
    restart,
    save,
    reachable,
    impact,
    boss,
    end,
    replay,
  } = scenario;
  return {
    rules,
    hz,
    freeLevel,
    options,
    opening,
    restart,
    save: save ? JSON.parse(save) : null,
    inputs: replay?.inputs ?? null,
    reachable,
    impact,
    boss,
    end,
  };
}

/** Reject changes to the workload before comparing launches across builds. */
export function checkProfileReference(paths, previous) {
  return paths.map((path) => {
    const matches = previous.filter((row) => row.name === path.name);
    if (matches.length !== 1)
      throw new Error('No unique reference for ' + path.name);
    const current = workload(JSON.parse(JSON.stringify(path)));
    const baseline = workload(matches[0]);
    const changed = Object.keys(current).filter(
      (key) => !isDeepStrictEqual(current[key], baseline[key]),
    );
    if (changed.length)
      throw new Error(
        'Changed workload for ' + path.name + ' in ' + changed.join(', '),
      );
    return path.name;
  });
}
