import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { costumePath } from '../../src/view/players/program';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { STEP } from '../../src/sim/tuning';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { stageKnockout } from '../../src/view/players/knockout';
import type { Show } from '../../src/view/show';
import { playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import {
  findPerformer,
  rehearseOpening,
  sparringRing,
} from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

void test('the filter takes the live sheep on either side and the rear glove cradles the sooty lamb at the real barrel', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 5]) {
    const { body, play, player, e } = mount(25, seed, 290);
    play(0.39);
    const drum = findPerformer(body, 'exhaust fan');
    const lamb = findPerformer(body, 'sheep');
    assert.equal(drum.visible, true);
    assert.equal(lamb.parent?.parent, drum.parent);
    const first = drum.parent?.rotation;
    play(0.52);
    assert.ok(Math.abs((drum.parent?.rotation ?? 0) - (first ?? 0)) > 2);
    const bite = drum.toLocal({ x: 0, y: 0 }, lamb);
    assert.ok(Math.hypot(bite.x, bite.y) < 38);
    play(0.65);
    assert.equal(lamb.visible, false);
    assert.equal(findPerformer(body, 'left floss').tint, 0x62576f);
    play(0.96);
    const glove = findPerformer(body, 'rear knuckles');
    const round = findPerformer(body, 'loaded');
    assert.equal(drum.visible, false);
    assert.equal(findPerformer(body, 'left floss').visible, false);
    assert.equal(findPerformer(round, 'soot lamb').visible, true);
    assert.ok(Math.abs(glove.x - round.x - 38 * e.side) < 1);
    assert.ok(Math.abs(glove.y - round.y - 21) < 1);
    assert.deepEqual([round.x, round.y], [player.muzzle.x, player.muzzle.y]);
  }
});

function release(t: TestContext, stop: number, seed: number, span: number) {
  const show = sparringRing(t, span);
  const { cast, lane } = show;
  const { s, host } = bossBout(stop, seed);
  while ((s.step + 1) * STEP < host.next) stepOnce(s);
  cast.update(s, host.next, STEP, span);
  const boss = findPerformer(lane, 'sugar');
  const held = findPerformer(boss, 'loaded');
  const face = findPerformer(held, 'soot lamb');
  const helmet = lane
    .getChildrenByLabel('tin helmet')
    .find((item) => item.x * host.side > 0);
  const hat = helmet && [helmet.x, helmet.y, helmet.scale.y];
  const part = lane.toLocal({ x: 0, y: 0 }, face);
  const x = lane.toLocal({ x: 0, y: 0 }, held);
  const shot = bossLaunch(s, host);
  assert.equal(shot.actor, 'boiledOrb');
  assert.equal(shot.owner, host.uid);
  assert.equal(shot.path.type === 'lob' && shot.path.flight, 'ricochet');
  cast.fire(s, host.uid, shot.uid);
  cast.enter(s, shot.uid, span);
  cast.update(s, s.time, STEP, span);
  const flying = findPerformer(lane, 'boiledOrb');
  const cloud = findPerformer(flying, 'soot lamb');
  const handoff = lane.toLocal({ x: 0, y: 0 }, cloud);
  assert.equal(held.visible, false);
  assert.equal(flying.visible, true);
  assert.ok(Math.hypot(flying.x - x.x, flying.y - x.y) < 0.002);
  assert.ok(Math.hypot(handoff.x - part.x, handoff.y - part.y) < 1);
  return { show, s, host, boss, flying, shot, helmet, hat, cloud };
}

void test('the ricochet keeps its face from the glove to the hoof and a real PERFECT knocks it back into the moving planet', (t) => {
  for (const [seed, span] of [
    [11, 290],
    [5, 465],
  ] as const) {
    const { show, s, host, boss, flying, shot, cloud } = release(
      t,
      25,
      seed,
      span,
    );
    const { cast, lane, pony } = show;
    const from = cloud.rotation;
    for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
    cast.update(s, s.time, STEP, span);
    assert.equal(flying.parent, lane);
    assert.notEqual(cloud.rotation, from);
    const health = host.hp;
    const events = playButtons(s, shot.side === 1 ? 'R' : 'L');
    const ring = {
      ...show,
      kills: 0,
      pads: { splash() {} },
      popups: { award() {} },
      roll: () => 0.5,
    } as unknown as Show;
    for (const ev of events) {
      if (ev.type === 'kick') cast.blows.expect(ev);
      if (ev.type === 'hit') cast.contact(pony, s, ev);
      if (ev.type === 'kill' && ev.uid === shot.uid) stageKnockout(ring, ev, s);
    }
    cast.update(s, s.time, STEP, span);
    assert.equal(host.hp, health - 1);
    cast.blows.update(s.time + 0.06, span);
    assert.equal(ring.kills, 1);
    assert.equal(findPerformer(lane, 'riposte'), flying);
    const start = flying.x;
    show.extras.update(COUNTER_FLIGHT / 2);
    assert.ok((flying.x - start) * shot.side > 0);
    boss.x += 12 * host.side;
    show.extras.update(COUNTER_FLIGHT / 2 + 0.001);
    const impact = lane.toLocal(
      { x: 0, y: 0 },
      findPerformer(boss, 'angry planet'),
    );
    assert.ok(Math.hypot(flying.x - impact.x, flying.y - impact.y) < 16);
    assert.equal(show.sounds.at(-1), 'smack');
    show.extras.update(0.2);
    assert.equal(cloud.destroyed, true);
  }
});

void test('the armour on each repeated visit follows the lamb out of the barrel without moving the helmet', (t) => {
  for (const span of [290, 465]) {
    const { show, helmet, hat, flying } = release(t, 49, 11, span);
    if (!helmet || !hat) assert.fail('Missing plated smog');
    assert.equal(helmet.parent, show.lane);
    assert.equal(flying.tint, 0xbfd8ff);
    for (const [i, value] of [helmet.x, helmet.y, helmet.scale.y].entries())
      assert.ok(Math.abs(value - (hat[i] ?? 0)) < 0.002);
  }
});

void test('the factory stamps the loaded lamb face on the plated wall and packs the same face for every shot', async (t) => {
  shaderCanvas(t);
  const art = theatre(t);
  const lane = new Litter().view;
  const cast = new CastView(lane, lane, art);
  t.after(() => {
    cast.clear();
    lane.destroy({ children: true, context: true });
  });
  const { s, host } = bossBout(49);
  await art.prepareStop(s.route, s.stop);
  const head = art.cutout('paddock', 3);
  assert.equal(art.ready(costumePath('paddock')), true);
  assert.notEqual(head, art.actor('boiledOrb'));
  while ((s.step + 1) * STEP < host.next) stepOnce(s);
  cast.update(s, s.time, STEP, 290);
  const boss = findPerformer(lane, 'sugar');
  const stamp = findPerformer(boss, 'ammunition crest');
  assert.equal(stamp && 'texture' in stamp && stamp.texture, head);
  const muzzle = findPerformer(boss, 'loaded');
  const held = findPerformer(muzzle, 'soot lamb').children[0];
  assert.equal(held && 'texture' in held && held.texture, head);
  bossLaunch(s, host);
  cast.update(s, s.time, STEP, 290);
  const ball = findPerformer(lane, 'boiledOrb');
  const shot = findPerformer(ball, 'soot lamb').children[0];
  assert.equal(shot && 'texture' in shot && shot.texture, head);
});

void test('the visiting Sugar Baron keeps both pink whiskers and his original gobstopper on later tours', (t) => {
  for (const stop of [26, 50]) {
    const { cast, lane, art } = sparringRing(t, 290);
    const { s } = bossBout(stop);
    const baron = s.enemies.find((e) => e.actor === 'sugar');
    if (!baron) assert.fail('Missing visiting Baron');
    cast.update(s, baron.next - 0.1, STEP, 290);
    const guest = findPerformer(lane, 'sugar');
    assert.equal(findPerformer(guest, 'left floss').tint, 0xff84ac);
    assert.equal(guest.getChildByLabel('exhaust fan', true), null);
    const shot = bossLaunch(s, baron);
    cast.update(s, s.time, STEP, 290);
    const candy = findPerformer(lane, 'boiledOrb');
    assert.equal(
      candy && 'texture' in candy && candy.texture,
      art.actor(shot.actor),
    );
    assert.equal(candy.getChildByLabel('soot lamb', true), null);
  }
});
