import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossActor } from '../../../sim/content/bosses';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stageHalf } from '../perch';
import { stagePin } from '../first/cameo';

const RADIUS = 53;
const { smoothstep } = ease;

/** On the return bill the clock steals the cart's actual driving wheel. */
export class StolenWheel {
  private readonly rig: Container;
  private readonly wheel: Sprite;
  private readonly axle?: Container;
  private readonly bell?: Container;
  private readonly wing?: Container;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    if (actor === 'organCart') this.axle = stagePin(rig, 'drive');
    else {
      this.bell = stagePin(rig, 'bells');
      this.wing = stagePin(rig, 'wing');
    }
    const tire = art.headliner('organCart')[3];
    if (!tire) throw new Error('Missing organ cart wheel');
    const wheel = new Sprite(tire);
    wheel.label = 'stolen wheel';
    wheel.anchor.set(0.5);
    wheel.scale.set(113 / tire.width);
    this.wheel = root.addChild(wheel);
    this.wheel.visible = false;
  }

  private snatch(s: FuryState, e: Enemy, time: number) {
    if (e.count > 1) return 1;
    return smoothstep((time - e.born - 3 * s.grid.beat) / 0.61);
  }

  private cycle(
    s: FuryState,
    e: Enemy,
    time: number,
    edge: number,
    crash: number,
    span: number,
  ) {
    const t = this.snatch(s, e, time);
    const flight = Math.sin(Math.PI * t);
    const x = (span - 44) * (1 - t) + (edge - RADIUS) * t;
    const wheel = this.wheel;
    wheel.visible = true;
    wheel.position.set(-e.side * x, -RADIUS - 156 * flight);
    wheel.rotation = (-e.side * (x - span)) / RADIUS;
    const drive = smoothstep(edge / 110);
    const kick = smoothstep(crash / 0.49);
    const drop = smoothstep((crash - 0.54) / 0.46);
    const bounce = kick - drop;
    const tumbling = Math.sin(bounce * Math.PI);
    if (this.wing)
      this.wing.rotation += 0.55 * Math.sin(time * 26) * (drive + bounce);
    this.rig.pivot.y = -146;
    this.rig.scale.set(1 - 0.17 * t);
    this.rig.x = -e.side * ((edge - RADIUS) * drive + (span - 132) * bounce);
    this.rig.y = -146 - 48 * t - 66 * tumbling;
    this.rig.rotation = -e.side * (bounce * 3.6 + (0.27 - 0.4 * drive) * t);
  }

  private spill(e: Enemy, time: number) {
    const b = e.bout;
    if (b?.move !== 'spill' || e.count !== 1) return 0;
    return ease.linear((time - b.changed) / 0.82);
  }

  private cart(e: Enemy, edge: number, later: boolean, crash: number) {
    if (!this.axle) return;
    this.axle.renderable = false;
    this.wheel.visible = !later;
    this.wheel.position.set(-e.side * Math.max(44, edge - RADIUS), -RADIUS);
    this.wheel.rotation = (-e.side * Math.max(0, edge - RADIUS - 44)) / RADIUS;
    const hit = 1 - smoothstep(Math.abs(crash - 0.52) / 0.19);
    this.rig.x = -e.side * (Math.max(0, edge - 95) - 22 * hit);
    this.rig.y = 17 * hit;
    // The cart rights itself when the heart flies off its axle.
    const lean = later && !e.bout?.dislodged ? 0.15 : 0;
    this.rig.rotation = -e.side * (lean - 0.34 * hit);
  }

  /** A parked hand and a rolling axle never own the wheel simultaneously. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    time: number,
    d: number,
    pin: { x: number; y: number },
    span: number,
  ) {
    const b = e.bout;
    if (b?.kind !== 'cart' || e.ammo || e.path.type === 'arc') {
      this.finish();
      return;
    }
    const edge = 250 - d;
    const later = s.stop >= 36;
    const crash = later ? this.spill(e, time) : 0;
    if (this.axle) this.cart(e, edge, later, crash);
    else if (later) this.cycle(s, e, time, edge, crash, 2 * stageHalf(span));
    else {
      this.rig.x = -e.side * Math.max(0, edge - Math.abs(pin.x));
      pin.x += this.rig.x;
      if (this.bell) this.bell.rotation += 0.33 * Math.sin(time * 12);
      return;
    }
    if (later && this.axle) {
      pin.x += this.rig.x;
      pin.y += this.rig.y;
      return;
    }
    pin.x = this.wheel.x - e.side * RADIUS;
    pin.y = this.wheel.y;
  }

  /** Hand the complete rig back for the award pose and its breakup. */
  finish() {
    if (this.axle) this.axle.renderable = true;
    this.rig.rotation = 0;
    this.rig.scale.set(1);
    this.rig.pivot.y = 0;
    this.rig.position.set(0, 0);
    this.wheel.visible = false;
  }
}
