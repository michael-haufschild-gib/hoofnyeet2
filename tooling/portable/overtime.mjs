import assert from 'node:assert/strict';
import { core, furySim, importGameSource } from './runtime.mjs';
import { compare, reference } from './parity/replay.mjs';
import { run } from './parity/execute.mjs';

const seed = 9;
const { pityCap, standardRoute } = await importGameSource(
  'games/fury/src/sim/content/realms.ts',
);
const first = furySim.create({ seed }, []).checkpoint;
const losses = [0, 1, 2, 3, 4, 5, 6, 12];
const recovery = [2, 2, 3, 3, 4, 4, 4, 4];
const standard = [2, 2, 3, 3, 3, 3, 3, 3];
const cases = new Map([
  [36, [3, 3, 4, 4, 5, 5, 6, 6]],
  [37, recovery],
  [38, recovery],
  [39, recovery],
  [40, standard],
  [48, standard],
  [49, [2, 2, 2, 2, 2, 2, 2, 2]],
]);

function die(level, attempt, resume) {
  const options =
    attempt === 1 ? { seed, resume } : { seed, resume, retry: 'death' };
  const header = {
    format: 1,
    game: furySim.id,
    hz: furySim.hz,
    rules: furySim.rules,
    options,
  };
  const state = furySim.create(structuredClone(options), []);
  const hearts = cases.get(level)[attempt - 1];
  assert.equal(state.pony.hearts, hearts);
  assert.equal(state.pony.maxHearts, hearts);
  assert.equal(state.checkpoint.tries, attempt - 1);
  assert.equal(state.goTick, attempt === 1 ? undefined : 426);
  const out = [];
  for (let i = 0; i < 20 * furySim.hz && state.phase !== 'dead'; i++) {
    out.length = 0;
    furySim.step(state, [], out);
  }
  assert.equal(state.phase, 'dead');
  const proposed = { header, inputs: [], end: state.step, checks: [] };
  const js = reference(proposed);
  assert.equal(core.stateHash(state), core.stateHash(js.state));
  assert.equal(js.summary.deaths, 1);
  assert.equal(js.state.checkpoint.tries, attempt);
  assert.equal(js.state.checkpoint.pending, 426);
  const log = { ...proposed, checks: js.checks, summary: js.summary };
  return { level, attempt, hearts, log, next: js.state.checkpoint };
}

/** Continue the same checkpoint through five consecutive natural deaths. */
export function overtimeLogs() {
  const result = [];
  for (const level of [37, 38, 39, 40]) {
    let resume = { ...first, stop: level - 1 };
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { next, ...entry } = die(level, attempt, resume);
      result.push(entry);
      resume = next;
    }
  }
  return result;
}

/** The recorded corpus does not exhaust every retry tier. Check both sides of each transition. */
export function overtimeCheck() {
  const stops = [33, 34, 35, 36, 44];
  const commands = [
    'local J=require("./js")',
    'local game=require("./game_def").furySim',
    'local realms=require("./game_content_realms")',
    'local cp=game.create({seed=' + seed + '},J.new(0)).checkpoint',
    'local short=realms.standardRoute()',
    'J.resize(short,11)',
    'for _,stop in ipairs({' +
      stops.join(',') +
      '}) do print(realms.pityCap(short,stop)) end',
    'for _,level in ipairs({' + [...cases.keys()].join(',') + '}) do',
    '    for _,n in ipairs({' + losses.join(',') + '}) do',
    '        local entry=table.clone(cp)',
    '        entry.stop=level-1 entry.tries=n',
    '        local state=game.create({seed=' +
      seed +
      ',resume=entry},J.new(0))',
    '        assert(state.pony.hearts==state.pony.maxHearts)',
    '        print(state.pony.hearts)',
    '    end',
    'end',
  ];
  const observed = run(commands.join('\n')).map(Number);
  const route = standardRoute().slice(0, 11);
  const short = stops.map((stop) => pityCap(route, stop));
  assert.deepEqual(short, [1, 1, 1, 1, 0]);
  assert.deepEqual(observed.splice(0, short.length), short);
  for (const [level, expected] of cases) {
    const js = losses.map(
      (tries) =>
        furySim.create(
          { seed, resume: { ...first, tries, stop: level - 1 } },
          [],
        ).pony.hearts,
    );
    assert.deepEqual(js, expected, 'JS level ' + level);
    assert.deepEqual(
      observed.splice(0, losses.length),
      expected,
      'Luau level ' + level,
    );
  }
  assert.equal(observed.length, 0);
  const trials = overtimeLogs().map(({ level, attempt, hearts, log }) => {
    const row = compare('level-' + level + '-attempt-' + attempt, log);
    return { level, attempt, hearts, ticks: row.end, windows: row.windows };
  });
  return { seed, losses, openings: Object.fromEntries(cases), short, trials };
}
