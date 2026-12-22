import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { castBout } from './tickets';
import { findPerformer } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

function corner(t: TestContext, seed: number, level = 7) {
  shaderCanvas(t);
  const { s, host, tickets, draw } = castBout(t, level, seed);
  const [ticket] = tickets;
  if (!ticket || ticket.e !== host) assert.fail('Missing billed prizefighter');
  const { member, actor: fighter, part } = ticket;
  const edge = (name: string) => {
    const point = findPerformer(part(name), 'striking edge');
    return fighter.view.toLocal({ x: 0, y: 0 }, point);
  };
  const advance = (ready: () => boolean) => {
    for (let tick = 0; tick < 520 && !ready(); tick++) stepOnce(s);
    assert.ok(ready(), 'stuck at ' + s.step);
    draw();
  };
  return { member, fighter, host, s, advance, edge, draw, part };
}

function connected(scene: ReturnType<typeof corner>, name: string) {
  const { fighter, host, member, s, edge, advance, draw } = scene;
  advance(() => kickable(s, host, host.side));
  for (const width of [290, 580]) {
    draw(width);
    const glove = edge(name);
    assert.ok(Math.abs(glove.x - fighter.contact.x) < 0.001);
    assert.ok(Math.abs(glove.y - fighter.contact.y) < 0.001);
    const reach = host.side * (member.x + glove.x * fighter.view.scale.x);
    assert.ok(reach > 90 && reach <= 136);
  }
}

void test('Bidet jabs, changes hands after the hoof folds his elbow and offers his chin at the same feet', (t) => {
  const box = corner(t, 11);
  const { s, host, draw, advance, edge, part, fighter } = box;
  draw();
  assert.equal(part('reef boxing').visible, false);
  connected(box, 'right hook');
  assert.equal(part('pincer').renderable, false);
  const from = edge('right hook').x;
  tapFury(s, host.side);
  stepOnce(s);
  const hit = s.step;
  advance(() => s.step >= hit + 10);
  assert.ok(Math.abs(edge('right hook').x) < Math.abs(from) - 15);
  connected(box, 'left hook');
  tapFury(s, host.side);
  stepOnce(s);
  advance(() => host.bout?.move === 'chin' && kickable(s, host, host.side));
  const chin = fighter.view.toLocal({ x: 0, y: 0 }, part('moustache'));
  assert.ok(Math.abs(chin.x - fighter.contact.x) < 48);
  assert.ok(Math.abs(chin.y - fighter.contact.y) < 50);
  fighter.finish(s.time);
  assert.equal(part('reef boxing').visible, false);
  assert.equal(part('plunger').renderable, true);
  assert.equal(part('pincer').renderable, true);
});

void test('the opening tape tightens on real claws before the first jab, with no turret-spawned glove', (t) => {
  const box = corner(t, 11);
  const { s, host, advance, part, edge } = box;
  advance(() => host.path.type === 'hold');
  const tape = findPerformer(part('right hook'), 'hand tape');
  assert.ok(tape.scale.y < 0.35);
  const start = s.step;
  const at = edge('left hook').x;
  advance(() => s.step >= start + 19);
  const wrap = edge('left hook').x;
  assert.ok(Math.abs(wrap - at) > 87);
  assert.ok(tape.scale.y > 0.4 && tape.scale.y < 0.95);
  advance(() => s.step >= start + 41);
  assert.equal(tape.scale.y, 1);
  assert.ok(Math.abs(edge('left hook').x - at) < 3);
  assert.equal(
    s.enemies.some((e) => e.kind === 'shot'),
    false,
  );
});

void test('a lobster low boot and uppercut stay on the live contact through every 12 Hz draw', (t) => {
  const box = corner(t, 1);
  const { s, host, draw, part, edge, fighter } = box;
  s.pony.invuln = s.time + 10;
  const seen = new Set<string>();
  let loose = 0;
  for (let frame = 0; frame <= 108 && host.count < 5; frame++) {
    for (let tick = 0; tick < 10; tick++) stepOnce(s);
    draw();
    const move = host.bout?.move;
    if (part('loose dentures').visible) loose++;
    if (move !== 'low' && move !== 'upper') continue;
    if (!kickable(s, host, host.side)) continue;
    const point = edge(move === 'low' ? 'spiked slipper' : 'right hook');
    assert.ok(
      Math.hypot(point.x - fighter.contact.x, point.y - fighter.contact.y) <
        0.005,
    );
    if (move === 'low') assert.equal(point.y, -31);
    else assert.ok(point.y < -108);
    seen.add(move);
  }
  assert.deepEqual([...seen], ['low', 'upper']);
  assert.ok(loose >= 5);
});

void test('after the real cake the jaw closes around its painted lining and a returned blow still targets the moving upper teeth', (t) => {
  const { s, host, draw, fighter, advance, part } = corner(t, 11, 2);
  const cake = () => s.enemies.find((e) => e.kind === 'shot');
  advance(() => !!cake() && s.time >= (cake()?.at ?? s.time + 1));
  tapFury(s, host.side);
  assert.ok(
    stepOnce(s).some((e) => e.type === 'hit' && e.returned !== undefined),
  );
  advance(() => kickable(s, host, host.side) && host.d <= 98);
  const upper = part('upper');
  const lower = part('lower');
  const mouth = part('mouth lining');
  for (const span of [290, 600]) {
    draw(span);
    const top = mouth.toLocal({ x: -84, y: -21 }, upper);
    const floor = mouth.toLocal({ x: -84, y: 18 }, lower);
    assert.ok(Math.hypot(top.x, top.y + 50) < 0.02, 'upper gum');
    assert.ok(Math.hypot(floor.x, floor.y - 50) < 0.02, 'lower gum');
    const eye = fighter.view.toLocal({ x: -86, y: 28 }, upper);
    const aim = { x: 0, y: 0 };
    fighter.aim(aim);
    assert.ok(Math.hypot(eye.x - aim.x, eye.y - aim.y) < 0.02);
  }
});
