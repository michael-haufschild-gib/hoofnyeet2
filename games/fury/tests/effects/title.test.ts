import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { attachAt, reflectCel } from '../../src/ui/matinee/pose';
import { titleBilling } from '../../src/ui/matinee/billing';
import {
  FakeFrames,
  FakeInput,
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { TitleReel } from '../../src/ui/matinee/projector';
import { REEL, titleTake, type CartoonCel } from '../../src/ui/matinee/take';

void test('the hungry lamb clamps down immediately and the first kick sends its fleece onto Buttercup within two seconds', () => {
  const bite = titleTake(0.5);
  assert.equal(bite.lamb.bite, 1);
  assert.equal(bite.pony.itch, 1);
  assert.deepEqual(bite.wool, bite.lamb.chest);
  assert.deepEqual(bite.teeth, bite.lamb.mouth);
  assert.equal(titleTake(0.83).pony.crouch, 1);
  assert.equal(titleTake(1).pony.buck, 1);
  const kicked = titleTake(1.19);
  assert.equal(kicked.lamb.naked, 1);
  assert.ok(kicked.wool.y < kicked.lamb.head.y);
  const wig = titleTake(2);
  assert.ok(wig.wool.y < wig.pony.head.y);
  assert.ok(Math.abs(wig.wool.x - (960 - wig.pony.head.x)) < 90);
});

void test('two tugs on the wig stretch its wool and the second tug leaves the incisors stuck to the wig', () => {
  for (const [t, taut] of [
    [3.57, true],
    [3.8, false],
    [4.33, true],
  ] as const) {
    const pull = titleTake(t);
    assert.equal(pull.grip, 1);
    assert.deepEqual(pull.teeth, pull.lamb.mouth);
    assert.equal(pull.teeth.x - pull.root.x > 100, taut);
  }
  const torn = titleTake(4.61);
  assert.equal(torn.torn, true);
  assert.ok(torn.lamb.mouth.x > torn.teeth.x + 200);
  assert.ok(
    Math.hypot(torn.teeth.x - torn.wool.x, torn.teeth.y - torn.wool.y) < 120,
  );
  assert.equal(titleTake(5).lamb.hit, 1);
  assert.equal(titleTake(5.98).pony.buck, 1);
});

function exposure(ticket: number, frame: number) {
  return titleTake((ticket - 1) * REEL + frame / 24);
}

function billing(frame: number) {
  const pose = titleBilling(exposure(1, frame));
  if (!pose) assert.fail(`Missing title pose at frame ${frame}`);
  return pose;
}

void test('the first contestant sets the sign leaning and the high star jumps before its partner takes the other O', () => {
  assert.equal(titleBilling(exposure(1, 0)), undefined);
  assert.ok(billing(8).sign.x < -24);
  assert.ok(billing(13).sign.x > 30);
  assert.ok(billing(10).high.y < -30);
  assert.equal(billing(7).low.y, 0);
  assert.equal(billing(10).low.y, 18);
  for (let f = 5; f < 70; f++) {
    const { high, low } = billing(f);
    const gap = Math.hypot(41 + high.x - low.x, high.y - low.y - 67);
    assert.ok(gap > 66, `Star tips meet at ${f}`);
  }
  const { high, low } = billing(24);
  // The two holes in the 816 × 628 painting, before the eyes turn.
  assert.deepEqual([84 + high.x, 73 + high.y], [479, 157]);
  assert.deepEqual([43 + low.x, 140 + low.y], [332, 183]);
  assert.ok(low.size > high.size);
});

void test('the two O’s follow the flying fleece left in portrait and up beside Buttercup in landscape', () => {
  const kick = billing(24);
  const crest = billing(34);
  const land = billing(40);
  assert.ok(kick.above.x > 12 && land.above.x < -12);
  assert.ok(kick.beside.y > 14 && crest.beside.y < -6);
  assert.ok(crest.beside.x > 0 && land.beside.x > 0);
  assert.ok(land.above.y > crest.above.y);
  assert.ok(land.sign.x < kick.sign.x - 24);
});

void test('the stars leave in reverse order and the mark rests through the barber and king before another performance', () => {
  const away = billing(55);
  assert.ok(away.low.x < 210 && away.high.x > 370);
  assert.deepEqual([billing(63).low.x, billing(63).low.y], [-6.75, 9.28125]);
  assert.ok(billing(63).high.x > 10);
  for (const t of [1, 2, 3]) {
    for (let f = t === 1 ? 70 : 0; f < 180; f++)
      assert.equal(titleBilling(exposure(t, f)), undefined);
  }
  assert.deepEqual(titleBilling(exposure(4, 24)), billing(24));
});

function visibleDrop(ticket: number, frame: number) {
  const { lamb, drop } = exposure(ticket, frame);
  if (!drop) assert.fail(`No drop on ticket ${ticket}, exposure ${frame}`);
  return { lamb, drop };
}

void test('every lamb carries the drop on the torn gum through the recoil, even on the last ticket', () => {
  for (const ticket of [1, 2, 3, 99]) {
    for (const frame of [122, 123, 124]) {
      const { lamb, drop } = visibleDrop(ticket, frame);
      const tip = attachAt(lamb.mouth, -18, 27);
      assert.ok(Math.hypot(drop.x - tip.x, drop.y - tip.y) < 1e-7);
    }
    for (const frame of [119, 120, 121, 129, 130, 131]) {
      assert.equal(exposure(ticket, frame).drop, null);
    }
  }
});

void test('sparse exposures show the drop accelerating from the same release point into the puddle before the splash', () => {
  for (const ticket of [1, 2, 3, 99]) {
    const landing = visibleDrop(ticket, 128).drop;
    const release = visibleDrop(ticket, 124).drop;
    assert.ok(Math.abs(landing.x - 633) < 1);
    assert.ok(landing.y < 535 && landing.y + 12 >= 535);
    assert.ok(landing.y - release.y > 70);
    for (const offset of [2, 1, 3]) {
      const drop = visibleDrop(ticket, 124 + offset).drop;
      const fall = ((landing.y - release.y) * offset * offset) / 16;
      assert.ok(Math.abs(drop.y - release.y - fall) < 1e-7);
      assert.ok(Math.abs(drop.x - 633) < 1);
    }
  }
});

void test('the second kick clears the ring before the next numbered lamb trots in with its own fleece and teeth', () => {
  const out = titleTake(6.49);
  assert.equal(out.ticket, 1);
  assert.ok(out.lamb.chest.x > 1080);
  assert.ok(out.wool.x > 1080);
  const next = titleTake(7);
  assert.equal(next.ticket, 2);
  assert.equal(next.lamb.trot, 1);
  assert.ok(next.lamb.chest.x > titleTake(REEL).lamb.chest.x);
  assert.deepEqual(next.wool, next.lamb.chest);
  assert.deepEqual(next.teeth, next.lamb.mouth);
  assert.deepEqual(titleTake(99 * REEL), titleTake(0));
});

void test('the next two contestants lose a moustache to Buttercup and take their own gold incisors to the forehead', () => {
  const barber = titleTake(REEL + 5.28);
  assert.equal(barber.ticket, 2);
  assert.equal(barber.moustache?.transfer, 1);
  assert.ok(barber.pony.sniff > 0);
  const king = titleTake(2 * REEL + 5.28);
  assert.equal(king.ticket, 3);
  assert.equal(king.gold, true);
  assert.ok(Math.abs(king.teeth.x - king.lamb.head.x) < 20);
  assert.ok(king.teeth.y < king.lamb.head.y - 40);
});

function handlebar(ticket: number, frame: number) {
  const { moustache } = exposure(ticket, frame);
  if (!moustache)
    assert.fail(`Missing curl on ticket ${ticket}, frame ${frame}`);
  return moustache.curl;
}

void test('the sneeze rolls the moustache down from the lip clear of Keep kicking on short phones', () => {
  const lip = reflectCel(attachAt(exposure(2, 137).pony.head, 80, 55));
  const ready = handlebar(2, 137);
  assert.ok(Math.hypot(ready.x - lip.x, ready.y - lip.y) < 1e-6);
  for (const frame of [139, 140, 141, 142, 143]) {
    const curl = handlebar(2, frame);
    const before = handlebar(2, frame - 1);
    assert.ok(curl.y > before.y && curl.x > before.x);
    // Project the spread curls or their radius, whichever bound is tighter at this angle.
    const span =
      85 * Math.abs(Math.cos(curl.angle)) + 44 * Math.abs(Math.sin(curl.angle));
    const left = curl.x - Math.min(span, 85);
    assert.ok(205 + (363 * left) / 960 > 240, `568×320 at ${frame}`);
    assert.ok(213.5 + (396.5 * left) / 960 > 256, `610×465 at ${frame}`);
  }
});

void test('the stolen curls catch on the planted forehoof and rebound past the stage before the next ticket', () => {
  for (const ticket of [2, 5, 98]) {
    for (const frame of [144, 145, 146, 147]) {
      assert.equal(exposure(ticket, frame).pony.lift, 0);
      const curl = handlebar(ticket, frame);
      assert.equal(curl.x, 230);
      assert.equal(curl.y, 496);
    }
    assert.equal(exposure(ticket, 146).moustache?.coil, 1);
    assert.equal(exposure(ticket, 150).moustache?.coil, 0);
    const hop = handlebar(ticket, 149);
    const fall = handlebar(ticket, 153);
    assert.ok(hop.x > 300 && hop.y < 475);
    assert.ok(fall.x > hop.x && fall.y > 540);
    // Overflowing SVG exposes the sides or bottom of the drawing in letterboxed layouts.
    const last = handlebar(ticket, 157);
    assert.ok(last.x - 85 > 960 && last.y - 85 > 640);
    assert.equal(exposure(ticket, 158).moustache, null);
  }
});

function screening(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const frames = new FakeFrames();
  const input = new FakeInput();
  const life = new FakeLifecycle();
  const screen = new EventTarget();
  const reel = new TitleReel();
  const seen: CartoonCel[] = [];
  const play = () =>
    reel.play(frames, (cel) => seen.push(cel), screen, input, life);
  const stop = play();
  t.after(stop);
  function project(ms: number, hz = 60) {
    const start = frames.now();
    for (let i = 1; i <= (ms * hz) / 1000 && frames.listening; i++)
      frames.frame(start + (i * 1000) / hz);
  }
  function wait(ms: number) {
    frames.frame(frames.now() + ms);
    t.mock.timers.tick(ms);
  }
  return { frames, life, input, screen, seen, play, stop, project, wait };
}

void test('the full hungry, barber and king bill rests on the next entrance, blinks and rolls one intact encore', (t) => {
  const { frames, seen, project, wait } = screening(t);
  project(22_510, 120);
  assert.equal(seen.length, 540);
  for (let i = 1; i <= 540; i++)
    assert.deepEqual(seen[i - 1], titleTake(i / 24));
  assert.equal(frames.listening, 0);
  const home = titleTake(22.5);
  wait(1600);
  wait(42);
  assert.equal(seen.at(-1)?.pony.lid, 1);
  wait(83);
  wait(42);
  assert.equal(seen.at(-1)?.pony.glance, 1);
  assert.deepEqual(seen.at(-1)?.camera, home.camera);
  assert.deepEqual(seen.at(-1)?.lamb, home.lamb);
  for (let ms = 1767; ms < 22_499; ms += 25) wait(Math.min(25, 22_499 - ms));
  assert.equal(seen.length, 540 + 18);
  assert.deepEqual(seen.at(-1), home);
  assert.equal(frames.listening, 0);
  wait(1);
  assert.equal(frames.listening, 1);
  const start = seen.length;
  project(7520);
  assert.equal(frames.listening, 0);
  assert.equal(seen.length - start, 180);
  for (let i = 1; i <= 180; i++)
    assert.deepEqual(seen[start + i - 1], titleTake((540 + i) / 24));
});

void test('a late frame lands on the exact title boundary and focus, clicks and direct gestures wake it without consuming the action', (t) => {
  const { frames, seen, input, screen, project } = screening(t);
  let clicks = 0;
  screen.addEventListener('click', (event) => {
    assert.equal(event.defaultPrevented, false);
    clicks++;
  });
  for (const wake of [
    () => screen.dispatchEvent(new Event('focusin')),
    () => screen.dispatchEvent(new Event('click', { cancelable: true })),
    () => input.gesture('pointerdown'),
    () => input.gesture('touchend'),
    () => input.gesture('keydown'),
  ]) {
    project(22_400);
    assert.equal(frames.listening, 1);
    frames.frame(frames.now() + 200);
    assert.equal(frames.listening, 0);
    assert.equal(seen.at(-1)?.t, 0);
    wake();
    assert.equal(frames.listening, 1);
  }
  assert.equal(clicks, 1);
  project(22_400);
  input.gesture('keydown');
  frames.frame(frames.now() + 200);
  assert.equal(frames.listening, 1);
  assert.ok((seen.at(-1)?.t ?? 0) > 0);
});

void test('a hidden title loses its wake, resets elapsed time on restore and ignores activity after cleanup', (t) => {
  const { frames, life, input, screen, seen, project, wait, stop, play } =
    screening(t);
  project(22_520);
  life.emit('pagehide');
  wait(35_000);
  input.gesture('keydown');
  assert.equal(frames.listening, 0);
  assert.equal(seen.length, 540);
  life.emit('restored');
  wait(50);
  assert.deepEqual(seen.at(-1), titleTake(541 / 24));
  life.emit('hidden');
  wait(40_000);
  life.emit('visible');
  wait(50);
  assert.deepEqual(seen.at(-1), titleTake(542 / 24));
  stop();
  input.gesture('pointerdown');
  screen.dispatchEvent(new Event('focusin'));
  life.emit('focus');
  wait(60_000);
  assert.equal(frames.listening, 0);
  assert.equal(seen.length, 542);
  t.after(play());
  wait(50);
  assert.deepEqual(seen.at(-1), titleTake(543 / 24));
});

void test('a held title advances across the third ticket on supplied frames alone and leaves no timer when dismissed', (t) => {
  const { frames, seen, project, wait, stop } = screening(t);
  frames.holding = true;
  project(22_560);
  assert.equal(frames.listening, 1);
  assert.deepEqual(seen.at(-1), titleTake(541 / 24));
  frames.holding = false;
  project(7500);
  assert.equal(frames.listening, 0);
  assert.deepEqual(seen.at(-1), titleTake(720 / 24));
  stop();
  wait(30_000);
  assert.equal(frames.listening, 0);
  assert.equal(seen.length, 720);
});
