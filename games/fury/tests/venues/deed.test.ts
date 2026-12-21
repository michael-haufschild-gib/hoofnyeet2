import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { slay } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { SHOE_SHEET } from '../../src/view/pictures';
import { headlinerPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { letteringCanvas, posterLines } from '../support/lettering';
import { isPaintedSprite, theatre } from '../support/theatre';

async function delivery(t: TestContext, level = 100, mail = true) {
  letteringCanvas(t);
  const { s, host } = bossBout(level - 1);
  const ring = rehearseClimax(t, s, 290);
  const { show, art, advance } = ring;
  theatre(t, 864, 576);
  if (mail) await art.load(headlinerPath('postmaster'));
  await art.load(headlinerPath('claw'));
  await art.load(SHOE_SHEET);
  const banner = new Banner();
  show.banner = banner;
  t.after(() => banner.view.destroy({ children: true, context: true }));
  const resize = (width: number, height: number) => {
    const layout = fitLayout(knockoutScreen(width, height));
    show.stage.layout = layout;
    show.stage.world.position.set(layout.cx, layout.ground);
    show.stage.world.scale.set(layout.zoom);
    banner.update(s, layout, 0);
    return layout;
  };
  resize(320, 568);
  advance(112);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) throw new Error('Missing visiting boss');
  const wait = (ticks: number) => {
    advance(ticks);
    banner.update(s, show.stage.layout, ticks * STEP);
  };
  const drop = (...victims: (typeof host)[]) => {
    for (const e of victims) slay(s, e, 'special', 'perfect');
    advance(1);
    banner.update(s, show.stage.layout, 0);
  };
  const find = (label: string) => findPerformer(banner.view, label);
  return { ...ring, drop, host, guest, banner, wait, find, resize };
}

void test('the hundredth double knockout takes one letter and stamp from the Postmaster and inks the deed at impact', async (t) => {
  const { host, guest, drop, s, wait, banner, find, art, remains, sounds } =
    await delivery(t);
  const [, , , stamp, letter] = art.headliner('postmaster');
  assert.deepEqual([host.actor, guest.actor], ['postmaster', 'claw']);
  drop(guest, host);
  assert.equal(s.phase, 'clear');
  wait(59);
  assert.equal(banner.speaking, false);
  wait(2);
  const deed = find('farm deed');
  assert.equal(deed.visible, true);
  assert.equal(find('love letter').visible, true);
  assert.equal(banner.room(s), 'hidden');
  assert.equal(
    remains.some((part) => part.texture === stamp || part.texture === letter),
    false,
  );
  assert.equal(
    remains.some((part) => part.texture === art.headliner('claw')[2]),
    true,
  );
  wait(44);
  assert.equal(find('hundred').visible, false);
  assert.equal(find('sun seal').visible, false);
  wait(1);
  assert.equal(find('hundred').visible, true);
  assert.equal(find('sun seal').visible, true);
  assert.equal(find('postal hammer').visible, true);
  assert.equal(find('yeeted').visible, false);
  wait(24);
  assert.equal(find('postal hammer').visible, false);
  assert.equal(posterLines(banner.view.children).length, 1);
  assert.equal(sounds.filter((cue) => cue === 'boss-slam').length, 1);
  wait(69);
  assert.equal(deed.destroyed, true);
  assert.equal(letter?.destroyed, false);
  assert.match(posterLines(banner.view.children)[0]?.text ?? '', /^RANK /);
});

async function survivor(t: TestContext, first: 'claw' | 'postmaster') {
  const { host, guest, drop, s, wait, banner, find, resize } =
    await delivery(t);
  drop(host.actor === first ? host : guest);
  wait(42);
  assert.equal(s.phase, 'boss');
  assert.equal(banner.view.getChildByLabel('farm deed'), null);
  drop(host.actor === first ? guest : host);
  assert.equal(s.phase, 'clear');
  wait(54);
  wait(7);
  const letter = find('love letter');
  const start = letter.toGlobal({ x: 0, y: 0 });
  wait(16);
  const midway = letter.toGlobal({ x: 0, y: 0 });
  assert.ok(midway.y < start.y - 55);
  assert.ok(Math.abs(160 - midway.x) < Math.abs(160 - start.x));
  wait(51);
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [1280, 720],
    [390, 844],
  ] as const) {
    const { sky, ui } = resize(w, h);
    const size = find('hundred').getBounds();
    const seal = find('sun seal').getBounds();
    assert.ok(size.left > sky.left && seal.right < sky.right);
    assert.ok(size.right < seal.left);
    assert.ok(size.top >= sky.top && seal.top >= sky.top);
    const limit = sky.bottom - Math.min(42 * ui, 0.29 * (sky.bottom - sky.top));
    assert.ok(size.bottom <= limit && seal.bottom <= limit);
    assert.ok(size.height >= (h === 320 ? 20 : 31));
  }
  return midway.x - start.x;
}

void test('level 100 waits for the visiting claw to fall after the Postmaster and fits the returned deed in either orientation', async (t) => {
  assert.ok((await survivor(t, 'postmaster')) < -14);
});

void test('level 100 preserves the mounted letter when the Postmaster outlives the claw', async (t) => {
  assert.ok((await survivor(t, 'claw')) > 14);
});

void test('the last claw on level 100 releases a hand-sized letter between its tines on the first breakup frame', async (t) => {
  const { host, guest, drop, wait, art, remains, find, show } =
    await delivery(t);
  drop(host);
  wait(42);
  drop(guest);
  wait(60);
  const cell = art.headliner('claw')[2];
  const claw = remains.find((part) => part.texture === cell);
  if (claw?.rotation === undefined) throw new Error('Missing last claw');
  const paper = find('love letter');
  const start = show.stage.world.toLocal({ x: 0, y: 0 }, paper);
  const c = Math.cos(claw.rotation);
  const r = Math.sin(claw.rotation);
  const dx = -0.266 * claw.width * claw.flip;
  const dy = -0.16 * claw.height;
  const x = claw.x + dx * c - dy * r;
  const y = claw.y + dx * r + dy * c;
  assert.ok(paper.getBounds().width > 30);
  assert.ok(Math.abs(paper.rotation - claw.rotation) < 0.08);
  assert.ok(Math.abs(start.x - x) < 8 && Math.abs(start.y - y) < 22);
  assert.equal(find('hundred').visible, false);
});

async function ordinary(t: TestContext, level: number, mail = true) {
  const { host, guest, drop, banner, wait, find, s } = await delivery(
    t,
    level,
    mail,
  );
  drop(host, guest);
  wait(134);
  assert.equal(s.phase, 'clear');
  assert.equal(banner.view.getChildByLabel('farm deed'), null);
  assert.equal(find('yeeted').visible, true);
  return [host.actor, guest.actor];
}

void test('level 99 keeps its ordinary verdict when the next boss is already loaded', async (t) => {
  assert.deepEqual(await ordinary(t, 99), ['claw', 'sugar']);
});
void test('level 100 can clear without a Postmaster atlas and still receives a verdict', async (t) => {
  assert.deepEqual(await ordinary(t, 100, false), ['postmaster', 'claw']);
});
void test('the Postmaster returning as a guest at level 101 cannot issue another deed', async (t) => {
  assert.deepEqual(await ordinary(t, 101), ['ray', 'postmaster']);
});
void test('the Postmaster returning as a host at level 124 cannot issue another deed', async (t) => {
  assert.deepEqual(await ordinary(t, 124), ['postmaster', 'claw']);
});

void test('the repo Postmaster at level 196 receives the ordinary victory print without another title deed', async (t) => {
  assert.deepEqual(await ordinary(t, 196), ['postmaster', 'claw']);
});

void test('the visiting Postmaster at level 197 leaves the title deed off the victory print', async (t) => {
  assert.deepEqual(await ordinary(t, 197), ['ray', 'postmaster']);
});

void test('the postmark on a low phone winds up on screen and meets the centre of the sun in a single strike', async (t) => {
  const { host, guest, drop, wait, find, resize } = await delivery(t);
  resize(568, 320);
  drop(host);
  wait(42);
  drop(guest);
  wait(54);
  wait(29);
  const arm = find('postal hammer');
  assert.ok(isPaintedSprite(arm));
  const top = arm.toGlobal({
    x: 108 - arm.anchor.x * 288,
    y: 28 - arm.anchor.y * 288,
  });
  assert.ok(top.y > 0);
  wait(23);
  const foot = arm.toGlobal({
    x: 60 - arm.anchor.x * 288,
    y: 212 - arm.anchor.y * 288,
  });
  const wax = find('sun seal').toGlobal({ x: 0, y: 0 });
  assert.ok(Math.hypot(foot.x - wax.x, foot.y - wax.y) < 1.5);
});

void test('the hundredth win of a one-stop route declines the postal deed even with a shared atlas', async (t) => {
  const { s, art } = await delivery(t);
  const custom = createFury({
    seed: s.seed,
    resume: s.checkpoint,
    route: ['farm'],
  });
  assert.equal(custom.stop, 99);
  assert.equal(art.ready(headlinerPath('postmaster')), true);
  const { deedNight } = await import('../../src/view/headliners/deed');
  assert.equal(deedNight(custom), false);
  assert.equal(deedNight(s), true);
});
