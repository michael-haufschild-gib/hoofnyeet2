import { Container, Graphics, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { endMesh, type FinaleFrame } from './stage';

const COUNT = 18;
const TOP = 0.148;
const TRAVEL = 0.563;

/** A metal slider, its painted slit and the incoming bodies all follow the same opening. @hot */
export function zipTravel(f: FinaleFrame) {
  return (
    ease.smoothstep((f.age - 0.246) / 1.34) *
    (1 - ease.inOutCubic((f.age - f.first - 0.099) / 0.409))
  );
}

/** The inside lining and the curved gut strings both reuse a single strip of triangles. */
export class TheatreStrip {
  private readonly strip;
  constructor(parent: Container, label: string, count: number, tint: number) {
    const indices = new Uint32Array(6 * count);
    for (let i = 0; i < count; i++) {
      const a = i * 2;
      indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
    }
    this.strip = parent.addChild(
      endMesh(Texture.WHITE, label, new Float32Array(4 * (count + 1)), indices),
    );
    this.strip.tint = tint;
  }

  /** @hot */
  edge(i: number, x: number, y: number, far: number, top: number) {
    const p = this.strip.geometry.positions;
    p[4 * i] = x;
    p[4 * i + 1] = y;
    p[4 * i + 2] = far;
    p[4 * i + 3] = top;
  }

  /** @hot */
  finish() {
    this.strip.geometry.getBuffer('aPosition').update();
  }
}

function tongue() {
  const brass = new Graphics();
  brass.label = 'zip tooth';
  brass.context.batchMode = 'batch';
  brass
    .poly([-13, -6, 3, -6, 4, -3, 12, -4, 13, 4, 4, 3, 2, 6, -13, 6])
    .fill(0xe2993f)
    .stroke({ width: 2.4, color: 0x5d281f, join: 'round' });
  brass.poly([-12, -5, 1, -5, 3, -2, 10, -3, 11, 0, -10, 0]).fill(0xffe99d);
  brass.rect(-10, 2, 11, 3).fill(0xa34d28);
  return brass;
}

/** Both hems join at the closed point. Use the return half of the strip for the far edge. @hot */
function hem(
  mesh: TheatreStrip,
  row: number,
  y: number,
  x: number,
  radius: number,
  mid: number,
  inside: number,
) {
  mesh.edge(row, x - radius, y, mid - inside, y);
  mesh.edge(2 * COUNT - row, mid + inside, y, x + radius, y);
}

class Lacing {
  private readonly rail;
  private readonly piping;
  private readonly teeth;
  private readonly side;
  private prevX = 0;
  private prevY = 0;
  constructor(layer: Container, side: number, brass: Graphics) {
    this.side = side;
    this.rail = new TheatreStrip(layer, 'denim facing', COUNT, 0x462244);
    this.piping = new TheatreStrip(layer, 'salmon piping', COUNT, 0xec6174);
    this.teeth = Array.from({ length: COUNT }, (_, i) => {
      const tooth =
        side < 0 && i === 0 ? brass : new Graphics({ context: brass.context });
      tooth.label = brass.label;
      return layer.addChild(tooth);
    });
  }

  /** The outside edges lengthen as the slider bends the rails apart. @hot */
  join(row: number, centre: number, open: number, y: number) {
    const s = this.side;
    const x = centre + s * (open + 7);
    this.rail.edge(row, x - 6 * s, y, x + 15 * s, y);
    this.piping.edge(row, x + 9 * s, y, x + 12 * s, y);
    const tooth = this.teeth[row - 1];
    if (tooth) {
      const dx = x - this.prevX;
      const dy = y - this.prevY;
      const fraction = 0.5 + 0.18 * s;
      tooth.position.set(
        this.prevX + dx * fraction,
        this.prevY + dy * fraction,
      );
      tooth.scale.set(-s, Math.min(1.56, Math.hypot(dx, dy) / 23));
      tooth.rotation = -Math.atan2(dx, dy);
    }
    this.prevX = x;
    this.prevY = y;
  }

  /** @hot */
  finish() {
    this.rail.finish();
    this.piping.finish();
  }
}

/** A split in the set itself, with two continuously interlocking rows of teeth. */
export class RealitySeam {
  readonly view = new Container({ label: 'torn universe' });
  private readonly lining;
  private readonly rim;
  private readonly fold;
  private readonly hollow;
  private readonly left;
  private readonly right;
  x = 0;
  y = 0;

  constructor() {
    this.lining = new TheatreStrip(
      this.view,
      'inside reality',
      2 * COUNT,
      0x772047,
    );
    this.rim = new TheatreStrip(this.view, 'torn welt', 2 * COUNT, 0xda4559);
    this.fold = new TheatreStrip(this.view, 'inner cuffs', 2 * COUNT, 0x931e41);
    this.hollow = new TheatreStrip(
      this.view,
      'beyond the lining',
      COUNT,
      0x3e112d,
    );
    const brass = tongue();
    this.left = new Lacing(this.view, -1, brass);
    this.right = new Lacing(this.view, 1, brass);
  }

  /** The slot is closed both above its start and below the slider. @hot */
  open(f: FinaleFrame, z: number, wobble: number) {
    const reach = Math.min(0.391 * f.w, 0.481 * f.h);
    // On a tall stage the cloth bunches above the tab, keeping the clasp
    // below the scoreboard. The rip still opens to its full size at contact.
    const fold = 106 * ease.smoothstep((f.h - 500) / 70) * (1 - z);
    const top = TOP * f.h + fold;
    const travel = TRAVEL * f.h - fold;
    this.x = wobble * (1 - 0.6 * z);
    this.y = top + travel * z;
    for (let row = 0; row <= COUNT; row++) {
      const u = row / COUNT;
      const y = top + travel * u;
      // The brass holds tension. Soft tissue drags behind, folding toward the slider.
      const spread = Math.max(0, 4 * u * (z - u));
      const gather = Math.sin(23 * u + 7 * f.age);
      const depth = reach * spread;
      const w = depth * (0.852 + 0.043 * gather);
      const x = wobble * (1 - 0.6 * u) + 13 * spread * Math.sin(9 * u + 6 * z);
      const roll = depth * (0.055 * gather + 0.016 * (row % 2));
      const bend = x + roll * 0.63;
      const cut = w * (0.61 + 0.06 * Math.sin(24 * u - 6 * f.age));
      const welt = x + 0.33 * roll;
      hem(this.lining, row, y, x, w, welt, 0.94 * w);
      hem(this.rim, row, y, welt, 0.94 * w, bend, 0.84 * w);
      hem(this.fold, row, y, bend, 0.84 * w, bend, cut);
      this.hollow.edge(row, bend - cut, y, bend + cut, y);
      this.left.join(row, x, w, y);
      this.right.join(row, x, w, y);
    }
    this.lining.finish();
    this.rim.finish();
    this.fold.finish();
    this.hollow.finish();
    this.left.finish();
    this.right.finish();
  }
}
