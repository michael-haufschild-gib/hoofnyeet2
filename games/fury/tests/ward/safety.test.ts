import assert from 'node:assert/strict';
import test from 'node:test';
import { SafetySign, safetyStop } from '../../src/view/arena/sign';
import { fitLayout } from '../../src/view/stage';

function schedule(seed: number) {
  const levels: number[] = [];
  for (let stop = 0; stop < 200; stop++)
    if (safetyStop(seed, stop)) levels.push(stop + 1);
  return levels;
}

void test('The inspector calls by surprise about once in seven stops and leaves three clear fights even across districts', () => {
  const visits = schedule(11);
  assert.deepEqual(
    visits.filter((level) => level <= 24),
    [5, 9, 15, 22],
  );
  assert.deepEqual(schedule(11), visits);
  assert.notDeepEqual(schedule(309), visits);
  let count = 0;
  for (let seed = 0; seed < 64; seed++) {
    const stops = schedule(seed);
    count += stops.length;
    for (const [i, here] of stops.entries()) {
      const next = stops[i + 1];
      if (next !== undefined) assert.ok(next - here >= 4);
    }
  }
  assert.ok(count >= 0.13 * 64 * 200 && count <= 0.16 * 64 * 200);
});

void test('An absent sign does no layout or lettering work and returns with a working counter and a fresh record', (t) => {
  const sign = new SafetySign();
  t.after(() => sign.view.destroy({ children: true }));
  const layout = fitLayout({
    width: 1366,
    height: 768,
    dpr: 1,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  const record = () =>
    sign.view.children.flatMap((c) =>
      'text' in c &&
      typeof c.text === 'string' &&
      c.text.startsWith('SITE RECORD')
        ? [c.text]
        : [],
    );
  sign.reset(safetyStop(11, 4));
  assert.equal(sign.view.visible, true);
  sign.report(55, 2);
  sign.update(5, 0, layout);
  assert.deepEqual(record(), ['SITE RECORD: 3']);
  const start = sign.view.x;
  sign.reset(safetyStop(11, 5));
  assert.equal(sign.view.visible, false);
  sign.report(70, 0);
  sign.update(14, 84, layout);
  assert.equal(sign.view.x, start);
  assert.deepEqual(record(), ['SITE RECORD: 3']);
  sign.reset(safetyStop(11, 8));
  sign.report(105, 3);
  sign.update(3, 0, layout);
  assert.equal(sign.view.visible, true);
  assert.deepEqual(record(), ['SITE RECORD: 0']);
  sign.update(5.8, 0, layout);
  assert.deepEqual(record(), ['SITE RECORD: 2']);
});
