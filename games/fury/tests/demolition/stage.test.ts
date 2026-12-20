import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScrapStage } from '../../src/view/demolition/stage';
import { FURY_CUES } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { DEMOLITION_LIMIT, demolitionResult } from '../../src/sim/demolition';
import { isPaintedSprite } from '../support/theatre';
import { demolitionRing } from './ringside';

function find(view: ScrapStage['view'], label: string) {
  const obj = view.getChildByLabel(label, true);
  if (!obj) assert.fail('Missing ' + label);
  return obj;
}
function word(view: ScrapStage['view'], label: string) {
  const text = find(view, label);
  if (!('text' in text) || typeof text.text !== 'string')
    assert.fail('Expected lettering');
  assert.equal(Reflect.get(text, 'renderPipeId'), 'bitmapText');
  return text.text;
}

const phoneAndDesktop = [
  [320, 480, 34, 0, 0],
  [390, 844, 34, 47, 0],
  [568, 320, 21, 0, 44],
  [844, 390, 21, 0, 47],
  [1280, 720, 0, 0, 0],
] as const;

void test('the rising bonus stopwatch freezes on the finish, shows the new best and applauds once across a held frame', async (t) => {
  const { ring, round, strike, frame, step, root, cues, s, stage } =
    await demolitionRing(t, 15, 2400);
  const view = ring.view;
  assert.equal(word(view, 'elapsed'), '0.000');
  assert.equal(word(view, 'record'), 'BEST 20.000');
  assert.equal(word(view, 'lot'), 'TRABANT 601 DE LUXE');
  assert.equal(stage.screen.visible, false);
  assert.equal(find(view, 'Buttercup').visible, true);
  for (let i = 0; i < 4; i++) strike();
  frame();
  assert.equal(word(view, 'elapsed'), '0.383');
  assert.equal(find(view, 'HOOF double').visible, true);
  assert.equal(find(view, 'YEET double').visible, false);
  while (round.jumpedAt === undefined && round.ticks < DEMOLITION_LIMIT)
    strike();
  frame();
  assert.equal(find(view, 'HOOF double').visible, true);
  assert.equal(find(view, 'YEET double').visible, true);
  for (let i = 0; i < 70; i++) step();
  frame();
  assert.equal(find(view, 'HOOF double').visible, true);
  step();
  frame();
  assert.equal(find(view, 'HOOF double').visible, false);
  assert.equal(find(view, 'YEET double').visible, true);
  while (demolitionResult(round) === 'playing') strike();
  frame();
  assert.equal(word(view, 'elapsed'), '9.383');
  assert.equal(word(view, 'record'), 'BEST 9.383');
  assert.equal(word(view, 'call'), 'NEW BEST!');
  const still = [...cues];
  for (let i = 0; i < 12; i++) frame();
  assert.deepEqual(cues, still);
  for (let tick = 0; tick < 215; tick++) step('L', 'R');
  frame();
  assert.equal(word(view, 'elapsed'), '9.383');
  assert.equal(cues.filter((cue) => cue === 'riverdance-applause').length, 1);
  assert.equal(cues.filter((cue) => cue === 'kick-perfect').length, 72);
  const booked = levelSounds(s);
  for (const cue of cues) {
    const clip = FURY_CUES.named[cue].sound;
    assert.ok(typeof clip === 'string' && booked.includes(clip), cue);
  }
  step();
  assert.equal(s.phase, 'intro');
  ring.dispose();
  assert.equal(view.destroyed, true);
  assert.deepEqual(
    root.children.map((layer) => layer.visible),
    [true, true, true],
  );
});

void test('an untouched bonus reports time up without congratulating a record or applauding defeat', async (t) => {
  const { ring, step, frame, cues } = await demolitionRing(t, 45, 457);
  for (let i = 0; i < DEMOLITION_LIMIT + 200; i++) step();
  frame();
  assert.equal(word(ring.view, 'elapsed'), '45.000');
  assert.equal(word(ring.view, 'record'), 'BEST 3.808');
  assert.equal(word(ring.view, 'call'), 'TIME UP!');
  assert.equal(cues.includes('riverdance-applause'), false);
});

void test('on compact and inset screens, the painting, contact band, time and pause opening fit above the controls', async (t) => {
  const { ring, resize, frame, strike, round } = await demolitionRing(t, 75);
  const header = find(ring.view, 'demolition board');
  const lot = find(ring.view, 'lot');
  const arena = find(ring.view, 'workshop');
  const hoof = find(ring.view, 'HOOF');
  const yeet = find(ring.view, 'YEET');
  for (const after of [false, true]) {
    if (after) {
      while (demolitionResult(round) === 'playing') strike();
      frame();
    }
    for (const [w, h, bottom, top, side] of phoneAndDesktop) {
      const layout = resize(w, h, bottom, top, side);
      const rect = header.getBounds();
      const room = arena.getBounds();
      if (!after) {
        const word = find(hoof, 'boot').getBounds();
        const bonus = find(hoof, 'HOOF double').getBounds();
        assert.ok(bonus.maxY + 1 < word.minY || word.maxX + 1 < bonus.minX);
      }
      assert.ok(rect.maxX < layout.board.beforePause + 3);
      assert.ok(rect.minY >= layout.safe.top);
      assert.ok(rect.maxY < room.minY);
      assert.ok(room.maxY < layout.pads.L.y);
      assert.ok(room.minX >= side && room.maxX <= w - side);
      assert.ok(lot.getBounds().height >= 11);
      assert.ok(hoof.getBounds().maxY <= h - bottom);
      assert.ok(yeet.getBounds().maxY <= h - bottom);
    }
  }
});

void test('the portrait apron teaches double damage and trades the hint for the result after the binder pops', async (t) => {
  const { ring, round, strike, resize, frame } = await demolitionRing(t, 75);
  const view = ring.view;
  const seal = find(view, 'yard call');
  assert.equal(word(view, 'yard call'), 'FOLLOW THE ×2');
  while (demolitionResult(round) === 'playing') strike();
  frame();
  assert.equal(word(view, 'yard call'), '100% REDACTED');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
  ] as const) {
    const layout = resize(width, height, 24, 32, 12);
    const bounds = seal.getBounds();
    assert.ok(bounds.minX >= 12 && bounds.maxX <= width - 12);
    assert.ok(bounds.maxY < layout.pads.L.y);
    assert.ok(bounds.minY > find(view, 'workshop').getBounds().maxY);
  }
});

void test('an untouched Trabant still looks mint at timeout and its empty clock no longer advertises a live record', async (t) => {
  const { ring, frame, step } = await demolitionRing(t, 15);
  assert.equal(word(ring.view, 'record'), 'SET A BEST');
  for (let i = 0; i < DEMOLITION_LIMIT; i++) step();
  frame();
  assert.equal(word(ring.view, 'record'), 'NO RECORD');
  assert.equal(word(ring.view, 'yard call'), 'MINT CONDITION');
});

type Ring = Awaited<ReturnType<typeof demolitionRing>>;

function finish(r: Ring) {
  while (demolitionResult(r.round) === 'playing') r.strike();
  r.frame();
}

function advance(r: Ring, ticks: number) {
  for (let i = 0; i < ticks; i++) r.step();
  r.frame();
}

void test('the last kick hands the one exact watch to the winner, above the dead keys and clear of the flying engine on rotation', async (t) => {
  const r = await demolitionRing(t);
  const view = r.ring.view;
  const clock = find(view, 'elapsed');
  const initial = clock.getBounds().height;
  assert.equal(clock.parent, find(view, 'demolition board'));
  finish(r);
  assert.equal(r.round.ticks, 1066);
  assert.equal(word(view, 'elapsed'), '8.883');
  assert.equal(word(view, 'call'), 'NEW BEST!');
  assert.equal(find(view, 'HOOF').visible, false);
  assert.equal(find(view, 'YEET').visible, false);
  assert.ok(clock.getBounds().height > 1.6 * initial);
  const watch = find(view, 'prize watch');
  assert.equal(word(watch, 'time caption'), 'TIME');
  assert.equal(find(watch, 'best crown').visible, true);
  for (const offset of [0, 29, 19, 67, 100]) {
    advance(r, offset);
    for (const [w, h, bottom, top, side] of phoneAndDesktop) {
      r.resize(w, h, bottom, top, side);
      assert.equal(find(watch, 'elapsed'), clock);
      const digits = clock.getBounds();
      const label = find(watch, 'time caption').getBounds();
      assert.ok(label.maxY <= digits.minY || label.maxX <= digits.minX);
      assert.ok(
        digits.height >= 40,
        w + ' wide, clock height ' + digits.height,
      );
      const box = watch.getBounds();
      assert.ok(box.maxY <= h - bottom, `${w} wide, dial ends at ${box.maxY}`);
      assert.ok(box.minX >= side && box.maxX <= w - side);
      assert.ok(box.minY > find(view, 'workshop').getBounds().maxY);
    }
  }
  assert.equal(word(watch, 'elapsed'), '8.883');
  assert.equal(r.s.phase, 'demolition');
  r.step();
  assert.equal(r.s.phase, 'intro');
});

void test('a tied rematch launches two wheels from the wreck, bursts on applause and never crowns a tie', async (t) => {
  const r = await demolitionRing(t, 135, 1306);
  const view = r.ring.view;
  finish(r);
  assert.equal(r.round.ticks, 1306);
  assert.equal(word(view, 'call'), 'TOTALLED!');
  assert.equal(word(view, 'elapsed'), '10.883');
  assert.equal(find(view, 'best crown').visible, false);
  const blast = find(view, 'scrap salute');
  const launch = blast.getChildrenByLabel('fuse comet', true);
  assert.equal(launch.length, 2);
  assert.ok(
    view.getChildIndex(blast) < view.getChildIndex(find(view, 'workshop')),
  );
  const start = launch.map((rocket) => rocket.y);
  advance(r, 23);
  assert.ok(
    launch.every((rocket, i) => rocket.visible && rocket.y < (start[i] ?? 0)),
  );
  advance(r, 1);
  assert.deepEqual(
    launch.map((rocket) => rocket.visible),
    [false, false],
  );
  const wheels = blast.getChildrenByLabel('flying salvage', true);
  assert.equal(wheels.length, 2);
  const wreck = find(view, 'wreck');
  if (!isPaintedSprite(wreck)) assert.fail('No chassis');
  for (const wheel of wheels) {
    if (!isPaintedSprite(wheel)) assert.fail('Missing wheel');
    assert.equal(wheel.texture.source, wreck.texture.source);
    assert.equal(wheel.visible, true);
  }
  const face = find(view, 'watch eye');
  const first = face.getGlobalTransform();
  const print = find(view, 'elapsed').getGlobalTransform();
  advance(r, 28);
  const second = face.getGlobalTransform();
  assert.notDeepEqual(first, second);
  r.frame();
  assert.deepEqual(face.getGlobalTransform(), second);
  advance(r, 49);
  assert.equal(wheels[0]?.parent, blast);
  advance(r, 1);
  const watch = find(view, 'prize watch');
  assert.ok(wheels.every((wheel) => wheel.parent === watch));
  const caught = face.y;
  advance(r, 13);
  assert.ok(face.y < caught - 10);
  advance(r, 73);
  assert.equal(blast.visible, false);
  assert.deepEqual(find(view, 'elapsed').getGlobalTransform(), print);
});

for (const [index, cell] of [3, 4, 5, 4, 3, 3, 3, 5].entries()) {
  const level = (index + 1) * 15;
  void test(`level ${level} catches two pieces of its own wreck behind the time even when a frame skips the landing`, async (t) => {
    const r = await demolitionRing(t, level);
    finish(r);
    advance(r, 176);
    const watch = find(r.ring.view, 'prize watch');
    const salvage = watch.getChildrenByLabel('flying salvage');
    const clock = find(watch, 'elapsed');
    assert.equal(salvage.length, 2);
    for (const part of salvage) {
      if (!isPaintedSprite(part)) assert.fail('Missing scrap');
      assert.equal(part.texture.frame.x, (cell - 3) * 288);
      assert.equal(part.texture.frame.y, 288);
      assert.ok(watch.getChildIndex(part) < watch.getChildIndex(clock));
    }
    for (const [w, h] of [
      [568, 320],
      [320, 568],
    ] as const) {
      r.resize(w, h, 21);
      const eyes = watch.getChildrenByLabel('watch eye', true);
      for (const part of salvage) {
        const bounds = part.getBounds();
        assert.ok(bounds.minX > 0 && bounds.maxX < w && bounds.maxY <= h - 21);
        const caught = eyes.filter((eye) => {
          const point = eye.getGlobalPosition();
          return bounds.containsPoint(point.x, point.y);
        });
        assert.equal(caught.length, 1);
      }
    }
  });
}

void test('a dented timeout lets the watch droop without a salute, wings, or a new best', async (t) => {
  const r = await demolitionRing(t, 30, 1760);
  const view = r.ring.view;
  r.strike();
  advance(r, DEMOLITION_LIMIT - r.round.ticks);
  const eye = find(view, 'watch eye');
  const start = eye.y;
  advance(r, 95);
  assert.ok(eye.y > start);
  assert.equal(find(view, 'scrap salute').visible, false);
  assert.equal(find(view, 'prize wing').visible, false);
  assert.equal(find(view, 'best crown').visible, false);
  assert.equal(word(view, 'call'), 'TIME UP!');
  assert.equal(word(view, 'record'), 'BEST 14.667');
  assert.equal(word(view, 'elapsed'), '45.000');
  assert.equal(word(view, 'yard call'), "THAT'LL BUFF OUT");
});

void test('reduced motion seats both wheels on the first result frame and keeps the crown still through applause', async (t) => {
  const r = await demolitionRing(t, 15, null, 'reduced');
  const view = r.ring.view;
  finish(r);
  const watch = find(view, 'prize watch');
  assert.equal(word(watch, 'elapsed'), '8.883');
  assert.equal(watch.getChildrenByLabel('flying salvage').length, 2);
  assert.equal(find(view, 'scrap salute').visible, false);
  const crown = find(watch, 'best crown');
  const eye = find(watch, 'watch eye');
  const still = [eye.getGlobalTransform(), crown.getGlobalTransform()];
  for (const ticks of [12, 12, 23, 53, 23, 84]) {
    advance(r, ticks);
    assert.deepEqual(
      [eye.getGlobalTransform(), crown.getGlobalTransform()],
      still,
    );
    assert.equal(word(watch, 'elapsed'), '8.883');
  }
  assert.equal(r.cues.filter((cue) => cue === 'riverdance-applause').length, 1);
});

void test('a Free Play demolition keeps the stopwatch and salute without claiming a record', async (t) => {
  const result = await demolitionRing(t, 15, 'free');
  const { ring, round, strike, cues } = result;
  assert.equal(word(ring.view, 'record'), 'FREE PLAY');
  while (demolitionResult(round) === 'playing') strike();
  advance(result, 24);
  assert.equal(word(ring.view, 'record'), 'FREE PLAY');
  assert.equal(word(ring.view, 'call'), 'TOTALLED!');
  assert.equal(word(ring.view, 'elapsed'), (round.ticks / 120).toFixed(3));
  assert.equal(cues.filter((cue) => cue === 'riverdance-applause').length, 1);
});
