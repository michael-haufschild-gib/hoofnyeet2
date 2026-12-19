import { Container, Graphics } from 'pixi.js';

/** What crosses a world's sky: a flock of birds, bats or fish, or a drift of dust, steam or bubbles. */
export type FlockKind = 'bird' | 'bat' | 'fish' | 'dust' | 'steam' | 'bubble';

/** Share of the way down to the track a flock flies at: below the score and the streak, well above the lane. */
const FLOCK_HEIGHT = 0.37;

/** Where each member of a flock flies, in px at zoom 1: the leader, then behind and beside it. */
const FORMATION = [
  [0, 0],
  [-17, 7],
  [-31, -4],
  [-46, 9],
] as const;

/** Heights of a drift's motes about the flock's, in px at zoom 1; each drifts a share of the loop behind the one before. */
const SCATTER = [-16, 24, -4, 38, -12, 12] as const;

/**
 * How each kind crosses, at zoom 1: px a second, seconds it rests out of
 * sight between crossings, radians a second it flaps or rocks, and radians
 * it rocks by (0 flaps its wings). A kind that never rests is a drift: its
 * motes spread over the loop instead of flying in FORMATION.
 */
const CROSSING = {
  bird: [28, 9, 7, 0],
  bat: [28, 9, 11, 0],
  fish: [28, 9, 4, 0.1],
  dust: [11, 0, 0.8, 1.4],
  steam: [8, 0, 0.6, 0.3],
  bubble: [7, 0, 1.3, 0.2],
} as const;

/** Seconds into its first crossing a flock starts. */
const LEAD = 14;

/** One member of a flock or a drift, small, at zoom 1, facing right. */
function member(kind: FlockKind, color: number) {
  if (kind === 'dust')
    return new Graphics()
      .poly([-7, -3, -2, -7, 5, -5, 7, 1, 3, 6, -4, 5])
      .fill(color);
  if (kind === 'steam')
    return new Graphics()
      .moveTo(0, 9)
      .bezierCurveTo(-7, 4, 7, -3, 0, -9)
      .stroke({ width: 4, color, alpha: 0.7, cap: 'round' });
  if (kind === 'bubble')
    return new Graphics().ellipse(0, 0, 7, 6).stroke({ width: 1.6, color });
  if (kind === 'fish')
    return new Graphics()
      .ellipse(0, 0, 6, 2.2)
      .fill(color)
      .poly([-4, 0, -9, -3.4, -9, 3.4])
      .fill(color);
  if (kind === 'bat')
    return new Graphics()
      .poly([
        -9, -4, -5, -1, -2, -2, 0, 1, 2, -2, 5, -1, 9, -4, 6, 1, 3, 0, 0, 3, -3,
        0, -6, 1,
      ])
      .fill(color);
  return new Graphics()
    .moveTo(-7, -3)
    .quadraticCurveTo(-3, -4, 0, 1)
    .quadraticCurveTo(3, -4, 7, -3)
    .stroke({ width: 1.6, color, cap: 'round', join: 'round' });
}

/**
 * A few birds, bats or fish crossing the sky left to right, then resting out
 * of sight before the next crossing, or dust, steam or bubbles drifting
 * across it without rest. Each enters and leaves past the screen's edges,
 * the track's roll included.
 */
export class Flock {
  readonly view = new Container({ label: 'flock' });
  private readonly kind: FlockKind;
  /** Each member's [x, y] from its place in the loop, and the share of the loop it is behind the first. */
  private readonly places: readonly (readonly [number, number, number])[];
  private readonly members: Graphics[];
  private width = 1;
  private height = 0;
  private zoom = 1;

  constructor(kind: FlockKind, color: number) {
    this.kind = kind;
    this.places =
      CROSSING[kind][1] > 0
        ? FORMATION.map(([dx, dy]) => [dx, dy, 0] as const)
        : SCATTER.map((dy, i) => [0, dy, i / SCATTER.length] as const);
    this.members = this.places.map(() =>
      this.view.addChild(member(kind, color)),
    );
  }

  /** Flies across a `width` px screen, high in the sky above the track at `ground`. */
  fit(width: number, ground: number, zoom: number) {
    this.width = width;
    this.height = ground * FLOCK_HEIGHT;
    this.zoom = zoom;
  }

  /**
   * Places the members `time` seconds into their world, the flock layer moved
   * `x` px; past the loop's end each wraps round to its start off screen.
   * @hot
   */
  frame(x: number, time: number) {
    const z = this.zoom;
    const [speed, rest, rate, rock] = CROSSING[this.kind];
    const margin = 70 * z;
    const loop = this.width + margin * 2 + rest * speed * z;
    for (let i = 0; i < this.members.length; i += 1) {
      const one = this.members[i];
      const at = this.places[i];
      if (one === undefined || at === undefined) continue;
      const run = (time + LEAD) * speed * z + at[2] * loop + x;
      const phase = time * rate + i * 1.3;
      one.x = -margin + run - Math.floor(run / loop) * loop + at[0] * z;
      // Room for a wing and the scenery's full sway on both sides.
      one.visible = one.x >= -32 * z && one.x <= this.width + 32 * z;
      one.y = this.height + (at[1] + Math.sin(time * 0.7 + i * 1.9) * 3) * z;
      one.rotation = Math.sin(phase) * rock;
      one.scale.set(z, rock > 0 ? z : z * (0.6 + 0.4 * Math.cos(phase)));
    }
  }
}
