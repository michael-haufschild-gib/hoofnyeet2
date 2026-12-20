import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DETONATION_TICKS } from '../../src/sim/combat/detonation';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { MAX_HATS } from '../../src/sim/gear/rank';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { HatTower } from '../../src/view/gear/hats';
import { shaderCanvas } from '../support/shader-canvas';
import { flungActor } from '../../src/view/players/fall';
import { STEP } from '../../src/sim/tuning';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { ClimateWorks } from '../../src/view/scenery/climate/factory';
import { paintingCamera } from '../scenery/workshop';
import { letteringCanvas } from '../support/lettering';
import { ponyRing } from './pony-ring';

function dressed(t: TestContext) {
  const play = ponyRing(t);
  const { state, pony, step, draw } = play;
  const next = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      step();
      draw();
    }
  };
  state.tally.style = 30;
  next(100);
  const pile = pony.view.getChildByLabel('hats', true)?.children[0];
  if (!pile) throw new Error('Missing pony hats');
  const hats = pile.children;
  const at = (i: number) => {
    const hat = hats[i];
    if (!hat) throw new Error('Missing hat ' + i);
    return hat;
  };
  const height = () => -at(MAX_HATS - 1).y;
  return { ...play, pile, hats, at, next, height };
}

void test('a newly earned crown falls and lands without squashing the nine hats carried into the level', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  const tower = new HatTower(art);
  t.after(() => {
    tower.view.destroy({ children: true });
    art.dispose();
  });
  const s = createFury({ seed: 11 });
  s.tally.style = 27;
  tower.wear(s);
  tower.update(s, 0.125, 0.125, 0);
  const brim = tower.view.children[8];
  if (!brim) throw new Error('Missing ninth hat');
  assert.deepEqual([brim.y, brim.width], [-120, 44]);
  s.tally.style = 30;
  tower.wear(s);
  tower.update(s, 0.125, 0, 0);
  const crown = tower.view.children[9];
  if (!crown) throw new Error('Missing crown');
  assert.equal(crown.y, -555);
  tower.update(s, 0.8, 0.675, 0);
  assert.deepEqual([brim.width, crown.width], [44, 55]);
  tower.update(s, 1, 0.2, 0);
  assert.deepEqual([crown.y, crown.width], [-135, 44]);
});

void test('a hoof tap compresses the bottom brims first and every tier comes home after the rebound', (t) => {
  const { at, hats, height, step, draw, next } = dressed(t);
  const rest = hats.map((hat) => [hat.y, hat.scale.x, hat.scale.y]);
  assert.equal(height(), 135);
  step('L');
  draw();
  next(2);
  assert.ok(-at(1).y < height() / 9);
  next(6);
  assert.ok(height() < 100);
  assert.deepEqual([at(0).x, at(0).y], [0, 0]);
  next(92);
  assert.deepEqual(
    hats.map((hat) => [hat.y, hat.scale.x, hat.scale.y]),
    rest,
  );
});

void test('a tower tucks through both somersaults and stays out of the laughing blast before unfolding', (t) => {
  const { state, hats, pile, at, height, next } = dressed(t);
  state.meter.detonationTick = state.step;
  next(58);
  assert.ok(height() < 70);
  next(DETONATION_TICKS - 58 + 48);
  assert.equal(state.meter.detonationTick, undefined);
  const crown = at(MAX_HATS - 1);
  assert.ok(Math.abs(height()) < 45);
  assert.ok(crown.x < -40);
  assert.equal(hats.filter((hat) => hat.visible && hat.alpha === 1).length, 10);
  next(48);
  assert.ok(Math.abs(height()) < 45);
  next(150);
  assert.deepEqual([height(), pile.scale.y], [135, 1]);
});

void test('each special takes its hats below the title and hands all ten back at full height', (t) => {
  const { state, height, next, step, draw } = dressed(t);
  let uses = 0;
  for (const id of ['quake', 'dung', 'copter'] as const) {
    state.tally.hits = 20 * (uses + 1);
    state.tally.drawnSpecial = id;
    state.tally.lastSpecial = { uses, atHit: 20 * uses };
    step('S');
    draw();
    assert.equal(state.meter.special?.id, id);
    next(20);
    assert.ok(height() < 82, id);
    next(SPECIAL_TICKS[id] + 66);
    assert.equal(height(), 135, id);
    uses++;
  }
});

void test('flung hats leave the compressed stack at their worn centres and angles facing either way', (t) => {
  const { pony, step, draw, at, next } = dressed(t);
  const stage = new Litter().view;
  stage.scale.set(0.61);
  stage.rotation = 0.08;
  stage.position.set(186, 407);
  stage.addChild(pony.view);
  t.after(() => stage.destroy());
  for (const side of ['R', 'L'] as const) {
    step(side);
    draw();
    next(7);
    const loose = pony.looseHats();
    assert.equal(loose.length, 10);
    for (const [i, piece] of loose.entries()) {
      const flying = stage.addChild(flungActor(piece));
      const worn = at(i);
      for (const dx of [0, 0.5]) {
        const before = worn.toGlobal({
          x: dx * piece.texture.width,
          y: -0.42 * piece.texture.height,
        });
        const after = flying.toGlobal({ x: dx * piece.texture.width, y: 0 });
        assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 0.001);
      }
      flying.destroy();
    }
    next(40);
  }
});

void test('a full hat tower bows beneath the winged shoe and springs back before the award', (t) => {
  const { state, next, pile, height } = dressed(t);
  state.checkpoint.tally.style = 30;
  state.phase = 'clear';
  state.since = state.time;
  next(65);
  assert.equal(pile.scale.y, 0.61);
  assert.ok(height() < 48);
  next(180);
  assert.equal(pile.scale.y, 1);
  assert.ok(height() > 125);
});

void test('ten hats bend away from the orbital lens as it opens and rebound after recall', (t) => {
  const { state, pile, height, at, step, draw, next } = dressed(t);
  state.stop = 19;
  state.tally.hits = 20;
  state.tally.orbitalAt = 0;
  step('S');
  draw();
  assert.equal(state.meter.special?.id, 'orbital');
  assert.equal(pile.scale.y, 1);
  next(44);
  for (const dt of [0, 22, 36, 38]) {
    next(dt);
    assert.ok(height() * pile.scale.y < 28);
    assert.ok(at(9).x < -36);
    assert.equal(pile.children.length, 10);
  }
  next(SPECIAL_TICKS.orbital - 140 + 85);
  assert.deepEqual([height(), pile.scale.y], [135, 1]);
});

void test('ten hats fold behind the ears for the Boot and rise smoothly through its trailing guard', (t) => {
  const { state, pile, at, height, draw, next } = dressed(t);
  const footwork = { code: 'LLRR.LLR', side: -1 } as const;
  state.meter.special = {
    id: 'copter',
    caught: [],
    startTick: state.step,
    atHit: 0,
    footwork,
  };
  draw();
  assert.equal(pile.scale.y, 1);
  next(10);
  assert.ok(pile.scale.y > 0.7 && pile.scale.y < 0.9);
  next(169);
  assert.ok(height() * pile.scale.y < 28);
  assert.ok(at(9).x < -36);
  next(32);
  assert.equal(state.meter.guard?.footwork?.code, 'LLRR.LLR');
  assert.equal(pile.scale.y, 0.61);
  next(40);
  assert.ok(pile.scale.y > 0.61 && pile.scale.y < 1);
  next(95);
  assert.deepEqual(
    [height(), pile.scale.y, pile.children.length],
    [135, 1, 10],
  );
});

function flagGap(t: TestContext, raging: boolean) {
  const gaps: number[] = [];
  letteringCanvas(t);
  const art = new FuryArt();
  const works = new ClimateWorks(art);
  const field = new Litter().view;
  t.after(() => {
    works.view.destroy({ children: true, context: true });
    field.destroy();
    art.dispose();
  });
  const flag = works.view.getChildByLabel('greenwashing', true);
  if (!flag) assert.fail('Missing carbon flag');
  const { fit } = paintingCamera(works, field);
  works.erupt();
  for (const count of [5, MAX_HATS]) {
    const { state, next, pony, hats, pile } = dressed(t);
    field.addChild(pony.view);
    const wings = [
      pony.view.getChildByLabel('pony:back', true)?.children[0],
      pony.view.getChildByLabel('pony:front', true)?.children[1],
    ];
    if (raging) state.meter.until = state.time + 6;
    state.stop = 25;
    state.checkpoint.tally.style = state.tally.style = 3 * count;
    state.phase = 'clear';
    state.since = state.time;
    next(126);
    for (let tick = 132; tick <= 330; tick += 6) {
      next(6);
      works.frame(0, tick * STEP - KNOCKOUT_CUES.breakup, 0, 3);
      assert.equal(flag.visible, true);
      assert.equal(hats.length, count);
      for (const [w, h] of [
        [320, 568],
        [568, 320],
      ] as const) {
        fit(w, h);
        const bottom = Math.max(
          flag.toGlobal({ x: 0, y: 24 }).y,
          flag.toGlobal({ x: 281, y: 24 }).y,
        );
        for (const wing of wings) {
          if (!wing) assert.fail('Missing wing');
          assert.equal(wing.visible, raging);
          if (raging) gaps.push(wing.getBounds().top - bottom);
        }
        for (const hat of hats) gaps.push(hat.getBounds().minY - bottom);
      }
    }
    next(72);
    for (const wing of wings) assert.ok(wing && wing.rotation > 0);
    assert.equal(pile.scale.y, 1);
    assert.ok(Math.abs((hats.at(-1)?.y ?? 0) + 15 * (count - 1)) < 1);
    field.removeChild(pony.view);
  }
  return Math.min(...gaps);
}

void test('the Shellac Falls crown bows clear of the real flag during the grade and recovers before the next trip', (t) => {
  assert.ok(flagGap(t, false) >= 1);
});

void test('the Shellac Falls crown and both wings bow below the flag during Rampage and rise before the trip', (t) => {
  assert.ok(flagGap(t, true) >= 1);
});

void test('a visiting Sun at Shellac Falls keeps the early award bow while a reordered Climate Change still salutes the flag', (t) => {
  for (const sun of [true, false]) {
    const { state, next, pile } = dressed(t);
    state.route = sun ? ['candy'] : state.route.reverse();
    state.stop = sun ? 2 : 46;
    state.checkpoint.tally.style = 30;
    state.phase = 'clear';
    state.since = state.time;
    next(240);
    assert.equal(pile.scale.y, sun ? 1 : 0.5);
  }
});

void test('a new crown still reaches all nine brims during the Shellac Falls hat cue', (t) => {
  const { state, hats, next, pile } = dressed(t);
  state.stop = 25;
  state.checkpoint.tally.style = 27;
  state.phase = 'clear';
  state.since = state.time;
  next(233);
  assert.equal(hats.length, 9);
  next(17);
  assert.equal(hats.length, 10);
  assert.ok((hats[9]?.y ?? 0) < -380);
  next(62);
  assert.equal(pile.scale.y, 1);
  assert.ok(Math.abs((hats[9]?.y ?? 0) + 135) < 1.5);
});
