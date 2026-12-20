import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { Crowd } from '../../src/view/arena/crowd';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { venuePainting } from '../../src/view/players/program';
import { Painting } from '../../src/view/scenery/painting';
import { fitLayout } from '../../src/view/stage';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

type Layer = Litter['view'];
const ROUTE = standardRoute();

/** Locate a named prop on its original stage or after it has joined the flight layer. */
export function pieceOfShowground(view: Layer, name: string) {
  const child = view.getChildByLabel(name, true);
  if (!child) throw new Error('Missing ' + name);
  return child;
}

/** A transformed joint should reconnect to its attachment to a fraction of a pixel. */
export function closeToPin(got: number, expected: number) {
  assert.ok(Math.abs(got - expected) < 0.0001, got + ' vs ' + expected);
}

/** Pose the real painting and the live cast with their cameras independent. */
export async function mountShowground(t: TestContext, stop: number, fade = 0) {
  shaderCanvas(t);
  const art = theatre(t, 1536, 1024);
  await art.prepareCommon();
  await art.prepareStop(ROUTE, stop);
  const venue = venueAt(ROUTE, stop);
  const paper = new Painting(art.get(venuePainting(venue)), art, venue, fade);
  const rig = paper.racket;
  if (!rig) throw new Error('No showground in ' + venue.id);
  const world = new Litter().view;
  const actors = new Litter().view;
  const floor = new Litter().view;
  const crowd = new Crowd(art);
  crowd.setRealm(venue.id);
  world.addChild(crowd.view, floor, actors, new Litter().view);
  const cast = new CastView(actors, floor, art);
  let span = 0;
  const fit = (width: number, height: number) => {
    const layout = fitLayout({
      width,
      height,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    span = layout.span;
    world.scale.set(layout.zoom);
    world.position.set(layout.cx, layout.ground);
    paper.fit(width, layout.ground, layout.lane);
    return layout;
  };
  fit(390, 844);
  const rival = () => {
    const { s, host } = bossBout(stop);
    bossLaunch(s, host);
    const draw = () => {
      cast.update(s, s.time, 0, span);
      rig.rivals(s, cast.headliner, world, crowd);
    };
    draw();
    const body = cast.headliner(host.uid);
    if (!body) throw new Error('No boss');
    return { s, host, draw, body };
  };
  t.after(() => {
    cast.clear();
    paper.view.destroy({ children: true, context: true });
    assert.equal(rig.flight.destroyed, true);
    world.destroy({ children: true, context: true });
  });
  const frame = (seconds: number, shift = 0) => paper.place(shift, seconds, 0);
  return { paper, rig, view: rig.view, world, fit, rival, frame, cast, art };
}
