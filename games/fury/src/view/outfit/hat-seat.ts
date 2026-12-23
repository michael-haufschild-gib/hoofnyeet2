import {
  type Container,
  Graphics,
  MeshSimple,
  Point,
  RenderLayer,
  Sprite,
  Texture,
} from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Rig, SocketTable } from '../../../../../packages/rig/src/index';
import type { RigView } from '../../../../../packages/rig-pixi/src/index';
import type { DoubleTake } from '../pony/takes';

type Face = DoubleTake['face'];
type Bounds = readonly [x: number, y: number, width: number, height: number];

// The two listening poses have an articulated ear. On the other poses
// trace the near ear in its own face cell, including the singed one.
const EARS: Record<Exclude<Face, 'head' | 'smirk'>, Bounds> = {
  'offended-head': [72, 10, 66, 110],
  wail: [59, 13, 34, 60],
  grin: [58, 10, 38, 64],
  shades: [53, 11, 36, 61],
  skull: [54, 11, 34, 60],
  spring: [46, 16, 33, 58],
  singed: [50, 25, 34, 58],
  strain: [41, 11, 35, 63],
  cackle: [40, 12, 36, 61],
  spiral: [43, 8, 37, 63],
  feral: [49, 6, 36, 62],
  bubble: [37, 24, 30, 49],
  wink: [41, 7, 37, 66],
  trumpet: [40, 10, 34, 61],
  smitten: [39, 5, 37, 66],
  aghast: [42, 6, 37, 63],
  roar: [40, 6, 37, 63],
  purse: [38, 6, 37, 63],
};

// Fraction down the ear and the two ends of the ink at that height.
const EDGE = [
  [0, 0.13, 0.46],
  [0.12, 0.08, 0.64],
  [0.25, 0.045, 0.84],
  [0.4, 0.02, 0.98],
  [0.56, 0.02, 0.98],
  [0.73, 0.06, 0.91],
  [0.86, 0.155, 0.767],
  [0.935, 0.265, 0.655],
] as const;
const UPRIGHT = [
  [0, 0.32, 0.64],
  [0.14, 0.19, 0.8],
  [0.28, 0.1, 0.9],
  [0.47, 0.026, 0.99],
  [0.62, 0.01, 0.99],
  [0.8, 0.07, 0.82],
  [0.9, 0.18, 0.68],
  [0.94, 0.27, 0.57],
] as const;

function paintedEar() {
  const ear = new MeshSimple({
    label: 'near ear',
    texture: Texture.EMPTY,
    visible: false,
    vertices: new Float32Array(EDGE.length * 4),
    uvs: new Float32Array(EDGE.length * 4),
    indices: new Uint32Array(
      EDGE.slice(1).flatMap((_, i) => {
        const n = i * 2;
        return [n, n + 1, n + 3, n, n + 3, n + 2];
      }),
    ),
  });
  ear.autoUpdate = false;
  const { geometry } = ear;
  ear.once('destroyed', () => geometry.destroy(true));
  return ear;
}

// Reuse the actual coat texture at exactly the same scale and registration
// as the face. Only the ear crosses in front of the brim.
function trace(
  ear: MeshSimple,
  face: Sprite,
  bounds: Bounds,
  upright: boolean,
) {
  const [x, y, w, h] = bounds;
  const width = upright ? 320 : 192;
  const height = upright ? 296 : 192;
  ear.texture = face.texture;
  ear.scale.set(face.width, face.height);
  ear.pivot.copyFrom(face.anchor);
  ear.position.copyFrom(face.position);
  const { vertices, geometry } = ear;
  const { uvs } = geometry;
  let k = 0;
  for (const [v, left, right] of upright ? UPRIGHT : EDGE) {
    vertices[k] = uvs[k] = (x + w * left) / width;
    vertices[k + 1] = uvs[k + 1] = (y + h * v) / height;
    vertices[k + 2] = uvs[k + 2] = (x + w * right) / width;
    vertices[k + 3] = uvs[k + 3] = (y + h * v) / height;
    k += 4;
  }
  geometry.getBuffer('aPosition').update();
  geometry.getBuffer('aUV').update();
}

/** The head socket in slot coordinates, between the cap and the moving ear, crest and horn. */
export class HatSeat {
  private readonly socket: Container;
  private readonly tower: Container;
  private readonly seat = new Point();
  private readonly layer = new RenderLayer();
  private readonly pin: SocketTable;
  private readonly head: Container;
  private readonly ear = paintedEar();
  private readonly shade = new Graphics({
    label: 'brim shadow',
    rotation: -0.25,
  })
    .ellipse(0, 0, 16, 4)
    .fill({ color: 0x291535, alpha: 0.28 })
    .ellipse(1, -0.5, 15, 3.25)
    .fill({ color: 0x1a0b2c, alpha: 0.38 });
  private last?: Face;
  private dip = 0;

  constructor(rig: Rig, drawn: RigView, tower: Container) {
    const pin = rig.sockets.get('hats');
    const head = drawn.view.getChildByLabel('head');
    if (!pin || !head) throw new RangeError('Missing head or hat socket');
    this.pin = pin;
    this.head = head;
    this.socket = drawn.socket('hats');
    this.tower = this.socket.addChild(tower);
    // Share the depth of the face without making the entire stack part of
    // the head's bounds. The stage keeps room for each independently.
    this.layer.attach(this.socket);
    this.layer.once('destroyed', () => this.layer.detachAll());
    const { context } = this.shade;
    this.shade.once('destroyed', () => {
      if (!context.destroyed) context.destroy();
    });
    this.shade.visible = false;
  }

  /** A new skin replaces the face sprites, even when the expression is unchanged. */
  dress() {
    this.head.addChild(this.shade, this.layer, this.ear);
    this.last = undefined;
    this.ear.visible = false;
    this.ear.texture = Texture.EMPTY;
  }

  private reveal(face: Face) {
    if (this.last === face) return;
    this.last = face;
    this.ear.visible = false;
    if (face === 'head' || face === 'smirk') return;
    const upright = face === 'offended-head';
    const picture = this.head.getChildByLabel(upright ? face : 'face:' + face);
    if (!(picture instanceof Sprite)) return;
    trace(this.ear, picture, EARS[face], upright);
    this.ear.visible = true;
  }

  /** The steel crest moves the seat behind the horn. The shadow arrives with the bottom brim. */
  fit(face: Face, dt: number) {
    const { tower } = this;
    const base = tower.children[0];
    if (!base) {
      this.shade.visible = this.ear.visible = false;
      this.last = undefined;
      this.dip = 0;
      return;
    }
    const steel = ease.smoothstep(-tower.y / 5);
    const x = this.pin.tx + 10.5 - steel * 6;
    // The scowl tips the visor down. Let the weight catch up over a few frames.
    this.dip = ease.linear(
      this.dip + (face === 'offended-head' ? 16 : -16) * dt,
    );
    const y =
      this.pin.ty +
      3 -
      steel * 2.5 +
      2.8 * (1 - steel) * ease.smoothstep(this.dip);
    this.seat.set(x, y);
    this.head.localTransform.apply(this.seat, this.socket.position);
    this.shade.position.set(x, y + tower.y + 0.5);
    this.shade.alpha = ease.smoothstep(1 + base.y / 14);
    this.shade.visible = this.shade.alpha > 0;
    this.reveal(face);
  }
}
