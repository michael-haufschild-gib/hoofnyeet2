import { Container, Graphics, type PointData } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { CastView } from '../cast';
import type { PonyOutfit } from '../outfit/wardrobe';
import type { Theatre } from '../supers/weapon';
import { stuntProp } from './acts';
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
  private readonly tip;
  private age = -1;
  private readonly span: number;
  private readonly length: number;

  constructor(on: Theatre, id: GloveOrGoose) {
    const goose = id === 'honk';
    this.id = id;
    this.span = goose ? 0.39 : 0.29;
    this.length = goose ? 42 : 49;
    this.view.visible = false;
    this.elbow = joint(this.view, goose);
    this.forearm = joint(this.view, goose);
    this.tip = stuntProp(
      on.art,
      'sidecar',
      this.view,
      goose ? 10 : 9,
      goose ? 70 : 79,
      id + ' striker',
    );
    this.tip.anchor.set(
      goose ? 121 / 144 : 132 / 144,
      goose ? 36 / 144 : 58 / 144,
    );
  }

  fire(ev: Discharge, on: Theatre, cast: CastView) {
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

  private retract(k: number) {
    const { tip, from, hinge: knuckle, target, wrist } = this;
    const stretch = 1 - ease.smoothstep((k - 0.18) / 0.82);
    const dx = (target.x - from.x) * stretch;
    const dy = (target.y - from.y) * stretch;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const fit = ease.smoothstep(distance / 72);
    const amount = fit * (1 + 0.16 * Math.sin(k * 14) * stretch);
    const facing = dx < 0 ? -1 : 1;
    const size = this.id === 'honk' ? 70 : 79;
    const scale = (amount * size) / tip.texture.orig.height;
    tip.position.set(from.x + dx, from.y + dy);
    tip.rotation = Math.atan2(facing * dy, Math.max(30, Math.abs(dx))) * 0.68;
    tip.scale.set(facing * scale, scale);
    const grip = facing * this.length * amount;
    wrist.x = tip.x - grip * Math.cos(tip.rotation);
    wrist.y = tip.y - grip * Math.sin(tip.rotation);
    const swing = this.id === 'honk' ? -28 : 15;
    knuckle.x = (wrist.x + from.x) * 0.5;
    knuckle.y = (wrist.y + from.y) * 0.5 + fit * swing * Math.sin(7 * k);
    hinge(this.elbow, from, knuckle);
    hinge(this.forearm, knuckle, wrist);
    this.elbow.scale.y = this.forearm.scale.y = fit;
  }

  update(outfit: PonyOutfit, cast: CastView, dt: number) {
    if (this.age < 0) return;
    if (this.age >= this.span || !outfit.muzzle(this.id, this.view, this.from))
      return this.clear();
    this.view.visible = true;
    this.target.follow(cast, this.view);
    this.retract(this.age / this.span);
    this.age += dt;
  }

  clear() {
    this.age = -1;
    this.view.visible = false;
  }
}
