import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { FuryPreview } from '../../src/preview';
import { defaultFurySave } from '../../src/save/save';
import { openingChart } from '../../src/sim/chart/opening';
import { standardRoute, type RealmId } from '../../src/sim/content/realms';
import type { ActorId } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import { optionsFor, planRun } from '../../src/ui/selection';
import { prepareFury } from '../../src/view/context';
import { PARTS } from '../../src/view/players/directory';
import {
  actorPath,
  costumePath,
  stopArt,
} from '../../src/view/players/program';
import { openingRoom } from '../opening/sound-room';
import { recordFury, specialBot } from '../support/fury-bot';

const RIOT = '/arcade/riot.webp';
const WINGS = '/arcade/cast/wingnuts.webp';
const CHASE = [RIOT, WINGS];
const ROUTE = standardRoute();

for (const tutorial of [false, 'hints', true] as const) {
  void test(`Farm preview and Play with tutorial=${tutorial} claim only the chase sheets the two waves can use`, async (t) => {
    const options = { seed: 11, tutorial };
    const { audio, requests } = await openingRoom(t, 128);
    const preview = new FuryPreview(audio, 'mobile');
    preview.select(options, { music: true, effects: true });
    await setImmediate();
    const before = requests.filter((path) => CHASE.includes(path));
    const start = prepareFury(audio, options);
    preview.clear();
    const { art } = await start;
    try {
      const booked = tutorial === true ? CHASE : [];
      assert.deepEqual(before, booked);
      assert.deepEqual(
        requests.filter((path) => CHASE.includes(path)),
        booked,
      );
      assert.deepEqual(
        CHASE.filter((path) => art.ready(path)),
        booked,
      );
      assert.equal(art.ready(actorPath('goose')), true);
      const at = requests.length;
      for (const path of [RIOT, WINGS, '/art/sprites/goose.webp'] as const) {
        if (!art.ready(path)) {
          assert.equal(audio.files.encoded(path), null);
          continue;
        }
        audio.files.bitmap(path)?.close();
        assert.equal(audio.files.bitmap(path), null);
        assert.equal((await audio.files.redecode(path)).width, 128);
      }
      const death = recordFury(
        options,
        () => {},
        (s) => s.phase === 'dead',
      );
      const resume = death.state.checkpoint;
      const seen = new Set<ActorId>();
      const run = recordFury(
        { ...options, resume, retry: 'death' },
        (s, act) => {
          for (const enemy of s.enemies) seen.add(enemy.actor);
          specialBot(s, act);
        },
        (s) => s.phase === 'clear',
      );
      assert.equal(run.state.phase, 'clear');
      assert.equal(run.state.checkpoint.tries, 1);
      assert.ok((run.state.tally.lastSpecial?.uses ?? 0) > 0);
      assert.equal(seen.has('fireGoose'), tutorial === true);
      assert.ok(seen.has('baler') && seen.has('panicEgg'));
      for (const actor of seen) {
        assert.ok(art.ready(actorPath(actor)), actor);
        const parts = PARTS.get(actor);
        if (parts) assert.ok(art.ready(costumePath(parts.page)), actor);
      }
      assert.equal(requests.length, at);
    } finally {
      art.dispose();
    }
  });
}

void test('a hidden lesson preview gives up both sheets before Free Play and Candy recovers its own cake on travel', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const save = defaultFurySave();
  const mix = { music: true, effects: true };
  preview.select(optionsFor(planRun('fresh', save, 11), save), mix);
  await setImmediate();
  assert.equal(audio.files.bitmap(WINGS)?.width, 128);
  assert.equal(audio.files.bitmap(RIOT)?.width, 128);
  preview.clear();
  assert.equal(audio.files.encoded(WINGS), null);
  assert.equal(audio.files.encoded(RIOT), null);
  const at = requests.length;
  const free = optionsFor(planRun({ freeLevel: 1 }, save, 11), save);
  preview.select(free, mix);
  await setImmediate();
  const start = prepareFury(audio, free);
  preview.clear();
  const { art } = await start;
  try {
    const arrivals = () => requests.slice(at).filter((p) => CHASE.includes(p));
    assert.deepEqual(arrivals(), []);
    await art.reserveStop(ROUTE, 1, 11);
    assert.deepEqual(arrivals(), [RIOT]);
    assert.equal(art.ready(RIOT), false);
    await art.prepareStop(ROUTE, 1, undefined, 'travel', 11, false);
    assert.equal(art.ready(actorPath('cake')), true);
    assert.deepEqual(arrivals(), [RIOT]);
  } finally {
    art.dispose();
  }
});

function checkFirstStop(route: RealmId[]) {
  for (const tutorial of [false, 'hints', true] as const) {
    const s = createFury({ seed: 11, route, tutorial });
    const second = openingChart({ ...s, wave: 1 }, 0);
    const skip =
      route[0] === 'farm' && !second?.some((n) => n.actor === 'fireGoose');
    for (const group of ['opening', 'all', 'travel'] as const) {
      const actors = new Set<ActorId>();
      const booked = stopArt(route, 0, group, actors, s.seed, tutorial);
      const expected = stopArt(route, 0, group, undefined, s.seed);
      if (skip) for (const page of CHASE) expected.delete(page);
      assert.deepEqual(booked, expected);
      if (route[0] === 'farm') {
        assert.equal(actors.has('fireGoose'), !skip);
        assert.ok(actors.has('goose'));
      }
    }
  }
}

void test('only the first Farm changes across all route starts, custom tour lengths, reversals and later laps', () => {
  for (let i = 0; i < ROUTE.length; i++) {
    checkFirstStop([...ROUTE.slice(i), ...ROUTE.slice(0, i)]);
    checkFirstStop(ROUTE.slice(0, i + 1));
  }
  checkFirstStop(['farm', ...ROUTE.slice(1).reverse()]);
  checkFirstStop([...ROUTE, 'farm']);
  for (const route of [ROUTE, ['farm'], ['candy', 'farm']] as const) {
    for (let stop = 1; stop <= 200; stop++) {
      const full = stopArt(route, stop, 'all', undefined, 11);
      assert.deepEqual(stopArt(route, stop, 'all', undefined, 11, false), full);
    }
  }
  const laterFarm = stopArt(ROUTE, 24, 'all', undefined, 11, false);
  assert.deepEqual(
    CHASE.filter((p) => laterFarm.has(p)),
    CHASE,
  );
});
