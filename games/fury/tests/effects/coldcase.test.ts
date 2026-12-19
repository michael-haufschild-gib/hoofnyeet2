import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FuryArt } from '../../src/view/art';
import { ColdCase } from '../../src/view/gear/coldcase';

function delivery(t: TestContext) {
  const art = new FuryArt();
  const rig = new ColdCase(art);
  assert.equal(rig.view.visible, false);
  assert.equal(rig.shot.visible, false);
  rig.view.position.set(160, -18);
  rig.shot.position.copyFrom(rig.view.position);
  const part = (label: string) => {
    const node =
      rig.view.getChildByLabel(label, true) ??
      rig.shot.getChildByLabel(label, true);
    if (!node) throw new Error('Missing ' + label);
    return node;
  };
  t.after(() => {
    rig.view.destroy({ children: true, context: true });
    rig.shot.destroy({ children: true, context: true });
    art.dispose();
  });
  return { rig, part };
}

void test('the fish breaks out at the freezer, bends both fins and puts its upper tooth on a moving target on either side', (t) => {
  const { rig, part } = delivery(t);
  const fish = part('mackerel');
  const head = part('fang');
  const bounds = head.getLocalBounds();
  const tooth = {
    x: bounds.left + (121 * bounds.width) / 144,
    y: bounds.top + (73 * bounds.height) / 144,
  };
  const fang = { x: 0, y: 0 };
  const tail = part('tail');
  const fin = part('dorsal');
  const bone = part('gills');
  for (const side of [-1, 1]) {
    for (const height of [0, -44, -165, -258]) {
      for (const far of [0, 12, 92, 260]) {
        rig.pose('fire', 0, side * (far + 48), height - 15);
        assert.equal(fish.visible, false);
        rig.pose('fire', 0.102, side * (far + 43), height - 14);
        assert.equal(fish.visible, true);
        assert.equal(rig.shot.visible, true);
        assert.ok(Math.abs(fish.x - 28) < 1);
        assert.ok(Math.abs(fish.y + 54) < 1);
        const back = bone.rotation;
        const tip = tail.rotation;
        const spine = fin.rotation;
        rig.pose('fire', 0.52, side * (far + 23), height - 8);
        assert.ok(fish.y < -27 + height * 0.45);
        assert.notEqual(bone.rotation, back);
        assert.notEqual(tail.rotation, tip);
        assert.notEqual(fin.rotation, spine);
        rig.pose('fire', 1, side * far, height);
        head.toGlobal(tooth, fang);
        assert.ok(Math.abs(fang.x - (160 + side * far)) < 0.00001);
        assert.ok(Math.abs(fang.y - (-18 + height)) < 0.00001);
        assert.equal(fish.scale.x, 1);
      }
    }
  }
});

void test('the drop jars the door open, the airborne heart returns to its drawer and the freezer leaves shut without a stray shot', (t) => {
  const { rig, part } = delivery(t);
  const box = part('freezer');
  const eyes = part('glare');
  const door = part('door');
  const heart = part('sweetheart');
  const tray = part('crisper');
  const ice = part('frozen');
  const fish = part('mackerel');
  rig.pose('fall', 0, 1, 0);
  assert.equal(box.y, -760);
  const shut = door.scale.x;
  rig.pose('fall', 1, 1, 0);
  assert.equal(Math.abs(box.y), 0);
  const squint = eyes.scale.y;
  rig.pose('land', 0.6, 1, 0);
  assert.ok(door.scale.x < 0);
  assert.ok(heart.y < tray.y - 36);
  rig.pose('wait', 0, 1, 0);
  assert.ok(heart.y > tray.y - 10);
  assert.ok(eyes.scale.y > squint * 3);
  const rested = ice.rotation;
  rig.pose('wait', 0.16, 1, 0);
  assert.ok(box.y < -4);
  assert.notEqual(ice.rotation, rested);
  assert.equal(fish.visible, false);
  rig.pose('fire', 0.48, -88, -51);
  assert.equal(fish.visible, true);
  assert.equal(ice.visible, false);
  rig.pose('leave', 1, -88, -51);
  assert.equal(box.y, -760);
  assert.equal(door.scale.x, shut);
  assert.equal(rig.view.visible, false);
  assert.equal(rig.shot.visible, false);
  assert.equal(fish.visible, false);
  assert.equal(ice.visible, true);
});

void test('a mackerel crossing either lane clears the pony’s face and still reaches a moving target on the scheduled bite', (t) => {
  const { rig, part } = delivery(t);
  const fish = part('mackerel');
  for (const side of [-1, 1] as const) {
    for (const start of [184, 251, 394]) {
      for (const end of [177, 237, 381]) {
        const floor = start === 184 ? -36 : 0;
        rig.view.position.set(-side * start, floor);
        rig.shot.position.copyFrom(rig.view.position);
        for (let frame = 1; frame <= 60; frame++) {
          const k = frame / 60;
          const target = end + 25 * (1 - k);
          rig.pose('fire', k, side * (target + start), -70 - floor, side);
          if (!fish.visible) continue;
          const x = rig.shot.x + side * fish.x;
          const y = rig.shot.y + fish.y;
          if (Math.abs(x) < 64)
            assert.ok(y < -178, 'fish crossed the face at ' + x + ',' + y);
          assert.ok(y > -263, 'fish met the score at ' + y);
        }
        assert.equal(rig.shot.x + side * fish.x, end * side);
        assert.equal(rig.shot.y + fish.y, -70);
      }
    }
  }
  rig.view.position.set(234, -12);
  rig.pose('fire', 0.55, 124, -55, 1);
  assert.ok(fish.y > -124 && fish.y < -98);
});
