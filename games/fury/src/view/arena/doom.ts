import { Container, type Renderer } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { warmMesh } from '../../../../../packages/render/src/index';
import { CIRCUIT } from '../../sim/content/worlds';
import { SunDisc } from '../fx/sun';
import type { Layout } from '../stage';

/** Stops into a lap at which the sun first takes an interest. */
export const SUN_NOTICES = 2;
/** Stops in a lap. The sun that ends one is replaced by a bigger, bluer one. */
export const SUN_LAP = CIRCUIT;

const LARGEST = 64 + (SUN_LAP - SUN_NOTICES) * 30;

/**
 * The opaque disc spans 47% of its quad. Reserve half the scoreboard gap
 * for the live act and preserve every step of the approach on short phones.
 * @hot
 */
function skyZoom({ board, width, zoom, safe }: Layout) {
  const gap = board.weaponStart - board.rageEnd;
  const usable = width - safe.left - safe.right;
  return Math.min(gap / (0.94 * LARGEST), (usable * zoom) / width);
}

/** The galleon's handle and the Dome's telescope sweep far into the right wing. @hot */
function wing(level: number, layout: Layout, size: number) {
  const { width, board, zoom, portrait } = layout;
  // Under the final clock's long title the left corner of the smile
  // can drop below the meter. Keep both eyes over the open strip.
  if (board.split && level === 36)
    return Math.max(
      width * 0.29,
      board.rageEnd + size * 0.1 + 3 * zoom,
      board.left + 179 * layout.sky.signScale + size * 0.18,
    );
  if (board.split)
    return Math.max(width * 0.29, board.rageEnd + size * 0.17 + 3 * zoom);
  if (level === 19 || (level === 32 && !portrait)) {
    if (portrait) return Math.max(width * 0.17, board.left + size * 0.21);
    return board.left + 179 * layout.sky.signScale + size * 0.21;
  }
  return Math.min(width * 0.88, board.right - size * 0.205);
}

/**
 * The sun in the sky. It is nearer at every level, until there is not much
 * sky left that is not sun, and then it comes down to settle this in person.
 */
export class DoomSun {
  readonly view = new Container();
  private readonly disc = new SunDisc();
  /** Route stop being played. */
  stop = 0;
  /** True while the sun is down on the track, fighting. */
  down = false;
  private size = 0;
  private level = 0;
  private arrival = -3;
  private side = 0;

  constructor(renderer: Renderer) {
    warmMesh(renderer, this.disc.view);
    this.view.addChild(this.disc.view);
  }

  /** The painting decides the sightlines even on a shuffled route. */
  set venue(level: number) {
    this.level = level;
    this.arrival = -3;
  }

  /** Follow one flying body all the way into the crowd before picking another. */
  watch(landing: number, side: number) {
    if (!this.view.visible || landing - this.arrival < 2.6) return;
    this.arrival = landing;
    this.side = side;
  }

  /**
   * Lean in during the flight, recoil on contact, then steal a second look.
   * @hot
   */
  private flinch(age: number) {
    if (age >= 1) return 0;
    const track = ease.smoothstep((age + 0.22) / 0.2);
    const recoil = ease.smoothstep(age / 0.15);
    const peek = ease.smoothstep((age - 0.21) / 0.31);
    const rest = ease.smoothstep((age - 0.65) / 0.35);
    return track - 2.38 * recoil + 1.97 * peek - 0.59 * rest;
  }

  /**
   * Let the lifeguard pass overhead. Leave room underneath for the runaway
   * skate and the spit yolk when they cross the left sky.
   * @hot
   */
  private altitude({ board, lane, width }: Layout, size: number, y: number) {
    if (!board.split) return Math.max(y, board.bottom + 0.11 * size + 5);
    if (this.level === 18) return lane - size * 0.19 - 8;
    if (this.level === 20 || this.level === 33)
      return Math.max(lane - 0.25 * width, size * 0.115 + 5);
    return y;
  }

  /** Grows towards this level's size and bobs about, glaring. @hot */
  update(time: number, dt: number, layout: Layout) {
    const near = (this.stop % SUN_LAP) - SUN_NOTICES + 1;
    this.view.visible = near > 0 && !this.down;
    if (!this.view.visible) {
      this.size = 0;
      return;
    }
    // A held rotation must preserve the approach in world units.
    this.size += (64 + near * 30 - this.size) * Math.min(1, dt * 1.2);
    const { zoom, ground, width, board } = layout;
    const returning = this.level > CIRCUIT;
    const unit = board.split && returning ? skyZoom(layout) : zoom;
    const size = Math.min(ground * 1.15, this.size * unit);
    const close = near / SUN_LAP;
    const flinch = this.flinch(time - this.arrival);
    const look = this.side * flinch;
    let x = width * (0.82 - close * 0.3);
    let y = ground * (0.15 + close * 0.16);
    if (returning) {
      x = wing(this.level, layout, size);
      y = this.altitude(layout, size, y);
    }
    const bob = Math.sin(time * 0.7) * 5 - 0.012 * size * flinch;
    y += bob;
    if (this.level === 36 && board.split) {
      // At full tilt the higher pupil is 5.2% above centre. Reserve
      // the teeth below it and borrow only the spare room for bobbing.
      const high = layout.sky.bottom + 0.052 * size;
      const low = layout.lane - 0.161 * size;
      const freedom = Math.max(0, (low - high) / (10 + 0.034 * size));
      y = (high + low) * 0.5 + bob * Math.min(1, freedom);
    }
    const face = this.disc.view;
    face.scale.set(size);
    face.rotation = 0.18 * look;
    face.position.set(x + 0.011 * size * look, y);
    this.disc.update(time, this.stop >= SUN_LAP ? 1 : 0);
  }
}
