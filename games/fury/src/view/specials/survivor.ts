import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { solveSocket } from '../../../../../packages/rig/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { PonyView } from '../pony-view';
import { CONTACT_LANE } from '../pony/strike';
import type { Layout } from '../stage';

const LAUNCH = 0.24;
/** Seconds from touchdown to the elastic catching Buttercup's ears, then snapping free. */
export const TROUSERS = { HAT: 1.21, FLICK: 1.49 } as const;
const { HAT, FLICK } = TROUSERS;
const CATCH = 1.69;
const EXIT = 1.66;
const END = 1.89;
const GRAVITY = 20;

function reach(layout: Layout) {
  return Math.min(228, layout.span * 0.65);
}

/** Let the high part of the flight pass between the score and the AUTO board. @hot */
function drift(layout: Layout, x: number, y: number) {
  if (!layout.board.split) return 0;
  const air = (layout.ground - layout.board.bottom) / layout.zoom;
  // Leave room for the ears and the full shake on the next real kick.
  const edge = (layout.board.weaponStart - layout.cx) / layout.zoom - 56;
  return Math.max(0, x - edge) * ease.smoothstep((-y - air + 43) / 38);
}

/** The elastic catches Buttercup's ears. Once it goes flying the next turn can't pull it back. */
class LongJohns {
  private readonly pants: Sprite;
  private readonly socket = new Float64Array(6);
  private thrown = false;
  private x = 0;
  private y = 0;
  private tilt = 0;

  constructor(actors: Container, art: FuryArt) {
    this.pants = stuntProp(art, 'bunker', actors, 9, 86, 'scorched pants');
    this.pants.anchor.set(0.5, 0.31);
    this.pants.visible = false;
  }

  /** Let even an interrupted exit drop its cached release point. */
  reset() {
    this.thrown = false;
    this.pants.visible = false;
  }

  /** A spinning waistband becomes the brim of a very short-lived hat. @hot */
  pose(t: number, layout: Layout, pony: PonyView) {
    if (t <= LAUNCH || t >= END) return this.reset();
    this.pants.visible = true;
    // Only pass in front of the nose on the way down. A stray hat must never hide a live target.
    this.pants.zIndex =
      t > HAT - 0.033 && t < FLICK + 0.1 ? CONTACT_LANE + 2 : 0;
    if (this.thrown) return;
    this.pin(pony);
    if (t < HAT) this.fall(t, layout);
    else if (t < FLICK) this.snag(t);
    else this.thrown = true;
  }

  private pin(pony: PonyView) {
    const pin = this.socket;
    solveSocket(pony.rig, pony.pose, 'hats', pin);
    const facing = pony.view.scale.x;
    this.x = facing * (pin[4] ?? 0);
    this.y = pin[5] ?? 0;
    this.tilt = Math.atan2(facing * (pin[1] ?? 0), pin[0] ?? 1);
  }

  private fall(t: number, layout: Layout) {
    const u = (t - LAUNCH) / (HAT - LAUNCH);
    const across = ease.smoothstep((u - 0.06) / 0.46);
    const back = ease.inQuad((u - 0.52) / 0.48);
    const guide = ease.smoothstep((u - 0.79) / 0.21);
    const x = reach(layout) * (0.56 - 1.56 * across + back);
    const air = (layout.ground - layout.board.bottom) / layout.zoom;
    const arc = Math.min(304, Math.max(70, air - 112));
    this.pants.position.set(
      x + this.x * guide,
      -47 - 56 * u - arc * 4 * u * (1 - u) + (this.y + 103) * guide,
    );
    this.pants.rotation = Math.PI * (1 - 3 * (1 - u)) + this.tilt * guide;
    this.pants.setSize(86 - 20 * guide, 84 - 20 * guide);
  }

  private snag(t: number) {
    const k = (t - HAT) / (FLICK - HAT);
    const snap = Math.sin(5 * Math.PI * k) * (1 - k);
    const yank = ease.inQuad((k - 0.71) / 0.29);
    this.pants.position.set(this.x, this.y);
    this.pants.rotation = Math.PI + this.tilt + snap * 0.28;
    this.pants.setSize(66 + 20 * snap - 14 * yank, 64 - 33 * snap + 29 * yank);
  }

  /** Aim at his snout, or follow him offstage if nobody gave him a second wind. @hot */
  returnTo(
    t: number,
    body: Container,
    head: Sprite,
    caught: boolean,
    layout: Layout,
  ) {
    if (!this.thrown) return;
    const k = ease.linear((t - FLICK) / (CATCH - FLICK));
    const a = body.rotation;
    const drop = ease.inQuad((t - CATCH) / (END - CATCH));
    const x = caught
      ? body.x + head.x * Math.cos(a) - head.y * Math.sin(a)
      : reach(layout) + (layout.span + 58 - reach(layout)) * drop;
    const y = caught
      ? body.y + head.x * Math.sin(a) + head.y * Math.cos(a)
      : -120 + 63 * drop;
    const arc = 4 * k * (1 - k);
    const reachX = this.x + (x - this.x) * k;
    const reachY =
      this.y + (y - this.y) * k - (layout.board.split ? 88 : 67) * arc;
    this.pants.position.set(
      reachX - drift(layout, reachX, reachY) * (1 - k),
      reachY,
    );
    this.pants.rotation =
      (Math.PI + this.tilt) * (1 - k) +
      (caught ? a + head.rotation : -Math.PI * (1.4 + drop)) * k;
    this.pants.setSize(52 + 28 * k + 14 * arc, 93 - 9 * k - 43 * arc);
  }
}

/** Extra kicks send the survivor up alone. His pants follow a separate arc. */
export class LastLamb {
  private readonly body = new Container({
    label: 'medium rare',
    visible: false,
  });
  private readonly head: Sprite;
  private readonly arm: Sprite;
  private readonly wool: Sprite;
  private readonly jet: Sprite;
  private readonly pants: LongJohns;
  private kicked = -1;
  private side: Side = 1;
  private lift = 0;
  private speed = 0;

  constructor(layer: Container, actors: Container, art: FuryArt) {
    layer.addChild(this.body);
    this.jet = stuntProp(art, 'bunker', this.body, 5, 40, 'hot seat');
    this.jet.anchor.set(0.95, 0.5);
    this.arm = stuntProp(art, 'bunker', this.body, 8, 53, 'thumb up');
    this.arm.anchor.set(0.84, 0.86);
    this.wool = stuntProp(art, 'bunker', this.body, 6, 85, 'soot');
    this.head = stuntProp(art, 'bunker', this.body, 7, 84, 'dazed');
    this.head.anchor.set(0.5, 0.76);
    this.pants = new LongJohns(actors, art);
  }

  /** Restore the same starting arc on a fresh takeoff. */
  reset() {
    this.kicked = -1;
    this.lift = this.speed = 0;
    this.body.visible = false;
    this.pants.reset();
  }

  /** Height in fractions of the available air above the unassisted arc. @hot */
  private height(t: number) {
    const age = t - this.kicked;
    return Math.max(0, this.lift + age * (this.speed - 0.5 * GRAVITY * age));
  }

  /** Integrate at each actual kick timestamp, even when both kicks precede the next draw. */
  punt(t: number, side: Side) {
    if (t < LAUNCH || t >= FLICK) return;
    this.lift = this.height(t);
    const rising = Math.max(0, this.speed - GRAVITY * (t - this.kicked));
    const limit = Math.sqrt(2 * GRAVITY * Math.max(0, 1 - this.lift));
    this.speed = Math.min(limit, rising + 4.7);
    this.kicked = t;
    this.side = side;
  }

  /** A second trip to the top keeps him aloft long enough to catch his trousers. */
  pose(t: number, layout: Layout, pony: PonyView) {
    this.pants.pose(t, layout, pony);
    const caught = this.kicked >= 0;
    this.body.visible = t > LAUNCH && t < (caught ? END : EXIT);
    if (t <= LAUNCH || t >= END) return;
    if (this.body.visible) this.tumble(t, layout, caught);
    this.pants.returnTo(t, this.body, this.head, caught, layout);
  }

  private tumble(t: number, layout: Layout, caught: boolean) {
    const { body, side } = this;
    const rise = ease.outCubic((t - LAUNCH) / 0.68);
    const spin = ease.outCubic((t - LAUNCH) / 0.56);
    const fall = caught
      ? ease.inQuad((t - CATCH) / (END - CATCH))
      : ease.inQuad((t - FLICK) / (EXIT - FLICK));
    const hold = rise * (1 - fall);
    const age = t - this.kicked;
    const kick =
      ease.outQuad(age / 0.04) *
      (1 - ease.outQuad((age - 0.04) / 0.2)) *
      (1 - fall);
    const lift = this.height(t) * (1 - fall);
    const x = reach(layout);
    const air = (layout.ground - layout.board.bottom) / layout.zoom;
    const height = Math.min(144, Math.max(64, air - 264));
    const hover = layout.board.split ? 176 : Math.min(176, air - height - 76);
    const gap = layout.board.split
      ? Math.max(
          0,
          x + 22 - (layout.board.weaponStart - layout.cx) / layout.zoom,
        )
      : 0;
    const lean = ease.smoothstep(lift / 0.73);
    body.position.set(
      x * (0.56 + spin * 0.44) -
        gap * lean +
        side * 14 * kick +
        (layout.span + 112 - x) * fall,
      -44 - (hover - 44) * hold - height * lift,
    );
    body.scale.set(ease.outCubic((t - LAUNCH) / 0.1));
    body.rotation =
      -2 * Math.PI * (1 - spin) +
      0.15 * (1 - hold) +
      0.22 * Math.sin(t * 5.6) -
      0.59 * lean +
      0.6 * kick * side +
      fall * 3.5;
    this.react(t, spin, hold, kick, fall);
    if (layout.board.split) this.duck(layout);
  }

  /** Slip under the AUTO board on the way up, leaving the centre of the cloud clear. @hot */
  private duck(layout: Layout) {
    const { body, head } = this;
    const a = body.rotation;
    const eyes = 0.25 * head.height;
    const x =
      body.x +
      head.x * Math.cos(a) -
      head.y * Math.sin(a) +
      eyes * Math.sin(a + head.rotation);
    const y =
      body.y +
      head.x * Math.sin(a) +
      head.y * Math.cos(a) -
      eyes * Math.cos(a + head.rotation);
    body.x -= drift(layout, x, y);
  }

  private react(
    t: number,
    spin: number,
    hold: number,
    kick: number,
    fall: number,
  ) {
    const { head, arm, wool, jet } = this;
    const k = (t - 0.23) / 1.43;
    head.position.set(-12 + 24 * spin, -9 - 24 * hold + 11 * kick);
    head.rotation =
      0.32 * Math.cos(k * 13) +
      0.15 * Math.sin(28 * t) -
      0.55 * kick * this.side;
    const shock = ease.linear((t - CATCH) / 0.044) * (1 - fall);
    head.setSize(84 + 12 * kick + 14 * shock, 84 - 18 * kick + 18 * shock);
    const offer = ease.outBack((k - 0.33) / 0.23);
    arm.position.set(-12 - 15 * offer, 13);
    arm.rotation = -1.8 + 1.91 * offer + kick * 1.48 - fall * 1.3 + shock * 1.2;
    wool.rotation = 0.26 * Math.sin(k * 9);
    wool.setSize(85 + 18 * kick, 85 - 6 * Math.cos(25 * k) - 19 * kick);
    jet.visible = kick > 0;
    if (!jet.visible) return;
    jet.position.set(0, 20);
    jet.rotation = -Math.PI / 2 + this.side * 0.2;
    jet.setSize(117 * kick, 58 * kick);
  }
}
