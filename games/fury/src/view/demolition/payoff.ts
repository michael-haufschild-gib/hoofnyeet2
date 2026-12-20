import { Container, Graphics, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import { pictureOf } from '../gear/acts';
import type { ShuttleBay } from './cargo';
import { scrapJoint, type ScrapCell } from './panels';

type Star = Exclude<DemolitionTarget, 'orphanage'>;
const FINALE: Record<Star, readonly [name: string, size: number]> = {
  trabant: ['loose engine', 104],
  challenger: ['flight duck', 132],
  box: ['inner safe', 95],
  binder: ['blackout', 113],
  moon: ['lost astronaut', 108],
  planet: ['runaway hamster', 120],
  cabinet: ['arcade jackpot', 102],
};

type Hinge = readonly [
  left: number,
  right: number,
  pivot: number,
  top: number,
  bottom: number,
];
const HINGES: Partial<Record<Star, Hinge>> = {
  challenger: [65, 188, 165, 96, 213],
  moon: [54, 233, 150, 55, 185],
};

function cutArms(figure: Container, image: Texture, cut: Hinge) {
  // The helmet and boots stay on the torso even at full wing extension.
  const [a, b, y, top, bottom] = cut;
  const first = scrapJoint(
    figure,
    image,
    'left arm',
    0,
    top,
    a + 6,
    bottom - top,
  );
  const last = scrapJoint(
    figure,
    image,
    'right arm',
    b - 6,
    top,
    294 - b,
    bottom - top,
  );
  const crown = scrapJoint(figure, image, 'helmet', 0, 0, 288, top + 1);
  const core = scrapJoint(figure, image, 'suit', a, top, b - a, bottom - top);
  const shoes = scrapJoint(
    figure,
    image,
    'boots',
    0,
    bottom - 1,
    288,
    289 - bottom,
  );
  first.anchor.set(1, (y - top) / (bottom - top));
  last.anchor.set(0, (y - top) / (bottom - top));
  first.position.set(a + 6 - 144, y - 144);
  last.position.set(b - 6 - 144, y - 144);
  crown.position.set(-144, -144);
  core.position.set(a - 144, top - 144);
  shoes.position.set(-144, bottom - 145);
  return [first, last] as const;
}

function pistons(figure: Container, image: Texture) {
  const left = scrapJoint(figure, image, 'inlet', 0, 0, 132, 117);
  const right = scrapJoint(figure, image, 'outlet', 132, 0, 156, 117);
  const crank = scrapJoint(figure, image, 'crank', 0, 115, 288, 173);
  left.position.set(-144, -144);
  right.position.set(-12, -144);
  crank.position.set(-144, -29);
  return [left, right] as const;
}

function anger(figure: Container) {
  for (const side of [-1, 1]) {
    const glare = new Graphics()
      .poly([12, -51, 85, -70, 66, -15, 29, -12])
      .fill(0xfff3be)
      .stroke({ width: 8, color: 0x170f22, join: 'round' })
      .circle(41, -35, 11)
      .fill(0xba251b)
      .moveTo(7, -41)
      .lineTo(92, -76)
      .stroke({ width: 14, color: 0x1c0c1b, cap: 'round' });
    glare.scale.x = side;
    figure.addChild(glare);
  }
}

function paws(figure: Container, image: Texture) {
  const back = scrapJoint(figure, image, 'rear paw', 0, 197, 141, 91);
  const front = scrapJoint(figure, image, 'front paw', 141, 197, 147, 91);
  const chest = scrapJoint(figure, image, 'courier', 0, 0, 288, 202);
  back.anchor.x = front.anchor.x = 0.5;
  back.position.set(-73.5, 53);
  front.position.set(70.5, 53);
  chest.position.set(-144, -144);
  return [back, front] as const;
}

function jointFigure(root: Container, id: Star, cell: ScrapCell) {
  const size = FINALE[id][1];
  root.scale.set(size / 288);
  const image = cell(id === 'box' ? 3 : 5);
  const arms = HINGES[id];
  if (arms) return cutArms(root, image, arms);
  if (id === 'trabant') return pistons(root, image);
  if (id === 'planet') return paws(root, image);
  root.addChild(pictureOf(image, 288));
  if (id === 'box') anger(root);
  return null;
}

function hop(t: number, span: number) {
  const u = ease.linear(t / span);
  return 4 * u * (1 - u);
}

/** The last release comes to rest on the wreck or escapes under its own steam. */
export class LastLaugh {
  readonly view = new Container({ label: 'last laugh' });
  private readonly actor = new Container();
  private readonly id;
  private readonly joints;
  private readonly rainbow;
  private at = -1;
  private side: Side = 1;
  private readonly lap;
  private readonly bay;

  constructor(id: Star, cell: ScrapCell, lap: number, bay: ShuttleBay | null) {
    this.id = id;
    this.lap = lap;
    this.bay = bay;
    this.actor.label = FINALE[id][0];
    this.joints = jointFigure(this.actor, id, cell);
    this.rainbow = id === 'box' ? pictureOf(cell(5), 94) : null;
    if (this.rainbow) {
      this.rainbow.label = 'battered rainbow';
      this.view.addChild(this.rainbow);
    }
    this.actor.visible = bay !== null;
    (bay?.seat ?? this.view).addChild(this.actor);
  }

  release(time: number, side: Side) {
    this.at = time;
    this.side = side;
    if (this.bay) {
      this.bay.view.visible = false;
      this.view.addChild(this.actor);
    }
  }

  pose(time: number) {
    const age = time - this.at;
    this.view.visible = this.at >= 0;
    if (!this.view.visible && this.bay) this.flap(this.bay.pose(time));
    if (!this.view.visible) return;
    const actor = this.actor;
    actor.visible = true;
    const flight = hop(age, 0.65);
    const bump = hop(age - 0.65, 0.27) * 16 + hop(age - 0.92, 0.13) * 5;
    const pan = ease.outQuad(age / 0.65);
    const drift = Math.sin(7 * age + this.lap);
    actor.position.set(-this.side * 20 * pan, -98 - flight * 94 - bump);
    actor.rotation = -this.side * (0.41 * flight + 0.055 * drift);
    if (this.joints) this.animate(age, drift);
    if (this.rainbow) this.nestedBox(age);
    if (this.id === 'binder') {
      actor.position.set(
        12 * drift,
        -116 - 64 * ease.outQuad(age / 0.5) + 9 * drift,
      );
      actor.rotation = 0.22 * Math.cos(6 * age);
    }
    if (this.id === 'cabinet') {
      const yaw = 3 * Math.PI * ease.outQuad(age / 1.1);
      actor.scale.x = actor.scale.y * Math.cos(yaw);
      actor.x -= this.side * 46 * ease.outQuad(age / 1.48);
    }
  }

  private flap(effort: number) {
    if (!this.joints) return;
    this.joints[0].rotation = 0.21 * effort;
    this.joints[1].rotation = -0.25 * effort;
  }

  private animate(t: number, drift: number) {
    if (!this.joints) return;
    const [left, right] = this.joints;
    const actor = this.actor;
    if (this.id === 'trabant') {
      const shaft = Math.sin(62 * t);
      left.y = -137 + 7 * shaft;
      right.y = -137 - 7 * shaft;
      actor.rotation += 0.055 * shaft;
    } else if (this.id === 'planet') {
      const stride = Math.sin(t * 29);
      left.rotation = stride * 0.12;
      right.rotation = -stride * 0.16;
      actor.x =
        143 * ease.outQuad(t / 1.03) - 26 * ease.smoothstep((t - 1.1) / 0.37);
      actor.y += 29 * ease.outQuad(t / 0.6) - Math.abs(stride) * 7;
    } else {
      const space = this.id === 'moon';
      this.flap(Math.sin((space ? 19 : 26) * t));
      actor.y = -121 - 67 * ease.outCubic(t / 0.48) + 11 * drift;
      actor.x = -this.side * 101 * ease.outQuad(t / 1.75);
      actor.rotation = space ? t * 2.48 : 0.14 * drift;
    }
  }

  private nestedBox(t: number) {
    if (!this.rainbow) return;
    this.actor.x = -35 * ease.outQuad(t / 0.6);
    this.actor.y -= hop(t - 1.03, 0.24) * 18;
    const late = t - 0.18;
    this.rainbow.visible = late > 0;
    this.rainbow.x = 59 * ease.outQuad(late / 0.56);
    this.rainbow.y = -86 - 85 * hop(late, 0.56) - 9 * hop(late - 0.56, 0.23);
    this.rainbow.rotation = 0.12 * Math.sin(t * 9);
  }
}
