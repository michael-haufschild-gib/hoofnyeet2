import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import {
  stopArt,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';
import { composePicture } from '../../src/view/scenery/composition';
import { Painting } from '../../src/view/scenery/painting';
import { fitLayout } from '../../src/view/stage';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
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
  const painting = new Painting(picture, art, venue, 0);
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
