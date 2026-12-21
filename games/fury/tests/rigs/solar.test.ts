import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CastMember } from '../../src/view/players/member';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

/** A filter fills the screen-space bounds. Local UVs follow the painted diameter during a spin. */
function paintedWidth(face: CastMember['sprite']) {
  if (face.filters?.length) return face.getBounds().width;
  const bounds = face.getLocalBounds();
  const a = face.toGlobal({ x: bounds.minX, y: 0 });
  const b = face.toGlobal({ x: bounds.maxX, y: 0 });
  return Math.hypot(b.x - a.x, b.y - a.y);
}

void test('a spinning solar shot keeps the same diameter through a quarter turn on both sides of the stage', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const side of [-1, 1] as const) {
    const s = createFury({ seed: 11 });
    const e = marchingSheep(s, 1, side);
    e.actor = 'sun';
    e.kind = 'shot';
    e.path = { type: 'lob', span: 1, height: 116, apex: 124 };
    e.size = 0.3;
    const member = new CastMember(art, s, e, false);
    const { sprite } = member;
    for (const time of [0, Math.PI / 44, Math.PI / 22]) {
      member.place(s, e, time, 580);
      assert.ok(Math.abs(sprite.rotation + side * 11 * time) < 0.001);
      const width = paintedWidth(sprite);
      assert.ok(Math.abs(width - 126) < 0.01, 'solar shot ' + width);
    }
    sprite.destroy();
    member.shadow.destroy({ context: true });
  }
});

void test('all three solar headliners keep their face size as they bank across the arena', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const actor of ['sun', 'blueSun', 'brenda'] as const) {
    const s = createFury({ seed: 11 });
    const e = marchingSheep(s, 1, -1);
    e.actor = actor;
    e.kind = 'boss';
    e.path = { type: 'arc', from: -250, to: 250, at: 0, span: 1, apex: 200 };
    e.count = 2;
    e.next = 1.16;
    const member = new CastMember(art, s, e, false);
    const face = member.sprite.children.find(
      (child) => child.label !== 'loaded' && 'texture' in child,
    );
    if (!face) throw new Error('No face on ' + actor);
    member.place(s, e, 0.25, 580);
    const width = paintedWidth(face);
    assert.ok(Math.abs(face.rotation) > 0.1, actor);
    assert.ok(
      Math.abs(width - (actor === 'brenda' ? 124 : 420)) < 0.01,
      actor + ' diameter ' + width,
    );
    member.sprite.destroy({ children: true });
    member.shadow.destroy({ context: true });
  }
});
