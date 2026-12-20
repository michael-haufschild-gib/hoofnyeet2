import assert from 'node:assert/strict';
import test from 'node:test';
import { scuff } from '../../src/sim/combat/carry';
import { kickable } from '../../src/sim/combat/kick';
import { placeEnemy } from '../../src/sim/combat/paths';
import { STEP, STRIKE } from '../../src/sim/tuning';
import { specialCost } from '../../src/sim/types/special';
import type { Enemy, FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';
import { venueTick, stageWave, venueEvents } from './venue-run';

function at(s: FuryState, d: number, side: Side = 1) {
  return marchingSheep(s, STEP + (d - STRIKE) / 200, side);
}

function local(
  s: FuryState,
  d: number,
  kind: Enemy['kind'],
  actor: Enemy['actor'],
) {
  const e = at(s, d);
  e.kind = kind;
  e.actor = actor;
  return e;
}

void test('a pallbearer drops one lid on GOOD, earns one extra hit on PERFECT and two more with a clean second-lap drive', () => {
  for (const [d, slipped, extra] of [
    [120, false, 0],
    [92, true, 1],
    [92, false, 3],
  ] as const) {
    const s = stageWave(13);
    if (slipped) scuff(s, 1);
    const pig = local(s, d, 'bearer', 'pallboar');
    pig.hard = true;
    const crowd = at(s, d + 80);
    const events = venueTick(s, 'R');
    assert.equal(s.tally.hits, 1);
    assert.equal(s.tally.kills, 1);
    const grade = d === 92 ? 'perfect' : 'good';
    assert.equal(events.find((ev) => ev.type === 'kill')?.grade, grade);
    assert.deepEqual(
      events.filter((ev) => ev.type === 'launch'),
      [{ type: 'launch', uid: pig.uid, kind: 'drive', side: 1 }],
    );
    assert.deepEqual(venueEvents(events), [
      {
        type: 'stage',
        action: 'carry',
        source: pig.uid,
        uid: pig.uid,
        side: 1,
        x: d,
        y: 0,
      },
    ]);
    assert.equal(s.missiles.length, 1);
    assert.equal(s.missiles[0]?.actor, 'coffinLid');
    assert.equal(s.missiles[0]?.pierce, s.mods.pierce + extra);
    assert.equal(s.missiles[0]?.big, extra === 3);
    for (let i = 0; i < 10; i++) events.push(...venueTick(s));
    assert.equal(s.tally.kills, 2);
    const drive = events.find((e) => e.type === 'kill' && e.uid === crowd.uid);
    assert.ok(drive?.type === 'kill');
    assert.equal(drive.cause, 'drive');
    assert.equal(drive.chain, 2);
  }
});

void test('splash after a good toast kick keeps its one tray launch and detonates at the original contact', () => {
  const s = stageWave(17);
  s.muts = ['volatile'];
  const toast = local(s, 120, 'bearer', 'guardToast');
  at(s, 203);
  const events = venueTick(s, 'R');
  assert.deepEqual(
    s.missiles.map((m) => [m.uid, m.actor]),
    [[toast.uid, 'eggTray']],
  );
  assert.deepEqual(
    events.filter((ev) => ev.type === 'blast'),
    [{ type: 'blast', x: 120, y: 40, r: 105 }],
  );
  assert.equal(s.tally.kills, 2);
});

function mints(s: FuryState, d: number) {
  const first = local(s, 100, 'tandem', 'goldMint');
  first.link = 7;
  const second = local(s, d, 'tandem', 'debtMint');
  second.link = 7;
  return { first, second };
}

void test('a connected mint pulls only its visible live mate for one drive kill at the mate’s actual position', () => {
  const s = stageWave(14);
  const { first, second } = mints(s, 245);
  const other = local(s, 200, 'tandem', 'debtMint');
  other.link = 3;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), [
    {
      type: 'stage',
      action: 'yank',
      source: first.uid,
      uid: second.uid,
      x: 245,
      y: 0,
      side: 1,
    },
  ]);
  assert.deepEqual(
    out
      .filter((ev) => ev.type === 'kill')
      .map((ev) => [ev.uid, ev.cause, ev.chain]),
    [
      [first.uid, 'kick', 1],
      [second.uid, 'drive', 2],
    ],
  );
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [other.uid],
  );
  assert.equal(s.tally.hits, 1);
});

void test('the cord misses offstage, opposite and absent partners and a tin hat rings once instead of giving a kill', () => {
  for (const mode of ['far', 'left', 'absent', 'hat']) {
    const s = stageWave(14);
    const { second } = mints(s, mode === 'far' ? 305 : 226);
    if (mode === 'left') second.side = -1;
    if (mode === 'absent') s.enemies.pop();
    if (mode === 'hat') second.hard = true;
    const out = venueTick(s, 'R');
    assert.equal(s.tally.kills, 1, mode);
    assert.deepEqual(venueEvents(out), [], mode);
    assert.deepEqual(
      out.filter((ev) => ev.type === 'clang').map((ev) => ev.uid),
      mode === 'hat' ? [second.uid] : [],
      mode,
    );
  }
});

void test('a cleave or Rampage launches both partners and their cord gives only the rear body extra reach', () => {
  for (const mode of ['cleave', 'rage']) {
    const s = stageWave(14);
    const { first, second } = mints(s, 120);
    s.mods.cleave = mode === 'cleave';
    if (mode === 'rage') s.meter.until = 2;
    const out = venueTick(s, 'R');
    assert.deepEqual(
      venueEvents(out).map((e) => [e.action, e.source, e.uid]),
      [['yank', first.uid, second.uid]],
    );
    assert.equal(s.tally.hits, 1);
    assert.equal(s.tally.kills, 2);
    assert.equal(s.missiles.length, 2);
    assert.deepEqual(
      s.missiles.map((m) => m.end),
      [400, 510],
    );
    assert.deepEqual(
      out.filter((ev) => ev.type === 'kill').map((ev) => ev.chain),
      [1, 1],
    );
  }
});

void test('a spring kick becomes one harmless hat across the pony and one optional body-rate swat', () => {
  const s = stageWave(15);
  const mole = local(s, 120, 'spring', 'graveMole');
  mole.hard = true;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), [
    {
      type: 'stage',
      action: 'spring',
      source: mole.uid,
      uid: mole.uid,
      side: 1,
      x: 120,
      y: 0,
    },
  ]);
  assert.equal(out.find((ev) => ev.type === 'hit')?.kind, 'spring');
  assert.deepEqual(
    out.filter((ev) => ev.type === 'flip'),
    [{ type: 'flip', uid: mole.uid, side: 1, coins: 3 }],
  );
  assert.equal(s.enemies[0], mole);
  assert.equal(mole.actor, 'velvetHat');
  assert.equal(mole.kind, 'pinata');
  assert.equal(mole.flips, 0);
  assert.equal(mole.hard, false);
  assert.equal(mole.path.type, 'arc');
  assert.equal(s.tally.kills, 0);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.tally.coins, 3);
  assert.equal(kickable(s, mole, 1), false);
  while (s.time < mole.path.at + 0.93 * mole.path.span && s.step < 120)
    venueTick(s);
  assert.equal(kickable(s, mole, -1), true);
  const claimed = venueTick(s, 'L');
  assert.equal(s.tally.kills, 1);
  assert.equal(s.tally.coins, 4);
  assert.equal(s.tally.hits, 2);
  assert.equal(claimed.find((ev) => ev.type === 'kill')?.points, 220);
  assert.deepEqual(s.enemies, []);
});

void test('an abandoned wind-up egg can bonk without costing a heart or holding the next wave hostage', () => {
  const s = stageWave(25);
  const chicken = local(s, 120, 'spring', 'springChicken');
  const out = venueTick(s, 'R');
  assert.equal(chicken.actor, 'bareEgg');
  assert.equal(s.phase, 'lull');
  for (let tick = 0; tick < 110; tick++) out.push(...venueTick(s));
  assert.deepEqual(
    out.filter((ev) => ev.type === 'bonk'),
    [{ type: 'bonk', uid: chicken.uid, side: -1 }],
  );
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.tally.coins, 3);
});

function lob(s: FuryState, d: number) {
  const e = local(s, d, 'shot', 'tomato');
  e.path = { type: 'lob', span: 1, apex: 125 };
  placeEnemy(e, s.time);
  return e;
}

void test('a squeezed glove pops the nearer real round without returning it or inventing a hit on the owner', () => {
  const s = stageWave(16);
  const glove = local(s, 120, 'bellows', 'gloveYeti');
  const owner = local(s, 255, 'thrower', 'octoChef');
  const farther = lob(s, 241);
  const shot = lob(s, 192);
  shot.owner = owner.uid;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), [
    {
      type: 'stage',
      action: 'pop',
      source: glove.uid,
      uid: shot.uid,
      x: 192,
      y: 161,
      side: 1,
    },
  ]);
  assert.deepEqual(
    out.filter((ev) => ev.type === 'kill').map((ev) => [ev.uid, ev.cause]),
    [
      [glove.uid, 'kick'],
      [shot.uid, 'drive'],
    ],
  );
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [owner.uid, farther.uid],
  );
  assert.equal(owner.hp, 1);
  assert.equal(s.tally.hits, 1);
});

void test('a real PERFECT return in the same cleave beats Bellows and never doubles the owner kill', () => {
  const s = stageWave(16);
  s.mods.cleave = true;
  local(s, 102, 'bellows', 'gloveYeti');
  const owner = local(s, 255, 'thrower', 'octoChef');
  lob(s, 114).owner = owner.uid;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), []);
  assert.deepEqual(
    out.filter((ev) => ev.type === 'kill').map((ev) => ev.cause),
    ['kick', 'kick', 'return'],
  );
  assert.equal(s.tally.kills, 3);
});

void test('a charged move killing the whole cast grants no launches, cords, extra change or gusts', () => {
  const s = stageWave(16);
  s.tally.hits = specialCost(s.stop);
  mints(s, 110);
  local(s, 92, 'bellows', 'gloveYeti');
  local(s, 100, 'bearer', 'pallboar');
  local(s, 103, 'spring', 'graveMole');
  const out = venueTick(s, 'S');
  assert.equal(s.tally.kills, 5);
  assert.equal(s.tally.hits, specialCost(s.stop));
  assert.deepEqual(s.tally.lastSpecial, {
    atHit: specialCost(s.stop),
    uses: 1,
  });
  assert.deepEqual(
    out.filter((ev) => ev.type === 'kill').map((ev) => ev.cause),
    Array.from({ length: 5 }, () => 'special'),
  );
  assert.deepEqual(venueEvents(out), []);
  assert.deepEqual(s.missiles, []);
});

void test('a long Rampage sweep leaves an unseen prop attached until its porter walks onto the phone', () => {
  const s = stageWave(13);
  s.mods.reach = 1.25;
  s.meter.until = 4;
  const porter = local(s, 315, 'bearer', 'pallboar');
  assert.equal(kickable(s, porter, 1), false);
  const first = venueTick(s, 'R');
  assert.deepEqual(venueEvents(first), []);
  assert.equal(s.tally.hits, 0);
  for (let i = 0; i < 50; i++) venueTick(s);
  const second = venueEvents(venueTick(s, 'R'));
  assert.deepEqual(
    second.map((ev) => ev.action),
    ['carry'],
  );
  assert.equal(second[0]?.uid, porter.uid);
});

void test('a real bee sting can still take an untinned replacement without dropping cargo, snaring a partner or feeding a prize', () => {
  const s = stageWave(13);
  s.mods.bees = true;
  at(s, 104, -1);
  const pig = local(s, 142, 'bearer', 'pallboar');
  const out = venueTick(s, 'L');
  assert.deepEqual(
    out.filter((e) => e.type === 'bees'),
    [{ type: 'bees', uid: pig.uid, side: 1 }],
  );
  assert.deepEqual(venueEvents(out), []);
  assert.equal(s.tally.kills, 2);
});
