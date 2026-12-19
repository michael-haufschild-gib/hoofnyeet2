import { Container, Graphics, Matrix, type PointData, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { CastView } from '../cast';
import type { PonyOutfit } from '../outfit/wardrobe';
import type { Theatre } from '../supers/weapon';
import { Sight, type Discharge } from './sight';

type GloveOrGoose = 'cod' | 'honk';

function joint(arm: Container, goose: boolean) {
  const segment = new Graphics();
  segment.roundRect(-5, -8, 110, 16, 8).fill(0x361524);
  segment.roundRect(-3, -6, 106, 12, 6).fill(goose ? 0xe2c9b1 : 0x4488bb);
  if (!goose)
    for (let i = 0; i < 6; i++) {
      const at = 6 + i * 16;
      segment
        .moveTo(at - 5, 6)
        .lineTo(at, -6)
        .stroke({ color: 0x201c3c, width: 4 });
      segment
        .moveTo(at - 2, 5)
        .lineTo(at + 3, -6)
        .stroke({ color: 0x96cff5, width: 3 });
    }
  segment
    .roundRect(0, -5, 100, 4, 2)
    .fill({ color: 0xfff8da, alpha: goose ? 1 : 0.6 });
  arm.addChild(segment);
  return segment;
}

function hinge(segment: Graphics, from: PointData, to: PointData) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  segment.position.copyFrom(from);
  segment.rotation = Math.atan2(dy, dx);
  segment.scale.x = Math.sqrt(dx * dx + dy * dy) / 100;
}

/**
 * The machine resolves the hit on its firing tick. Lead with the punch
 * and spend the animation on the spring returning to the moving saddle.
 */
export class LongArm {
  readonly view = new Container();
  private readonly id: GloveOrGoose;
  private readonly from = { x: 0, y: 0 };
  private readonly hinge = { x: 0, y: 0 };
  private readonly wrist = { x: 0, y: 0 };
  private readonly target = new Sight();
  private readonly elbow: Graphics;
  private readonly forearm: Graphics;
  private readonly tip = new Sprite();
  private dock: Sprite | undefined;
  private age = -1;
  private readonly span: number;
  private side = 1;
  private readonly rest = new Matrix();
  private readonly inverse = new Matrix();
  private readonly pivot = { x: 0, y: 0 };

  constructor(id: GloveOrGoose) {
    const goose = id === 'honk';
    this.id = id;
    this.span = goose ? 0.39 : 0.29;
    this.view.visible = false;
    this.elbow = joint(this.view, goose);
    this.forearm = joint(this.view, goose);
    this.tip.label = id + ' striker';
    this.view.addChild(this.tip);
  }

  fire(ev: Discharge, on: Theatre, cast: CastView) {
    this.side = ev.side;
    this.age = 0;
    this.target.mark(ev, cast, this.view, on.stage.layout.span);
    if (this.id === 'cod') {
      on.gore.spray(this.target.x, this.target.y, 0xffffff, 6, ev.side);
      on.cues.play('glove-boing');
      on.cues.play('glove-punch');
    } else {
      on.cues.play('goose');
      on.cues.play('goose-honk');
    }
  }

  /** Blend from the exact saddle pose, including a mirrored or stretched rider. */
  private open(dock: Sprite, fit: number, k: number) {
    const { from, target, tip, side, rest, wrist, pivot } = this;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const reach = 1 - ease.smoothstep((k - 0.18) / 0.82);
    const pitch = Math.atan2(side * dy, Math.max(30, Math.abs(dx))) * 0.68;
    const size = this.id === 'honk' ? 70 : 79;
    const { width, height } = tip.texture.orig;
    const scale = ((1 + 0.16 * Math.sin(k * 14) * reach) * size) / height;
    const c = Math.cos(pitch) * scale;
    const s = Math.sin(pitch) * scale;
    dock
      .getGlobalTransform(rest)
      .prepend(this.view.getGlobalTransform(this.inverse).invert());
    pivot.x = rest.tx;
    pivot.y = rest.ty;
    rest.a += (side * c - rest.a) * fit;
    rest.b += (side * s - rest.b) * fit;
    rest.c += (-s - rest.c) * fit;
    rest.d += (c - rest.d) * fit;
    rest.tx = from.x + dx * reach;
    rest.ty = from.y + dy * reach;
    tip.setFromMatrix(rest);
    // The white neck joins the bow tie. The fish hooks onto its spring.
    wrist.x = ((this.id === 'honk' ? 0.4 : 0.29) - tip.anchor.x) * width;
    wrist.y = (0.75 - tip.anchor.y) * height;
    rest.apply(wrist, wrist);
  }

  private retract(dock: Sprite, k: number) {
    const { pivot, hinge: knuckle, wrist } = this;
    const fit = 1 - ease.smoothstep((k - 0.45) / 0.55);
    this.open(dock, fit, k);
    const swing = this.id === 'honk' ? -28 : 15;
    knuckle.x = (wrist.x + pivot.x) * 0.5;
    knuckle.y = (wrist.y + pivot.y) * 0.5 + fit * swing * Math.sin(7 * k);
    hinge(this.elbow, pivot, knuckle);
    hinge(this.forearm, knuckle, wrist);
    this.elbow.scale.y = this.forearm.scale.y = fit;
  }

  update(outfit: PonyOutfit, cast: CastView, dt: number) {
    if (this.age < 0) return;
    if (this.age >= this.span || !outfit.muzzle(this.id, this.view, this.from))
      return this.clear();
    if (!this.dock || this.dock.destroyed) {
      this.dock = outfit.extend(this.id, this.tip);
      if (!this.dock) return this.clear();
      this.dock.alpha = 0;
    }
    this.view.visible = true;
    this.target.follow(cast, this.view);
    this.retract(this.dock, this.age / this.span);
    this.age += dt;
  }

  clear() {
    if (this.dock && !this.dock.destroyed) this.dock.alpha = 1;
    this.dock = undefined;
    this.age = -1;
    this.view.visible = false;
  }
}
