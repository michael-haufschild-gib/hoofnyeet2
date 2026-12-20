import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { afterglowTicks, GUARD_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { CONTACT_LANE, CONTACT_TIME } from '../pony/strike';

class Pauldron {
  private readonly side: Side;
  private readonly plate: Sprite;
  private readonly wing: Sprite;
  private readonly spark: Sprite;
  at = -100;

  constructor(plates: Container, layer: Container, art: FuryArt, side: Side) {
    this.side = side;
    this.plate = stuntProp(
      art,
      'bunker',
      plates,
      2,
      81,
      side === 1 ? 'right guard' : 'left guard',
    );
    this.plate.scale.x *= side;
    this.wing = stuntProp(art, 'bunker', layer, 1, 25, 'wingtip');
    this.wing.anchor.set(0.14, 0.88);
    this.wing.scale.x *= side;
    this.spark = stuntProp(art, 'bunker', layer, 3, 25, 'ricochet');
  }

  /** The plates bow inward on the same tick as the rebound. @hot */
  pose(tick: number, altitude: number, close: number, kick: number) {
    const { side, wing, plate, spark } = this;
    const t = Math.max(0, tick - this.at) * STEP;
    const jolt = 1 - ease.outQuad(t / 0.185);
    const deflect = jolt * Math.cos(37 * t);
    const wave = Math.sin(tick * STEP * 13);
    const tilt = 0.135 + 0.1 * wave + 0.5 * close;
    // Tuck against the hip until the striking hoof clears the rim.
    const tuck = 1 - ease.smoothstep((tick - kick - CONTACT_TIME / STEP) / 10);
    plate.position.set(side * (80 - 14 * deflect - 20 * tuck), -6 - 7 * wave);
    plate.rotation = -side * (tilt - 0.23 * deflect);
    plate.scale.y =
      (81 / plate.texture.height) * (1 - 0.39 * close - 0.2 * deflect);
    wing.position.set(side * 9, altitude - 2);
    wing.rotation = side * (0.22 + 0.53 * wave + 0.5 * close);
    spark.visible = jolt > 0;
    if (!spark.visible) return;
    spark.position.set(plate.x + side * (19 + 121 * t), plate.y - 142 * t);
    spark.rotation = side * t * 15;
    spark.scale.set((41 * Math.sqrt(jolt)) / spark.texture.height);
  }
}

/** Buttercup's insurance. Two moving plates surround her until the real cover runs out. */
export class SpecialGuard {
  private readonly shell = new Container({
    label: 'arse guard',
    visible: false,
  });
  private readonly plates = new Container({
    label: 'guard plates',
    visible: false,
  });
  private readonly badge: Sprite;
  private readonly left: Pauldron;
  private readonly right: Pauldron;

  constructor(actors: Container, art: FuryArt) {
    // A rebound draws at 6, a resting hoof at 7. Keep the folding badge
    // clear of the belly through the last protected tick.
    this.plates.zIndex = 6.5;
    this.shell.zIndex = CONTACT_LANE + 0.5;
    actors.addChild(this.plates, this.shell);
    this.left = new Pauldron(this.plates, this.shell, art, -1);
    this.right = new Pauldron(this.plates, this.shell, art, 1);
    this.badge = stuntProp(art, 'bunker', this.shell, 0, 32, 'buttress');
  }

  /** Simultaneous blows leave a dent in both sides. */
  block(side: Side, tick: number) {
    (side === 1 ? this.right : this.left).at = tick;
  }

  /** The wings fold over the entire earned window, including a late reprieve. @hot */
  pose(
    s: FuryState,
    tick: number,
    x: number,
    y: number,
    taps: Readonly<Record<Side, number>>,
  ) {
    const { special, guard } = s.meter;
    const shell = this.shell;
    shell.visible =
      s.phase !== 'dead' && (special !== undefined || guard !== undefined);
    this.plates.visible = shell.visible;
    if (!shell.visible) return;
    const extra = afterglowTicks(s);
    const close = guard
      ? 1 -
        ease.linear((guard.untilTick + extra - tick) / (GUARD_TICKS + extra))
      : 0;
    const arrive = special ? ease.outBack((tick - special.startTick) / 13) : 1;
    const scale = (0.63 + 0.37 * arrive) * (1 - 0.6 * ease.inQuad(close));
    const altitude = Math.min(64, -y + 9);
    shell.position.set(x, y);
    shell.scale.set(scale);
    this.plates.position.set(x, y);
    this.plates.scale.set(scale);
    this.badge.position.set(0, altitude);
    this.badge.rotation = 0.12 * Math.sin(tick * STEP * 8);
    this.left.pose(tick, altitude, close, taps[-1]);
    this.right.pose(tick, altitude, close, taps[1]);
  }
}
