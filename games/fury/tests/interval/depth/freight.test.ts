import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { Flyby } from '../../../src/view/arena/flyby';
import { Litter } from '../../../src/view/arena/litter';
import {
  TRACKSIDE,
  tracksideCast,
  tracksideFiles,
} from '../../../src/view/arena/supporters';
import { BANNER_PILOT } from '../../../src/view/players/program';
import { fitLayout } from '../../../src/view/stage';
import { standsLayout } from '../../controls/stand-fixture';
import { closeToPin, pieceOfShowground } from '../../scenery/box-seat';
import { letteringCanvas } from '../../support/lettering';
import { isPaintedSprite, theatre } from '../../support/theatre';

const route = standardRoute();
const contact = 6.84;

async function hangar(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.load(BANNER_PILOT);
  await art.prepareActors(route.flatMap(tracksideCast));
  await Promise.all(tracksideFiles().map((path) => art.load(path)));
  const sky = new Litter().view;
  let draws = 0;
  let face = 1;
  const flight = new Flyby(art, () => {
    draws++;
    return face > 0 ? 0.75 : 0.25;
  });
  sky.addChild(flight.view);
  t.after(() => sky.destroy({ children: true, context: true, style: true }));
  const portrait = standsLayout(320, 568);
  const find = (name: string) => pieceOfShowground(sky, name);
  const body = find('tow load');
  const loose = find('captive parcel');
  if (!isPaintedSprite(body) || !isPaintedSprite(loose))
    assert.fail('Missing load or passenger');
  let elapsed = 0;
  function at(seconds: number, layout = portrait) {
    flight.update(seconds - elapsed, 6.99 + seconds, layout);
    elapsed = seconds;
  }
  function book(stop: number, side = 1) {
    const venue = venueAt(route, stop);
    flight.book(venue.id, venue.level, 11, stop);
    elapsed = 0;
    draws = 0;
    face = side;
    flight.update(6.99, 6.99, portrait);
    assert.equal(flight.view.visible, false);
    at(0.02);
    assert.equal(flight.view.visible, true);
    return venue;
  }
  const shipment = (stop: number, path: string) => {
    for (const n of [stop, stop + 24, stop + 48]) {
      book(n);
      if (body.texture === art.get(path)) return n;
    }
    assert.fail('Missing flight for ' + path);
  };
  return {
    sky,
    art,
    flight,
    find,
    body,
    loose,
    at,
    book,
    shipment,
    draws: () => draws,
    portrait,
  };
}

void test('all 36 paintings and two return circuits use their own scenery or a windmill ad and stay in the sky after rotation', async (t) => {
  const { art, book, at, find, body, loose, flight, portrait, draws } =
    await hangar(t);
  const cargo = find('sky cargo');
  const lettering = find('banner').children.find((child) => 'text' in child);
  const cutouts = fitLayout({
    width: 480,
    height: 270,
    dpr: 2,
    safe: { left: 44, right: 44, top: 20, bottom: 21 },
  });
  assert.ok(cutouts.lane < Math.max(cutouts.sky.bottom, cutouts.board.bottom));
  const wide = standsLayout(1280, 720);
  const paper: number[] = [];
  for (let stop = 0; stop < 84; stop++) {
    const side = stop % 2 === 0 ? 1 : -1;
    const { id, level } = book(stop, side);
    assert.equal(lettering?.visible, !cargo.visible);
    assert.equal(draws(), 2);
    if (!cargo.visible) {
      paper.push(level);
      continue;
    }
    const local = TRACKSIDE[id].props.map((p) =>
      'file' in p ? art.get(p.file) : art.actor(p.actor),
    );
    assert.ok(local.includes(body.texture));
    assert.ok(local.includes(loose.texture));
    assert.notEqual(body.texture, loose.texture);
    assert.equal(cargo.scale.x, side);
    for (const offset of [-1, 0, 0.2, 0.64, 2]) {
      at(contact + offset, cutouts);
      assert.equal(flight.view.renderable, false);
      for (const layout of [portrait, wide]) {
        at(contact + offset, layout);
        assert.equal(flight.view.renderable, true);
        const bounds = cargo.getBounds();
        assert.ok(
          bounds.minY >= Math.max(layout.sky.bottom, layout.board.bottom),
          id + ' above',
        );
        assert.ok(bounds.maxY < layout.lane, id + ' below');
      }
    }
    assert.equal(draws(), 2);
  }
  assert.deepEqual(paper, [1, 26, 26, 26]);
});

void test('the carnival drum flings its cone over the line and checks the pilot on the first frame at 30, 60 and 120 Hz', async (t) => {
  const { book, shipment, body, loose, find, flight, at, art } =
    await hangar(t);
  const stop = shipment(2, '/art/sprites/drum.webp');
  for (const fps of [30, 60, 120]) {
    for (const side of [-1, 1]) {
      book(stop, side);
      assert.equal(loose.texture, art.get('/art/sprites/party-cone.webp'));
      at(contact - 1.5);
      assert.ok(loose.x < body.x - 32);
      at(contact);
      assert.ok(
        body.getBounds().rectangle.intersects(loose.getBounds().rectangle),
      );
      const x = flight.view.x;
      at(contact + 1 / fps);
      assert.ok((flight.view.x - x) * side < 0);
      assert.equal(find('bird panic').visible, true);
      const hitch = find('tow hitch').getGlobalPosition();
      const cable = find('air mail').getGlobalPosition();
      closeToPin(hitch.x, cable.x);
      closeToPin(hitch.y, cable.y);
      at(contact + 0.6);
      assert.ok(loose.y < body.y - 10);
      at(contact + 2);
      assert.ok(loose.x > body.x + 30);
      assert.ok(loose.rotation > 2 * Math.PI);
      assert.equal(find('bird panic').visible, false);
    }
  }
});

void test('the returning moon sends three different loads and holds the cheese inside the visor on pause or reduced motion', async (t) => {
  const { book, shipment, body, loose, find, flight, at, art } =
    await hangar(t);
  const loads = new Set<typeof body.texture>();
  for (const stop of [4, 28, 52]) {
    book(stop);
    loads.add(body.texture);
  }
  assert.equal(loads.size, 3);
  const stop = shipment(4, '/art/sprites/astronaut-helmet.webp');
  assert.equal(loose.texture, art.get('/art/sprites/cheese.webp'));
  at(contact + 0.2);
  const pinned = body.getGlobalPosition();
  at(contact + 0.2);
  assert.deepEqual(body.getGlobalPosition(), pinned);
  at(contact + 2);
  closeToPin(body.x, loose.x);
  closeToPin(body.y, loose.y);
  const finish = body.rotation;
  flight.motion = 'reduced';
  book(stop);
  for (const seconds of [0.04, contact + 0.2, contact + 2]) {
    at(seconds);
    closeToPin(body.rotation, finish);
    assert.equal(find('bird panic').visible, false);
  }
});

void test('swallowing and returning a delivery keeps both pictures and unbinds them without destroying either source', async (t) => {
  const { book, at, find, body, loose, flight, sky, draws, portrait } =
    await hangar(t);
  book(3);
  at(contact + 0.15);
  const parcel = body.texture;
  const rider = loose.texture;
  const hole = sky.addChild(new Litter().view);
  hole.position.set(252, 202);
  flight.swallow(hole, 1);
  at(8.2);
  assert.equal(flight.view.visible, false);
  flight.release(portrait);
  at(8.5);
  assert.equal(find('sky cargo').visible, true);
  assert.equal(body.texture, parcel);
  assert.equal(loose.texture, rider);
  assert.equal(draws(), 2);
  at(11);
  assert.equal(draws(), 3);
  assert.equal(flight.view.visible, false);
  assert.equal(body.texture.width, 1);
  assert.equal(loose.texture.width, 1);
  assert.equal(parcel.destroyed, false);
  assert.equal(rider.destroyed, false);
});
