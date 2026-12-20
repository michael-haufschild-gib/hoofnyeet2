import assert from 'node:assert/strict';
import test from 'node:test';
import { hashSeed } from '../../../../packages/core/src/index';
import { entryTime } from '../../src/sim/chart/compose';
import { castResidents } from '../../src/sim/chart/residents';
import {
  bossAt,
  realmName,
  standardRoute,
  type RealmId,
} from '../../src/sim/content/realms';
import { actorDef, type ActorId } from '../../src/sim/content/roster';
import { isSprung, partnerOf, venueAt } from '../../src/sim/content/venues';
import {
  composeEscort,
  createFury,
  stepFury,
  tapFury,
} from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, FuryEvent, Note } from '../../src/sim/types/types';
import { playFury, stepOnce } from '../support/fury-bot';

const ROUTE = standardRoute();
const LOCALS = ['bearer', 'tandem', 'spring', 'bellows'];
const PLACES = [
  'Black Ribbon Farm',
  'The Icing Chapel',
  'Coffin Wheel',
  'Toe Tag Alps',
  'Egg Cup Nebula',
  'Dead Man’s Flume',
  'Burial at Cistern',
  'Last Rites Diner',
  'Ash Wednesday',
  'The Last Squawk',
  'The Family Crypt',
  'High Noon Wake',
  'Brenda’s Brood',
  'Shellac Falls',
  'The Claw Arcade',
  'Air Mail Canyon',
  'The Yolk Belt',
  'Secondhand Souls',
  'The Egg Wash',
  'Omelette Dome',
  'The First Chicken',
  'Mothercluck Hall',
  'The Birth Canal',
  'The Crack of Dawn',
];

function local(n: Note) {
  return LOCALS.includes(n.kind);
}

function chart(
  seed: number,
  stop: number,
  wave: number,
  elapsed = 0,
  route = ROUTE,
) {
  const resume = { ...createFury({ seed }).checkpoint, stop };
  const s = createFury({ seed, resume, route });
  s.phase = 'lull';
  s.wave = wave;
  s.step = elapsed;
  s.levelStep = elapsed;
  s.grid.zero += elapsed * STEP;
  s.since = elapsed * STEP - 1;
  stepFury(s);
  return s;
}

void test('the first Sun closes the unaltered twelve stamps and the next two tours have their own locations', () => {
  assert.equal(ROUTE.length, 24);
  assert.equal(new Set(ROUTE).size, 24);
  for (const [i, id] of ROUTE.slice(0, 12).entries()) {
    assert.deepEqual(venueAt(ROUTE, i), {
      id,
      level: i + 1,
      title: realmName(id),
      resident: null,
      physics: null,
    });
    assert.equal(chart(711, i, 0).chart.some(local), false);
  }
  const physics: Record<string, number[]> = {};
  const actors = new Set<ActorId>();
  for (const [i, title] of PLACES.entries()) {
    const here = venueAt(ROUTE, i + 12);
    assert.equal(here.level, i + 13);
    assert.equal(here.title, title);
    assert.equal(here.id, ROUTE[(i + 12) % 24]);
    if (i < 12) assert.equal(realmName(here.id), title);
    const { resident } = here;
    if (!resident || !here.physics) assert.fail('no company for ' + title);
    (physics[here.physics] ??= []).push(here.level);
    assert.equal(partnerOf(resident.actor), resident.partner);
    actors.add(resident.actor);
    if (resident.partner) actors.add(resident.partner);
  }
  assert.deepEqual(physics, {
    press: [13, 14, 20, 23, 26, 27, 32, 35],
    lift: [15, 17, 18, 21, 24, 25, 29, 30, 34],
    gust: [16, 19, 22, 28, 31, 33, 36],
  });
  assert.equal(actors.size, 42);
  assert.equal(partnerOf('sheep'), null);
  assert.equal(isSprung('piggy'), false);
  const cells = new Set<string>();
  for (const actor of actors) {
    const { art, name } = actorDef(actor);
    if (!('sheet' in art)) assert.fail(actor);
    assert.ok(name.length > 4, actor);
    assert.equal(isSprung(actor), art.sheet === 'sprung');
    cells.add(art.sheet + ' ' + art.cell);
  }
  assert.equal(cells.size, 42);
});

void test('a short route books the clock’s actual company without moving its Sun or booking the same overtime shift every lap', () => {
  const route: RealmId[] = ['clock', 'candy', 'moon'];
  assert.deepEqual(venueAt(route, 3), venueAt(ROUTE, 23));
  assert.deepEqual(venueAt(route, 6), venueAt(ROUTE, 35));
  assert.equal(bossAt(route, 3).actor, 'cuckoo');
  assert.equal(bossAt(route, 5).actor, 'blueSun');
  assert.equal(bossAt(route, 8).actor, 'brenda');
  assert.equal(venueAt(route, 8).title, 'The Yolk Belt');
  assert.equal(venueAt([], 0).title, 'Borrowed Farm');
  const visits = new Set<string>();
  for (let i = 3; i < 12; i++) {
    const here = venueAt(route, i * 3);
    assert.equal(here.id, i % 2 ? 'noon' : 'clock');
    if (!here.resident || !here.physics)
      assert.fail('the overtime act got away');
    visits.add([here.level, here.resident.actor, here.physics].join('/'));
  }
  assert.ok(visits.size >= 4);
  const seen = new Set<ActorId>();
  for (let seed = 0; seed < 20; seed++) {
    const s = chart(seed, 3, 0, 0, route);
    for (const note of s.chart.filter(local)) seen.add(note.actor);
    s.chart.length = 0;
    composeEscort(s);
    assert.equal(s.chart.some(local), false);
    assert.equal(
      s.chart.some((n) => n.lift),
      false,
    );
  }
  assert.deepEqual([...seen], ['wakeUp']);
});

function fromWave(s: FuryState) {
  return s.chart.map((n) => ({
    ...n,
    at: Math.round((n.at - s.time) * 1e6),
    lead: Math.round((n.lead ?? 0) * 1e6),
  }));
}

void test('Again preserves every cast slot, launch and tether across long clocks and both waves of the changed worlds', () => {
  for (let stop = 12; stop < 60; stop++) {
    const seed = 1014 + stop;
    for (let wave = 0; wave < 2; wave++) {
      assert.deepEqual(
        fromWave(chart(seed, stop, wave, 151557)),
        fromWave(chart(seed, stop, wave, 0)),
        'level ' + (stop + 1),
      );
    }
  }
});

function checkLink(notes: Note[], first: Note, beat: number) {
  const pair = notes.filter((n) => n.link === first.link);
  assert.equal(pair.length, 2);
  const second = pair.find((n) => n !== first);
  if (!second) assert.fail('missing second partner');
  assert.equal(first.side, second.side);
  assert.equal(first.v, second.v);
  assert.equal(partnerOf(first.actor), second.actor);
  const beats = Math.abs(second.at - first.at) / beat;
  assert.ok(beats >= 0.49 && beats <= 1.01, String(beats));
}

function checkResidents(notes: Note[], beat: number) {
  for (const n of notes) {
    assert.equal(n.cloak, false);
    assert.equal(n.hp, 1);
    assert.equal(n.size, 1);
    assert.equal(n.wait, false);
    assert.equal(n.ammo, 0);
    assert.ok(n.v > 0 && n.v <= 340);
    if (n.kind === 'tandem') checkLink(notes, n, beat);
    else assert.equal(n.link, undefined);
  }
}

void test('each changed stop books genuine walk-ins at readable speed, keeps hats visible and fields its act in most shows', () => {
  for (let stop = 12; stop < 48; stop++) {
    const { resident } = venueAt(ROUTE, stop);
    if (!resident) assert.fail('empty booking');
    let booked = 0;
    for (let seed = 1; seed <= 32; seed++) {
      const count = [0, 1].map((wave) => {
        const s = chart(seed, stop, wave);
        const locals = s.chart.filter(local);
        checkResidents(locals, s.grid.beat);
        assert.ok(
          locals.every(
            (n) => n.kind === resident.kind && entryTime(n) > s.time,
          ),
        );
        return locals.length;
      });
      if (count[0] || count[1]) booked++;
    }
    assert.ok(
      booked >= 28,
      'level ' + (stop + 1) + ' only booked ' + booked + ' runs',
    );
  }
});

void test('a Bellows can lead a real volley on a spare beat but stays put when the lane is occupied', () => {
  for (const crowded of [true, false]) {
    const s = chart(711, 15, 0);
    const template = s.chart.find((n) => n.kind === 'grunt');
    if (!template) assert.fail('no foot soldier');
    const base = {
      ...template,
      v: 310,
      hard: true,
      hp: 1,
      size: 1,
      cloak: false,
    };
    const thrower: Note = {
      ...base,
      at: 4,
      side: -1,
      kind: 'thrower',
      actor: 'octoChef',
      ammo: 3,
    };
    const at = 4 + 1.5 * s.grid.beat;
    const marcher: Note = {
      ...base,
      at,
      side: 1,
      kind: 'grunt',
      actor: 'stamp',
    };
    const lineup = [thrower, marcher];
    if (crowded)
      lineup.push({
        ...base,
        side: -1,
        at: at + 0.5 * s.grid.beat,
        kind: 'bomber',
        actor: 'tnt',
      });
    castResidents(s, lineup, lineup, 4);
    assert.equal(marcher.side, crowded ? 1 : -1);
    assert.equal(marcher.actor, 'gloveYeti');
    assert.equal(marcher.at, at);
    assert.equal(marcher.hard, true);
    assert.equal(thrower.ammo, 3);
    assert.equal(lineup.length, crowded ? 3 : 2);
  }
});

for (const [seed, finish] of [
  [2, 'kick'],
  [8, 'trick'],
] as const)
  void test(`seed ${seed} pops a live Alps round with the kicked glove and earns a faster ${finish} route to the boss`, () => {
    const resume = { ...createFury({ seed }).checkpoint, stop: 15 };
    const s = createFury({ seed, resume });
    // Alternating at eight taps per second keeps the volley live. A perfect
    // route reaches the boss sooner with either direct or trick finishes.
    const out: FuryEvent[] = [];
    while (s.phase !== 'boss' && s.phase !== 'dead' && s.time < 50) {
      out.push(...stepOnce(s));
      if (s.step % 15 === 0) tapFury(s, s.step % 30 === 0 ? 1 : -1);
    }
    const pop = out.find((ev) => ev.type === 'stage' && ev.action === 'pop');
    if (!pop || pop.type !== 'stage') assert.fail('no shot popped');
    const volley = out.find((ev) => ev.type === 'shot' && ev.uid === pop.uid);
    const glove = out.find((ev) => ev.type === 'kill' && ev.uid === pop.source);
    const kill = out.find((ev) => ev.type === 'kill' && ev.uid === pop.uid);
    if (
      !volley ||
      !glove ||
      !kill ||
      glove.type !== 'kill' ||
      kill.type !== 'kill'
    )
      assert.fail('missing owner, glove or shot');
    assert.ok(out.indexOf(volley) < out.indexOf(pop));
    assert.equal(glove.actor, 'gloveYeti');
    assert.equal(glove.cause, 'kick');
    assert.equal(kill.kind, 'shot');
    assert.equal(kill.cause, 'drive');
    assert.equal(kill.chain, 2);
    assert.equal(s.phase, 'boss');

    const fast = createFury({ seed, resume });
    const quick = playFury(fast, (game) => game.phase === 'boss', 50);
    assert.equal(fast.phase, 'boss');
    assert.ok(fast.step < s.step);
    assert.ok(
      quick.some(
        (e) =>
          e.type === 'kill' && e.actor === 'gloveYeti' && e.cause === finish,
      ),
    );
  });

void test('a daily seeded visit and its checkpoint replay book the same painting and cast after leaving a gust stage', () => {
  const seed = hashSeed('fury-daily:2026-12-18');
  const resume = { ...createFury({ seed }).checkpoint, stop: 15 };
  const onward = createFury({ seed, resume });
  playFury(onward, (s) => s.stop === 16, 80);
  assert.equal(onward.stop, 16);
  assert.equal(onward.wind, undefined);
  const again = createFury({ seed, resume: onward.checkpoint });
  for (const game of [onward, again]) {
    while (game.phase === 'intro' && game.step - game.levelStep < 180)
      stepFury(game);
    assert.equal(game.phase, 'wave');
    assert.equal(game.wind, undefined);
    assert.equal(venueAt(game.route, game.stop).title, 'Egg Cup Nebula');
  }
  assert.deepEqual(fromWave(onward), fromWave(again));
});

void test('a reversed tour keeps the correct resident, colour key and physics through all twenty-four overtime shifts', () => {
  const reversed = [...ROUTE].reverse();
  for (let lap = 0; lap < 27; lap++) {
    for (const [slot, id] of reversed.entries()) {
      const stop = lap * reversed.length + slot;
      const standard = lap * ROUTE.length + ROUTE.indexOf(id);
      assert.deepEqual(venueAt(reversed, stop), venueAt(ROUTE, standard));
    }
  }
});
