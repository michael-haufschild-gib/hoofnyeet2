import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { applyFury } from '../../../src/sim/def';
import { STEP } from '../../../src/sim/tuning';
import { headlinerRoom } from '../../../src/view/headliners/dais';
import { bossBout } from '../../combat/late-cast';
import { standsLayout } from '../../controls/stand-fixture';
import { findPerformer, sparringRing } from '../../headliners/rehearsal';
import { perfectBot, stepOnce } from '../../support/fury-bot';

function solarStage(t: TestContext, seed: number, count: number) {
  const { s, host } = bossBout(119, seed);
  s.tally.style = 3 * count;
  const { pony, cast } = sparringRing(t, 290);
  const mount = findPerformer(pony.view, 'hats');
  const rack = mount.children[0];
  if (!rack) assert.fail('Missing hat rack');
  function draw(tick: number) {
    const before = s.step;
    while (s.step < tick) {
      perfectBot(s, (button) => applyFury(s, button));
      for (const ev of stepOnce(s)) {
        if (ev.type === 'kick' || ev.type === 'super') pony.kick(s, ev);
      }
    }
    pony.update(s, s.time, (s.step - before) * STEP, 1);
  }
  const checkEyes = (view: ReturnType<typeof standsLayout>) => {
    cast.update(s, s.time, 0, view.span, headlinerRoom(view));
    const body = cast.headliner(host.uid);
    if (!body) assert.fail('Missing Blue');
    const disc = findPerformer(body, 'solar-disc');
    // The solar shader puts each eye at (±0.17, -0.07) in a two-unit square.
    for (const x of [-0.085, 0.085]) {
      const eye = disc.toGlobal({ x, y: -0.035 });
      for (const hat of rack.children) {
        const at = hat.toLocal(eye);
        assert.equal(
          hat.getLocalBounds().containsPoint(at.x, at.y),
          false,
          'hat over eye at ' + s.step + ' on ' + view.width,
        );
      }
    }
  };
  return { path: () => host.path.type, mount, rack, draw, checkEyes };
}

void test('a full tower and a half rack keep both eyes of the crossing Blue clear through a phone turn at 15, 30 and 60 Hz', (t) => {
  const short = standsLayout(568, 320);
  const tall = standsLayout(320, 568);
  const low = standsLayout(854, 248);
  for (const count of [6, 10]) {
    for (const stride of [2, 4, 8]) {
      const { rack, draw, checkEyes, path } = solarStage(
        t,
        count === 6 ? 1 : 2,
        count,
      );
      for (let tick = 388; tick < 480; tick += stride) {
        draw(tick);
        if (tick < 426 || tick > 464) continue;
        assert.equal(path(), 'arc');
        assert.equal(rack.children.length, count);
        checkEyes(short);
        checkEyes(tall);
        checkEyes(low);
      }
    }
  }
});

void test('the crown stands through the entrance, folds over the shoulders for the vault and springs back without losing a brim', (t) => {
  const { mount, rack, draw, path } = solarStage(t, 1, 10);
  draw(70);
  assert.equal(path(), 'arc');
  const crown = rack.children.at(-1);
  if (!crown) assert.fail('Missing crown');
  assert.equal(crown.y, -135);
  draw(409);
  assert.equal(path(), 'hold');
  for (let tick = 410; tick <= 444; tick++) draw(tick);
  assert.ok(crown.x < -40 && crown.y > -25);
  const tipped = mount.toLocal(crown.getGlobalPosition());
  assert.ok(tipped.x < -40 && tipped.y > 5);
  const bent = [crown.x, crown.y, crown.rotation, rack.scale.y];
  draw(444);
  assert.deepEqual([crown.x, crown.y, crown.rotation, rack.scale.y], bent);
  for (let tick = 445; tick <= 479; tick++) draw(tick);
  assert.equal(path(), 'hold');
  assert.equal(rack.scale.y, 1);
  assert.equal(Math.abs(rack.rotation), 0);
  assert.ok(crown.y < -90 && crown.y > -135);
  for (let tick = 480; tick <= 502; tick++) draw(tick);
  assert.ok(Math.abs(crown.y + 135) < 2);
  assert.equal(
    rack.children.filter((h) => h.visible && h.alpha === 1).length,
    10,
  );
});
