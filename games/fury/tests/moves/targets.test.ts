import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK, type FootCode } from '../../src/sim/footwork';
import { moveTargets } from '../../src/ui/moves/rehearsal';

function targets(code: FootCode) {
  const figure = FOOTWORK.find((m) => m.code === code);
  if (!figure) throw new Error('Missing move ' + code);
  return moveTargets(figure);
}

void test('the move book sends both beginner attacks left despite the two right kicks in Bench Press', () => {
  for (const code of ['LLRR.LL', 'LLRR.RR'] as const)
    assert.deepEqual(targets(code), {
      label: 'Up to 3 left',
      spoken: 'Up to 3 targets on the left',
    });
  assert.equal(targets('LLRLR.RR').label, 'Up to 4 right');
});

void test('the move book reads the mirrored sweep aloud and keeps one shared cap on a two-sided strike', () => {
  assert.deepEqual(targets('LRRL.LL'), {
    label: 'Up to 1 left · 2 right',
    spoken: 'Up to 3 targets. 1 right, 1 left, 1 right.',
  });
  assert.deepEqual(targets('LLRR.RX'), {
    label: 'Up to 2 right · 2 either',
    spoken: 'Up to 4 targets. 2 right, 2 from either side.',
  });
  assert.equal(targets('LLXRR.RX').label, 'Up to 3 left · 3 right');
});

void test('the guide keeps attacks on both sides separate from shared targets without printing a second input sequence', () => {
  for (const figure of FOOTWORK) {
    const { label } = moveTargets(figure);
    assert.doesNotMatch(label, /[←→↔]/u);
  }
  const figure = FOOTWORK[38];
  if (!figure) throw new Error('Missing move 39');
  assert.equal(moveTargets(figure).label, 'Up to 1 left · 2 right · 3 either');
});

void test('only Last Barbecue and Factory Reset reach the whole crowd on both sides', () => {
  assert.deepEqual(
    FOOTWORK.filter(
      (figure) => moveTargets(figure).label === 'All in reach · BOTH',
    ).map((figure) => figure.code),
    ['LRXLL.RX', 'LRXRR.RX'],
  );
});
