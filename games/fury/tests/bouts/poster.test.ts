import assert from 'node:assert/strict';
import test from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { Banner } from '../../src/view/banner';
import { openingChallenge } from '../../src/view/controls/billing';
import { openingBeat } from '../../src/view/controls/headline';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';

const ACTS = [
  [2, 'KICK THE PIE BACK'],
  [4, 'BOOT BOTH LEGS'],
  [5, 'JAM THE HATCH'],
  [7, 'KICK THE CLAWS'],
  [8, '3 KICKS TO REVERSE'],
  [13, 'TIP IT IN 2 KICKS'],
  [21, 'KICK THE LIMBS OFF'],
  [26, 'KICK THE SMOG BACK'],
  [28, 'RETURN TO SENDER'],
  [32, 'FLIP THE CHEF'],
  [37, 'KICK THE THIEF'],
  [56, 'KICK EITHER HANDLE'],
  [200, 'OR IT FIRES BACK'],
] as const;

void test('each opening prints the physical response after the entrance on a narrow and a short phone', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true, context: true }));
  for (const [level, goal] of ACTS) {
    const { s } = bossBout(level - 1);
    const [title, sub] = openingChallenge(s);
    assert.equal(sub, goal, 'level ' + level);
    const billing = s.enemies.length === 1 ? 1 : 2;
    banner.show({ title, sub, billing, span: 2.6 });
    for (let tick = 0; tick < 180 && !s.enemies[0]?.count; tick++) stepOnce(s);
    assert.equal(openingBeat(s, billing, false), 'title');
    for (const [width, height] of [
      [320, 568],
      [430, 235],
    ] as const) {
      banner.update(s, standsLayout(width, height), 0.41);
      const lines = posterLines(banner.view.children);
      assert.deepEqual(
        lines.map((line) => line.text.replaceAll('\n', ' ')),
        [title, goal],
      );
      for (const line of lines) {
        const box = line.getBounds();
        assert.ok(
          box.left >= 0 && box.right <= width,
          level + ' width ' + width,
        );
      }
    }
  }
});

void test('the punch challenge clears on the first real claw counter without waiting for a projectile', () => {
  const { s, host } = bossBout(6);
  assert.equal(openingBeat(s, 1, true), 'title');
  assert.equal(openingBeat(s, 1, false), 'stunt');
  for (let i = 0; i < 360 && !kickable(s, host, host.side); i++) stepOnce(s);
  assert.equal(openingBeat(s, 1, false), 'title');
  tapFury(s, host.side);
  stepOnce(s);
  assert.ok(host.hp < host.maxHp);
  assert.equal(openingBeat(s, 1, true), 'fight');
});
