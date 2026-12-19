import type { VenueImpact } from './response';
import type { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { fleck, flecks, ventImpulse } from '../vents/marks';
import { DraftBands } from './breeze';
import { RidgeMills } from './mills';
import { passenger, revealPassenger, StitchedPanel } from './rigging';

const LAP = 6.71;
const STRAWS = 12;
const BALL = 2.54;

function bale(view: Container, art: PaintSource) {
  const reel = view.addChild(
    paintGrid(art.picture, 'chicken-house', 6, 6, 1, 1),
  );
  const uv = reel.geometry.uvs;
  for (let i = 0; i < 49; i++) {
    const x = (i % 7) / 3 - 1;
    const y = Math.floor(i / 7) / 3 - 1;
    uv[i * 2] = (717 + 19 * x * Math.sqrt(1 - 0.5 * y * y)) / art.width;
    uv[i * 2 + 1] = (659 + 18 * y * Math.sqrt(1 - 0.5 * x * x)) / art.height;
  }
  return reel;
}

function foot(t: number) {
  return (
    0.41 * ventImpulse(t, 0.21, 0.78, 1.17) -
    0.8 * ventImpulse(t, 1.16, 1.56, 2.13) +
    ventImpulse(t, 2.21, 2.66, 3.46) -
    0.52 * ventImpulse(t, 3.46, 3.84, 4.36) +
    0.68 * ventImpulse(t, 4.36, 4.82, 5.89)
  );
}

/** @hot */
function straw(p: Float32Array, t: number, lane: number, impact: VenueImpact) {
  for (let i = 0; i < STRAWS; i++) {
    const dt = impact.hold > 0 ? impact.burst(i % 3, 3) : t;
    const u = ease.linear((dt - 0.011 * i) / (0.78 + 0.017 * i));
    const dir = i % 2 === 0 ? -1 : 1;
    const size = (1 + (i % 3)) * Math.min(1, 7 * u, 4 - 4 * u);
    const roll = 11 * u + i * 8;
    const x = 718 + dir * u * (47 + ((i * 37) % 68));
    const y = 638 - 4 * u * (1 - u) * (38 + i * 6) + 28 * u * u;
    fleck(
      p,
      i,
      x,
      y,
      size * 5 * Math.cos(roll),
      size * 5 * Math.sin(roll),
      size,
      lane,
    );
  }
}

/** A henhouse overbalances, clings to a rolling hay bale and lays a panicked egg. */
export class Brood {
  private readonly sky;
  private readonly mills;
  private readonly barn;
  private readonly straw;
  private readonly reel;
  private readonly egg;

  constructor(view: Container, art: PaintSource, extra?: Texture) {
    this.sky = new DraftBands(view, art, 'breeze', [
      [0, 18, 463, 439],
      [1045, 0, 1367, 435],
    ]);
    this.mills = new RidgeMills(view, art, 'brood');
    this.barn = new StitchedPanel(
      view,
      art,
      'chicken-house',
      [548, 211, 1109, 685],
      32,
      26,
      [
        [830, 402, 224, 164, 0.6, 861, 510],
        [785, 295, 70, 62, 0.32, 785, 316],
        [983, 441, 97, 121, 0.39, 934, 486],
        [1000, 477, 91, 72, 0.29, 935, 484],
        [768, 541, 80, 78, 0.31, 718, 584],
        [876, 559, 64, 87, 0.35, 856, 638],
        [696, 627, 112, 75, 0.54, 711, 646],
        [724, 582, 76, 58, 0.29, 782, 552],
        [850, 640, 78, 44, 0.36],
        [752, 511, 47, 40, 0.19, 755, 504],
      ],
    );
    this.reel = bale(view, art);
    if (extra)
      this.egg = passenger(view, extra, [
        [100, 57, 62, 54, 0.35, 101, 84],
        [89, 116, 87, 49, 0.36],
        [57, 164, 41, 28, 0.3, 66, 146],
        [124, 162, 45, 29, 0.29, 115, 146],
      ]);
    this.straw = view.addChild(
      flecks(art, 'crumbs', STRAWS, [
        [677, 647],
        [702, 639],
        [667, 649],
      ]),
    );
  }

  /** @hot */
  frame(time: number, lane: number, impact: VenueImpact) {
    const t = paintCycle(time / LAP) * LAP;
    const roll = impact.blend(
      foot(t),
      0.32 * Math.sin(time * 4.3) + 0.61 * impact.sway,
    );
    const press =
      ventImpulse(t, 0.85, 1.68, 1.94) -
      0.86 * ventImpulse(t, 1.94, 2.18, 2.81);
    const squat = impact.blend(press, 0.52 - 1.24 * impact.hit);
    const toss =
      ventImpulse(t, 2.38, 2.82, 3.61) +
      0.52 * ventImpulse(t, 4.38, 4.82, 5.44);
    const lift = 9 * squat + 2 * Math.sin(3 * time);
    this.sky.frame(time, lane);
    this.mills.frame(time + 0.43 * impact.steps);
    this.body(time, t, roll, squat, toss, lift);
    this.roll(roll);
    this.lay(t, lift, impact);
    this.straw.visible = impact.hold > 0 || (t > BALL && t < BALL + 1.16);
    if (this.straw.visible)
      straw(this.straw.geometry.positions, t - BALL, lane, impact);
  }

  /** @hot */
  private body(
    time: number,
    t: number,
    roll: number,
    squat: number,
    toss: number,
    lift: number,
  ) {
    const lean = -0.051 * roll + 0.032 * squat + 0.015 * Math.sin(3 * time);
    const fan = 0.18 * toss - 0.24 * squat + 0.063 * Math.sin(4 * time);
    const clench = ventImpulse(t, 2.43, 2.64, 3.04);
    this.barn.reset();
    this.barn.pose(0, 7 * roll, lift, lean);
    this.barn.pose(
      1,
      4 * Math.sin(6 * time),
      0,
      0.21 * Math.sin(4 * time) + 0.14 * toss,
    );
    this.barn.pose(2, 0, -4 * toss, fan, 1 + 0.034 * toss, 1 + 0.09 * toss);
    this.barn.pose(3, 0, 4 * toss - 0.83 * lift, -0.23 * fan);
    this.barn.pose(4, 12 * roll, 4 * squat, 0.095 * squat);
    this.barn.pose(5, -10 * squat + 5 * roll, 4 * squat, 0.044 * roll);
    this.barn.pose(6, 17 * roll, -2 * clench);
    this.barn.pose(7, 2 * roll, -7 * toss, -0.086 * clench);
    this.barn.pose(
      8,
      -4 * roll,
      1.3 * squat,
      0,
      1 + 0.036 * squat,
      1 - 0.06 * squat,
    );
    this.barn.pose(
      9,
      0,
      1.45 * Math.sin(7 * time),
      -0.17 * roll + 0.07 * Math.sin(time * 8),
    );
  }

  /** @hot */
  private roll(roll: number) {
    const { positions, uvs } = this.reel.geometry;
    const c = Math.cos(0.89 * roll);
    const s = Math.sin(0.89 * roll);
    for (let i = 0; i < positions.length; i += 2) {
      const x = (uvs[i] ?? 0) * 1368 - 717;
      const y = (uvs[i + 1] ?? 0) * 912 - 659;
      positions[i] = 717 + 17 * roll + x * c - y * s;
      positions[i + 1] = 659 + x * s + y * c;
    }
  }

  /** @hot */
  private lay(t: number, lift: number, impact: VenueImpact) {
    const egg = this.egg;
    if (!egg) return;
    egg.mesh.visible = impact.hold > 0 || (t > 1.7 && t < 3.7);
    if (!egg.mesh.visible) return;
    const fall = ease.linear((t - 1.71) / (BALL - 1.71));
    const leap = ease.linear((t - BALL) / 1.14);
    const land = impact.blend(
      ventImpulse(t, BALL - 0.03, BALL + 0.048, BALL + 0.186),
      impact.hit,
    );
    const x = impact.blend(
      815 - 30 * fall - 112 * leap,
      809 + 13 * impact.sway,
    );
    const bounce =
      467 + 149 * fall * fall - 4 * leap * (1 - leap) * 73 + 64 * leap * leap;
    const y = impact.blend(bounce, 543 + lift - 8 * impact.hit);
    const panic = Math.sin((46 * Math.PI * t) / LAP);
    egg.reset();
    egg.pose(0, -8 * land, -8 * leap * (1 - impact.hold), 0.21 * panic);
    egg.pose(1, -4 * panic, 6 * land, 0, 1 + 0.13 * land, 1 - 0.14 * land);
    egg.pose(2, -6 * panic, 5 * panic, 0.4 * panic);
    egg.pose(3, 4 * panic, -6 * panic, -0.4 * panic);
    const width = 60 + 13 * land + impact.hold * (13 + 5 * impact.weight);
    const height = 67 - 18 * land + impact.hold * (16 + 10 * impact.weight);
    revealPassenger(
      egg,
      x,
      y,
      width,
      height,
      508 + lift,
      651 - 18 * leap * (1 - impact.hold),
    );
  }
}
