import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { parseFurySave } from '../../../src/save/save';
import { wound } from '../../../src/sim/combat/blast';
import { specialCharge } from '../../../src/sim/combat/charge';
import { slay } from '../../../src/sim/combat/slay';
import { venueAt } from '../../../src/sim/content/venues';
import { createFury } from '../../../src/sim/sim';
import { specialCost } from '../../../src/sim/types/special';
import type { FuryAction } from '../../../src/sim/def';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { playButtons } from '../../combat/entrants';
import { bossBout, bossLaunch } from '../../combat/late-cast';
import { perfectBot } from '../../support/fury-bot';
import { theatre } from '../../support/theatre';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { hangPainting } from '../workshop';

async function observatory(t: TestContext) {
  const art = theatre(t, 1368, 912);
  const { s } = bossBout(199);
  await art.prepareStop(s.route, s.stop);
  return (level = 200, tries = 0, fade = 0) => {
    const { s, host } = bossBout(level - 1, 11, 0, [], tries);
    const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
    if (!guest) throw new Error('No second boss');
    bossLaunch(s, host);
    const venue = venueAt(s.route, s.stop);
    assert.equal(venue.level, 32);
    const paper = new Painting(art.get(venuePainting(venue)), art, venue, fade);
    const fit = hangPainting(t, paper);
    const find = (name: string) => pieceOfShowground(paper.view, name);
    const egg = find('orb');
    const crown = find('finial');
    const tube = find('tube');
    const place = (seconds: number, tier: 0 | 3 = 3) =>
      paper.place(0, seconds + fade, tier);
    const hit = () => {
      assert.equal(wound(s, host, 1, 'kick', 'perfect'), false);
      paper.react(s);
    };
    const knockOut = (first: boolean) => {
      slay(s, first ? guest : host, 'special', 'perfect');
      const events = playButtons(s);
      paper.read(s, events);
      assert.equal(s.phase, first ? 'boss' : 'clear');
    };
    const pinned = () => {
      const lip = tube.toGlobal({ x: 116, y: 20 });
      const base = crown.getGlobalPosition();
      closeToPin(base.x, lip.x);
      closeToPin(base.y, lip.y);
    };
    paper.react(s);
    place(0);
    return { fit, find, egg, crown, tube, place, hit, knockOut, pinned, paper };
  };
}

void test('the Dome seats its crown in the lens on level 200 and keeps the old sneeze on level 56', async (t) => {
  const fresh = await observatory(t);
  const old = fresh(56);
  const last = fresh();
  for (const show of [old, last]) {
    show.place(4.68);
    assert.equal(show.crown.y, 80);
    show.place(6.89);
    show.hit();
    show.place(7.46);
    assert.ok(Math.abs(show.crown.x - show.egg.x) < 6);
    show.place(8.28);
  }
  assert.ok(last.crown.x < old.crown.x - 40);
  old.place(10);
  last.place(10);
  assert.equal(old.egg.scale.x, 1);
  assert.equal(old.crown.x, 965);
  assert.ok(last.egg.scale.x > 1.1);
  last.pinned();
});

void test('a continued or retried level 200 earns one capture on the same banked hoof after the count-in', async (t) => {
  const fresh = await observatory(t);
  const seed = 11;
  const run = { ...createFury({ seed }).checkpoint, stop: 199, tries: 1 };
  const resume = parseFurySave(JSON.stringify({ run })).run;
  if (!resume) throw new Error('Missing Dome checkpoint');
  const times: number[] = [];
  for (const again of [false, true]) {
    const s = createFury(
      again ? { seed, resume, retry: 'death' } : { seed, resume },
    );
    const { paper, egg, place, pinned, crown } = fresh();
    const taps: FuryAction[] = [];
    let struck = 0;
    while (s.step < 3500 && (!struck || s.step - struck < 320)) {
      taps.length = 0;
      perfectBot(s, (action) => taps.push(action));
      const events = playButtons(s, ...taps);
      paper.read(s, events);
      paper.react(s);
      place(s.time);
      if (struck) continue;
      assert.equal(egg.scale.x, 1);
      if (
        s.wave === 1 &&
        specialCharge(s) === specialCost(s.stop) &&
        events.some((e) => e.type === 'kick' && e.d > 0)
      ) {
        struck = s.step;
        times.push(struck);
        assert.ok(crown.y < 170);
      }
    }
    pinned();
    assert.ok(egg.scale.x > 1.1);
  }
  assert.deepEqual(times, [2249, 2609]);
});

void test('the corked egg fights the moving barrel until the second boss falls even across skipped frames', async (t) => {
  const fresh = await observatory(t);
  const live = fresh(200, 0, 0.6);
  const skipped = fresh(200, 1);
  for (const show of [live, skipped]) {
    show.place(1);
    show.hit();
  }
  for (let i = 1; i <= 360; i++) live.place(1 + i / 120);
  live.pinned();
  const twist = live.egg.rotation;
  for (const show of [live, skipped]) {
    show.place(4.25);
    show.paper.kick(1);
    show.place(4.41, 0);
    show.pinned();
    assert.ok(Math.abs(show.egg.rotation - twist) > 0.08);
  }
  closeToPin(live.egg.x, skipped.egg.x);
  closeToPin(live.egg.y, skipped.egg.y);
  const tilt = live.egg.rotation;
  live.place(4.41);
  closeToPin(live.egg.rotation, tilt);
  live.knockOut(true);
  live.place(41);
  live.pinned();
  live.knockOut(false);
  live.place(41.25);
  assert.ok(live.egg.scale.x > 1);
  live.place(41.9);
  assert.equal(live.egg.scale.x, 1);
  assert.equal(live.crown.x, 965);
  const retry = fresh(200, 2);
  retry.place(41.9);
  assert.equal(retry.crown.x, 970);
  assert.equal(retry.egg.scale.x, 1);
});

void test('a left hoof at peak strain keeps the inner brass slide inside the tube', async (t) => {
  const fresh = await observatory(t);
  const { tube, place, hit, paper, pinned } = fresh();
  hit();
  place(2.515);
  paper.kick(-1);
  place(2.7);
  pinned();
  // The slide's opaque edge ends at +43. Keep a ten-pixel overlap under the brass collar.
  assert.ok(tube.x > 1227 && tube.x < 1233, 'telescope extension ' + tube.x);
});

void test('the royal launch clears the score and a struggling yolk stays on the moving lens above the lane on a turn', async (t) => {
  const fresh = await observatory(t);
  const { fit, place, hit, crown, egg, paper, pinned, find } = fresh();
  const hinge = find('pepper telescope');
  hit();
  const screens = [
    [320, 480],
    [568, 320],
    [320, 568],
    [844, 390],
    [390, 844],
    [1280, 720],
    [320, 748],
    [768, 1024],
    [2280, 720],
  ] as const;
  for (let n = 0; n <= 154; n++) {
    const at = 1.06 + n / 30;
    if (n % 8 === 5) paper.kick(n % 16 === 5 ? 1 : -1);
    for (const [width, height] of screens) {
      const { lane, board, cx, zoom } = fit(width, height);
      place(at, n % 2 === 0 ? 3 : 0);
      const body = n < 21 ? crown : egg;
      const b = body.getBounds();
      const note = width + ' at ' + n;
      if (height === 568 && n === 10)
        assert.ok(crown.getGlobalPosition().x < 85, note);
      assert.ok(b.minY > (board.split ? 0 : board.bottom), note);
      assert.ok(b.maxY < lane, note);
      assert.ok(b.minX > 0 && b.maxX < width, note);
      const pin = find('Omelette Dome').toGlobal({ x: 1157, y: 439 });
      const axle = hinge.getGlobalPosition();
      closeToPin(axle.x, pin.x);
      closeToPin(axle.y, pin.y);
      if (n >= 21) pinned();
      if (n < 38) continue;
      const contact = egg.toLocal(crown.getGlobalPosition());
      const radius = Math.hypot(contact.x - 47, contact.y - 47);
      assert.ok(radius > 24 && radius < 45, note + ' at radius ' + radius);
      const face = egg.getGlobalPosition();
      assert.ok(Math.abs(face.x - cx) > 32 * zoom, note);
      if (height === 568) assert.ok(face.x < 100, note);
      if (board.split) assert.ok(b.maxX < board.weaponStart, note);
    }
  }
});
