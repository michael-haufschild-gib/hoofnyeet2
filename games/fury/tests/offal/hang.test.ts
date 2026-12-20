import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { stateHash } from '../../../../packages/core/src/index';
import type { FuryCue } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { startRampage } from '../../src/sim/combat/slay';
import { specialCost, type SpecialId } from '../../src/sim/types/special';
import type { FuryState } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { Banner } from '../../src/view/banner';
import { Stampede } from '../../src/view/stampede/stampede';
import { HEADROOM } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { wheelRing } from '../rigs/pony-ring';
import { letteringCanvas, posterLines } from '../support/lettering';
import { furySoundPage } from '../support/sound-page';
import { theatre } from '../support/theatre';

async function cavalry(t: TestContext, seats = 6, move: SpecialId = 'quake') {
  const { state: s, step, draw, pony } = wheelRing(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(s.route, 0);
  const heard: [number, FuryCue][] = [];
  const stage = { decor: new Litter().view, layout: standsLayout(320, 568) };
  const show = {
    stage,
    pony,
    art,
    cues: {
      play: (key: FuryCue) => {
        heard.push([s.step, key]);
      },
    },
  };
  const stampede = new Stampede(show);
  const riders = stage.decor.getChildrenByLabel('passenger', true);
  const paint = () => {
    draw();
    stampede.pose(show, s, s.time);
  };
  const through = (tick: number, visible = true) => {
    while (s.step < tick) {
      const n = s.step + 1;
      const kick = n >= 109 && n <= 169 && (n - 109) % 12 === 0;
      const right = ((n - 109) / 12) % 2 === 0;
      if (kick || n === 18) marchingSheep(s, s.time + 0.06, right ? 1 : -1);
      const events =
        n === 1
          ? step('R')
          : n === 18
            ? step('S')
            : kick
              ? step(right ? 'R' : 'L')
              : step();
      stampede.read(show, s, events);
      if (visible) paint();
    }
  };
  s.tally.hits = specialCost(s.stop);
  s.tally.drawnSpecial = move;
  startRampage(s, 6);
  for (let i = 0; i < seats; i++) marchingSheep(s, 0.02, 1);
  t.after(() => stage.decor.destroy({ children: true }));
  const sound = () => heard.filter(([, k]) => k !== 'ribs-rise');
  return { s, stampede, riders, paint, show, through, stage, sound };
}

void test('a paid quake lifts the six actual wheel passengers while both hooves keep scoring at ten presses a second', async (t) => {
  const { s, through, stage, riders, paint, sound } = await cavalry(t);
  through(108);
  assert.equal(s.meter.guard?.atHit, 6);
  assert.equal(s.tally.lastSpecial?.atHit, 6);
  through(135);
  const before = riders.map((v) => ({ x: v.x, y: v.y }));
  assert.equal(riders.filter((v) => v.visible && v.y < -HEADROOM).length, 6);
  through(156);
  for (let i = 0; i < 6; i++) {
    const a = before[i],
      b = riders[i];
    if (!a || !b) throw new Error('Missing passenger');
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 14);
  }
  const held = riders.map((v) => [v.x, v.y, v.rotation]);
  const hash = stateHash(s);
  for (let i = 0; i < 9; i++) paint();
  assert.deepEqual(
    riders.map((v) => [v.x, v.y, v.rotation]),
    held,
  );
  assert.equal(stateHash(s), hash);
  const drops = riders.flatMap((v) => v.getChildrenByLabel('hanging drop'));
  assert.equal(drops.filter((d) => d.visible).length, 12);
  stage.layout = standsLayout(568, 320);
  paint();
  for (const rider of riders) {
    const y = stage.layout.ground + rider.y * stage.layout.zoom;
    assert.ok(y > stage.layout.board.bottom + 15 && y < stage.layout.lane - 15);
  }
  through(168);
  const { ground, zoom, lane, board } = stage.layout;
  for (const rider of riders) {
    const bounds = rider.getBounds();
    assert.ok(ground + bounds.minY * zoom > board.bottom);
    assert.ok(ground + bounds.maxY * zoom < lane);
  }
  assert.deepEqual(sound(), []);
  through(169);
  assert.equal(s.tally.hits, 12);
  assert.deepEqual(sound(), [[169, 'rib-snap']]);
  through(186);
  assert.ok(riders.every((v) => Math.abs(v.x) > 185));
  through(210);
  assert.equal(drops.filter((d) => d.visible).length, 0);
  assert.equal(riders.filter((v) => v.visible).length, 0);
  assert.deepEqual(sound(), [[169, 'rib-snap']]);
});

void test('four real passengers fill both wings on a phone and leave the center of a short screen clear of ribs', async (t) => {
  const { through, riders, stage, paint, stampede } = await cavalry(t, 3);
  through(147);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1024, 768],
  ] as const) {
    const layout = standsLayout(width, height);
    stage.layout = layout;
    paint();
    const { board, sky, zoom, ground } = layout;
    const held = riders.filter((v) => v.visible && v.y < -HEADROOM);
    assert.equal(held.length, 4);
    const outer = Math.max(...held.map((v) => Math.abs(v.x) * zoom));
    assert.ok(outer > width * 0.34);
    for (const seat of held) {
      const face = seat.children.at(-1);
      const bone = seat.getChildByLabel('loose change');
      if (!face || !bone) throw new Error('Missing passenger');
      const box = face.getBounds();
      assert.ok((box.maxY - box.minY) * zoom > (board.split ? 28 : 40));
      const floor = board.split
        ? Math.max(sky.bottom, board.bottom)
        : board.bottom;
      const body = seat.getBounds();
      assert.ok(ground + body.minY * zoom > floor);
      const limit = board.split ? layout.lane : sky.bottom;
      assert.ok(ground + body.maxY * zoom < limit);
      const exposed = Math.hypot(bone.x - face.x, bone.y - face.y);
      assert.ok(exposed > 25);
    }
    assert.equal(stampede.pocket(layout), board.split ? 'boss' : 'below');
  }
});

void test('a lifted wheel saves the rule notice, drops late combo copy and releases the sky for the next warning', async (t) => {
  letteringCanvas(t);
  const { through, s, stage, stampede, show } = await cavalry(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const layout = stage.layout;
  const draw = () => {
    const pocket = stampede.pocket(layout);
    banner.update(s, layout, 0.02, !!pocket);
    return banner.room(s, pocket);
  };
  banner.show({ title: 'YEETPOCALYPSE', minor: 'streak' });
  banner.queue({ title: 'MADNESS ×9' });
  through(109);
  assert.equal(draw(), 'below');
  assert.equal(banner.speaking, false);
  through(146);
  stage.layout = standsLayout(568, 320);
  const short = stampede.pocket(stage.layout);
  banner.update(s, stage.layout, 0.27, !!short);
  assert.equal(banner.room(s, short), 'boss');
  through(199);
  assert.equal(stampede.pocket(layout), undefined);
  draw();
  assert.equal(posterLines(banner.view.children)[0]?.text, 'MADNESS ×9');
  s.phase = 'boss';
  stampede.read(show, s, []);
  banner.show({ title: 'INCOMING!', move: 'warning' });
  assert.equal(draw(), 'wings');
  assert.equal(posterLines(banner.view.children)[0]?.text, 'INCOMING!');
});

void test('a skipped drawing frame still pays exactly one short crack on the sixtieth tick and clear drops every passenger', async (t) => {
  const { s, through, riders, sound, stampede, paint } = await cavalry(t);
  through(178, false);
  paint();
  assert.deepEqual(sound(), [[169, 'rib-snap']]);
  assert.equal(riders.filter((v) => v.visible).length, 6);
  const { engine, audio, cues, context } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  t.after(() => engine.dispose());
  assert.ok(levelSounds(s).includes('gore-ignite'));
  await audio.load(['gore-ignite']);
  cues.at(s.step, s);
  for (const [, cue] of sound()) cues.play(cue);
  assert.equal(context.started.length, 1);
  assert.equal(context.started[0]?.buffer, engine.sounds.buffer('gore-ignite'));
  assert.equal(context.started[0]?.loop, false);
  assert.equal(context.started[0]?.playbackRate.value, 0.75);
  stampede.clear();
  assert.equal(riders.filter((v) => v.visible).length, 0);
});

void test('three seated victims leave the wheel intact until a fourth real passenger arrives', async (t) => {
  const { through, s, riders, sound } = await cavalry(t, 2);
  through(108);
  assert.equal(riders.filter((v) => v.visible).length, 3);
  through(109);
  assert.equal(s.tally.hits, 7);
  assert.equal(
    riders.flatMap((v) => v.getChildrenByLabel('hanging drop')).length,
    0,
  );
  through(169);
  assert.deepEqual(sound(), []);
});

void test('a compact landscape with no room above the strike line keeps the regular wheel and its ordinary soundtrack', async (t) => {
  const { stage, through, sound, riders } = await cavalry(t);
  stage.layout = standsLayout(480, 270);
  through(185);
  assert.equal(
    riders.flatMap((v) => v.getChildrenByLabel('hanging drop')).length,
    0,
  );
  assert.deepEqual(sound(), []);
});

void test('the spinning copter leaves its cast in charge through the last paid guard kick', async (t) => {
  const { through, sound, riders, s } = await cavalry(t, 6, 'copter');
  through(270);
  assert.equal(s.meter.guard?.atHit, 6);
  assert.equal(
    riders.flatMap((v) => v.getChildrenByLabel('hanging drop')).length,
    0,
  );
  assert.deepEqual(sound(), []);
});

const locked: [string, (s: FuryState) => void][] = [
  [
    'an unredeemed receipt',
    (s) => {
      delete s.tally.lastSpecial;
    },
  ],
  [
    'a command guard',
    (s) => {
      if (!s.meter.guard) throw new Error('Missing guard');
      s.meter.guard = {
        ...s.meter.guard,
        footwork: { code: 'LLRR.RR', side: 1 },
      };
    },
  ],
  [
    'the second wave',
    (s) => {
      s.wave = 1;
    },
  ],
  [
    'a VIP',
    (s) => {
      const vip = marchingSheep(s, s.time + 5, -1);
      vip.kind = 'vip';
    },
  ],
];
for (const [name, lock] of locked)
  void test(`a paid kick during ${name} leaves the rib stunt offstage`, async (t) => {
    const { s, through, sound, riders } = await cavalry(t);
    through(108);
    lock(s);
    through(185);
    assert.deepEqual(sound(), []);
    assert.equal(
      riders.flatMap((v) => v.getChildrenByLabel('hanging drop')).length,
      0,
    );
  });

const cuts: [string, (s: FuryState) => void][] = [
  [
    'death',
    (s) => {
      s.phase = 'dead';
    },
  ],
  [
    'boss entrance',
    (s) => {
      s.phase = 'boss';
    },
  ],
  [
    'bank',
    (s) => {
      const bank = marchingSheep(s, s.time + 0.6, 1);
      bank.kind = 'pinata';
    },
  ],
  [
    'new command',
    (s) => {
      s.meter.special = {
        id: 'quake',
        atHit: s.tally.hits,
        startTick: s.step,
        caught: [],
        footwork: { code: 'LLRR.RR', side: 1 },
      };
    },
  ],
];
for (const [name, interrupt] of cuts)
  void test(`a ${name} cuts the suspended wheel without a stale release`, async (t) => {
    const { s, through, show, riders, sound, stampede } = await cavalry(t);
    through(145);
    assert.equal(riders.filter((v) => v.y < -HEADROOM).length, 6);
    interrupt(s);
    stampede.read(show, s, []);
    s.step += 42;
    stampede.read(show, s, []);
    stampede.pose(show, s, s.time);
    assert.deepEqual(sound(), []);
    assert.equal(riders.filter((v) => v.visible).length, 0);
  });
