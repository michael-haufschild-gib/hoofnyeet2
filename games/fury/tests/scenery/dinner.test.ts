import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FuryArt } from '../../src/view/art';
import { DINNER_FIT } from '../../src/view/scenery/composition';
import { DinnerMotion } from '../../src/view/scenery/dinner/dinner';
import type { banquetCutout } from '../../src/view/scenery/dinner/silhouettes';

function stage(t: TestContext, realm: keyof typeof DINNER_FIT) {
  const moon = realm === 'moon';
  const picture = bitmapTexture(
    moon ? new FakeBitmap(1536, 1024) : new FakeBitmap(1368, 912),
    realm,
  );
  const parts = bitmapTexture(
    moon ? new FakeBitmap(428, 192) : new FakeBitmap(768, 384),
    realm + '-parts',
  );
  const art = new FuryArt();
  const scene = new DinnerMotion(realm, picture, parts, art);
  t.after(() => {
    if (!scene.view.destroyed) scene.view.destroy({ children: true });
    art.dispose();
    parts.destroy(true);
    picture.destroy(true);
  });
  const find = (label: string) => {
    const part = scene.view.getChildByLabel(label, true);
    if (!part) throw new Error('Missing ' + label);
    return part;
  };
  return { scene, find, parts, picture };
}

function pinned(a: { x: number; y: number }, b: { x: number; y: number }) {
  assert.ok(Math.abs(a.x - b.x) < 0.001, a.x + ' ≠ ' + b.x);
  assert.ok(Math.abs(a.y - b.y) < 0.001, a.y + ' ≠ ' + b.y);
}

void test('the six hose segments stay joined between the emitter and claw during a mirrored lift', (t) => {
  const { scene, find } = stage(t, 'moon');
  const ship = find('saucer');
  const wrist = find('grabber');
  const crown = find('crown');
  const hose = scene.view.getChildrenByLabel('cable', true);
  scene.view.scale.set(-0.53, 0.53);
  scene.view.position.set(1134, -138);
  assert.equal(hose.length, 6);
  for (const seconds of [1.57, 2.73, 4.02, 8.28]) {
    scene.frame(seconds, 3, 0.6, 0);
    let tip = ship.toGlobal({ x: 80, y: 64 + 17 / 1.16 });
    for (const segment of hose) {
      pinned(tip, segment.toGlobal({ x: 3, y: 14 }));
      tip = segment.toGlobal({ x: 20, y: 14 });
    }
    pinned(tip, wrist.toGlobal({ x: 9 / 0.64, y: 0 }));
    pinned(
      wrist.toGlobal({ x: -34 / 0.64, y: 0 }),
      crown.toGlobal({ x: 21, y: 14 }),
    );
    const left = crown.toLocal({ x: 5, y: 23 }, find('left claw'));
    const right = crown.toLocal({ x: 4, y: 9 }, find('right claw'));
    assert.ok(left.x > 9 && left.x < 12 && left.y > 11 && left.y < 21);
    assert.ok(right.x > 30 && right.x < 33 && right.y > 10 && right.y < 19);
  }
});

void test('the first moon wreck rolls the cheese cart over the canopy and later kicks toss the crown', (t) => {
  const { scene, find } = stage(t, 'moon');
  const ship = find('saucer');
  const king = find('dairy king');
  const crown = find('crown');
  scene.wreck(1.1);
  scene.frame(1.71, 3, 0.6, 0);
  assert.ok(king.y > ship.y + 150);
  scene.frame(2.475, 0, 0.6, 0);
  assert.ok(king.x > ship.x + 200 && king.rotation < -2.9);
  scene.wreck(4);
  scene.kick(4, -1);
  scene.frame(4.368, 3, 0.6, 0);
  assert.ok(king.y < ship.y - 78);
  pinned(
    king.toGlobal({ x: 70, y: 81 + 83 / 0.84 }),
    ship.toGlobal({ x: 80, y: 64 }),
  );
  assert.equal(crown.y, -21);
  scene.frame(5, 3, 0.6, 0);
  assert.equal(crown.y, 14);
});

void test('the banquet lid pulls every braid taut from its own ceiling hook through the hoist and crash', (t) => {
  const { scene, find } = stage(t, 'feast');
  const cover = find('cloche');
  const cables = scene.view.getChildrenByLabel(/^(rope|chain)$/, true);
  assert.equal(cables.length, 7);
  const anchors = [
    [310, 169],
    [349, 135],
    [435, 87],
    [487, 34],
    [562, 108],
    [618, 142],
    [648, 165],
  ];
  scene.view.scale.set(-0.59, 0.59);
  scene.view.position.set(997, -113);
  for (const seconds of [0.73, 2.37, 2.69, 3.71, 18.88]) {
    scene.frame(seconds, 3, 0.65, 0);
    for (const [i, cable] of cables.entries()) {
      const [x, y] = anchors[i] ?? [];
      if (!x || !y) throw new Error('Lost ceiling hook');
      const point = cable.toGlobal({ x: cable.pivot.x, y: 480 });
      pinned(point, cover.toGlobal({ x: x - 172, y: y - 20 }));
      assert.ok(
        Math.abs(cable.x + Math.tan(cable.rotation) * (cable.y + 180) - x) <
          0.001,
      );
    }
  }
});

void test('both drumsticks meet their own moving contact on the bell before a double kick throws it upwards', (t) => {
  const { scene, find } = stage(t, 'feast');
  const cover = find('cloche');
  const near = find('near drumstick');
  const far = find('far drumstick');
  scene.wreck(0);
  scene.kick(2, -1);
  scene.kick(2, 1);
  scene.frame(2.11, 3, 0.65, 0);
  pinned(near.toGlobal({ x: 55, y: 6 }), cover.toGlobal({ x: 86, y: 364 }));
  pinned(far.toGlobal({ x: 58, y: 8 }), cover.toGlobal({ x: 181, y: 378 }));
  assert.equal(cover.y, 414);
  scene.frame(2.368, 3, 0.65, 0);
  assert.equal(cover.y, 320);
  scene.frame(2.74, 1, 0.65, 0);
  assert.equal(cover.y, 414);
});

void test('a repeat hoof keeps the current lid and leg poses while an unseen mirror skips straight to the same kick', (t) => {
  const { scene: a, find } = stage(t, 'feast');
  const { scene: b, find: second } = stage(t, 'feast');
  a.wreck(0.65);
  b.wreck(0.65);
  a.kick(3, 1);
  b.kick(3, 1);
  a.frame(3.22, 0, 0.65, 0);
  const angle = find('far drumstick').rotation;
  const height = find('cloche').y;
  a.kick(3.22, 1);
  b.kick(3.22, 1);
  a.frame(3.22, 0, 0.65, 0);
  assert.equal(find('far drumstick').rotation, angle);
  assert.equal(find('cloche').y, height);
  a.frame(3.49, 1, 0.65, 0);
  b.frame(3.49, 3, 0.65, 0);
  assert.equal(find('cloche').y, second('cloche').y);
  assert.equal(
    find('far drumstick').rotation,
    second('far drumstick').rotation,
  );
});

void test('both paintings hold the original pose during a dissolve or unsafe crop and release only their own sheet frames', (t) => {
  for (const realm of ['feast', 'moon'] as const) {
    const { scene, find, picture, parts } = stage(t, realm);
    assert.equal(scene.view.scale.x, picture.width / 1536);
    assert.equal(scene.view.scale.y, picture.height / 1024);
    const subject = find(realm === 'feast' ? 'cloche' : 'saucer');
    scene.frame(0, 0, 0.7, 0);
    const y = subject.y;
    scene.frame(0.54, 0, 0.7, 0.6);
    assert.equal(subject.y, y);
    scene.wreck(0.6);
    scene.kick(1, 1);
    scene.frame(1.1, 1, 0.4, 0.6);
    assert.equal(subject.y, y);
    assert.equal(parts.listenerCount('update'), 1);
    scene.view.destroy({ children: true });
    assert.equal(parts.listenerCount('update'), 0);
    assert.equal(parts.destroyed, false);
    assert.equal(picture.destroyed, false);
  }
});

void test('the full orbit and service stay above the moving lane through repeated alternating hits', (t) => {
  for (const realm of ['moon', 'feast'] as const) {
    const { scene, picture } = stage(t, realm);
    const ridge = DINNER_FIT[realm].ridge;
    let lowest = 0;
    for (let i = 0; i < 360; i++) {
      const time = i / 24;
      if (i === 179) scene.wreck(time);
      if (i % 5 === 2) scene.kick(time, i % 2 === 0 ? 1 : -1);
      scene.frame(time, 0, ridge, 0);
      lowest = Math.max(lowest, scene.view.getBounds().maxY);
    }
    assert.ok(lowest > 0.55 * picture.height);
    assert.ok(lowest < (ridge - 0.004) * picture.height, realm + ' ' + lowest);
  }
});

void test('a shallow landscape keeps the moon lift and dinner bell in view while the road and tray stay planted', (t) => {
  const moon = stage(t, 'moon');
  const feast = stage(t, 'feast');
  const plate = feast.find('tray');
  const pin = plate.toGlobal({ x: 208, y: 92 });
  moon.scene.fitSky(-366 / 1024);
  feast.scene.fitSky(-417 / 1024);
  moon.scene.frame(2.86, 3, 0.6, 0);
  feast.scene.frame(1.23, 3, 0.65, 0);
  const crown = moon.find('crown').toGlobal({ x: 21, y: 14 });
  const rim = feast.find('cloche').toGlobal({ x: 306, y: 385 });
  assert.ok(crown.y > 400 && crown.y < 560);
  assert.ok(rim.y > (417 * 912) / 1024);
  pinned(plate.toGlobal({ x: 208, y: 92 }), pin);
  pinned(moon.find('court').toGlobal({ x: 850, y: 603 }), { x: 850, y: 603 });
  moon.scene.fitSky(-0.01);
  feast.scene.fitSky(-0.01);
  assert.equal(moon.find('court').scale.x, 1);
  assert.equal(feast.find('supper').scale.y, 1);
  pinned(plate.toGlobal({ x: 208, y: 92 }), pin);
});

void test('a left strike moves the near drumstick and a right strike moves the far one on the same clock', (t) => {
  const a = stage(t, 'feast');
  const b = stage(t, 'feast');
  a.scene.wreck(0.5);
  b.scene.wreck(0.5);
  a.scene.kick(3.18, -1);
  b.scene.kick(3.18, 1);
  a.scene.frame(3.29, 0, 0.65, 0);
  b.scene.frame(3.29, 0, 0.65, 0);
  assert.ok(
    a.find('near drumstick').rotation >
      b.find('near drumstick').rotation + 0.31,
  );
  assert.ok(
    b.find('far drumstick').rotation > a.find('far drumstick').rotation + 0.31,
  );
});

void test('the sleeper starts with closed lids, tries to sleep again, then watches the flying cover after a special', (t) => {
  const { scene, find } = stage(t, 'feast');
  const eyelid = find('eyelid');
  scene.frame(0.85, 0, 0.65, 0);
  assert.equal(eyelid.visible, false);
  scene.frame(3.18, 3, 0.65, 0);
  assert.equal(eyelid.visible, true);
  scene.frame(5.65, 1, 0.65, 0);
  assert.equal(eyelid.visible, false);
  scene.wreck(6.25);
  scene.frame(12.74, 3, 0.65, 0);
  assert.equal(eyelid.visible, true);
});

void test('a rapid opposite kick catches the falling lid before it can launch again', (t) => {
  const { scene, find } = stage(t, 'feast');
  scene.wreck(0);
  const cover = find('cloche');
  const toe = find('far drumstick');
  scene.kick(3, -1);
  scene.frame(3.26, 0, 0.65, 0);
  const height = cover.y;
  assert.ok(height < 360);
  scene.kick(3.26, 1);
  scene.frame(3.26, 0, 0.65, 0);
  assert.equal(cover.y, height);
  scene.frame(3.37, 3, 0.65, 0);
  assert.equal(cover.y, 414);
  pinned(toe.toGlobal({ x: 58, y: 8 }), cover.toGlobal({ x: 181, y: 378 }));
});

void test('the rover shadow meets the tyres on the road and stays behind when the grabber lifts them', (t) => {
  const { scene, find } = stage(t, 'moon');
  const cart = find('dairy king');
  const shadow = find('tyre shadow');
  scene.frame(0.64, 3, 0.6, 0);
  const tyre = cart.toGlobal({ x: 108, y: 155 });
  assert.ok(Math.abs(tyre.y - shadow.y) < 0.5);
  const first = cart.x;
  scene.frame(1.45, 3, 0.6, 0);
  assert.ok(cart.x < first - 30);
  scene.frame(2.91, 3, 0.6, 0);
  assert.ok(cart.x > first);
  pinned(shadow.getGlobalPosition(), { x: cart.x, y: 603 });
  assert.ok(Math.abs(cart.toGlobal({ x: 108, y: 155 }).y - shadow.y) < 0.5);
  for (const seconds of [3.94, 6.8 + 2.91]) {
    scene.frame(seconds, 3, 0.6, 0);
    assert.equal(shadow.y, 603);
    assert.ok(cart.toGlobal({ x: 108, y: 155 }).y < shadow.y - 120);
  }
});

function isPiece(
  child: DinnerMotion['view'],
): child is ReturnType<typeof banquetCutout> {
  return 'geometry' in child && 'texture' in child;
}

void test('the six banquet cutouts keep the same atlas coordinates as the original layers and release all buffers', (t) => {
  const { scene, find, parts } = stage(t, 'feast');
  const labels = [
    'cloche',
    'roast',
    'near drumstick',
    'far drumstick',
    'head',
    'tray',
  ];
  const cutouts = labels.map(find).filter(isPiece);
  assert.equal(cutouts.length, 6);
  let area = 0;
  let rectangles = 0;
  for (const cutout of cutouts) {
    assert.equal(cutout.autoUpdate, false);
    const { geometry, texture } = cutout;
    const p = geometry.positions;
    assert.equal(geometry.batchMode, 'batch');
    assert.equal(texture.source, parts.source);
    rectangles += texture.width * texture.height;
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i] ?? 0;
      const y = p[i + 1] ?? 0;
      const next = (i + 2) % p.length;
      area += (x * (p[next + 1] ?? 0) - y * (p[next] ?? 0)) / 2;
      assert.equal(geometry.uvs[i], Math.fround(x / texture.width));
      assert.equal(geometry.uvs[i + 1], Math.fround(y / texture.height));
    }
  }
  assert.equal(rectangles, 432720);
  assert.ok(area > 280000 && area < 0.69 * rectangles);
  const buffers = cutouts.flatMap((c) => c.geometry.buffers);
  scene.view.destroy({ children: true });
  assert.equal(buffers.filter((b) => b.destroyed).length, 18);
  assert.equal(parts.destroyed, false);
});
