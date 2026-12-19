import { Container, Graphics, type PointData, type Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import type { PonyView } from '../pony-view';
import type { FuryStage } from '../stage';

const BLADE_COUNT = 4;
const PITCH = 0.215;
const HOOK = 0.57;
const TURN = Math.PI * 2;

function spin(t: number) {
  return TURN * (2.5 * t - Math.sin(TURN * t) * 0.15);
}

/** Hook on the blade nearest this wing at the tick of interception. */
export function cuttingBlade(t: number, reach: number, side: Side) {
  const angle = spin(t);
  const turn = TURN / BLADE_COUNT;
  const a = angle - Math.round(angle / turn) * turn;
  return {
    x: side * Math.cos(a) * reach * HOOK,
    y: side * Math.sin(a) * reach * HOOK * PITCH,
  };
}

/** A quarter turn of the elliptical path, with a long tapered red afterimage. */
function wake(color: number) {
  const pen = new Graphics();
  const arc = Math.PI * 0.43;
  pen
    .moveTo(1, 0)
    .arc(0, 0, 1, 0, -arc, true)
    .quadraticCurveTo(0.86, -0.45, 0.84, 0)
    .fill({ color, alpha: 0.69 });
  pen
    .moveTo(1.02, 0)
    .arc(0, 0, 1.02, 0, -0.72, true)
    .stroke({ color: 0xfff3b5, width: 0.026, cap: 'round' });
  return pen;
}

/** A jointed arm, projected into the plane of the rotor. The outer wiener gets the face. */
class Blade {
  private readonly front: Container;
  private readonly back: Container;
  private readonly links = new Container();
  private readonly sausage: Sprite;
  private readonly streak: Graphics;
  private readonly handle = new Graphics();
  readonly hook = { x: 0, y: 0 };

  constructor(
    art: FuryArt,
    back: Container,
    front: Container,
    blur: Container,
    i: number,
  ) {
    this.front = front;
    this.back = back;
    this.sausage = pictureOf(art.stunt('link'), 78);
    this.sausage.rotation = Math.PI * 0.25;
    this.streak = wake(i % 2 === 0 ? 0xff303a : 0xff841f);
    blur.addChild(this.streak);
    this.handle
      .roundRect(0, -9, 100, 18, 9)
      .fill(0xe83932)
      .stroke({ color: 0x421125, width: 4 })
      .roundRect(2, -7, 94, 5, 2)
      .fill(0xff976a);
    this.links.addChild(this.handle, this.sausage);
  }

  pose(angle: number, span: number) {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const depth = sin * PITCH;
    this.hook.x = span * cos * HOOK;
    this.hook.y = span * depth * HOOK;
    const scale = Math.sqrt(cos * cos + depth * depth);
    const layer = sin > 0 ? this.front : this.back;
    if (this.links.parent !== layer) layer.addChild(this.links);
    this.links.rotation = Math.atan2(depth, cos);
    const length = span * scale;
    this.handle.scale.x = length / 145;
    this.sausage.x = length * 0.74;
    this.sausage.setSize((0.18 + scale * 0.25) * span);
    this.streak.rotation = angle;
  }
}

/** A waist-mounted propeller. Front and back trade the links as they orbit the body socket. */
export class Rotor {
  private readonly back = new Container({ label: 'meat-copter:far' });
  private readonly front = new Container({ label: 'meat-copter:near' });
  private readonly blur = new Container();
  private readonly blades: Blade[] = [];
  private readonly pin: Sprite;

  constructor(stage: Pick<FuryStage, 'decor' | 'fx'>, art: FuryArt) {
    this.pin = pictureOf(art.stunt('copter'), 65);
    this.back.addChild(this.blur);
    for (let i = 0; i < BLADE_COUNT; i += 1) {
      this.blades.push(new Blade(art, this.back, this.front, this.blur, i));
    }
    this.pin.zIndex = 2;
    this.front.sortableChildren = true;
    this.front.addChild(this.pin);
    this.visible = false;
    stage.decor.addChild(this.back);
    stage.fx.addChild(this.front);
  }

  set visible(shown: boolean) {
    this.front.visible = shown;
    this.back.visible = shown;
  }

  /** Follow a moving blade behind and in front of the pony. The last pair rides at the buckle. */
  hitch(slot: number, out: PointData) {
    const hook = this.blades[slot]?.hook;
    out.x = this.front.x + (hook?.x ?? 0);
    out.y = this.front.y + (hook?.y ?? 0);
    return !hook || hook.y > 0;
  }

  /** The rotor spools up off the belt, decelerating to drop the pony back on the track. */
  pose(pony: Pick<PonyView, 'bodyX' | 'bodyY'>, t: number, reach: number) {
    const angle = spin(t);
    const x = pony.bodyX;
    const y = pony.bodyY + 14;
    this.back.position.set(x, y);
    this.front.position.set(x, y);
    const amount = Math.min(1, 0.35 + t * 8, (1 - t) * 9);
    this.front.alpha = amount;
    this.back.alpha = amount;
    this.blur.scale.set(reach, reach * PITCH);
    this.pin.rotation = angle;
    this.blades.forEach((blade, i) =>
      blade.pose(angle + (TURN * i) / BLADE_COUNT, reach),
    );
    return this.back;
  }
}
