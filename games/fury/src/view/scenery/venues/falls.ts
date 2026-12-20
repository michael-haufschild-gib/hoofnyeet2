import type { VenueImpact } from './response';
import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { fleck, flecks, ventImpulse } from '../vents/marks';
import { VentSteam } from '../vents/steam';
import { WaterChutes } from '../water-chutes';
import { StitchedPanel } from './rigging';

const STEAM = [
  [
    0,
    [171, 129, 17],
    [188, 94, 39],
    [219, 61, 61],
    [249, 31, 84],
    [268, 0, 97],
  ],
  [
    0.11,
    [201, 235, 9],
    [211, 215, 16],
    [227, 190, 31],
    [252, 169, 37],
    [259, 139, 42],
  ],
  [
    0.24,
    [1013, 143, 12],
    [1033, 111, 34],
    [1050, 79, 55],
    [1078, 45, 64],
    [1098, 0, 84],
  ],
  [
    0.41,
    [1145, 229, 12],
    [1148, 201, 22],
    [1169, 173, 38],
    [1184, 144, 42],
    [1189, 113, 45],
  ],
] as const;

const CREAM = {
  light: [673, 408],
  shade: [682, 414],
  chutes: [
    [0.55, 6, [642, 392, 702, 388], [653, 418, 695, 417], [643, 456, 702, 455]],
    [0.51, 5, [640, 459, 704, 459], [626, 484, 708, 485], [625, 510, 710, 510]],
    [0.58, 5, [618, 511, 669, 511], [596, 535, 660, 533], [592, 565, 659, 563]],
    [0.53, 6, [586, 563, 652, 562], [576, 584, 649, 584], [562, 615, 658, 615]],
  ],
} as const;

const SHELLS = [
  [793, 587, 32],
  [870, 589, 40],
  [935, 594, 42],
  [999, 598, 46],
  [1069, 602, 52],
  [1144, 611, 54],
  [1249, 618, 73],
] as const;
const LAP = 6.74;
const POUR = 1.38;
const FALL = 0.83;
const HOP = 0.54;
const LAND = POUR + FALL;
const FOAM = 17;

function sphere(view: Container, art: PaintSource) {
  const mesh = view.addChild(paintGrid(art.picture, 'cream', 6, 6, 1, 1));
  const uv = mesh.geometry.uvs;
  const local = new Float32Array(uv.length);
  let i = 0;
  for (let j = -3; j <= 3; j++) {
    for (let k = -3; k <= 3; k++) {
      const angle = Math.atan2(j, k);
      const radius = Math.max(Math.abs(j), Math.abs(k)) / 3;
      const u = radius * Math.cos(angle);
      const v = radius * Math.sin(angle);
      local[i] = u;
      uv[i++] = (671 + 40 * u * (0.63 + 0.37 * radius)) / art.width;
      local[i] = v;
      uv[i++] = (398 + 17 * v + 3.6 * radius) / art.height;
    }
  }
  return { mesh, local };
}

/** @hot */
function rebound(
  p: Float32Array,
  local: Float32Array,
  t: number,
  mix: number,
  tail: number,
) {
  const hop = Math.max(-1, Math.floor((t - LAND) / HOP));
  const a = SHELLS[hop];
  const b = SHELLS[hop + 1];
  if (!b) return;
  const u = ease.linear(a ? (t - LAND) / HOP - hop : (t - POUR) / FALL);
  const height = a ? 47 + b[2] * 0.38 : 93;
  const fromX = a ? a[0] : 674;
  const fromY = a ? a[1] - 6 : 454;
  const x = fromX + (b[0] - fromX) * u;
  const y = fromY + (b[1] - 6 - fromY) * u - 4 * u * (1 - u) * height;
  const tip = ventImpulse(u, 0, 0.74, 1) * 0.12;
  const squash = 1 - ease.smoothstep(6 * Math.min(u, 1 - u));
  const r = (15.6 + 0.068 * b[2]) * ease.smoothstep(7 * (t - POUR)) * tail;
  for (let j = 0; j < p.length; j += 2) {
    const dx = local[j] ?? 0;
    const dy = local[j + 1] ?? 0;
    const px = x + r * (dx * (1 + 0.59 * squash) + tip * dy);
    const py = y + r * dy * (1.1 - 0.5 * squash);
    p[j] = (1 - mix) * (p[j] ?? 0) + mix * px;
    p[j + 1] = (1 - mix) * (p[j + 1] ?? 0) + mix * py;
  }
}

/** @hot */
function fountain(p: Float32Array, time: number, pour: number, lane: number) {
  for (let i = 0; i < FOAM; i++) {
    const u = paintCycle(time * (1.27 + (i % 5) * 0.14) + i * 0.418);
    const speed = (i % 2 === 0 ? -1 : 1) * (23 + ((11 * i) % 35));
    const height = 18 + ((i * 37) % 31);
    const x = 674 + speed * (0.6 + 0.76 * u);
    const y = 456 + 11 * u - height * (0.53 + pour) * 4 * u * (1 - u);
    const r =
      (1.4 + (i % 4) * 0.35 + 1.3 * pour) * Math.min(1, 7 * u, 4 - 4 * u);
    fleck(p, i, x, y, r * speed * 0.031, r * (7 * u - 3), r, lane);
  }
}

/** Each pressure wave tips the ladle and sends an oversized drop along the half shells. */
export class ShellacFalls {
  private readonly steam;
  private readonly pan;
  private readonly chutes;
  private readonly foam;
  private readonly shells;
  private readonly drop;

  constructor(view: Container, art: PaintSource) {
    this.steam = new VentSteam(art, STEAM);
    view.addChild(this.steam.mesh);
    this.pan = new StitchedPanel(
      view,
      art,
      'cream',
      [539, 118, 997, 481],
      25,
      18,
      [
        [725, 350, 153, 119, 0.51, 814, 286],
        [878, 230, 116, 103, 0.46, 930, 195],
        [714, 350, 88, 61, 0.34, 692, 378],
        [673, 415, 58, 64, 0.25, 667, 398],
      ],
    );
    this.chutes = new WaterChutes(art, CREAM);
    view.addChild(this.chutes.spindrift, this.chutes.mesh);
    this.foam = view.addChild(
      flecks(art, 'spray', FOAM, [
        [662, 394],
        [677, 397],
        [694, 399],
      ]),
    );
    this.shells = new StitchedPanel(
      view,
      art,
      'boats',
      [745, 530, 1343, 657],
      43,
      9,
      SHELLS.map(([x, y, r]) => [x, y, r, Math.min(47, 657 - y), 0.36]),
    );
    this.drop = sphere(view, art);
    this.chutes.mesh.tint = 0xabed54;
    this.chutes.spindrift.tint = 0x479567;
    this.foam.tint = 0xe7ff61;
    this.drop.mesh.tint = 0xa0eb45;
  }

  /** @hot */
  frame(time: number, lane: number, impact: VenueImpact, tier: number) {
    const t = paintCycle(time / LAP) * LAP;
    const wave = impact.blend(
      ventImpulse(t, 0.24, 1.15, 1.97),
      0.41 + 0.53 * impact.hit,
    );
    const tip = wave - 0.36 * ventImpulse(t, 1.94, 2.37, 3.16);
    this.steam.frame(time, t - 0.37);
    this.pan.reset();
    this.pan.pose(
      0,
      -2 * tip,
      2 * tip,
      -0.069 * tip + 0.011 * Math.sin(2.7 * time),
    );
    this.pan.pose(1, -1.8 * wave, 1.6 * wave, -0.031 * tip);
    this.pan.pose(
      2,
      3.1 * Math.sin(time * 4),
      3 * Math.cos(time * 4),
      0.036 * tip,
    );
    this.pan.pose(
      3,
      1.2 * Math.sin(6 * time),
      0.76 * Math.cos(6 * time),
      0,
      1 + 0.28 * wave,
    );
    this.chutes.frame(time + 0.13 * wave + 0.13 * impact.steps, tier, lane);
    fountain(this.foam.geometry.positions, time, wave, lane);
    this.flotilla(time, t, impact);
  }

  /** @hot */
  private flotilla(time: number, t: number, impact: VenueImpact) {
    const position = 6 - Math.abs(6 - (impact.steps % 12));
    this.shells.reset();
    for (let i = 0; i < SHELLS.length; i++) {
      const age = t - LAND - i * HOP;
      const bob =
        ventImpulse(age, -0.08, 0.053, 0.18) -
        0.53 * ventImpulse(age, 0.18, 0.29, 0.53);
      const load = impact.blend(bob, Math.max(0, 1 - Math.abs(position - i)));
      const kick =
        Math.sin((position - i) * 1.4) * (0.56 + 0.42 * impact.weight);
      const rock = impact.blend(
        Math.sin(9.2 * age) * ventImpulse(age, -0.06, 0.17, 0.94),
        kick,
      );
      const tilt = i === 6 ? 0.33 : 0.216;
      this.shells.pose(
        i,
        1.7 * Math.sin(2.4 * time + i),
        5 * load + 1.8 * Math.cos(3.1 * time - i * 1.42),
        tilt * rock + 0.045 * Math.sin(4 * time - i),
      );
    }
    const air = t > POUR && t < LAND + 6 * HOP;
    this.drop.mesh.visible = impact.hold > 0 || air;
    if (!this.drop.mesh.visible) return;
    const { positions } = this.drop.mesh.geometry;
    if (impact.hold < 1)
      rebound(
        positions,
        this.drop.local,
        air ? t : POUR,
        1,
        ease.smoothstep(11 * (LAND + 6 * HOP - t)),
      );
    if (impact.hold > 0)
      rebound(
        positions,
        this.drop.local,
        LAND + HOP * Math.min(5.999, position),
        impact.hold,
        1 + 0.37 * impact.weight,
      );
  }
}
