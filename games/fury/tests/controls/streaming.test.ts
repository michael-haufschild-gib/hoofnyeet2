import assert from 'node:assert/strict';
import test from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { FURY_SOUNDS } from '../../src/audio/ids';
import { levelSounds, openingSounds } from '../../src/audio/stream';
import { nextSpecial } from '../../src/sim/combat/charge';
import { pickSuper, SUPERS } from '../../src/sim/combat/supers';
import { challengeAt } from '../../src/sim/chart/compose';
import { openingChart } from '../../src/sim/chart/opening';
import { BONUS, PHRASES, RUSHES } from '../../src/sim/chart/phrases';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  realmAt,
  WAVES,
} from '../../src/sim/content/realms';
import { GUESTS, guestShare } from '../../src/sim/gear/tourists';
import { createFury, furyLevel } from '../../src/sim/sim';
import { PARTS } from '../../src/view/players/directory';
import {
  actorPath,
  costumePath,
  headlinerPath,
  stopArt,
} from '../../src/view/players/program';
import { PERK_IDS } from '../../src/sim/types/perk-ids';
import { openingIcons } from '../../src/view/gear/loadout';
import { armedLead, bossBout, bossLaunch } from '../combat/late-cast';

void test('the first tutorial previews both kicks then admits its whole soundtrack without later guests', () => {
  const s = createFury({ seed: 11, tutorial: true });
  const open = openingSounds(s);
  assert.equal(open[0], 'farm');
  assert.ok(open.length < 30);
  assert.equal(new Set(open).size, open.length);
  for (const cue of [
    'whiff',
    'kick-good',
    'kick-perfect',
    'kill-splat',
    'hurt',
    'arrival',
  ] as const)
    assert.ok(
      open.some((id) => id === FURY_CUES.named[cue].sound),
      cue,
    );
  const fight = levelSounds(s);
  assert.deepEqual(fight.slice(0, 2), ['farm', 'boss-act1']);
  assert.equal(new Set(fight).size, fight.length);
  for (const id of [
    'lose',
    'hay-sneeze',
    'unminced',
    'court-flush',
    'fury-bell',
    'omelette',
  ] as const) {
    assert.equal(open.includes(id), false, id);
    assert.ok(fight.includes(id), id);
  }
  for (const id of [
    'shellshock',
    'last-crack',
    'sunny-side',
    'money-shot',
    'ban-hammer',
    'spring-croak',
    'lovelight',
    'boss-act2',
  ] as const)
    assert.equal(fight.includes(id), false, id);
});

void test('a resumed opening takes its own field, free crew, purchased gear and the move held through Again', () => {
  const resume = createFury({
    seed: 11,
    perks: ['beans', 'vows', 'lifering', 'defib'],
  }).checkpoint;
  resume.stop = 21;
  resume.tally.hits = 40;
  resume.tally.lastSpecial = { atHit: 20, uses: 1 };
  const s = createFury({ seed: 11, resume });
  const open = openingSounds(s);
  assert.equal(open[0], 'carnival');
  assert.equal(nextSpecial(s), 'dung');
  for (const id of [
    'gas-spring',
    'goose',
    'organ-windup',
    'gore-ignite',
    'bear-hug',
    'wind',
    'spring-croak',
    'dung-fu',
    'stool-dragon',
  ] as const)
    assert.ok(open.includes(id), id);
  assert.equal(open.includes('sickle'), false);
});

void test('the active company covers both bosses even when the returning guest finishes the whole entrance alone', () => {
  for (let stop = 0; stop < 60; stop++) {
    const { s } = bossBout(stop);
    const loaded = levelSounds(s);
    const hosts = s.enemies.filter((e) => e.kind === 'boss');
    for (const boss of hosts) {
      const all = { ...s, enemies: [boss] };
      const ahead = FURY_CUES.ahead?.(all, s.time - 1, s.time + 5) ?? [];
      for (const { cue } of ahead) {
        const sound = FURY_CUES.named[cue].sound;
        assert.ok(
          loaded.some((id) => id === sound),
          boss.actor + ' ' + cue,
        );
      }
    }
    // Catalogue a release separately, even on a bill with no thrown weapon.
    const { s: volley, host } = armedLead(stop);
    const shot = bossLaunch(volley, host);
    const rule = FURY_CUES.on.shot;
    if (!rule) throw new Error('Missing volley cue');
    const ev = { type: 'shot', uid: shot.uid, owner: host.uid } as const;
    const at = { cue: 'shot', key: 'volley', whenS: 0 };
    const plan = planCue(rule, ev, volley, at, stream(11, 'volley', stop));
    assert.ok(
      loaded.some((id) => id === plan?.sound),
      host.actor,
    );
  }
});

void test('the tour covers the active recordings except the superseded flip, including all ten special attacks', () => {
  const s = createFury({ seed: 11, perks: [...PERK_IDS] });
  const heard = new Set<string>();
  for (let stop = 0; stop < 120; stop++) {
    s.stop = stop;
    s.tally.lastSpecial = { atHit: 20 * stop, uses: stop };
    for (const id of levelSounds(s)) heard.add(id);
  }
  assert.deepEqual(
    FURY_SOUNDS.filter((id) => !heard.has(id)),
    ['flip'],
  );
});

void test('a second lap lift and the first four active venue mechanisms are ready on the first entrant', () => {
  const run = createFury({ seed: 11 }).checkpoint;
  const s = createFury({ seed: 11, resume: { ...run, stop: 48 } });
  const clips = openingSounds(s);
  assert.ok(clips.includes('up-yours'));
  assert.ok(clips.includes('snaps'));
  assert.ok(openingSounds(s, 12).includes('overbite'));
  assert.ok(openingSounds(s, 13).includes('pull-out'));
  assert.ok(openingSounds(s, 15).includes('air-biscuit'));
});

void test('only the nine newest distinct icons compete with launch, including a promoted crew member', () => {
  const icons = openingIcons([...PERK_IDS, 'beans', 'beans']);
  assert.equal(icons.length, 9);
  assert.equal(icons[0], '/arcade/gear/beans.webp');
  assert.equal(icons[1], '/arcade/gear/wig.webp');
  assert.equal(icons.at(-1), '/arcade/gear/salvage.webp');
  assert.equal(icons.includes('/arcade/gear/long.webp'), false);
});

void test('the first Farm drawing list covers both scripted waves and every procedural grunt without the late tourists', () => {
  const s = createFury({ seed: 11, tutorial: true });
  const paths = stopArt(s.route, 0, 'opening');
  const realm = realmAt(s.route, 0);
  const company = new Set(realm.cast.grunt);
  for (const wave of [0, 1]) {
    const at = { ...s, wave };
    const { tier } = challengeAt(furyLevel(at), at.grid.beat);
    const roles = PHRASES.filter((phrase) => phrase.tier <= tier).flatMap(
      ({ hits }) => hits.map(({ role }) => role),
    );
    assert.deepEqual([...new Set(roles)], ['grunt']);
    const notes = openingChart(at, 0) ?? [];
    assert.equal(notes.length, wave === 0 ? 11 : 3);
    for (const { actor } of notes) company.add(actor);
  }
  assert.ok(company.has('fireGoose'));
  for (const actor of company) {
    assert.ok(paths.has(actorPath(actor)), actor);
    const parts = PARTS.get(actor);
    if (parts) assert.ok(paths.has(costumePath(parts.page)), parts.page);
  }
  assert.equal(paths.has(actorPath('roastRunner')), false);
  assert.equal(paths.has(costumePath('coach')), false);
  const fight = stopArt(s.route, 0);
  for (const path of paths) assert.ok(fight.has(path), path);
  for (const id of ['eggatha', 'rooster', 'buck', 'groom'] as const)
    assert.equal(fight.has(actorPath(id)), false, id);
  assert.equal(fight.has(costumePath('parade')), false);
  for (const id of ['goose', 'sheep', 'baler', 'panicEgg'] as const)
    assert.ok(fight.has(actorPath(id)), id);
  assert.ok(fight.has(headlinerPath('baler')));
  const short = stopArt(['farm', 'candy'], 0);
  const sun = stopArt(['farm'], 0);
  assert.deepEqual(short, fight);
  assert.ok(sun.has(headlinerPath('sun')));
  for (const path of [
    actorPath('tnt'),
    actorPath('piggy'),
    costumePath('hotseat'),
    costumePath('nightshift'),
  ]) {
    assert.equal(fight.has(path), false, path);
    assert.ok(sun.has(path), path);
    assert.ok(stopArt(s.route, 1).has(path), path);
    assert.ok(stopArt(s.route, 24).has(path), path);
  }
});

void test('the first five stops admit tourists with the same portraits and costumes their waves and escorts can draw', () => {
  const s = createFury({ seed: 11 });
  for (let stop = 0; stop < 5; stop++) {
    const realm = realmAt(s.route, stop);
    const guests = guestShare(furyLevel({ ...s, stop, wave: WAVES })) > 0;
    assert.equal(guests, stop === 4);
    const paths = stopArt(s.route, stop);
    for (const actor of GUESTS[realm.id]) {
      assert.equal(paths.has(actorPath(actor)), guests, actor);
      const parts = PARTS.get(actor);
      if (parts)
        assert.equal(paths.has(costumePath(parts.page)), guests, parts.page);
    }
  }
});

void test('later Farm and Candy revivals carry the billed portraits and rounds without their original solo pictures', () => {
  const { route } = createFury({ seed: 11 });
  for (const stop of [24, 25, 48, 49]) {
    const paths = stopArt(route, stop);
    const retired = realmAt(route, stop).boss;
    assert.equal(paths.has(actorPath(retired)), false, retired);
    for (const billed of [bossAt(route, stop), plusOneAt(route, stop)]) {
      if (!billed) assert.fail('Missing guest at stop ' + stop);
      assert.ok(paths.has(actorPath(billed.actor)), billed.actor);
      assert.ok(paths.has(headlinerPath(billed.actor)), billed.actor);
      assert.ok(paths.has(actorPath(bossAmmo(billed.actor))), billed.actor);
    }
  }
});

void test('the first three stops keep shared VIP costume pieces and portraits with another part to play', () => {
  const s = createFury({ seed: 11 });
  for (const stop of [0, 1, 2]) {
    // Even at the slowest music setting, an escort can only lower this ceiling.
    const level = furyLevel({ ...s, stop, wave: WAVES - 1 });
    const { tier } = challengeAt(level, 1);
    const choices = [...PHRASES, ...RUSHES, BONUS].filter(
      (p) => p.tier <= tier,
    );
    assert.equal(
      choices.some((p) => p.hits.some((hit) => hit.role === 'vip')),
      false,
    );
    const paths = stopArt(s.route, stop);
    assert.ok(paths.has(costumePath('boudoir')));
    for (const page of ['hotseat', 'nightshift'] as const)
      assert.equal(paths.has(costumePath(page)), stop > 0, page);
    assert.equal(paths.has(actorPath('rescue')), false);
    assert.equal(paths.has(actorPath('smooch')), false);
    assert.equal(paths.has(actorPath('stork')), stop === 2);
  }
  assert.equal(actorPath('stork'), actorPath('dachshund'));
  const after = stopArt(s.route, 3);
  for (const id of ['rescue', 'smooch', 'stork'] as const)
    assert.ok(after.has(actorPath(id)), id);
});

void test('the local boot joins every stop where AUTO can fire it, including the first unlock', () => {
  const { route } = createFury({ seed: 11 });
  for (let stop = 0; stop < route.length; stop++) {
    const realm = realmAt(route, stop);
    const path = '/arcade/stomp-' + realm.id + '.webp';
    const weapons = SUPERS.map((_, used) => pickSuper(stop, used));
    assert.equal(
      stopArt(route, stop).has(path),
      weapons.includes('boot'),
      path,
    );
  }
});
