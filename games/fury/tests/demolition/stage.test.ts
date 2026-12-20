import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScrapStage } from '../../src/view/demolition/stage';
import { FURY_CUES } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { DEMOLITION_LIMIT, demolitionResult } from '../../src/sim/demolition';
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

void test('the rising bonus stopwatch freezes on the finish, shows the new best and applauds once across a held frame', async (t) => {
  const { ring, round, strike, frame, step, root, cues, s, stage } =
    await demolitionRing(t, 15, 2400);
  const view = ring.view;
  assert.equal(word(view, 'elapsed'), '0.000');
  assert.equal(word(view, 'record'), 'BEST 20.000');
  assert.equal(word(view, 'lot'), 'TRABANT 601 DE LUXE');
  assert.equal(stage.screen.visible, false);
  assert.equal(find(view, 'Buttercup left').visible, true);
  assert.equal(find(view, 'Buttercup right').visible, true);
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
    for (const [w, h, bottom, top, side] of [
      [320, 480, 34, 0, 0],
      [390, 844, 34, 47, 0],
      [568, 320, 21, 0, 44],
      [844, 390, 21, 0, 47],
      [1280, 720, 0, 0, 0],
    ] as const) {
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
