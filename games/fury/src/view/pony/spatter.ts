import { type Container, Graphics, type PointData, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';

function mark(
  art: FuryArt,
  label: string,
  x: number,
  y: number,
  width: number,
  angle: number,
) {
  const stain = new Sprite({ texture: art.common('carnage/splat'), label });
  stain.anchor.set(0.5);
  stain.position.set(x, y);
  stain.setSize(width, width * 0.76);
  stain.rotation = angle;
  return stain;
}

function drop(art: FuryArt, spot: Sprite, label: string) {
  const bead = new Sprite({ texture: art.common('carnage/droplet'), label });
  bead.anchor.set(0.5, 0.07);
  bead.position.copyFrom(spot.position);
  return bead;
}

/** Each bead trails the buck, swings back past vertical and hangs plumb again. */
function hang(bead: Sprite, length: number, pull: number) {
  bead.rotation = pull - (bead.parent?.rotation ?? 0);
  const stretch = 1 + 0.5 * pull * pull;
  bead.setSize((length * 0.45) / stretch, length * stretch);
}

// Leave the centre open so the striking face reads through the short ink strokes.
function welt() {
  const ink = new Graphics({ label: 'rib strike' });
  const rays: [number, number][] = [
    [59, -79],
    [74, -38],
    [92, 4],
    [65, 46],
    [40, 62],
  ];
  for (const [x, y] of rays) {
    const dx = y * 0.115;
    const dy = -x * 0.115;
    ink
      .poly([
        x * 0.15,
        y * 0.15,
        x * 0.54 + dx,
        y * 0.54 + dy,
        x,
        y,
        x * 0.54 - dx,
        y * 0.54 - dy,
      ])
      .fill(0xe53132)
      .stroke({ width: 4, color: 0x51152d, join: 'round' })
      .poly([
        x * 0.24,
        y * 0.24,
        x * 0.51 + dx * 0.55,
        y * 0.51 + dy * 0.55,
        x * 0.75,
        y * 0.75,
        x * 0.51 - dx * 0.55,
        y * 0.51 - dy * 0.55,
      ])
      .fill(0xffbc45);
  }
  return ink;
}

/** Blood lives between the coat and its tack. Slot tint would also paint the eyes, guns and shoes. */
export class PonySpatter {
  private readonly thigh: Sprite;
  private readonly rump: Sprite;
  private readonly belly: Sprite;
  private readonly curl: Sprite;
  private readonly bellyDrop: Sprite;
  private readonly tailDrop: Sprite;
  private ribs?: Graphics;
  private pin?: Readonly<PointData>;

  /** Follow the live tissue point in lane coordinates while the attacker folds. */
  sting(layer: Container, point?: Readonly<PointData>) {
    this.pin = point;
    this.ribs ??= layer.addChildAt(welt(), 0);
  }

  /** Clear the flinch above the crowd. A turn changes local handedness, never the wounded side. @hot */
  reel(time: number, at: number | null, side: Side) {
    const ink = this.ribs;
    if (!ink || at === null) return false;
    const age = time - at;
    ink.visible = age >= 0 && age < 0.21;
    if (!ink.visible) return false;
    const punch = ease.outCubic(age / 0.085);
    const lift = ease.smoothstep((age - 0.085) / 0.125);
    ink.position.set(side * Math.abs(this.pin?.x ?? 40), this.pin?.y ?? -57);
    ink.scale.set(side * (0.76 + 0.31 * punch), 0.66 + 0.45 * punch);
    ink.alpha = 1 - lift;
    return true;
  }

  constructor(art: FuryArt) {
    this.thigh = mark(art, 'heel spatter', 5, 0, 15, -0.93);
    this.rump = mark(art, 'rump spatter', -24, -11, 25, 2.75);
    this.belly = mark(art, 'belly spatter', 15, 14, 20, 0.24);
    this.curl = mark(art, 'tail spatter', -4, 18, 16, -0.65);
    this.bellyDrop = drop(art, this.belly, 'belly drip');
    this.tailDrop = drop(art, this.curl, 'tail drip');
  }

  /** Pull the same six pieces above the fresh skin before the wardrobe buttons up. */
  dress(drawn: Container) {
    const hip = drawn.getChildByLabel('backLeg2');
    const torso = drawn.getChildByLabel('torso');
    const tail = drawn.getChildByLabel('tail');
    if (!hip || !torso || !tail) throw new RangeError('Missing pony coat');
    hip.addChild(this.thigh);
    torso.addChild(this.rump, this.belly, this.bellyDrop);
    tail.addChild(this.curl, this.tailDrop);
  }

  /** The first victim marks the kicking thigh. Only a sustained spree reaches the tail. @hot */
  pose(wet: number, age: number) {
    this.thigh.visible = wet > 0;
    this.rump.visible = wet > 0.08;
    this.belly.visible = wet > 0.17;
    this.bellyDrop.visible = wet > 0.22;
    this.curl.visible = wet > 0.35;
    this.tailDrop.visible = wet > 0.43;
    if (!this.bellyDrop.visible) return;
    const decay = age < 0 ? 0 : Math.max(0, 1 - age / 0.42);
    const lag = decay * decay;
    hang(this.bellyDrop, Math.min(19, 6 + wet * 18), -lag * Math.sin(age * 31));
    if (this.tailDrop.visible)
      hang(this.tailDrop, 6 + wet * 11, 1.4 * lag * Math.sin(age * 24));
  }
}
