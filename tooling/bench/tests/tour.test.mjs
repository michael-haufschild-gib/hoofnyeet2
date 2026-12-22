import assert from 'node:assert/strict';
import test from 'node:test';
import { replay } from '../../../packages/core/src/index.ts';
import {
  nextSpecial,
  specialReady,
} from '../../../games/fury/src/sim/combat/charge.ts';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { profileFiles } from '../fury/files.mjs';
import { profileScenario, checkProfileReference } from '../fury/scenario.mjs';

// The tour spends on the first incoming threat. A refunded draw can fire again.
function checkSpecials(tour, presses) {
  const due = [];
  const moves = tour.stops.map(() => []);
  const observer = {
    ...furySim,
    step(s, actions, events) {
      if (
        specialReady(s) &&
        s.enemies.some((e) => e.kind !== 'vip' && !e.crossed && e.d <= 270)
      ) {
        const id = nextSpecial(s);
        due.push([s.step + 1, id]);
        moves[s.stop].push(id);
      }
      furySim.step(s, actions, events);
    },
  };
  const { events, mismatch } = replay(observer, tour.replay);
  assert.equal(mismatch, null);
  const fired = events
    .filter(([, e]) => e.type === 'special' && e.stage === 'fire')
    .map(([tick, e]) => [tick, e.id]);
  assert.deepEqual(
    presses.map(([tick]) => tick),
    due.map(([tick]) => tick),
  );
  assert.deepEqual(fired, due);
  assert.deepEqual(
    tour.stops.map((row) => row.moves),
    moves,
  );
}

void test('the complete tour visits all 24 stops with earned choices and charges a laser on the way', () => {
  const tour = profileScenario('tour');
  assert.equal(tour.opening.stop, 0);
  assert.equal(tour.opening.route.length, 24);
  assert.equal(tour.stops.length, 24);
  assert.deepEqual(
    tour.stops.map((row) => row.place),
    tour.opening.route,
  );
  assert.ok(
    tour.stops.every(
      (row) =>
        row.start < row.wave && row.wave < row.boss && row.boss < row.clear,
    ),
  );
  assert.equal(tour.stops[0].perks.length, 0);
  assert.ok(tour.stops.at(-1).perks.length >= 23);
  assert.ok(tour.stops[23].clear < tour.end);
  const special = tour.replay.inputs.filter(([, press]) => press === 'S');
  assert.equal(
    tour.stops.findIndex((row) => row.perks.includes('vows')),
    12,
  );
  checkSpecials(tour, special);
  assert.deepEqual(
    [...new Set(tour.stops.flatMap((row) => row.moves))],
    [
      'copter',
      'quake',
      'trojan',
      'napalm',
      'dung',
      'bovine',
      'runaway',
      'gavel',
      'cluck',
      'orbital',
    ],
  );
  assert.equal(tour.stops.filter((row) => row.moves.length >= 2).length, 24);
  assert.deepEqual(tour.stops[0].moves, ['copter', 'quake', 'copter']);
  assert.equal(tour.stops.flatMap((row) => row.moves).length, special.length);
  assert.ok(tour.stops[19].moves.includes('orbital'));
});

void test('a backdrop borrowed during the pick counts once at its first actual use in the next arena', () => {
  const data = {
    marks: {
      app: 1,
      title: 3,
      play: 4,
      control0Draw: 9,
      control0Presented: 10,
      wave: 16,
    },
    rows: [[0, 0, 0, 0, 0, 0, 0, 45]],
    resources: [
      ['/entry-aaaaaaaa.js', 0, 2, 339, 39, 85, 'script', 200],
      ['/barn.webp', 4, 5, 330, 30, 30, 'fetch', 200],
      ['/spare.webp', 5, 7, 320, 20, 20, 'fetch', 200],
      ['/next.webp', 26, 27, 360, 60, 60, 'fetch', 200],
      ['/next.webp', 32, 33, 0, 60, 60, 'fetch', 200],
    ],
    assets: [
      ['read', '/barn.webp', 9],
      ['decode', '/next.webp', 27, 31],
      ['upload', '/next.webp', 31, 35],
      ['read', '/next.webp', 38],
      ['read', '/next.webp', 40],
    ],
    events: [
      [3, 'phase', 'wave', 16],
      [6, 'phase', 'clear', 21],
      [8, 'phase', 'pick', 24],
      [9, 'phase', 'travel', 30],
      [18, 'phase', 'intro', 34],
      [30, 'phase', 'wave', 44],
    ],
  };
  const files = [
    ['/entry-bbbbbbbb.js', 32, 77],
    ['/barn.webp', 30, 30],
    ['/spare.webp', 20, 20],
    ['/next.webp', 60, 60],
  ].map(([name, wire, bytes]) => ({ name, wire, bytes }));
  const { dependencies } = profileFiles(data, files);
  const next = dependencies.find((row) => row.name === '/next.webp');
  assert.equal(next.requests, 2);
  assert.equal(next.bytes, 60);
  assert.equal(next.wire, 60);
  assert.deepEqual(
    [next.fetched, next.decoded, next.uploaded, next.used],
    ['1.pick', '1.travel', '2.intro', '2.intro'],
  );
  const unused = dependencies.find((row) => row.name === '/spare.webp');
  assert.equal(unused.used, null);
  assert.equal(unused.fetched, '1.setup');
  const code = dependencies.find((row) => row.name === '/entry-aaaaaaaa.js');
  assert.equal(code.release, '/entry-bbbbbbbb.js');
  assert.equal(code.bytes, 77);
  assert.equal(code.wire, 32);
  assert.equal(code.fetched, 'title');
  assert.equal(
    dependencies.find((row) => row.name === '/barn.webp').used,
    '1.frame',
  );
});

void test('a comparison rejects different press ticks and a changed equipped save before opening a browser', () => {
  const route = profileScenario('resume-stop08');
  const reference = JSON.parse(JSON.stringify(route));
  assert.deepEqual(checkProfileReference([route], [reference]), [
    'resume-stop08',
  ]);
  const altered = structuredClone(reference);
  altered.replay.inputs[0][0]++;
  assert.throws(
    () => checkProfileReference([route], [altered]),
    /resume-stop08.*inputs/,
  );
  const equipped = structuredClone(reference);
  equipped.options.resume.perks.pop();
  assert.throws(
    () => checkProfileReference([route], [equipped]),
    /resume-stop08.*options/,
  );
  assert.throws(
    () => checkProfileReference([route], []),
    /No unique reference for resume-stop08/,
  );
  assert.throws(
    () => checkProfileReference([route], [reference, reference]),
    /No unique reference for resume-stop08/,
  );
});

void test('live comparisons keep the same route but cannot substitute a recorded tap', () => {
  const live = profileScenario('live');
  const scripted = profileScenario('first');
  assert.deepEqual(checkProfileReference([live], [live]), ['live']);
  assert.throws(
    () => checkProfileReference([live], [{ ...scripted, name: 'live' }]),
    /live.*inputs/,
  );
});
