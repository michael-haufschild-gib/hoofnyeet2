import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import type { Enemy } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { bookRoadshow } from '../../src/view/players/booking';
import { CastMember } from '../../src/view/players/member';
import { HatSpot } from '../../src/view/gear/tinhats';
import { chargedWave, marchingSheep } from '../combat/entrants';

before(() => bookRoadshow());

function pack(t: TestContext) {
  const s = chargedWave();
  const art = new FuryArt();
  function giant() {
    const e = marchingSheep(s, 2, s.uid % 2 === 0 ? 1 : -1);
    e.hp = e.maxHp = 2;
    e.size = 1.6;
    return e;
  }
  function draw(e: Enemy) {
    const m = new CastMember(art, s, e, false);
    m.place(s, e, 1.1, 418);
    t.after(() => {
      m.sprite.destroy();
      m.shadow.destroy({ context: true });
    });
    return m;
  }
  return { s, giant, draw };
}

void test('A pack entering from both sides leaves one full giant and four visibly tougher sheep in arrival order', (t) => {
  const { s, giant, draw } = pack(t);
  const packmates = Array.from({ length: 5 }, giant);
  s.enemies.reverse();
  const before = structuredClone(s.enemies);
  const actors = packmates.map(draw);
  assert.deepEqual(
    actors.map((m) => m.h),
    [104 * 1.6, 104 * 1.2, 104 * 1.2, 104 * 1.2, 104 * 1.2],
  );
  assert.deepEqual(s.enemies, before);
});

void test('A surviving giant keeps its hooves, helmet and shadow in place when the leader leaves and the viewport turns', (t) => {
  const { s, giant, draw } = pack(t);
  giant();
  const e = giant();
  const m = draw(e);
  const hat = new HatSpot();
  s.enemies.shift();
  m.place(s, e, 1.4, 206);
  m.seat(e, m.sprite, hat, 206);
  assert.equal(m.h, 104 * 1.2);
  assert.equal(hat.tall, m.h);
  assert.ok(Math.abs(m.y + m.h * 0.47 - m.shadow.y) < 0.001);
  assert.equal(m.shadow.scale.x, m.h / 110);
  s.enemies.shift();
  assert.equal(draw(giant()).h, 104 * 1.6);
});

void test('A large tank takes the large slot while ordinary and tiny sheep leave it free and keep their sizes', (t) => {
  const { s, giant, draw } = pack(t);
  const tiny = marchingSheep(s, 2, 1);
  tiny.size = 0.72;
  const regular = marchingSheep(s, 2, -1);
  const guest = marchingSheep(s, 2, 1);
  guest.kind = 'tank';
  const first = giant();
  assert.deepEqual(
    [tiny, regular, first].map((e) => draw(e).h),
    [104 * 0.72, 104, 104 * 1.6],
  );
  s.enemies.length = 0;
  const truck = marchingSheep(s, 2, 1);
  truck.kind = 'tank';
  truck.actor = 'fireWagon';
  assert.equal(draw(truck).h, 160);
  assert.equal(draw(giant()).h, 104 * 1.2);
});
