import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMOLITION_GO, DEMOLITION_LIMIT } from '../../src/sim/demolition';
import {
  readYardText as word,
  yardElement as find,
  finishYard as finish,
  advanceYard as advance,
  SCRAP_LAYOUTS as phoneAndDesktop,
  demolitionRing,
} from './ringside';

void test('the demolition sign shows only the mash instruction then three distinct counts and the live GO', async (t) => {
  const r = await demolitionRing(t, 15, null, 'full', 'entry');
  const view = r.ring.view;
  const plate = find(view, 'prize plate');
  const clock = find(view, 'starting clock');
  assert.equal(plate.visible, true);
  assert.equal(clock.visible, false);
  assert.equal(find(view, 'demolition board').visible, false);
  assert.equal(find(view, 'yard call').renderable, false);
  assert.deepEqual(
    ['mash', 'hoof name', 'and', 'yeet name', 'strip lettering'].map((id) =>
      word(view, id),
    ),
    ['MASH', 'HOOF', 'AND', 'YEET', 'AS FAST AS POSSIBLE!'],
  );
  for (const [tick, n] of [
    [66, '3'],
    [186, '2'],
    [306, '1'],
  ] as const) {
    advance(r, tick - (r.s.step - r.s.levelStep));
    assert.equal(word(view, 'yard count'), n);
    assert.equal(clock.visible, true);
    for (const [w, h, bottom, top, side] of phoneAndDesktop) {
      r.resize(w, h, bottom, top, side);
      const number = clock.getBounds();
      const instruction = plate.getBounds();
      assert.ok(
        number.minY >= top &&
          number.maxY < find(view, 'workshop').getBounds().minY,
        w + ' dial',
      );
      assert.ok(
        instruction.minX >= side && instruction.maxX <= w - side,
        w + ' safe',
      );
      assert.ok(
        instruction.maxY < number.minY || number.maxX < instruction.minX,
        w + ' overlap',
      );
    }
  }
  advance(r, DEMOLITION_GO - 307);
  assert.equal(r.round.ticks, 0);
  r.step('L');
  r.frame();
  assert.equal(word(view, 'yard count'), 'GO!');
  assert.equal(plate.visible, false);
  assert.equal(r.round.damage, 2);
  assert.deepEqual(r.cues.slice(0, 4), [
    'boss-roll',
    'hoof-three',
    'hoof-two',
    'hoof-one',
  ]);
  assert.equal(r.cues.filter((c) => c === 'last-bell').length, 1);
  for (const [w, h, bottom, top, side] of phoneAndDesktop) {
    r.resize(w, h, bottom, top, side);
    const dial = clock.getBounds();
    const hud = find(view, 'demolition board').getBounds();
    assert.ok(dial.minY > hud.maxY, w + ' GO clears stopwatch');
    assert.ok(
      dial.maxY < find(view, 'workshop').getBounds().minY,
      w + ' GO clears roof',
    );
    assert.ok(Math.abs((dial.maxX + dial.minX - w) / 2) < 2, w + ' GO centred');
  }
  advance(r, 60);
  assert.equal(find(view, 'demolition marquee').visible, false);
  assert.equal(find(view, 'demolition board').visible, true);
});

void test('the Trabant explodes in front of its actors and keeps a legible win above the stopped time', async (t) => {
  const r = await demolitionRing(t);
  const view = r.ring.view;
  finish(r);
  const blast = find(view, 'yard fireworks');
  assert.equal(blast.visible, true);
  assert.ok(
    view.getChildIndex(blast) > view.getChildIndex(find(view, 'workshop')),
  );
  assert.ok(
    view.getChildIndex(blast) < view.getChildIndex(find(view, 'bonus overlay')),
  );
  assert.equal(r.cues.at(-1), 'boss-boom');
  advance(r, 102);
  assert.equal(word(view, 'wreck verdict'), 'YOU WRECKED IT!');
  assert.equal(word(view, 'strip lettering'), 'TRABANT 601 DE LUXE');
  advance(r, 113);
  assert.equal(find(view, 'medal').visible, true);
  assert.equal(word(view, 'yard record'), 'NEW BEST!');
  r.resize(568, 320, 21, 0, 44);
  assert.equal(word(view, 'strip lettering'), 'RESALE VALUE DOUBLED');
  assert.equal(word(view, 'elapsed'), '8.883');
  advance(r, 205);
  assert.deepEqual(r.cues.slice(-2), ['boss-pop', 'clear']);
});

void test('the timeout marquee holds a consolation and a stopped 45-second watch without a victory blast', async (t) => {
  const r = await demolitionRing(t, 15, null, 'full', 'entry');
  r.resize(568, 320, 21, 0, 44);
  advance(r, DEMOLITION_GO - 1 + DEMOLITION_LIMIT + 240);
  const view = r.ring.view;
  assert.equal(word(view, 'wreck verdict'), 'TIME UP!');
  assert.equal(word(view, 'strip lettering'), 'MINT CONDITION');
  assert.equal(word(view, 'elapsed'), '45.000');
  assert.equal(find(view, 'yard fireworks').visible, false);
  assert.equal(r.cues.includes('boss-cheer'), false);
  assert.equal(r.cues.at(-1), 'pony-snort');
  advance(r, 180);
  assert.equal(r.cues.at(-1), 'scrap-wah');
});
