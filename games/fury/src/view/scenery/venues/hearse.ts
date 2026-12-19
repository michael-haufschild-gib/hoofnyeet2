import type { VenueImpact } from './response';
import type { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from '../vents/marks';
import { DraftBands } from './breeze';
import { RidgeMills } from './mills';
import { passenger, revealPassenger, StitchedPanel } from './rigging';

const LAP = 6.72;
const LEAVES = [
  974, 475, 1007, 486, 974, 593, 1007, 593, 1076, 486, 1126, 480, 1076, 593,
  1126, 593, 1007, 535, 1056, 536, 1007, 544, 1056, 546,
];

function hinges(
  view: Container,
  art: PaintSource,
  offset: number,
  cells: number,
) {
  const doors = view.addChild(paintGrid(art.picture, 'coach', 1, 1, cells, 1));
  const uv = doors.geometry.uvs;
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] = (LEAVES[offset + i] ?? 0) / art.width;
    uv[i + 1] = (LEAVES[offset + i + 1] ?? 0) / art.height;
  }
  return doors.geometry.positions;
}

function pullDoor(x: number, left: number, right: number) {
  return x === 1007 ? 38.25 * left : x === 1076 ? -31.1 * right : 0;
}

function closed(t: number) {
  return (
    ease.smoothstep((t - 2.89) / 0.18) -
    ease.smoothstep((t - 3.57) / 0.72) +
    ease.smoothstep((t - 5.31) / 0.16) -
    ease.smoothstep((t - 5.57) / 0.81)
  );
}

function kick(t: number) {
  return (
    ventImpulse(t, -0.32, -0.11, 0) -
    1.34 * ventImpulse(t, 0, 0.07, 0.24) +
    0.41 * ventImpulse(t, 0.24, 0.32, 0.61)
  );
}

/** A premature funeral. The passenger peeks out twice and gets put away twice. */
export class Hearse {
  private readonly wind;
  private readonly mills;
  private readonly coach;
  private readonly lid;
  private readonly ghost;
  private readonly doors;

  constructor(view: Container, art: PaintSource, extra?: Texture) {
    this.wind = new DraftBands(view, art, 'breeze', [
      [0, 16, 505, 404],
      [722, 7, 1367, 349],
    ]);
    this.mills = new RidgeMills(view, art, 'hearse');
    this.coach = new StitchedPanel(
      view,
      art,
      'coach',
      [708, 324, 1208, 609],
      29,
      19,
      [
        [950, 469, 246, 154, 0.53, 890, 546],
        [1036, 431, 63, 86, 0.34, 1035, 397],
        [1019, 548, 72, 55, 0.31],
        [931, 460, 121, 66, 0.28],
      ],
    );
    this.lid = hinges(view, art, 16, 1);
    if (extra)
      this.ghost = passenger(view, extra, [
        [103, 22, 78, 34, 0.34],
        [95, 77, 82, 58, 0.45, 96, 102],
        [99, 139, 91, 57, 0.21],
        [115, 65, 42, 30, 0.38],
      ]);
    this.doors = hinges(view, art, 0, 2);
  }

  /** @hot */
  frame(time: number, lane: number, impact: VenueImpact) {
    const t = paintCycle(time / LAP) * LAP;
    const passengerHeight =
      ease.smoothstep((t - 0.72) / 0.92) -
      ease.smoothstep((t - 2.88) / 0.32) +
      0.52 * ventImpulse(t, 4.61, 5.21, 5.53);
    const peek = impact.blend(
      passengerHeight,
      1.06 + 0.12 * impact.weight + 0.2 * impact.hit,
    );
    const shudder = impact.blend(
      kick(t - 3.07) + 0.82 * kick(t - 5.47),
      0.93 * impact.sway,
    );
    const sway = Math.sin(time * 3) * 1.8 + 3.1 * shudder;
    const rock = 0.013 * Math.sin(time * 4) - 0.049 * shudder - 0.029 * peek;
    const dy = rock * 146;
    this.wind.frame(time, lane);
    this.mills.frame(time + 0.31 * impact.steps);
    this.coach.reset();
    this.coach.pose(0, sway, 0, rock);
    this.coach.pose(
      1,
      3.3 * Math.sin(time * 4.8),
      -4 * peek,
      0.087 * Math.sin(time * 4.51 - 1),
    );
    this.coach.pose(2, 3.8 * peek, -4.2 * shudder);
    this.coach.pose(3, 1.7 * Math.sin(time * 2.7), 2 * Math.sin(time * 4.6));
    this.look(t, peek, sway, dy, shudder, impact);
    this.shut(t, peek, sway, dy, rock, impact);
  }

  /** @hot */
  private look(
    t: number,
    peek: number,
    sway: number,
    dy: number,
    shudder: number,
    impact: VenueImpact,
  ) {
    const ghost = this.ghost;
    if (!ghost) return;
    ghost.mesh.visible = peek > 0;
    if (!ghost.mesh.visible) return;
    const lean =
      ventImpulse(t, 1.35, 1.98, 2.61) - ventImpulse(t, 2.45, 2.78, 3.21);
    const phase = (t / LAP) * (14 * Math.PI);
    const look = Math.sin(phase);
    const x = 1039 + sway + 6 * lean + 5.4 * impact.sway;
    const y = 578 + dy - 83 * peek + peek * look * 4;
    ghost.reset();
    ghost.pose(0, 5 * look, 3 * Math.cos(phase), 0.14 * look);
    ghost.pose(1, 4 * lean, -4 * peek, -0.19 * lean);
    ghost.pose(2, 11 * Math.sin(phase - 1.34), 8 * look);
    const blink =
      ventImpulse(t, 2.86, 2.98, 3.11) + ventImpulse(t, 5.24, 5.35, 5.55);
    ghost.pose(3, 0, 0, 0, 1, 1 - 0.48 * impact.blend(blink, impact.hit));
    const w = 55 - 6 * shudder - 9 * impact.hit;
    const h = 93 + 5 * shudder + 18 * impact.hit;
    revealPassenger(ghost, x, y, w, h, 390, 537 + dy);
  }

  /** Keep the moving door leaves on the original brass hinges. A weaker
   * spring on the left lets the opposite door hit its stop first.
   * @hot
   */
  private shut(
    t: number,
    peek: number,
    sway: number,
    dy: number,
    rock: number,
    impact: VenueImpact,
  ) {
    const stop = 0.57 + 0.064 * impact.weight + 0.244 * impact.hit;
    const left = impact.blend(
      closed(t - 0.052) + 0.43 * ventImpulse(t, 2.08, 2.31, 2.68),
      stop + 0.074 * impact.sway,
    );
    const right = impact.blend(
      closed(t) + 0.17 * ventImpulse(t, 2.12, 2.33, 2.58),
      stop - 0.084 * impact.sway,
    );
    const p = this.doors;
    for (let i = 0; i < 16; i += 2) {
      const x = LEAVES[i] ?? 0;
      const y = LEAVES[i + 1] ?? 0;
      const pull = pullDoor(x, left, right);
      p[i] = x + sway + pull - rock * (y - 546);
      p[i + 1] =
        y + dy + (x - 1036) * rock - (y === 486 ? 0.21 * Math.abs(pull) : 0);
    }
    const angle = -0.82 * peek;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let i = 16; i < 24; i += 2) {
      const dx = (LEAVES[i] ?? 0) - 1007;
      const z = (LEAVES[i + 1] ?? 0) - 536;
      this.lid[i - 16] = 1007 + sway + dx * c - z * s;
      this.lid[i - 15] = 536 + dy + dx * s + z * c;
    }
  }
}
