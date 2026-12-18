import { Container, Graphics, type Sprite } from 'pixi.js';
import { specialReach } from '../../sim/combat/special';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import type { FuryStage } from '../stage';

function height(t: number) {
  const spring = Math.sin(t * Math.PI * 2);
  return -52 - 57 * Math.max(0, spring) + 34 * Math.min(0, spring);
}

/** The trail follows the way out until each bit of corn has taken the turn. */
function kernel(sprite: Sprite, i: number, side: Side, t: number) {
  const lag = 0.12 + i * 0.064;
  const k = t - lag;
  sprite.visible = k > 0;
  if (!sprite.visible) return;
  const spin = i * 3 + side * k * 12;
  sprite.position.set(
    side * specialReach('dung', k),
    height(k) + Math.sin(spin) * 34,
  );
  sprite.rotation = spin;
  sprite.alpha = Math.min(1, k * 15);
}

function scarf() {
  return new Graphics()
    .moveTo(-8, -14)
    .quadraticCurveTo(-43, -30, -96, -2)
    .lineTo(-77, -1)
    .lineTo(-103, 14)
    .quadraticCurveTo(-36, -17, -8, 3)
    .fill(0xec2931)
    .stroke({ color: 0x4c1324, width: 3, join: 'round' })
    .moveTo(-11, -9)
    .quadraticCurveTo(-37, -20, -84, -5)
    .stroke({ color: 0xff9e44, width: 3, cap: 'round' });
}

class Fist {
  private readonly fighter: Sprite;
  private readonly tail = scarf();
  private readonly kernels: Sprite[] = [];
  private readonly dir: Side;
  private readonly pivot = new Graphics();
  private readonly shadow = new Graphics()
    .ellipse(0, 0, 42, 7)
    .fill({ color: 0x31142f, alpha: 0.24 });

  constructor(art: FuryArt, side: Side, back: Container, front: Container) {
    this.dir = side;
    this.fighter = pictureOf(art.stunt('dung'), 128);
    back.addChild(this.shadow, this.tail);
    this.pivot
      .star(0, 0, 10, 72, 46, 0.08)
      .fill(0xff9c12)
      .stroke({ color: 0x6b1f13, width: 4, join: 'round' })
      .star(0, 0, 9, 60, 34)
      .fill(0xfff9c4);
    for (let i = 0; i < 3; i += 1) {
      const bit = pictureOf(art.stunt('corn'), 30 - i * 4);
      this.kernels.push(bit);
      back.addChild(bit);
    }
    front.addChild(this.pivot, this.fighter);
  }

  pose(t: number, reach: number) {
    const x = this.dir * reach;
    const y = height(t);
    const direction = t < 0.5 ? this.dir : -this.dir;
    const recoil = Math.max(0, 1 - Math.abs(t - 0.5) * 11);
    this.shadow.position.set(x, 6);
    this.shadow.scale.x = 1 + y / 280;
    this.tail.position.set(x, y - 7);
    this.tail.rotation = this.dir * Math.cos(t * Math.PI * 2) * -0.47;
    this.tail.scale.x = direction * Math.min(1, t * 11, (1 - t) * 9);
    this.tail.scale.y = 1 + Math.sin(t * 17) * 0.32;
    this.pivot.visible = recoil > 0;
    this.pivot.position.set(x, y);
    this.pivot.scale.set(0.7 + 0.58 * recoil);
    this.pivot.rotation = t * 3;
    this.fighter.position.set(x, y);
    this.fighter.rotation =
      direction * (0.15 + 0.18 * Math.cos(t * Math.PI * 4));
    this.fighter.scale.x = direction * (0.8 - 0.1 * recoil);
    this.fighter.scale.y = 0.8 + 0.08 * recoil;
    this.kernels.forEach((bit, i) => kernel(bit, i, this.dir, t));
  }
}

/** Dung Fu lines both fighters up with the real outbound and returning hits. */
export class BlackBelt {
  private readonly back = new Container({ label: 'dung-fu:scarves' });
  private readonly front = new Container({ label: 'dung-fu:fists' });
  private readonly left: Fist;
  private readonly right: Fist;

  constructor(stage: FuryStage, art: FuryArt) {
    this.left = new Fist(art, -1, this.back, this.front);
    this.right = new Fist(art, 1, this.back, this.front);
    this.visible = false;
    stage.decor.addChild(this.back);
    stage.fx.addChild(this.front);
  }

  set visible(shown: boolean) {
    this.back.visible = shown;
    this.front.visible = shown;
  }

  /** Both ends of a pass tuck in behind the flying hooves. */
  pose(t: number, reach: number) {
    const amount = Math.min(1, t * 15 + 0.4, (1 - t) * 14);
    this.back.alpha = amount;
    this.front.alpha = amount;
    this.left.pose(t, reach);
    this.right.pose(t, reach);
  }
}
