import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { bookTour, FootworkShow } from '../../src/view/footwork/performance';
import { GUNNER_SHEET, STUNT_SHEETS } from '../../src/view/footwork/pictures';
import { VhsShow } from '../../src/view/footwork/vhs';
import { actorPath } from '../../src/view/players/program';
import { isPaintedSprite, theatre } from '../support/theatre';

async function shelves(t: TestContext) {
  const art = theatre(t, 896, 672);
  await bookTour();
  for (const path of [STUNT_SHEETS.LLXRR, GUNNER_SHEET, actorPath('sheep')])
    await art.load(path);
  return art;
}

void test('an idle VHS player ignores stray hits, draws and stops without building either stage', async (t) => {
  const art = await shelves(t);
  const tape = new VhsShow(art);
  t.after(() => tape.view.destroy({ children: true, context: true }));
  tape.stop();
  assert.equal(tape.hit(81, 200, 52, art.actor('sheep'), 0), false);
  assert.equal(tape.draw(0, 320, 376), false);
  assert.equal(tape.view.visible, false);
  assert.equal(tape.view.children.length, 0);
});

function marks(show: FootworkShow, label: string) {
  return show.view
    .getChildrenByLabel(label, true)
    .filter((node) => node.visible)
    .map((node) => [node.x, node.y]);
}

void test('overlapping cold VHS commands each build just their own stage and accept a hit before the first paint', async (t) => {
  const art = await shelves(t);
  const reel = new FootworkShow(art);
  const belt = new FootworkShow(art);
  t.after(() => {
    reel.dispose();
    belt.dispose();
  });
  const body = art.actor('sheep');
  reel.start('LLXRR.LL', -1);
  belt.start('LLXRR.RX', 1);
  assert.equal(reel.view.getChildrenByLabel('gunner', true).length, 0);
  assert.equal(belt.view.getChildrenByLabel('screening', true).length, 0);
  assert.equal(reel.hit(88, 202, 63, body, 0), true);
  assert.equal(belt.hit(265, 238, 72, body, 0), true);
  assert.equal(belt.hit(265, 238, 72, body, 0), false);
  assert.equal(reel.draw(0, 0, 0), true);
  assert.equal(belt.draw(0, 0, 0), true);
  assert.equal(reel.draw(78 * STEP, 320, 376), true);
  assert.equal(belt.draw(54 * STEP, 320, 376), true);
  assert.deepEqual(marks(reel, 'film contact'), [[88, 202]]);
  assert.deepEqual(marks(belt, 'bullet impact'), [[265, 238]]);
  reel.dispose();
  assert.equal(belt.draw(55 * STEP, 320, 376), true);
  assert.deepEqual(marks(belt, 'bullet impact'), [[265, 238]]);
  assert.equal(body.destroyed, false);
});

void test('a spare VHS wrapper reuses either stage and returns each borrowed portrait on a switch or stop', async (t) => {
  const art = await shelves(t);
  const show = new FootworkShow(art);
  t.after(() => show.dispose());
  const body = art.actor('sheep');
  const first = new Map<string, FootworkShow['view']>();
  const borrowed = () =>
    show.view
      .getChildrenByLabel(/^(contact echo|film extra)$/, true)
      .filter((node) => isPaintedSprite(node) && node.texture === body).length;
  for (const gun of [true, false, true, false]) {
    const label = gun ? 'gunner' : 'screening';
    show.start(gun ? 'LLXRR.RX' : 'LLXRR.LL', -1);
    const stage = show.view.getChildByLabel(label, true);
    if (!stage) assert.fail('Missing ' + label);
    if (first.has(label)) assert.equal(stage, first.get(label));
    else first.set(label, stage);
    assert.equal(show.view.getChildrenByLabel(label, true).length, 1);
    assert.equal(borrowed(), 0);
    assert.equal(show.hit(60, 130, 64, body, 0), true);
    show.draw((gun ? 54 : 78) * STEP, 320, 376);
    assert.equal(borrowed(), 1);
  }
  show.stop();
  assert.equal(borrowed(), 0);
  assert.equal(show.hit(85, 200, 62, body, 1), false);
  assert.equal(show.draw(185 * STEP, 320, 376), false);
  assert.deepEqual(marks(show, 'film extra'), []);
  assert.deepEqual(marks(show, 'contact echo'), []);
});
