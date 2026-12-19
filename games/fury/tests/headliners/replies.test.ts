import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { startRampage } from '../../src/sim/combat/slay';
import type { Remains } from '../../src/view/players/fall';
import { FightPurse } from '../../src/view/controls/purse';
import { directCombat } from '../../src/view/director';
import { stageKnockout } from '../../src/view/players/knockout';
import type { Show } from '../../src/view/show';
import { COUNTER_FLIGHT, sendItBack } from '../../src/view/headliners/counter';
import { Acts } from '../../src/view/gear/acts';
import { stagePin } from '../../src/view/openers/first/cameo';
import { playButtons } from '../combat/entrants';
import { sparringRing } from './rehearsal';
import { wound } from '../../src/sim/combat/blast';
import { hasAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

void test('a blast without a hoof signal earns one full recoil from each headliner and settles back into its wounded idle', () => {
  for (let stop = 0; stop < 36; stop++) {
    const { s, host } = bossBout(stop);
    if (!hasAct(host.actor)) assert.fail(host.actor);
    bossLaunch(s, host);
    const watching = new HeadlinerPerformance(host.actor);
    const late = new HeadlinerPerformance(host.actor);
    watching.update(s, host, s.time);
    stepOnce(s);
    assert.equal(wound(s, host, 2, 'blast', 'good'), false);
    assert.equal(host.hp, host.maxHp - 2);
    watching.update(s, host, s.time);
    for (const elapsed of [0.13, 0.45]) {
      const time = s.time + elapsed;
      watching.update(s, host, time);
      late.update(s, host, time);
      if (elapsed < 0.2)
        assert.notDeepEqual(watching.pose.local, late.pose.local, host.actor);
      else assert.deepEqual(watching.pose.local, late.pose.local, host.actor);
    }
  }
});

void test('a held hoof arriving before a slow frame keeps its authored pose and does not react twice to the same point of damage', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  const act = new HeadlinerPerformance('jaws');
  const expected = new HeadlinerPerformance('jaws');
  act.update(s, host, s.time);
  stepOnce(s);
  act.hit(s.time, 'hoof');
  expected.hit(s.time, 'hoof');
  wound(s, host, 1, 'kick', 'perfect');
  for (let i = 0; i < 17; i++) stepOnce(s);
  act.update(s, host, s.time + STEP);
  expected.update(s, host, s.time + STEP);
  assert.deepEqual(act.pose.local, expected.pose.local);
});

void test('the shoe sends a real cake back to its moving owner on either side and a mistimed kick never does', (t) => {
  for (const [seed, distance] of [
    [10, 98],
    [11, 98],
    [11, 74],
  ] as const) {
    const span = seed === 10 ? 290 : 520;
    const show = sparringRing(t, span);
    const { cast, lane, pony } = show;
    const { s, host } = bossBout(1, seed);
    const shot = bossLaunch(s, host);
    for (let i = 0; i < 180 && shot.d > distance; i++) stepOnce(s);
    cast.update(s, s.time, STEP, span);
    const boss = stagePin(lane, host.actor);
    const hp = host.hp;
    const { side } = shot;
    const caught = distance === 98;
    let released = 0;
    for (const ev of playButtons(s, side === 1 ? 'R' : 'L')) {
      if (ev.type === 'kick') cast.blows.expect(ev);
      if (ev.type === 'hit') cast.contact(pony, s, ev);
      if (ev.type === 'kill' && ev.uid === shot.uid)
        cast.blows.after(ev.uid, () => {
          const body = cast.take(shot.uid, true);
          if (!body) throw new Error('Lost the counter shot');
          released++;
          if (!caught) {
            assert.equal(body.recipient, undefined);
            body.player?.view.destroy({ children: true });
            return;
          }
          const target = body.recipient;
          if (!target) throw new Error('No target for a perfect return');
          assert.equal(target.view, boss);
          sendItBack(show, body, target, side);
          const disc = stagePin(lane, 'counter round');
          const cake = stagePin(disc, 'riposte');
          assert.equal(cake.x, body.x);
          assert.equal(cake.y, body.y);
          show.extras.update(COUNTER_FLIGHT * 0.5);
          assert.notEqual(cake.x, body.x);
          boss.x += side * 12;
          boss.rotation += 0.14;
          const targetPoint = { x: 0, y: 0 };
          target.aim(targetPoint);
          const impact = disc.toLocal(targetPoint, boss);
          assert.ok(targetPoint.y < target.contact.y - 24);
          show.extras.update(COUNTER_FLIGHT * 0.5 + 0.001);
          assert.ok(Math.hypot(cake.x - impact.x, cake.y - impact.y) < 0.05);
          assert.equal(show.sounds.at(-1), 'smack');
          assert.equal(stagePin(disc, 'counter impact').visible, true);
          show.extras.update(0.19);
          assert.equal(cake.destroyed, true);
          assert.equal(lane.getChildByLabel('counter round'), null);
        });
    }
    cast.update(s, s.time, STEP, span);
    assert.equal(host.hp, hp - (caught ? 1 : 0));
    assert.equal(released, 0);
    cast.blows.update(s.time + 0.06, span);
    assert.equal(released, 1);
  }
});

function counterStage(t: TestContext) {
  const stage = sparringRing(t, 290);
  const { lane } = stage;
  const flung: string[] = [];
  const machinery = new Acts(lane);
  const purse = new FightPurse();
  const tickets: number[] = [];
  const noop = () => {};
  const show = {
    ...stage,
    machinery,
    roll: () => 0.5,
    stage: {
      ...stage.stage,
      closeUp: () => true,
      closingAge: COUNTER_FLIGHT,
      shake: noop,
      scenery: {},
    },
    pads: { splash: noop },
    hud: { purse },
    kills: 0,
    popups: { award: noop },
    gore: {
      corpse: (body: Remains) => {
        flung.push(body.player?.view.label ?? 'sprite');
        body.player?.view.destroy({ children: true });
      },
      spray: noop,
      giblets: noop,
      stain: noop,
      offal: { book: () => null },
    },
    arena: {
      tag: noop,
      knockLater: noop,
      crowd: { splash: noop },
      props: { smash: () => [] },
      radar: { clock: (side: number) => tickets.push(side) },
    },
    front: { carry: () => false, follow: noop },
  } as unknown as Show;
  t.after(() => {
    machinery.clear();
    purse.destroy({ children: true });
  });
  return { ...stage, show, flung, tickets, purse };
}

function launchCopter(t: TestContext, seed: number) {
  const castmates = counterStage(t);
  const { show, cast, lane } = castmates;
  const { s, host } = bossBout(1, seed);
  const hp = host.hp;
  s.tally.hits = 15;
  s.tally.lastSpecial = { atHit: 10, uses: 2 };
  for (let tick = 1; tick <= 195; tick++) {
    const events = tick === 40 ? playButtons(s, 'S') : stepOnce(s);
    const throwPie = events.find((ev) => ev.type === 'shot');
    if (throwPie) {
      assert.equal(s.meter.special?.id, 'copter');
      directCombat(show, s, throwPie);
      cast.update(s, s.time, STEP, 290);
      const pie = stagePin(lane, 'cake');
      const { x, y } = pie;
      const before = s.tally.score;
      for (const ev of stepOnce(s)) {
        if (ev.type === 'hit' || ev.type === 'kill') directCombat(show, s, ev);
      }
      assert.equal(host.hp, hp);
      assert.equal(s.tally.score - before, 60);
      assert.equal(cast.where(throwPie.uid), null);
      return { ...castmates, pie, x, y, side: host.side };
    }
    cast.update(s, s.time, STEP, 290);
  }
  throw new Error('Missing opening pie');
}

void test('the Meat Copter cuts the same pie at release on either wing and leaves cream dripping from the moving teeth', (t) => {
  for (const seed of [10, 11]) {
    const { lane, extras, flung, pie, x, y, side, sounds } = launchCopter(
      t,
      seed,
    );
    const jaws = stagePin(lane, 'jaws');
    const cut = stagePin(lane, 'interception');
    const wake = stagePin(cut, 'cut');
    assert.equal(stagePin(cut, 'cake'), pie);
    assert.equal(pie.x, x);
    assert.equal(pie.y, y);
    assert.equal(stagePin(jaws, 'loaded').visible, false);
    assert.ok(side * (wake.x - x) < -25);
    assert.deepEqual(flung, []);
    assert.deepEqual(sounds, ['kill-shot']);
    extras.update(0.05);
    assert.ok(side * (pie.x - x) > 0);
    assert.ok(pie.y >= y);
    assert.equal(stagePin(cut, 'crumbs').visible, true);
    extras.update(0.08);
    assert.equal(pie.visible, false);
    const icing = stagePin(cut, 'icing');
    const drop = stagePin(icing, 'drip');
    assert.equal(icing.visible, true);
    const at = icing.x;
    jaws.x += side * 12;
    extras.update(0);
    assert.ok(Math.abs(icing.x - at - side * 12) < 0.01);
    const dy = drop.y;
    extras.update(0.21);
    assert.ok(drop.y > dy + 9);
    assert.equal(wake.visible, false);
    extras.update(0.32);
    assert.equal(pie.destroyed, true);
    assert.equal(cut.destroyed, true);
    assert.equal(jaws.destroyed, false);
  }
});

void test('a ten-tick hitch keeps the Sun’s own disc in the burst and a reset removes both the disc and the splash', (t) => {
  const { cast, extras, lane, show, flung } = counterStage(t);
  const { s, host } = bossBout(11);
  const shot = bossLaunch(s, host);
  const born = s.step;
  for (let i = 0; i < 10; i++) stepOnce(s);
  cast.update(s, s.time, 10 * STEP, 290);
  const sun = lane
    .getChildrenByLabel('sun')
    .find((item) => item !== cast.headliner(host.uid));
  assert.equal(cast.atMuzzle(shot.uid, born + 12), true);
  assert.equal(cast.atMuzzle(shot.uid, born + 13), false);
  s.tally.hits = 15;
  s.tally.lastSpecial = { atHit: 10, uses: 2 };
  for (const ev of playButtons(s, 'S'))
    if (ev.type === 'hit' || ev.type === 'kill') directCombat(show, s, ev);
  const cut = stagePin(lane, 'interception');
  assert.equal(stagePin(cut, 'sun'), sun);
  assert.equal(cut.getChildByLabel('icing', true), null);
  extras.update(0.05);
  assert.deepEqual(flung, []);
  extras.clear();
  assert.equal(sun?.destroyed, true);
  assert.equal(cut.destroyed, true);
  assert.equal(cast.headliner(host.uid)?.destroyed, false);
});

void test('one Rampage kick returns both toasts and leaves the untouched eggs to burst at the pony', (t) => {
  const { cast, pony, lane, extras, show, flung } = counterStage(t);
  const { s, host } = bossBout(17, 820);
  const first = bossLaunch(s, host);
  const guest = s.enemies.find((e) => e.actor === 'blender');
  if (!guest) throw new Error('Missing Blender');
  const before = guest.hp;
  startRampage(s, 9);
  for (let i = 0; i < 180 && first.d > 98; i++) stepOnce(s);
  cast.update(s, s.time, STEP, 290);
  const hp = host.hp;
  for (const ev of playButtons(s, 'L')) {
    if (ev.type === 'kick') cast.blows.expect(ev);
    if (ev.type === 'hit') cast.contact(pony, s, ev);
    if (ev.type === 'kill') stageKnockout(show, ev, s);
  }
  assert.equal(host.hp, hp - 2);
  cast.update(s, s.time, STEP, 290);
  cast.blows.update(s.time + 0.06, 290);
  const rounds = lane.getChildrenByLabel('counter round');
  assert.equal(rounds.length, 2);
  assert.deepEqual(flung, []);
  extras.update(COUNTER_FLIGHT + 0.001);
  for (const round of rounds)
    assert.equal(stagePin(round, 'counter impact').visible, true);
  extras.update(0.2);
  for (let i = 0; i < 175; i++) {
    for (const ev of stepOnce(s))
      if (ev.type === 'kill' && ev.kind === 'shot') stageKnockout(show, ev, s);
    cast.update(s, s.time, STEP, 290);
  }
  assert.equal(guest.hp, before);
  assert.equal(lane.getChildrenByLabel('counter round').length, 0);
  assert.equal(flung.length, 2);
});

void test('a winning return banks both kills and waits for contact before cracking the jaw with no speed ticket over its eyes', (t) => {
  const { cast, pony, lane, extras, sounds, show, tickets, purse } =
    counterStage(t);
  const { s, host } = bossBout(1);
  const shot = bossLaunch(s, host);
  host.hp = 1;
  for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
  cast.update(s, s.time, STEP, 290);
  const boss = stagePin(lane, host.actor);
  const events = playButtons(s, shot.side === 1 ? 'R' : 'L');
  assert.equal(s.phase, 'clear');
  let payout = 0;
  for (const ev of events) {
    if (ev.type === 'kick') cast.blows.expect(ev);
    if (ev.type === 'hit') cast.contact(pony, s, ev);
    if (ev.type === 'kill') {
      payout += ev.points;
      stageKnockout(show, ev, s);
    }
  }
  assert.deepEqual(tickets, []);
  assert.equal(s.tally.score - purse.score(s), payout);
  cast.update(s, s.time, STEP, 290);
  cast.blows.update(s.time + 0.06, 290);
  const round = stagePin(lane, 'riposte');
  const x = round.x;
  extras.update(0);
  assert.equal(round.x, x);
  extras.update(COUNTER_FLIGHT - 0.01);
  assert.notEqual(round.x, x);
  assert.equal(cast.headliner(host.uid), boss);
  assert.equal(sounds.filter((cue) => cue === 'boss-wind').length, 1);
  assert.equal(sounds.includes('boss-crack'), false);
  cast.blows.update(s.time + 0.06 + COUNTER_FLIGHT, 290);
  extras.update(0.02);
  assert.equal(sounds.filter((cue) => cue === 'boss-crack').length, 1);
  assert.equal(cast.headliner(host.uid), null);
  assert.equal(boss.visible, true);
  extras.clear();
  assert.equal(round.destroyed, true);
  assert.equal(boss.destroyed, true);
  extras.update(1);
  assert.equal(sounds.includes('boss-pop'), false);
  assert.equal(sounds.includes('boss-slam'), false);
});
