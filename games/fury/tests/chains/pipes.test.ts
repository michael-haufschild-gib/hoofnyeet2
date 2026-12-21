import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { STUNT_SHEETS } from '../../src/view/footwork/pictures';
import { PipesShow } from '../../src/view/footwork/pipes/show';
import { actorPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { impactStage } from '../footwork/impact';
import { knockoutScreen } from '../interval/knockout';

const acts = [
  'LRLLX.LL',
  'LRLLX.RR',
  'LRLLX.LLR',
  'LRLLX.LRL',
  'LRLLX.RX',
] as const;
type Code = (typeof acts)[number];
const small = fitLayout(knockoutScreen(320, 480));
const tall = fitLayout(knockoutScreen(390, 844));
const wide = fitLayout(knockoutScreen(568, 320));
const desktop = fitLayout(knockoutScreen(1280, 720), 'desktop');

function rig(t: TestContext) {
  return impactStage(t, PipesShow, [
    STUNT_SHEETS.LRLLX,
    '/arcade/cast/bunker.webp',
  ]);
}
type Plumbing = Awaited<ReturnType<typeof rig>>;

function end({ show, surface }: Plumbing, name: string) {
  const p = surface(name).positions;
  return show.view.toGlobal({
    x: ((p.at(-4) ?? 0) + (p.at(-2) ?? 0)) / 2,
    y: ((p.at(-3) ?? 0) + (p.at(-1) ?? 0)) / 2,
  });
}

function point(room: Plumbing, code: Code, rank: number, lane: number) {
  const { find } = room;
  const origin = { x: 0, y: 0 };
  switch (code) {
    case 'LRLLX.LL':
      return find('rubber lip').toGlobal(origin);
    case 'LRLLX.RR':
      return find('lower teeth').toGlobal({ x: 48, y: 65 });
    case 'LRLLX.LLR':
      return end(room, 'water pressure');
    case 'LRLLX.LRL':
      return find('porcelain throne').toGlobal({ x: 0, y: 112 });
    case 'LRLLX.RX':
      if (rank === 2)
        return end(room, lane < 0 ? 'left blowback' : 'right blowback');
      return find(rank ? 'second roll' : 'first roll').toGlobal(origin);
  }
}

void test('every porcelain contact follows the live strike centre through a turn, including either side of a split shot', async (t) => {
  const room = await rig(t);
  const { show, art } = room;
  let samples = 0;
  for (const code of acts) {
    for (const side of [-1, 1] as const) {
      show.start(code, side);
      for (const [i, beat] of commandShow(code).strikes.entries()) {
        const lane = beat.side || side;
        const size = side === 1 ? 132 : 62;
        const dx = -side * lane * (124 + i * 28),
          dy = -size * 0.5 - 8;
        const x = small.cx + dx * small.zoom;
        const y = small.ground + dy * small.zoom;
        const at = beat.tick * STEP;
        show.draw(at - STEP, small.width, small.play, {
          ...small,
          lead: { strike: i, x: dx, y: dy, h: size },
        });
        const lead = point(room, code, i, lane);
        assert.ok(
          Math.hypot(lead.x - x, lead.y - y) < 17,
          code + ' wind-up ' + i,
        );
        assert.equal(
          show.hit(x, y, size * small.zoom, art.actor('sheep'), i),
          true,
        );
        for (const grid of [small, tall, wide, desktop]) {
          show.draw(at, grid.width, grid.play, grid);
          const p = point(room, code, i, lane);
          const gap = Math.hypot(
            p.x - grid.cx - dx * grid.zoom,
            p.y - grid.ground - dy * grid.zoom,
          );
          assert.ok(gap < 0.01, code + ' strike ' + i + ' missed by ' + gap);
          samples++;
        }
      }
    }
  }
  assert.equal(samples, 112);
});

void test('misses and surviving bosses never leave a spare sheep, skeleton or offal under the plumbing', async (t) => {
  const { show, bodies } = await rig(t);
  for (const code of acts)
    for (const survivor of [false, true]) {
      show.start(code, -1);
      for (const [index, strike] of commandShow(code).strikes.entries()) {
        if (survivor) show.hit(86, 224, 107, undefined, index);
        for (const age of [0, 0.07, 0.18, 0.29]) {
          show.draw(strike.tick * STEP + age, 320, 341);
          for (const name of [
            'woolly volunteer',
            'elastic fleece',
            'inverted sheep',
            'rinsed guest',
            'eye',
            'tooth',
            'bone',
            'heart',
            'brain',
          ])
            assert.equal(bodies(name).length, 0, code + ' left ' + name);
        }
      }
    }
});

void test('a surviving tank lets the second plunger keep the real passenger until a missed yank sends it free', async (t) => {
  const room = await rig(t);
  const { show, art, find, draw } = room;
  await art.load(actorPath('siren'));
  const actor = art.actor('siren');
  show.start('LRLLX.LL', -1);
  show.hit(72, 217, 91, undefined, 0);
  show.hit(253, 238, 54, actor, 0);
  draw(65 * STEP);
  const strand = end(room, 'wool strand');
  assert.ok(Math.hypot(strand.x - 253, strand.y - 238) < 0.01);
  const passenger = find('woolly volunteer'),
    fibre = find('wool strand');
  if (!('texture' in passenger) || !('texture' in fibre))
    assert.fail('Lost the borrowed coat');
  draw(164 * STEP);
  assert.equal(passenger.texture, actor);
  assert.equal(fibre.texture, actor);
  const x = passenger.x;
  draw(206 * STEP);
  assert.equal(find('inverted sheep').visible, false);
  assert.ok(passenger.visible && passenger.x < x - 44);
  show.start('LRLLX.LRL', 1);
  assert.notEqual(passenger.texture, actor);
  assert.notEqual(fibre.texture, actor);
  assert.equal(actor.destroyed, false);
  show.start('LRLLX.LL', -1, true);
  draw(117 * STEP);
  assert.equal(passenger.texture, art.actor('sheep'));
  assert.equal(fibre.texture, art.actor('sheep'));
});

void test('the extra croc catch rides the tongue and the late split follows both real victims in booking order', async (t) => {
  const room = await rig(t);
  const { show, art, draw, bodies } = room;
  const sheep = art.actor('sheep');
  show.start('LRLLX.RR', 1);
  show.hit(253, 234, 62, sheep, 0);
  show.hit(66, 211, 77, sheep, 0);
  for (const tick of [44, 50, 55, 60]) {
    draw(tick * STEP);
    const tip = end(room, 'tongue curl');
    const face = bodies()[1]?.toGlobal({ x: 0, y: 0 });
    if (!face) assert.fail('Dropped the second guest');
    assert.ok(Math.hypot(face.x - tip.x, face.y - tip.y) < 0.01);
  }
  for (const side of [-1, 1] as const) {
    show.start('LRLLX.RX', side);
    show.hit(245, 208, 101, sheep, 2);
    show.hit(39, 235, 72, sheep, 2);
    draw(239 * STEP);
    const right = end(room, side === 1 ? 'left blowback' : 'right blowback');
    const left = end(room, side === 1 ? 'right blowback' : 'left blowback');
    assert.ok(Math.hypot(right.x - 245, right.y - 208) < 0.01);
    assert.ok(Math.hypot(left.x - 39, left.y - 235) < 0.01);
  }
});

const performers = {
  'LRLLX.LL': [
    'rubber lip',
    'double suction',
    'woolly volunteer',
    'inverted sheep',
  ],
  'LRLLX.RR': ['porcelain crocodile', 'last sheet'],
  'LRLLX.LLR': ['pink bidet', 'rinsed guest', 'pressure cap'],
  'LRLLX.LRL': ['porcelain throne', 'emergency roll'],
  'LRLLX.RX': [
    'armoured bathroom',
    'cistern cannon',
    'first roll',
    'second roll',
    'three ton round',
  ],
};

void test('each porcelain rehearsal takes the props and airborne guests over the pony when crossing between lanes', async (t) => {
  const { show } = await rig(t);
  let ticks = 0;
  for (const code of acts) {
    for (const { width, play } of [small, tall, wide, desktop]) {
      show.start(code, -1, true);
      const cast = [...performers[code], 'launched guest'].flatMap((label) =>
        show.view.getChildrenByLabel(label, true),
      );
      const floor =
        (play * (width < play ? 0.83 : 0.76)) /
        Math.min(width / 540, play / 500);
      for (let tick = 0; tick < commandShow(code).ticks + 107; tick++) {
        show.draw(tick * STEP, width, play);
        for (const actor of cast) {
          if (
            actor.visible &&
            actor.alpha > 0.15 &&
            Math.abs(actor.x) < 60 &&
            actor.y > floor - 155
          )
            assert.fail(
              code + ' crossed the pony with ' + actor.label + ' at ' + tick,
            );
        }
        ticks++;
      }
    }
  }
  assert.equal(ticks, 6352);
});

void test('the bidet plants its base on the live floor through recoil and the empty water jet makes no contact spray', async (t) => {
  const { show, find, bodies } = await rig(t);
  const code = 'LRLLX.LLR';
  show.start(code, 1);
  for (const grid of [small, wide, tall, desktop])
    for (const { tick } of commandShow(code).strikes) {
      show.draw(tick * STEP, grid.width, grid.play, grid);
      const support = find('pink bidet').toGlobal({ x: 17, y: 202 });
      assert.ok(Math.abs(support.y - grid.ground) < 0.01);
      assert.equal(bodies('pressure droplet').length, 0);
    }
});
