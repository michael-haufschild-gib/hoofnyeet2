import assert from 'node:assert/strict';
import test from 'node:test';
import { PRACTICE_SOUNDS } from '../../src/practice';
import { createFury } from '../../src/sim/sim';
import { levelSounds } from '../../src/audio/stream';
import { blankFury } from '../../src/sim/fresh';
import { FuryArt } from '../../src/view/art';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { commonPictures } from '../../src/view/pictures';
import { stopArt } from '../../src/view/players/program';
import { PracticeRig, PRACTICE_PICTURES } from '../../src/view/footwork/drill';
import { shaderCanvas } from '../support/shader-canvas';

void test('the title drill shares every recording after Farm and both taps from the tutorial', () => {
  const { route } = createFury({ seed: 11 });
  for (let stop = 0; stop <= 75; stop++) {
    const s = blankFury({ seed: 11, tutorial: stop === 0 });
    s.stop = stop;
    const pictures = new Set([
      ...commonPictures(s),
      ...FOOTWORK_PICTURES,
      ...stopArt(route, stop),
    ]);
    const sounds = new Set(levelSounds(s));
    assert.deepEqual(
      PRACTICE_PICTURES.filter((path) => !pictures.has(path)),
      [],
      'stop ' + stop,
    );
    assert.deepEqual(
      PRACTICE_SOUNDS.filter((sound) => !sounds.has(sound)).sort(),
      stop === 0 ? ['boing', 'laugh', 'tooth-plink'] : [],
      'stop ' + stop,
    );
  }
});

void test('both real practice hooves animate, move their own sheep and settle without a gameplay runner or any charge', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  const actor = new PracticeRig(art);
  const root = actor.view;
  const left = root.getChildByLabel('bag-left');
  const right = root.getChildByLabel('bag-right');
  const pony = root.getChildByLabel('pony');
  if (!left || !right || !pony) throw new Error('Practice room missing');
  actor.draw(0, 0, 1);
  actor.hit(-1, 0);
  actor.draw(0.08, 0.08, 1);
  assert.ok(left.rotation !== 0);
  assert.equal(right.rotation, 0);
  assert.equal(pony.scale.x, 1);
  actor.hit(1, 0.125);
  actor.draw(0.2, 0.12, 1);
  assert.ok(right.rotation !== 0);
  assert.equal(pony.scale.x, -1);
  actor.draw(1.5, 1.3, 1);
  assert.equal(left.rotation, 0);
  assert.equal(right.rotation, 0);
  root.destroy({ children: true });
  art.dispose();
  assert.equal(pony.destroyed, true);
});
