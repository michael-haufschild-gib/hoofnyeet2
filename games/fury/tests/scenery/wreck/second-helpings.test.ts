import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { wound } from '../../../src/sim/combat/blast';
import { venueAt } from '../../../src/sim/content/venues';
import { STEP } from '../../../src/sim/tuning';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { lessonWave, marchingSheep, playButtons } from '../../combat/entrants';
import { bossBout, bossLaunch } from '../../combat/late-cast';
import { theatre } from '../../support/theatre';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { hangPainting } from '../workshop';

async function service(t: TestContext, level: number) {
  const state = lessonWave(level);
  const art = theatre(t, 1536, 1024);
  await art.prepareCommon();
  await art.prepareStop(state.route, state.stop);
  const venue = venueAt(state.route, state.stop);
  const plate = art.get(venuePainting(venue));
  function seat() {
    const paper = new Painting(plate, art, venue, 0);
    const fit = hangPainting(t, paper);
    const find = (label: string) => pieceOfShowground(paper.view, label);
    const draw = (time: number) => paper.place(0, time, 3);
    draw(0);
    return { paper, find, fit, draw };
  }
  return { ...seat(), state, art, seat };
}

void test('a Moon whiff leaves the cabin sealed and only landed changes of side reverse the milk jet', async (t) => {
  const { paper, state: s, find, draw } = await service(t, 5);
  s.wave = 1;
  marchingSheep(s, 30, -1);
  const orbit = find('milk orbit');
  const cow = find('punctured helmet');
  const jet = find('milk jet');
  function strike(at: number, left: boolean, hit: boolean) {
    while (s.step < at) playButtons(s);
    draw(s.time);
    if (hit) marchingSheep(s, s.time, left ? -1 : 1);
    const events = playButtons(s, left ? 'L' : 'R');
    const kick = events.find((e) => e.type === 'kick');
    assert.equal(kick?.grade, hit ? 'perfect' : 'whiff');
    paper.read(s, events);
    paper.react(s);
  }
  function direction(tick: number) {
    draw(tick * STEP);
    const x = orbit.x - 850;
    const y = orbit.y - 380;
    draw((tick + 6) * STEP);
    const pin = cow.toGlobal({ x: 126, y: 72 });
    const milk = jet.getGlobalPosition();
    closeToPin(pin.x, milk.x);
    closeToPin(pin.y, milk.y);
    return Math.sign(x * (orbit.y - 380) - y * (orbit.x - 850));
  }
  strike(0, false, false);
  draw(0.3);
  assert.equal(jet.visible, false);
  const hatch = find('saucer').toGlobal({ x: 80, y: 26 });
  closeToPin(orbit.getGlobalPosition().x, hatch.x);
  closeToPin(orbit.getGlobalPosition().y, hatch.y);
  strike(40, true, true);
  assert.equal(direction(148), -1);
  assert.equal(jet.visible, true);
  strike(160, false, false);
  assert.equal(direction(175), -1);
  strike(190, false, true);
  assert.equal(direction(215), 1);
  strike(250, false, true);
  assert.equal(direction(275), 1);
  strike(320, true, true);
  assert.equal(direction(379), -1);
  for (const name of ['orbiting cheese', 'orbiting brain', 'orbiting mouse'])
    assert.equal(find(name).visible, true);
});

async function closing(t: TestContext, level: number) {
  const stage = await service(t, level);
  const { s, host } = bossBout(level - 1);
  bossLaunch(s, host);
  const { paper, draw } = stage;
  wound(s, host, 1, 'kick', 'perfect');
  paper.react(s);
  draw(2);
  const finish = () => {
    assert.equal(wound(s, host, host.hp, 'kick', 'perfect'), true);
    const events = playButtons(s);
    assert.equal(s.phase, 'clear');
    paper.read(s, events);
    paper.react(s);
    return events;
  };
  return { ...stage, s, finish };
}

void test('the Last Supper carves once on the real knockout and a retry restores the roast', async (t) => {
  const { draw, find, finish, seat, paper, s } = await closing(t, 8);
  const arm = find('self service');
  const lid = find('cloche');
  const meat = find('near drumstick');
  const leg = find('escapee');
  assert.equal(arm.visible, false);
  assert.equal(leg.visible, false);
  const y = lid.y;
  finish();
  draw(2.55);
  assert.ok(lid.y < y - 120);
  draw(2.73);
  const edge = find('carving knife').toGlobal({ x: 0, y: 0 });
  const hip = meat.getGlobalPosition();
  closeToPin(edge.x, hip.x);
  closeToPin(edge.y, hip.y);
  assert.equal(arm.visible, true);
  draw(3.95);
  assert.equal(meat.visible, false);
  assert.equal(leg.visible, true);
  const start = leg.getGlobalPosition();
  paper.read(s, playButtons(s, 'R'));
  draw(4.75);
  assert.ok(leg.getGlobalPosition().x > start.x + 35);
  draw(14);
  assert.equal(leg.visible, false);
  assert.equal(meat.visible, false);
  const retry = seat();
  retry.draw(14);
  assert.equal(retry.find('self service').visible, false);
  assert.equal(retry.find('near drumstick').visible, true);
});
