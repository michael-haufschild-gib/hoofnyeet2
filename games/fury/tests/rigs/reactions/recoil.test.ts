import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../../src/sim/tuning';
import type { Side } from '../../../src/sim/types/types';
import { marchingSheep } from '../../combat/entrants';
import { contactStage } from '../../support/contacts';
import { shoeTip } from '../shoe-tip';

function clash(t: TestContext, side: Side) {
  const ring = contactStage(t);
  const { s, draw, advance, cast, pony, actors } = ring;
  const other = side === 1 ? -1 : 1;
  const lead = marchingSheep(s, STEP, side);
  lead.actor = 'kidney';
  const second = marchingSheep(s, STEP, other);
  second.actor = 'lungs';
  marchingSheep(s, 0.48, side).actor = 'bell';
  draw(290);
  for (let i = 0; i < 36; i++) {
    const events = advance();
    const hurt = events.find((e) => e.type === 'hurt');
    if (!hurt) {
      draw(290);
      continue;
    }
    assert.equal(hurt.uid, lead.uid);
    const bonk = events.find((e) => e.type === 'bonk');
    if (!bonk) assert.fail('second lane should bounce');
    assert.equal(bonk.uid, second.uid);
    const pin = cast.blows.point(hurt.uid);
    if (!pin) assert.fail('impact already gone');
    pony.hurt(s, hurt, undefined, pin);
    cast.contact(pony, s, bonk);
    const body = actors.getChildByLabel(lead.actor);
    const harmless = actors.getChildByLabel(second.actor);
    const crowd = actors.getChildByLabel('bell');
    if (!body || !harmless || !crowd) assert.fail('missing cast');
    return { ...ring, pin, body, harmless, crowd, lead, second };
  }
  return assert.fail('no collision');
}

void test('a simultaneous Opera pileup crumples the attacker that cost a heart and keeps the harmless bounce behind it', (t) => {
  for (const side of [-1, 1] as const) {
    const {
      pin,
      s,
      body,
      harmless,
      crowd,
      cast,
      pony,
      draw,
      lead,
      second,
      advance,
    } = clash(t, side);
    draw(290);
    assert.equal(s.pony.hearts, 2);
    const aspect = (item: typeof body) => Math.abs(item.scale.x / item.scale.y);
    assert.ok(aspect(body) + 0.25 < aspect(harmless));
    assert.ok(harmless.zIndex < body.zIndex && body.zIndex < pony.view.zIndex);
    assert.ok(crowd.zIndex < pony.view.zIndex);
    for (let i = 0; i < 9; i++) advance();
    draw(290);
    assert.equal(cast.blows.held(lead.uid), true);
    assert.equal(cast.blows.held(second.uid), false);
    assert.ok(pin.x * side >= 29 && pin.x * side < 40);
    for (let i = 0; i < 32; i++) advance();
    draw(290);
    assert.equal(cast.where(lead.uid), null);
    assert.equal(cast.where(second.uid), null);
  }
});

void test('the bruise stays at the true flank through a delayed draw and an instant turn without shifting the counter heel', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, cast, pony, draw, advance, pin } = clash(t, side);
    for (let i = 0; i < 9; i++) advance();
    draw(290);
    const bruise = pony.view.getChildByLabel('rib strike');
    const rig = pony.view.getChildByLabel(pony.rig.id);
    if (!bruise || !rig) assert.fail('missing ribs');
    const spot = () => bruise.toGlobal({ x: 0, y: 0 });
    assert.ok(pony.view.getChildIndex(bruise) < pony.view.getChildIndex(rig));
    assert.ok(Math.hypot(spot().x - pin.x, spot().y - pin.y) < 0.01);
    const other = side === -1 ? 1 : -1;
    const target = marchingSheep(s, s.time + STEP, other);
    draw(290);
    advance(other === 1 ? 'R' : 'L');
    draw(290);
    const contact = cast.blows.point(target.uid);
    if (!contact) assert.fail('missed counter');
    const heel = shoeTip(pony, other);
    assert.ok(Math.hypot(heel.x - contact.x, heel.y - contact.y) < 0.01);
    assert.ok(spot().x * side > 29);
    assert.equal(bruise.visible, true);
    for (let i = 0; i < 30; i++) advance();
    draw(290);
    assert.equal(bruise.visible, false);
    assert.equal(pony.view.zIndex, 7);
  }
});

void test('a helmet and its following mercy rebound leave the pony clear of a damage accent', (t) => {
  const { s, advance, draw, cast, pony } = contactStage(t);
  s.pony.helmet = true;
  marchingSheep(s, STEP, -1);
  marchingSheep(s, STEP, 1);
  draw(290);
  const results = [];
  for (let tick = 0; tick < 36; tick++) {
    for (const event of advance()) {
      if (event.type !== 'bonk' && event.type !== 'block') continue;
      cast.contact(pony, s, event);
      results.push(event.type);
    }
    draw(290);
  }
  assert.deepEqual(results, ['block', 'bonk']);
  assert.equal(s.tally.hurts, 0);
  assert.equal(
    pony.view.getChildByLabel('rib strike')?.visible ?? false,
    false,
  );
  assert.equal(pony.view.zIndex, 7);
});
