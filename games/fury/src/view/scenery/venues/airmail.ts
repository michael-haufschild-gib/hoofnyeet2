import type { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from '../vents/marks';
import { DraftBands } from './breeze';
import { passenger, StitchedPanel } from './rigging';
import type { VenueImpact } from './response';

const LAP = 6.46;
const FLAP = [
  [689, 379],
  [745, 403],
  [805, 431],
  [887, 470],
  [913, 463],
  [937, 463],
  [963, 470],
  [1020, 446],
  [1075, 422],
  [1127, 406],
] as const;
const TRAIN = [
  [319, 331, 504],
  [310, 342, 507],
  [307, 350, 517],
  [310, 343, 524],
  [321, 335, 527],
] as const;
const SPINDLE = 2 * (8 * 27 + 21);

function flap(view: Container, art: PaintSource) {
  const cover = view.addChild(
    paintGrid(art.picture, 'mail', FLAP.length - 1, 6, 1, 1),
  );
  const uv = cover.geometry.uvs;
  let i = 0;
  for (let row = 0; row <= 6; row++) {
    for (const [x, y] of FLAP) {
      uv[i++] = x / art.width;
      uv[i++] = (y + ((563 - y) * row) / 6) / art.height;
    }
  }
  return cover;
}

function engine(view: Container, art: PaintSource) {
  const train = view.addChild(
    paintGrid(art.picture, 'mail', 1, TRAIN.length - 1, 2, 1),
  );
  const uv = train.geometry.uvs;
  let i = 0;
  for (let j = 0; j < 2; j++) {
    for (const [lo, hi, y] of TRAIN) {
      uv[i++] = lo / art.width;
      uv[i++] = y / art.height;
      uv[i++] = hi / art.width;
      uv[i++] = y / art.height;
    }
  }
  return train;
}

/** @hot */
function barrels(points: Float32Array, time: number) {
  let i = 0;
  for (let j = 0; j < 2; j++) {
    const u = paintCycle(time / 5.66 - j * 0.131);
    const run = ease.linear(u / 0.91);
    const x = 87 + 180 * run;
    const y = 473 + 41 * run - 19 * run * (1 - run) + 0.72 * Math.sin(run * 53);
    const size = (0.47 + 0.21 * run) * Math.min(1, u * 11, (1 - u) * 12);
    const slope = 0.14 + 0.23 * run;
    for (const [lo, hi, z] of TRAIN) {
      points[i++] = x + size * (lo - 328);
      points[i++] = y + size * (z - 516 + (lo - 328) * slope);
      points[i++] = x + size * (hi - 328);
      points[i++] = y + size * (z - 516 + (hi - 328) * slope);
    }
  }
}

function blades(view: Container, art: PaintSource) {
  const screw = view.addChild(paintGrid(art.picture, 'mail', 1, 2, 2, 1));
  const uv = screw.geometry.uvs;
  for (let i = 0; i < uv.length; i += 4) {
    const y = 329 + ((i / 4) % 3) * 4;
    uv[i] = 1037 / art.width;
    uv[i + 1] = y / art.height;
    uv[i + 2] = 1046 / art.width;
    uv[i + 3] = y / art.height;
  }
  return screw;
}

/** @hot */
function spin(p: Float32Array, position: Float32Array, angle: number) {
  const x = position[SPINDLE] ?? 0;
  const y = position[SPINDLE + 1] ?? 0;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let i = 0;
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j <= 2; j++) {
      const r = (j * 12 + 1) * side;
      const w = (j === 1 ? 4 : 1.3) * side;
      p[i++] = x + 0.38 * (c * r + s * w);
      p[i++] = y + s * r - c * w;
      p[i++] = x + 0.38 * (c * r - s * w);
      p[i++] = y + s * r + c * w;
    }
  }
}

/** A mail zeppelin strains against the mooring and a live parcel nearly escapes. */
export class AirMail {
  private readonly sock;
  private readonly cloud;
  private readonly river;
  private readonly train;
  private readonly ship;
  private readonly prop;
  private readonly parcel;
  private readonly paper;

  constructor(view: Container, art: PaintSource, extra?: Texture) {
    this.sock = new DraftBands(view, art, 'ribbon', [[707, 7, 773, 73]]);
    this.cloud = new DraftBands(view, art, 'breeze', [
      [57, 0, 462, 188],
      [836, 0, 1242, 191],
    ]);
    this.river = new DraftBands(view, art, 'tideline', [[377, 594, 1138, 620]]);
    this.train = engine(view, art);
    this.ship = new StitchedPanel(
      view,
      art,
      'mail',
      [658, 224, 1178, 480],
      26,
      16,
      [
        [905, 359, 231, 111, 0.58, 818, 371],
        [1046, 350, 98, 74, 0.43, 970, 360],
        [938, 433, 78, 45, 0.38, 910, 426],
      ],
    );
    this.prop = blades(view, art);
    if (extra)
      this.parcel = passenger(view, extra, [
        [105, 116, 63, 65, 0.28, 99, 153],
        [117, 84, 42, 36, 0.34],
        [45, 107, 47, 62, 0.32, 39, 126],
      ]);
    this.paper = flap(view, art);
  }

  /** @hot */
  frame(time: number, lane: number, impact: VenueImpact) {
    const t = paintCycle(time / LAP) * LAP;
    const launch = ventImpulse(t, 0.51, 2.19, 2.53);
    const shock = ventImpulse(t, 2.52, 2.69, 3.34);
    const tow = launch - 0.52 * shock + 0.4 * ventImpulse(t, 3.41, 4.29, 4.67);
    const pull = impact.blend(tow, 0.34 + 0.71 * impact.sway);
    const rise = 2.7 * Math.sin(time * 2.6);
    this.sock.frame(time, lane, launch);
    this.cloud.frame(time, lane);
    this.river.frame(time, lane);
    barrels(this.train.geometry.positions, time + 0.27 * impact.steps);
    this.ship.reset();
    this.ship.pose(
      0,
      14 * pull,
      rise,
      0.047 * pull - 0.016 * Math.sin(time * 2.1),
      1 + 0.018 * launch,
    );
    this.ship.pose(
      1,
      4 * launch,
      -4 * pull,
      0,
      1 + 0.012 * launch,
      1 - 0.026 * shock,
    );
    this.ship.pose(
      2,
      -4 * shock,
      rise,
      0.055 * Math.sin(4 * time) + 0.083 * shock,
    );
    spin(
      this.prop.geometry.positions,
      this.ship.mesh.geometry.positions,
      time * 9.7 + 0.94 * pull + 0.72 * impact.steps,
    );
    this.post(t, pull, impact);
    this.seal(t, pull, shock, impact);
  }

  /** @hot */
  private post(t: number, pull: number, impact: VenueImpact) {
    const parcel = this.parcel;
    if (!parcel) return;
    const toss =
      ventImpulse(t, 1.82, 2.58, 3.19) +
      0.78 * ventImpulse(t, 3.58, 4.53, 4.87);
    const up = impact.blend(toss, 0.56 + 0.22 * impact.hit);
    const beat = Math.sin((34 * Math.PI * t) / LAP);
    parcel.mesh.visible = up > 0;
    parcel.reset();
    parcel.pose(0, -3 * beat, -5 * up, 0.19 * beat);
    parcel.pose(1, 4 * beat, 5 * beat);
    parcel.pose(2, 2.5 * beat, 2.4 * up, 0.08 * beat);
    parcel.mesh.position.set(
      899 - 38 * up + 6 * pull + impact.hold * (49 + 28 * impact.sway),
      506 - 103 * up,
    );
    parcel.mesh.rotation = 0.43 * up - 0.23 * pull + 0.61 * impact.sway;
    parcel.mesh.scale.set(0.36 + 0.043 * up, 0.37 - 0.027 * pull);
  }

  /** @hot */
  private seal(t: number, pull: number, shock: number, impact: VenueImpact) {
    const { positions, uvs } = this.paper.geometry;
    const kick =
      ventImpulse(t, 2.4, 2.62, 3.41) + 0.56 * ventImpulse(t, 4.4, 4.67, 5.59);
    const flutter = impact.blend(
      Math.sin(t * 16) * kick,
      impact.sway * (1 + 0.35 * impact.weight),
    );
    for (let j = 0; j < positions.length; j += 2) {
      const x = (uvs[j] ?? 0) * 1368;
      const y = (uvs[j + 1] ?? 0) * 912;
      const strength =
        Math.max(0, 1 - Math.abs(x - 929) / 191) *
        ease.smoothstep((563 - y) / 53) *
        ease.smoothstep((y - 463) / 37);
      positions[j] = x + strength * (11 * pull + 6.3 * flutter);
      positions[j + 1] =
        y + strength * (11 * pull - 6 * shock + 0.11 * (x - 929) * flutter);
    }
  }
}
