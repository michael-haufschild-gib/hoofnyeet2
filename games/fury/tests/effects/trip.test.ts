import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  realmArt,
  standardRoute,
} from '../../src/sim/content/realms';
import { Litter } from '../../src/view/arena/litter';
import { createFury } from '../../src/sim/sim';
import { placeEnemy } from '../../src/sim/combat/paths';
import { actorDef } from '../../src/sim/content/roster';
import { venueAt } from '../../src/sim/content/venues';
import { approachDepth, safeToe } from '../../src/view/players/runway';
import { CastView } from '../../src/view/cast';
import { marchingSheep } from '../combat/entrants';
import { theatre } from '../support/theatre';
import {
  BANNER_PILOT,
  FARM_CLOUDS,
  stopArt,
  venuePainting,
} from '../../src/view/players/program';
import { wardrobe } from '../../src/view/players/pages';

before(() => bookRoadshow());

const ROUTE = standardRoute();
const FARM = realmArt('farm');
const CANDY = realmArt('candy');

const PLACES = Array.from(
  { length: 24 },
  (_, i) => '/arcade/places/place-' + (13 + i) + '.webp',
);

void test('the two later tours ship 24 different opaque 1368 by 912 paintings under 224 KiB apiece', async () => {
  const hashes = new Set<string>();
  for (const path of PLACES) {
    const bytes = await readFile('public' + path);
    const { width, height, hasAlpha } = await sharp(bytes).metadata();
    assert.deepEqual([width, height, hasAlpha], [1368, 912, false], path);
    assert.ok(bytes.length < 224 * 1024, path);
    hashes.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(hashes.size, 24);
});

void test('all thirty-six venues keep their own paintings and only the drowned flume borrows a second backdrop', () => {
  const paintings = [...ROUTE.slice(0, 12).map(realmArt), ...PLACES];
  assert.equal(new Set(paintings).size, 36);
  for (const [stop, expected] of paintings.entries()) {
    const paths = stopArt(ROUTE, stop);
    assert.equal(venuePainting(venueAt(ROUTE, stop)), expected);
    assert.deepEqual(
      paintings.filter((p) => paths.has(p)),
      stop === 17 ? [realmArt('reef'), expected] : [expected],
    );
  }
});

void test('a short daily trip preloads the next painting, releases the old one and revisits both in overtime', async (t) => {
  const art = theatre(t);
  const wake = '/arcade/places/place-19.webp';
  const eggs = '/arcade/places/place-31.webp';
  const next = '/arcade/places/place-13.webp';
  const route: typeof ROUTE = ['reef', 'farm'];
  await art.prepareStop(route, 2);
  const sky = art.get(wake);
  const bitmap = sky.source.resource;
  assert.ok(bitmap instanceof FakeBitmap);
  assert.equal(art.get(next).width, 1);
  await art.prepareStop(route, 3);
  art.keepTrip(route, 2);
  assert.equal(art.get(wake), sky);
  assert.equal(art.get(next).width, 2048);
  assert.equal(art.prepareStop(route, 3), null);
  assert.equal(art.get(eggs).width, 1);
  await art.prepareStop(route, 4);
  art.keepTrip(route, 3);
  assert.equal(sky.destroyed, true);
  assert.equal(bitmap.open, false);
  assert.equal(art.get(eggs).width, 2048);
  assert.equal(stopArt(route, 6).has(wake), true);
  assert.equal(stopArt(route, 8).has(eggs), true);
});

void test('the returning Reaper brings all four moving parts of its bouquet to the reef on a cold start', async (t) => {
  const art = theatre(t);
  const route = standardRoute();
  route.splice(5, 4, 'feast', 'jurassic', 'afterlife', 'reef');
  await art.prepareStop(route, 8);
  assert.deepEqual(
    wardrobe(art, 'bouquet').map((part) => part.width),
    [144, 144, 144, 144],
  );
});

void test('every headliner and guest brings six atlas cells and its real round through a full tour and into overtime', async (t) => {
  const art = theatre(t);
  const seen = new Set();
  for (let stop = 0; stop <= 37; stop++) {
    await art.prepareStop(ROUTE, stop);
    art.keepTrip(ROUTE, stop);
    for (const cast of [bossAt(ROUTE, stop), plusOneAt(ROUTE, stop)]) {
      if (!cast) continue;
      const actor = cast.actor;
      const frames = art.headliner(actor);
      seen.add(actor);
      assert.deepEqual(
        frames.map((frame) => frame.width),
        [288, 288, 288, 288, 288, 288],
        actor,
      );
      const shot = art.actor(bossAmmo(actor));
      assert.ok(shot.width >= 100, actor);
      if (shot.width === 288) assert.equal(frames.includes(shot), true, actor);
    }
  }
  assert.equal(seen.size, 37);
});

void test('a trip frees the departing cast, frames and bitmap but keeps its next two stops and the shared pilot', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 0);
  const sheep = art.actor('sheep');
  await art.prepareStop(ROUTE, 6);
  const pilot = art.cutout('bathroom', 9);
  assert.equal(pilot.width, 144);
  await art.load(BANNER_PILOT);
  const actor = art.actor('hindMan');
  const fold = art.frame('/arcade/pantomime.webp', 0, 0, 44, 52);
  const sky = art.get(FARM);
  const clouds = art.get(FARM_CLOUDS);
  const hen = art.cutout('millworks', 6);
  assert.equal(clouds.width, 2048);
  assert.equal(hen.width, 144);
  const image = sky.source.resource;
  assert.ok(image instanceof FakeBitmap);
  assert.equal(image.open, true);
  await Promise.all([art.prepareStop(ROUTE, 1), art.prepareStop(ROUTE, 2)]);
  art.keepTrip(ROUTE, 1);
  assert.equal(sky.destroyed, true);
  assert.equal(clouds.destroyed, true);
  assert.equal(hen.destroyed, true);
  assert.equal(image.open, false);
  assert.equal(art.get(FARM).width, 1);
  assert.equal(fold.destroyed, true);
  assert.equal(actor.destroyed, true);
  assert.equal(art.actor('sheep'), sheep);
  assert.equal(art.cutout('bathroom', 9), pilot);
  assert.equal(pilot.destroyed, false);
  assert.equal(art.get(CANDY).width, 2048);
  assert.equal(art.prepareStop(ROUTE, 1), null);
  assert.equal(art.prepareStop(ROUTE, 2), null);
  await art.prepareStop(ROUTE, 0);
  assert.equal(art.get(FARM).width, 2048);
  assert.notEqual(art.actor('hindMan'), actor);
});

void test('a discarded preload cannot repopulate a closed road or poison the return trip', async (t) => {
  const art = theatre(t);
  const first = art.prepareStop(ROUTE, 0);
  art.keepTrip(ROUTE, 1);
  await first;
  assert.equal(art.get(FARM).width, 1);
  await art.prepareStop(ROUTE, 0);
  assert.equal(art.get(FARM).width, 2048);
  art.dispose();
  await art.load(FARM);
  assert.equal(art.get(FARM).width, 1);
});

void test('the second tour loads both ends of a new act and turns a spring into its hat without replacing its ticket', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 12);
  assert.equal(art.actor('pallboar').width, 192);
  assert.equal(art.actor('coffinLid').width, 192);
  assert.equal(art.actor('debtMint').width, 1);
  await art.prepareStop(ROUTE, 13);
  assert.equal(art.actor('goldMint').width, 192);
  assert.equal(art.actor('debtMint').width, 192);
  await art.prepareStop(ROUTE, 14);
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const s = createFury({ seed: 11 });
  const hero = marchingSheep(s, 0, 1);
  hero.kind = 'spring';
  hero.actor = 'graveMole';
  cast.update(s, 0, 0, 335);
  const original = actors.children.find((x) => x.label === 'graveMole');
  assert.equal(cast.where(hero.uid)?.h, actorDef('graveMole').h);
  hero.kind = 'pinata';
  hero.actor = 'velvetHat';
  cast.update(s, 0.02, 0.02, 335);
  assert.equal(cast.where(hero.uid)?.h, actorDef('velvetHat').h);
  assert.equal(original?.destroyed, true);
  assert.equal(
    actors.children.filter((x) => x.label === 'velvetHat').length,
    1,
  );
  assert.equal(floor.children.length, 1);
  cast.clear();
  assert.equal(floor.children.length, 0);
  actors.destroy({ children: true });
  floor.destroy({ children: true });
});

void test('the first overtime farm stop brings travelling acts from a different world', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 36);
  assert.equal(art.actor('stuffedHen').width, 192);
  assert.equal(art.actor('stuffedDuck').width, 192);
  assert.equal(art.actor('coffinLid').width, 1);
});

void test('a tandem fastens a single live cord once both ends are in frame and drops it when the lead dies', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 13);
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const s = createFury({ seed: 11 });
  s.stop = 13;
  const lead = marchingSheep(s, 0.1, 1);
  const rear = marchingSheep(s, 2.28, 1);
  lead.kind = rear.kind = 'tandem';
  lead.link = rear.link = 3;
  lead.actor = 'goldMint';
  rear.actor = 'debtMint';
  const ropes = () => actors.children.filter((c) => c.label === 'tandem');
  cast.update(s, 0, 0.01, 290);
  assert.equal(ropes().length, 0);
  rear.at = 1.3;
  placeEnemy(rear, 0);
  cast.update(s, 0, 0.01, 290);
  assert.ok(rear.d > 290);
  assert.ok((cast.where(rear.uid)?.x ?? 300) < 290);
  assert.equal(ropes().length, 1);
  const [one] = ropes();
  if (!one) throw new Error('missing cord');
  assert.equal(one.children.length, 8);
  assert.equal(ropes().length, 1);
  cast.update(s, 0.01, 0.01, 490);
  assert.equal(ropes()[0], one);
  s.enemies.shift();
  cast.update(s, 0.02, 0.01, 490);
  assert.equal(one.destroyed, true);
  assert.equal(ropes().length, 0);
  const shadow = floor.children[0];
  if (!shadow) throw new Error('Missing rear shadow');
  cast.update(s, 0.02, 0.01, 700);
  assert.equal(shadow.y, 0);
  rear.at = 0.06;
  cast.update(s, 0.02, 0.01, 290);
  assert.equal(cast.where(rear.uid)?.x, 100);
  assert.equal(shadow.y, 0);
  assert.equal(cast.where(rear.uid)?.y, -actorDef('debtMint').h * 0.47);
  cast.clear();
  actors.destroy({ children: true });
  floor.destroy({ children: true });
});

void test('the returning Turkey has a real body for the first charge and its exit on a cold start in the caves', async (t) => {
  const art = theatre(t);
  const route = standardRoute();
  route.splice(7, 2, 'feast', 'jurassic');
  const guest = plusOneAt(route, 8);
  assert.equal(guest?.actor, 'turkey');
  await art.prepareStop(route, 8);
  art.keepTrip(route, 8);
  assert.equal(art.actor('turkey').width, 224);
});

void test('each linked act shows both partners and the clasp on a narrow runway at maximum reach', async (t) => {
  const art = theatre(t);
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  for (const stop of [13, 19, 22, 26, 32, 34]) {
    const act = venueAt(ROUTE, stop).resident;
    if (act?.kind !== 'tandem' || !act.partner) throw new Error('Missing pair');
    await art.prepareStop(ROUTE, stop);
    for (const side of [-1, 1] as const) {
      const s = createFury({ seed: 11 });
      s.stop = stop;
      const lead = marchingSheep(s, 1.04, side);
      const rear = marchingSheep(s, 1.3, side);
      lead.kind = rear.kind = 'tandem';
      lead.link = rear.link = 3;
      lead.actor = act.actor;
      rear.actor = act.partner;
      cast.update(s, 0, 0.01, 290);
      const a = cast.where(lead.uid);
      const b = cast.where(rear.uid);
      const line = actors.children.find((child) => child.label === 'tandem');
      const clasp = line?.children.at(-1);
      if (!a || !b || !clasp) throw new Error('Missing tandem on stage');
      assert.ok(a.x * side < b.x * side);
      assert.ok(Math.abs(b.x) < safeToe(290));
      assert.ok(a.y - b.y > 70);
      assert.ok(clasp.x * side < -50);
      assert.equal(actors.getChildByLabel(act.actor)?.zIndex, 12);
      assert.equal(actors.getChildByLabel(act.partner)?.zIndex, 0);
      cast.clear();
    }
  }
  actors.destroy({ children: true });
  floor.destroy({ children: true });
});

void test('both members keep approaching through the turn and step onto the flat at the sweet spot', () => {
  const s = createFury({ seed: 11 });
  const e = marchingSheep(s, 1, 1);
  e.kind = 'tandem';
  e.actor = 'goldMint';
  let previous = 0;
  for (let d = 1; d <= 460; d++) {
    const x = d - approachDepth(e, 290, d);
    assert.ok(x > previous);
    assert.ok(x < safeToe(290));
    if (d <= 150) assert.equal(x, d);
    previous = x;
  }
});

void test('a bare first game loads no outfit pages and changing the scenery keeps the player’s boots without a second fetch', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 0);
  assert.equal(art.cutout('farrier', 0).width, 1);
  assert.equal(art.cutout('sidecar', 0).width, 1);
  await art.prepareOutfit(['beans', 'magnet', 'lucky']);
  const boot = art.cutout('farrier', 0);
  assert.equal(boot.width, 144);
  assert.equal(art.cutout('sidecar', 0).width, 144);
  assert.equal(art.cutout('tack', 7).width, 144);
  assert.equal(art.cutout('bridle', 1).width, 1);
  await art.prepareStop(ROUTE, 3, ['wig', 'long']);
  art.keepTrip(ROUTE, 3);
  assert.equal(art.cutout('farrier', 0), boot);
  assert.equal(art.cutout('bridle', 1).width, 144);
  assert.equal(boot.destroyed, false);
  assert.equal(art.prepareStop(ROUTE, 3, ['helmet', 'long']), null);
});
