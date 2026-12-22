import { mountPainting } from './workshop';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialCharge } from '../../src/sim/combat/charge';
import { STEP } from '../../src/sim/tuning';
import { specialCost } from '../../src/sim/types/special';
import { commandShow } from '../../src/sim/types/command';
import { fireSpecial } from '../../src/sim/combat/special';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import {
  stopArt,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';
import { composePicture } from '../../src/view/scenery/composition';
import { fitLayout } from '../../src/view/stage';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { armedLead, bossBout, bossLaunch } from '../combat/late-cast';
import { theatre } from '../support/theatre';

const ROUTE = standardRoute();

void test('the narrow feast pans left to its roast and a short wide screen retains shake room to either side', () => {
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1280, 720],
    [2280, 720],
  ] as const) {
    const { ground, lane } = fitLayout({
      width,
      height,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    const { span, pan, top } = composePicture('feast', width, ground, lane, 8);
    assert.ok(Math.abs(top + (0.65 * span) / 1.5 - lane) < 1e-8);
    assert.ok(pan >= 0 && 2 * pan + 1.04 * width <= span + 1e-8);
    if (width === 320)
      assert.ok(Math.abs(pan - ((768 - 484) * span) / 1536) < 1e-8);
    if (width === 2280) assert.ok(Math.abs(pan) < 1e-8);
  }
});

void test('each venue retains its own moving skyline and leaves the neighboring machinery off the bus even in overtime', () => {
  const wheels = [
    '/arcade/scenery/coffin-wheel.webp',
    '/arcade/scenery/egg-claw.webp',
  ];
  const signs = '/arcade/cast/spacing.webp';
  const pages = new Set<string>();
  for (let stop = 12; stop < 84; stop++) {
    const place = venueAt(ROUTE, stop);
    const paths = stopArt(ROUTE, stop);
    const parts = stageParts(place.level);
    assert.equal(paths.has(venuePainting(place)), true);
    assert.equal(paths.has('/arcade/scenery/clouds.webp'), false);
    assert.equal(paths.has(signs), place.level === 16);
    const working = [...paths].filter((p) => p.startsWith('/arcade/scenery/'));
    if (parts) {
      pages.add(parts);
      assert.equal(paths.has(parts), true, place.title);
    }
    if (parts?.startsWith('/arcade/scenery/'))
      assert.deepEqual(working, [parts]);
    else assert.deepEqual(working, []);
  }
  assert.equal(pages.size, 22);
  for (const wheel of wheels) assert.equal(pages.has(wheel), true);
});

async function pair(t: TestContext, stop: number) {
  const art = theatre(t, 1368, 912);
  await art.prepareStop(ROUTE, stop);
  const venue = venueAt(ROUTE, stop);
  const picture = art.get(venuePainting(venue));
  const painting = await mountPainting(art, venue, 0, picture);
  t.after(() => painting.view.destroy({ children: true, context: true }));
  return { art, painting, picture, venue };
}

void test('the ultrawide noon panorama keeps one bell above the ring and the other arch offstage through a long slide', async (t) => {
  const { painting } = await pair(t, 23);
  const [bell] = painting.view.getChildrenByLabel('bell', true);
  const [, spare] = painting.view.getChildrenByLabel('cushion', true);
  if (!bell || !spare) throw new Error('Missing arch');
  const { s, host } = bossBout(23);
  host.hp--;
  const fit = (width: number) => {
    const { ground, lane, board, ui } = fitLayout({
      width,
      height: 720,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    painting.fit(width, ground, lane);
    return { lane, board, ui };
  };
  for (const width of [2280, 2560]) {
    fit(width);
    painting.place(0, 0, 3);
    assert.ok(bell.getBounds().minY > 0);
  }
  painting.react(s);
  for (let i = 0; i < 9; i++) {
    painting.place(0, 1 + i / 3, 3);
    painting.kick(i % 2 ? -1 : 1);
  }
  for (const width of [2280, 2560]) {
    const { lane, board, ui } = fit(width);
    for (const shift of [-8080, -251, 0, 151, 8080]) {
      painting.place(shift, 4.8, 3);
      const bounds = painting.view.getBounds();
      assert.ok(bounds.minX <= -0.02 * width);
      assert.ok(bounds.maxX >= 1.02 * width);
      assert.ok(spare.getBounds().maxX < -0.02 * width);
      assert.ok(bell.toGlobal({ x: 49, y: 43 }).y > board.numbersY + 13 * ui);
      assert.ok(bell.getBounds().maxY < lane);
    }
  }
});

async function washer(t: TestContext) {
  const { art, painting, picture, venue } = await pair(t, 29);
  const page = art.get('/arcade/scenery/place-30.webp');
  painting.fit(390, 530, 310);
  const wheels = painting.view.getChildrenByLabel('axle', true);
  assert.equal(wheels.length, 2);
  const [one, two] = wheels;
  if (!one || !two) throw new Error('Both copies of the iron required');
  const { span } = composePicture(venue.id, 390, 530, 310, 30);
  const advance = (time: number) => {
    painting.place(span / 2, time, 0);
    assert.equal(one.rotation, two.rotation);
    return one.rotation;
  };
  return { advance, painting, page, picture };
}

void test('an empty special leaves the drum running and its first paid hit jams both copies until a leg winds them on', async (t) => {
  const { advance, painting, page, picture } = await washer(t);
  const s = chargedWave();
  marchingSheep(s, 5, -1);
  playButtons(s, 'S');
  const start = advance(0.31);
  painting.react(s);
  const tumbling = advance(1.5);
  assert.notEqual(tumbling, start);
  marchingSheep(s, s.time, 1);
  playButtons(s);
  assert.equal(s.tally.lastSpecial?.uses, 1);
  painting.react(s);
  assert.ok(Math.abs(advance(2.18) - tumbling) < 1e-8);
  painting.kick(-1);
  painting.kick(1);
  painting.kick(1);
  painting.react(s);
  assert.ok(Math.abs(advance(2.8) - tumbling - Math.PI / 9) < 1e-8);
  assert.equal(page.source.autoGenerateMipmaps, true);
  assert.equal(picture.source.autoGenerateMipmaps, false);
});

void test('a boss taking damage changes the set even when the player saved the special from an earlier world', async (t) => {
  const { advance, painting } = await washer(t);
  const { s, host } = bossBout(29);
  s.tally.lastSpecial = { uses: 3, atHit: 15 };
  s.checkpoint.tally.lastSpecial = { uses: 3, atHit: 15 };
  const intact = advance(0.31);
  painting.react(s);
  const at = advance(1.5);
  assert.notEqual(intact, at);
  host.hp--;
  painting.react(s);
  assert.ok(Math.abs(advance(2.4) - at) < 1e-8);
});

void test('a staged returned round turns both drums by one tooth without waiting for another kick', async (t) => {
  const { advance, painting } = await washer(t);
  const { s, host } = armedLead(29);
  const shot = bossLaunch(s, host);
  while (s.time + STEP < shot.at) playButtons(s);
  const before = advance(s.time);
  const events = playButtons(s, shot.side === -1 ? 'L' : 'R');
  assert.ok(events.some((e) => e.type === 'hit' && e.returned === shot.uid));
  painting.read(s, events);
  painting.react(s);
  const turn = advance(s.time + 0.8) - before;
  assert.ok(Math.abs(turn - (shot.side * Math.PI) / 9) < 1e-8, 'turn ' + turn);
});

void test('Candy keeps rolling through an empty POWER launch then takes the first confirmed hit without spending SPECIAL', async (t) => {
  const { painting } = await pair(t, 1);
  const plug = painting.view.getChildByLabel('muffled bleat', true);
  if (!plug) throw new Error('Missing doughnut');
  const s = chargedWave();
  s.stop = 25;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 8, 1);
  painting.fit(320, 348, 218);
  painting.place(0, 3, 3);
  for (const pad of ['L', 'L', 'P'] as const) {
    playButtons(s, pad);
    for (let i = 1; i < 20; i++) playButtons(s);
  }
  playButtons(s, 'S');
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.LL');
  painting.react(s);
  painting.place(0, 3.7, 3);
  assert.ok(plug.scale.x < 0.3);
  marchingSheep(s, s.time, -1);
  for (let i = 0; i < 260 && !s.meter.scored; i++) playButtons(s);
  assert.deepEqual(s.meter.scored, ['LLRR.LL']);
  assert.equal(s.tally.lastSpecial, undefined);
  painting.react(s);
  painting.place(0, 4.31, 3);
  assert.ok(plug.scale.x > 0.4);
});

void test('only the first connected kick with a full bank in wave two opens the gut and a later kick keeps the same choirboy', async (t) => {
  const { painting } = await pair(t, 10);
  const choir = painting.view.getChildByLabel('gut flora', true);
  if (!choir) throw new Error('Missing choirboy');
  const s = chargedWave();
  painting.fit(320, 348, 218);
  painting.place(0, 0, 3);
  marchingSheep(s, 12, -1);
  marchingSheep(s, s.time, -1);
  painting.read(s, playButtons(s, 'L'));
  painting.place(0, 1, 3);
  assert.equal(choir.visible, false);
  s.wave = 1;
  s.tally.hits = specialCost(s.stop) - 2;
  marchingSheep(s, s.time, 1);
  painting.read(s, playButtons(s, 'R'));
  painting.place(0, 2, 3);
  assert.equal(choir.visible, false);
  for (let i = 0; i < 40; i++) playButtons(s);
  assert.equal(specialCharge(s), specialCost(s.stop) - 1);
  s.tally.carriedKicks = 1;
  assert.equal(specialCharge(s), specialCost(s.stop));
  const empty = playButtons(s, 'L');
  assert.equal(empty.find((e) => e.type === 'kick')?.d, 0);
  painting.read(s, empty);
  painting.react(s);
  painting.place(0, 3, 3);
  assert.equal(choir.visible, false);
  for (let i = 0; i < 40; i++) playButtons(s);
  marchingSheep(s, s.time, 1);
  painting.read(s, playButtons(s, 'R'));
  painting.place(0, 3.3, 3);
  assert.equal(choir.visible, false);
  painting.kick(-1);
  painting.fit(568, 233, 117);
  painting.place(0, 3.82, 3);
  assert.equal(choir.visible, true);
  assert.equal(choir.scale.x, 1);
});

void test('a banked pair and a two-lane POWER finale each dent the bell twice before its ninth stroke', async (t) => {
  const { painting } = await pair(t, 23);
  const bell = painting.view.getChildByLabel('bell', true);
  const head = painting.view.getChildByLabel('marshal', true);
  if (!bell || !head) throw new Error('Missing marshal');
  const s = chargedWave();
  s.wave = 1;
  const gap = () => {
    const lip = bell.toGlobal({ x: 49, y: 43 });
    const brow = head.toGlobal({ x: 39, y: 16 });
    return Math.hypot(lip.x - brow.x, lip.y - brow.y);
  };
  painting.fit(320, 348, 218);
  painting.place(0, 0, 3);
  marchingSheep(s, 10, -1);
  marchingSheep(s, s.time, -1);
  marchingSheep(s, s.time, 1);
  painting.read(s, playButtons(s, 'L', 'R'));
  fireSpecial(s, s.tally.hits, { code: 'LRXLL.RX', side: -1 });
  const impact = commandShow('LRXLL.RX').ticks - 1;
  for (let tick = 1; tick < impact; tick++) playButtons(s);
  for (const side of [1, -1] as const)
    for (let i = 0; i < 3; i++) marchingSheep(s, s.time, side).wait = true;
  const events = playButtons(s);
  assert.equal(events.filter((e) => e.type === 'hit' && e.footwork).length, 6);
  painting.read(s, events);
  for (let i = 1; i <= 4; i++) {
    painting.place(0, 0.3 * i, 3);
    painting.kick(-1);
  }
  painting.place(0, 2.2, 3);
  assert.ok(gap() > 1);
  painting.kick(1);
  painting.place(0, 2.6, 3);
  assert.ok(gap() < 0.01);
  painting.react(s);
  painting.place(0, 4, 3);
  assert.ok(gap() < 0.01);
});

void test('the right starter turns the drum left on each of three strikes including two before one draw', async (t) => {
  const { painting, advance } = await washer(t);
  const s = chargedWave();
  marchingSheep(s, 10, -1);
  fireSpecial(s, s.tally.hits, { code: 'LLRR.RR', side: 1 });
  for (let i = 0; i < 3; i++) marchingSheep(s, s.time, -1).wait = true;
  const before = advance(0.4);
  const { ticks, strikes } = commandShow('LLRR.RR');
  for (let tick = 1; tick < ticks; tick++) {
    const events = playButtons(s);
    painting.read(s, events);
    if (tick === strikes[1]?.tick)
      assert.ok(Math.abs(advance(1.1) - before + (2 * Math.PI) / 9) < 1e-8);
  }
  assert.equal(s.tally.kills, 3);
  assert.ok(Math.abs(advance(1.8) - before + Math.PI / 3) < 1e-8);
});

void test('the first paid POWER save catches the right wheel without credit for a covered second attack', async (t) => {
  const { painting, advance } = await washer(t);
  const s = chargedWave();
  marchingSheep(s, 10, -1);
  s.meter.scored = ['LLRR.LLR'];
  s.meter.guard = {
    atHit: s.tally.hits,
    untilTick: s.step + 120,
    footwork: { code: 'LLRR.LLR', side: -1 },
  };
  const before = advance(0.4);
  for (const side of [1, -1] as const) {
    marchingSheep(s, s.time - 0.29, side);
    const events = playButtons(s);
    if (side === 1)
      assert.equal(events.find((e) => e.type === 'footwork')?.points, 0);
    assert.equal(
      events.find((e) => e.type === 'bonk')?.guarded,
      side === 1 ? 'saved' : 'covered',
    );
    painting.read(s, events);
  }
  assert.ok(Math.abs(advance(1.1) - before - Math.PI / 9) < 1e-8);
});

void test('an ordinary SPECIAL save jams the mirrored drums without adding a POWER stroke', async (t) => {
  const { painting, advance } = await washer(t);
  const s = chargedWave();
  s.meter.guard = { atHit: s.tally.hits, untilTick: s.step + 2 };
  marchingSheep(s, 10, -1);
  marchingSheep(s, s.time - 0.29, 1);
  const before = advance(0.35);
  const events = playButtons(s);
  assert.equal(events.find((e) => e.type === 'bonk')?.guarded, 'saved');
  assert.equal(s.tally.lastSpecial?.uses, 1);
  painting.read(s, events);
  painting.react(s);
  assert.ok(Math.abs(advance(1.02) - before) < 1e-8);
});
