import { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import { Player } from '../../players/player';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import type { RidgeFrame } from '../showground/ridge';
import { ventImpulse } from '../vents/marks';
import { TimeBelt } from './time-belt';

const SPEED = 0.074;
const JAM = 0.42;
const TURN = 2 * Math.PI;

/** Lost seconds on every spindle. Even the mirror's winding train follows kicks on the other side. @hot */
export function clockSlip(w: MidwayWreck | null) {
  if (!w) return 0;
  const age = Math.max(0, w.elapsed - JAM);
  return (
    ease.smoothstep(age / 0.22) * (2.37 * age + w.left.travel + w.right.travel)
  );
}

class Runner {
  private readonly player;
  private readonly order;
  constructor(layer: Container, art: FuryArt, index: number) {
    const actor = index === 0 ? 'poodle' : 'dentist';
    this.player = new Player(actor, art);
    this.order = index;
    layer.addChild(this.player.view);
    this.player.view.label = index === 0 ? 'reverse poodle' : 'reverse dentist';
  }

  /** Feet turn forward, belt carries them backwards. Thin the body across the line between the axles. @hot */
  orbit(
    works: Escapement,
    elapsed: number,
    angle: number,
    lift: number,
    served: number,
    pan: Container,
  ) {
    const body = this.player.view;
    const before = elapsed - this.order * 0.76;
    body.visible = before >= 0 && served < 1;
    if (!body.visible) return;
    const run = ease.linear(before / JAM);
    const flight = midwayArc(served, 1);
    const travel = angle + 0.35 - 0.5 * this.order;
    const pull = ease.smoothstep((before - JAM) / (this.order ? 0.55 : 1.01));
    const loop = works.loop;
    loop.carriage(travel * pull);
    const took = 1 - ease.smoothstep(-loop.x / 28);
    const nip = run * took * (1 - ease.smoothstep(served * 2));
    const slide = works.socket.x + loop.x + (1 - run) * 140;
    const float =
      works.socket.y + loop.y + (1 - run) * 106 - 18 * midwayArc(run, 1);
    const layer = served > 0.26 ? works.stage.flight : works.belt;
    if (body.parent !== layer) layer.addChild(body);
    const roll = loop.angle;
    const arc = Math.min(110, Math.max(30, -works.stage.roof - 39));
    const squeeze = ventImpulse(served, 0.81, 0.98, 1.04);
    const h = 0.62 - 0.19 * served + 0.12 * flight;
    const sign = this.player.facing === -1 ? -1 : 1;
    const up = lift * (1 - took) * 13;
    this.player.flail(2.7 * before + travel * 1.4);
    body.position.set(
      slide + (pan.x - slide) * served,
      float + (pan.y - float) * served - up * (1 - served) - arc * flight,
    );
    body.rotation =
      roll - (1 - run) * 5.1 + served * (this.order ? -TURN : TURN);
    body.scale.set(
      sign * h * (1 + 0.54 * nip + 0.61 * squeeze),
      h * (1 - 0.8 * nip - 0.8 * squeeze),
    );
  }
}

function gear(layer: Container, art: FuryArt, x: number) {
  const tooth = pictureOf(art.actor('cog'), 89);
  tooth.label = 'meat grinder';
  tooth.x = x;
  layer.addChild(tooth);
  const eye = pictureOf(art.common('sprites/eye'), 33);
  eye.position.set(x, 0);
  eye.label = 'watch eye';
  layer.addChild(eye);
  return tooth;
}

/** The front cog covers the squeeze, the rear one turns behind the bodies. */
export class Escapement {
  readonly belt = new Container({ label: 'ticker tape' });
  readonly socket = new Container({ label: 'time clock' });
  private readonly nose;
  private readonly tail;
  private readonly wheel;
  private readonly doctors;
  readonly stage;
  readonly loop;

  constructor(stage: RidgeFrame, ridge: Container, art: FuryArt) {
    this.stage = stage;
    ridge.addChild(this.socket, this.belt);
    this.loop = new TimeBelt(this.socket, art);
    const brace = stuntProp(art, 'lastbell', this.socket, 6, 104, 'iron axle');
    brace.rotation = 0.5 * Math.PI;
    this.tail = gear(this.socket, art, 36);
    this.wheel = new Container();
    ridge.addChild(this.wheel);
    this.nose = gear(this.wheel, art, -36);
    this.doctors = [
      new Runner(this.belt, art, 0),
      new Runner(this.belt, art, 1),
    ];
  }

  /** @hot */
  drive(
    t: number,
    w: MidwayWreck | null,
    pan: Container,
    first: number,
    second: number,
  ) {
    const { right, left, roof } = this.stage;
    const age = w?.elapsed ?? -1;
    const hit = w?.lift ?? 0;
    const drag = clockSlip(w);
    const angle = t * 1.93 - 1.47 * drag;
    const belt = Math.max(0, (drag - (age - JAM)) * SPEED);
    // In landscape the approaching Sun fills this height. Keep the whole chain to its right.
    const width = right - left;
    const clear = Math.min(375, Math.max(146, width * 0.377 - 112));
    const taller = ease.smoothstep((-roof - 138) / 138);
    const span = clear + (Math.min(412, width * 0.436) - clear) * taller;
    const height = Math.min(54, 32 + Math.max(0, -126 - roof) * 0.092);
    const y = 69 - height;
    this.loop.frame((drag - t) * SPEED, span, height);
    const jam = ventImpulse(age, JAM - 0.06, JAM + 0.052, JAM + 0.25);
    const gap = 1 + 0.19 * jam + hit * 0.041;
    this.socket.position.set(right - 97, y + jam * 4);
    this.wheel.position.copyFrom(this.socket.position);
    this.tail.x = 36 * gap;
    this.nose.x = -36 * gap;
    this.tail.rotation = angle;
    this.nose.rotation = 0.31 - angle;
    this.doctors[0]?.orbit(this, age, belt, hit, first, pan);
    this.doctors[1]?.orbit(this, age, belt, hit, second, pan);
  }
}
