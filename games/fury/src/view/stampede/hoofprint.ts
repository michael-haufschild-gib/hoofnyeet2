import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { laneDepth, laneRise } from '../players/runway';
import type { PonyView } from '../pony-view';

const SEP = 0.34;
const HOLD = 0.064;

/** On the way up they peel away from Buttercup's shadow. On landing they cross over and stick. */
export class MismatchedShoes {
  readonly view = new Container({ label: 'backwards shoes' });
  private readonly starboard: Sprite;
  private readonly port: Sprite;

  constructor(art: FuryArt) {
    this.starboard = stuntProp(
      art,
      'bonebroth',
      this.view,
      5,
      120,
      'starboard toe',
    );
    this.port = stuntProp(art, 'bonebroth', this.view, 5, 120, 'port toe');
    for (const shoe of [this.port, this.starboard]) {
      shoe.anchor.set(0.625, 0.097);
      shoe.tint = 0x38142f;
    }
  }

  private planted(
    shoe: Sprite,
    sign: Side,
    age: number,
    back: number,
    returning: boolean,
  ) {
    const t = age * 33 + (sign * Math.PI) / 2;
    const lift = (1 - back) * Math.sin(t);
    const tilt = 1.41 + 0.31 * lift;
    const spread = (returning ? 1 - 2 * back : 1) * sign;
    shoe.position.set(38 * spread, sign * 12 - 7 * lift);
    shoe.rotation = returning
      ? -tilt * sign - Math.PI * sign * back
      : -tilt * sign;
    shoe.scale.x = Math.abs(shoe.scale.y) * spread;
  }

  /** The brief limping silhouette stays on the track, even during a flip. @hot */
  pose(pony: PonyView, age: number, leaving: number) {
    const returning = leaving > 0;
    const here = returning
      ? ease.smoothstep((leaving - 0.14) / 0.17)
      : 1 - ease.smoothstep(age / 0.23);
    const gone = ease.smoothstep((leaving - 0.69) / 0.21);
    const back = ease.smoothstep((leaving - 0.34) / 0.21);
    this.view.visible = here > 0 && gone < 1;
    if (!this.view.visible) return;
    this.view.position.set(pony.bodyX, 6 + 4 * here);
    this.view.scale.set(0.75 + 0.45 * here, 0.24);
    this.view.alpha = 0.64 * here * (1 - gone);
    this.planted(this.starboard, 1, age, back, returning);
    this.planted(this.port, -1, age, back, returning);
  }
}

/** The shoe, not the end of the bone image, is the point that must hit the crowd. */
function bend(
  a: Sprite,
  b: Sprite,
  x: number,
  y: number,
  tx: number,
  ty: number,
  side: Side,
) {
  const dx = tx - x,
    dy = ty - y;
  const arch = 6 + Math.max(0, 143 - Math.abs(dx)) * 0.24;
  const kx = x + dx * 0.47 - side * 3;
  const ky = y + dy * 0.47 - arch;
  a.position.set(x, y);
  a.rotation = Math.atan2(ky - y, kx - x);
  const length = Math.sqrt((kx - x) * (kx - x) + (ky - y) * (ky - y));
  a.scale.set(length / 110, (0.25 + Math.min(0.26, length / 310)) * side);
  b.position.set(kx, ky);
  b.rotation = Math.atan2(ty - ky, tx - kx) - Math.atan2(117, -47 * side);
  const shin =
    Math.sqrt((tx - kx) * (tx - kx) + (ty - ky) * (ty - ky)) /
    Math.sqrt(117 * 117 + 47 * 47);
  b.scale.set(shin * side, shin);
}

/** A working second hoof remains on each wing when two pressed keys change the lead. */
export class Hoofprint {
  readonly view = new Container({
    label: 'unhitched hind leg',
    visible: false,
  });
  private readonly side: Side;
  private readonly thigh: Sprite;
  private readonly shin: Sprite;
  private struck = -5;
  private fired = -5;
  private order = 0;
  private x = 0;
  private y = 0;
  private rolling = false;
  constructor(art: FuryArt, side: Side) {
    this.side = side;
    this.thigh = stuntProp(art, 'bonebroth', this.view, 3, 61, 'femur');
    this.thigh.anchor.set(0.115, 0.505);
    this.shin = stuntProp(art, 'bonebroth', this.view, 5, 79, 'iron heel');
    this.shin.anchor.set(0.625, 0.097);
    this.view.tint = 0xffb589;
  }

  /** Keep the matching kick strong even when there is nothing to bowl in its wake. */
  kick(time: number, d: number, y: number) {
    this.order = 0;
    this.fired = time;
    this.struck = time;
    this.x = this.side * Math.max(149, Math.min(210, d + 32));
    this.y = -65 - y * 0.63;
    this.rolling = false;
  }

  /** Each new drive takes the shin along until its last point of contact. */
  follow(time: number, uid: number, rolling: boolean) {
    this.kick(time, 0, 0);
    this.order = uid;
    this.rolling = rolling;
  }

  /** The missile may no longer exist by the time a short drive is painted. */
  hit(time: number, source: number, x: number, y: number, span: number) {
    if (this.order !== source) return;
    this.struck = time;
    const depth = laneDepth(span, Math.abs(x));
    this.x = x - this.side * depth;
    this.y = -47 - y - laneRise(depth);
  }

  private trace(s: FuryState, span: number) {
    if (!this.order) return;
    for (const m of s.missiles) {
      if (m.uid === this.order) {
        this.hit(s.time, m.uid, m.side * m.d, 5, span);
        return;
      }
    }
    this.order = 0;
  }

  private fold(pony: PonyView, pull: number, drop: number) {
    const { side } = this;
    const x = pony.bodyX + side * 45;
    const lift = 1 - pull;
    const y = pony.bodyY - 21;
    const step = side * 8 * Math.sin(drop * 31);
    const ground = ease.smoothstep((drop - 0.04) / 0.24);
    const tx =
      x + (this.x - x) * lift - side * 27 * pull + ground * (step + side * 94);
    const ty =
      y +
      (this.y - y) * lift +
      pull * (56 + 4 * Math.sin(31 * drop)) +
      16 * ground;
    bend(this.thigh, this.shin, x, y, tx, ty, side);
  }

  /** A departing half of the ball has one extra stride before it melts into the shadow. */
  pose(
    s: FuryState,
    pony: PonyView,
    time: number,
    span: number,
    leaving: number,
  ) {
    this.trace(s, span);
    const age = time - this.struck;
    const gone = age >= SEP;
    const drop = leaving > 0 && leaving < 0.73;
    this.view.visible = !gone || drop;
    if (!this.view.visible) return;
    const back = ease.smoothstep((age - HOLD) / (SEP - HOLD));
    const ready = this.order
      ? 1
      : ease.outCubic((time - this.fired + 0.008) / 0.059);
    const pull = 1 - ready * (1 - back);
    const melt = drop ? ease.smoothstep((leaving - 0.26) / 0.34) : 0;
    this.fold(pony, pull, leaving);
    this.view.scale.set(1, 1 - 0.9 * melt);
    this.view.y = melt * 8;
    this.view.tint = drop && this.rolling ? 0xf29686 : 0xffcfa0;
    this.view.alpha = drop
      ? (1 - ease.linear((leaving - 0.57) / 0.16)) * (1 - melt * 0.65)
      : 1 - back;
  }

  /** Clear a skipped release before a check-point change. */
  clear() {
    this.fired = -5;
    this.struck = -5;
    this.order = 0;
    this.view.visible = false;
  }
}
