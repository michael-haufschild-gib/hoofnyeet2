import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { SHOE_SHEET } from '../../src/view/pictures';
import { headlinerPath } from '../../src/view/players/program';
import { CONTACT_TIME } from '../../src/view/pony/strike';
import { fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer, rehearseOpening } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';

const flight = Math.round((CONTACT_TIME + COUNTER_FLIGHT) / STEP);

void test('the first Claw lifts the deed from a trouser pocket onto the stolen hat without crowding either phone orientation', (t) => {
  const book = rehearseOpening(t);
  for (const screen of [knockoutScreen(320, 568), knockoutScreen(568, 320)]) {
    const { span, zoom, ground, board } = fitLayout(screen);
    const { play, body } = book(98, 11, span);
    const paper = findPerformer(body, 'registered deed');
    const grip = findPerformer(body, 'grip');
    const pocket = findPerformer(body, 'pants');
    const crown = findPerformer(body, 'magpie');
    play(0.4);
    const loose = pocket.toLocal({ x: 0, y: 0 }, paper);
    assert.ok(Math.hypot(loose.x - 48, loose.y - 16) < 0.1);
    play(0.73);
    assert.equal(paper.parent, grip);
    assert.deepEqual([paper.x, paper.y], [-74, -17]);
    for (let tick = 43; tick <= 120; tick++) {
      play(tick / 120);
      const bounds = paper.getBounds();
      assert.ok(bounds.left > 65 && bounds.right < span);
      assert.ok(ground + zoom * bounds.top > board.bout.statusY);
      for (const x of [-60, -15]) {
        const eye = paper.toLocal({ x, y: -48 }, crown);
        assert.ok(Math.abs(eye.x) > 50 || Math.abs(eye.y) > 34, 'eye ' + x);
      }
    }
    const caught = crown.toLocal({ x: 0, y: 0 }, paper);
    assert.ok(Math.hypot(caught.x - 43, caught.y + 90) < 0.1);
    assert.equal(findPerformer(body, 'toque prize').visible, true);
    assert.equal(findPerformer(body, 'loaded').visible, true);
  }
});

async function delivery(
  t: TestContext,
  level: number,
  seed: number,
  rate: number,
) {
  letteringCanvas(t);
  const { s, host } = bossBout(level - 1, seed);
  const { art, show, draw, cast, dispatch } = rehearseClimax(t, s, 290);
  theatre(t, 864, 576);
  if (host.actor !== 'claw' && host.actor !== 'postmaster')
    throw new Error('Missing carrier');
  await art.load(headlinerPath(host.actor));
  await art.load(SHOE_SHEET);
  show.stage.layout = fitLayout(knockoutScreen(320, 568));
  draw();
  const body = cast.headliner(host.uid);
  if (!body) throw new Error('Missing headliner');
  const part = (name: string) => findPerformer(body, name);
  const start = s.step;
  const received: number[] = [];
  function through(tick: number, kick?: 'L' | 'R') {
    for (let i = s.step - start + 1; i <= tick; i++) {
      const tap = i === tick && kick;
      const events = tap ? playButtons(s, tap) : playButtons(s);
      dispatch(events);
      for (const event of events)
        if (
          event.type === 'hit' &&
          event.uid === host.uid &&
          event.returned !== undefined
        )
          received.push(s.step - start);
      if (i === tick || i % rate === 0) draw();
    }
    assert.equal(s.step - start, tick);
  }
  return { part, through, received, show, draw, host };
}

void test('the repo claw keeps its envelope through the first pitch until a real returned capsule shakes it free', async (t) => {
  const { part, through, received } = await delivery(t, 195, 11, 4);
  const paper = part('registered deed');
  const tucked = () => part('booth').toLocal({ x: 0, y: 0 }, paper);
  through(224, 'L');
  assert.deepEqual(received, [224]);
  through(224 + flight - 1);
  assert.ok(Math.hypot(tucked().x - 44, tucked().y - 6) < 0.1);
  through(260, 'R');
  through(267, 'L');
  assert.deepEqual(received, [224, 267]);
  assert.ok(tucked().y < -15);
  through(224 + flight + 55);
  const hat = part('magpie').toLocal({ x: 0, y: 0 }, paper);
  assert.ok(Math.hypot(hat.x - 43, hat.y + 90) < 0.1);
});

void test('twelve alternating taps per second leave the repossession envelope off the heels and live muzzle before a late counter', async (t) => {
  const { part, through, received, show } = await delivery(t, 195, 11, 2);
  show.stage.layout = fitLayout(knockoutScreen(568, 320));
  const letter = part('registered deed');
  const loaded = part('loaded');
  for (let tick = 2; tick <= 386; tick += 2) {
    const tap = tick % 20 === 0 ? 'L' : 'R';
    through(tick, tick % 10 === 0 ? tap : undefined);
    if (tick < 40) continue;
    assert.ok(letter.getBounds().right < -65);
    if (!loaded.visible) continue;
    const shot = letter.toLocal({ x: 0, y: 0 }, loaded);
    assert.ok(Math.abs(shot.x) > 50 || Math.abs(shot.y) > 34);
  }
  assert.equal(received[0], 300);
});

async function reverse(t: TestContext, seed: number, rate: number) {
  const { part, through, received, draw, show, host } = await delivery(
    t,
    196,
    seed,
    rate,
  );
  const mark = part('return receipt');
  const cap = part('cap');
  const die = part('stamp');
  through(223, host.side === 1 ? 'R' : 'L');
  assert.deepEqual(received, [223]);
  through(223 + flight - 1);
  assert.equal(mark.visible, false);
  through(259, host.side === 1 ? 'L' : 'R');
  assert.equal(mark.visible, false);
  through(223 + flight + 22);
  const face = () =>
    cap.toLocal({ x: (-177 * 167) / 288, y: (33 * 167) / 288 }, die);
  assert.equal(mark.parent, cap);
  assert.equal(mark.visible, true);
  assert.ok(Math.hypot(face().x - mark.x, face().y - mark.y) < 0.1);
  const contact = face();
  draw();
  assert.deepEqual(face(), contact);
  show.stage.layout = fitLayout(knockoutScreen(568, 320));
  through(303, host.side === 1 ? 'L' : 'R');
  through(320);
  assert.deepEqual([mark.x, mark.y], [-8, -64]);
  assert.ok(Math.hypot(face().x - mark.x, face().y - mark.y) > 80);
  return host.side;
}

void test('one returned stamp plants the receipt on the right Postmaster and stays pinned through rotation', async (t) => {
  assert.equal(await reverse(t, 11, 4), 1);
});

void test('a mirrored return plants the same receipt on the left Postmaster after a ten-tick draw gap', async (t) => {
  assert.equal(await reverse(t, 105, 10), -1);
});

void test('an early ordinary kick and the guest’s returning capsule leave the Postmaster unstamped', async (t) => {
  const { part, through, received } = await delivery(t, 196, 11, 4);
  through(205, 'R');
  through(259, 'L');
  through(303, 'L');
  through(336);
  assert.deepEqual(received, []);
  assert.equal(part('return receipt').visible, false);
});

void test('a Postmaster reaction without a returning projectile cannot print the receipt', (t) => {
  const { body, player, play, arc } = rehearseOpening(t)(195, 11, 290);
  play(1);
  player.hit(arc.at + arc.span, 'return');
  play(1 + 0.24 / arc.span);
  assert.equal(findPerformer(body, 'return receipt').visible, false);
});

void test('the other Claws and Postmasters leave their original openings and recoil intact', (t) => {
  const book = rehearseOpening(t);
  for (const stop of [26, 27, 97, 99, 122, 123, 170, 171, 196]) {
    const { body, play } = book(stop, 11, 290);
    play(0.77);
    assert.equal(body.getChildByLabel('registered deed', true), null);
    assert.equal(body.getChildByLabel('return receipt', true), null);
  }
});
