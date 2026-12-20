import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { dinnerCel, kitchenBeat } from './service';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  type FinaleFrame,
  FinaleScatter,
  splitPainting,
} from '../end/stage';

const CUSHION = [
  [0, 96],
  [35, 94],
  [49, 117],
  [52, 142],
  [70, 139],
  [164, 151],
  [176, 128],
  [219, 127],
  [233, 119],
  [248, 114],
  [264, 126],
  [288, 139],
] as const;

const COLLAR = [
  [0, 146],
  [33, 145],
  [53, 147],
  [72, 139],
  [96, 121],
  [114, 98],
  [130, 85],
  [143, 30],
  [155, 0],
  [288, 0],
] as const;

function valve(label: string) {
  const tube = new Graphics({ label });
  tube.context.batchMode = 'batch';
  tube
    .moveTo(0, 0)
    .lineTo(96, 0)
    .stroke({ color: 0x431730, width: 17, cap: 'round' });
  tube
    .moveTo(0, 0)
    .lineTo(96, 0)
    .stroke({ color: 0xab5728, width: 12, cap: 'round' });
  tube
    .moveTo(0, -2)
    .lineTo(96, -2)
    .stroke({ color: 0xffd36d, width: 5, cap: 'round' });
  for (let i = 8; i < 96; i += 21) {
    tube.rect(i, -7, 5, 14).fill(0x512039);
    tube.rect(i, -5, 3, 7).fill(0xff9486);
  }
  return tube;
}

/** Two peppers get under the cushion in succession. The passenger goes up through the wrong end. */
export class HotSeat extends EndAct {
  private readonly chair;
  private readonly lip;
  private readonly bird;
  private readonly neck;
  private readonly port;
  private readonly starboard;
  private readonly left;
  private readonly right;
  private readonly cough;
  private readonly blast;
  private readonly flutter;

  constructor(art: FuryArt) {
    super();
    const chair = splitPainting(
      art.stuntProp('LRXLL', 3),
      CUSHION,
      'flying chair',
      'hot cushion',
    );
    this.port = this.rear.addChild(valve('port valve'));
    this.starboard = this.rear.addChild(valve('starboard valve'));
    this.left = dinnerCel(art, this.rear, 5, 109, 'port chilli');
    this.right = dinnerCel(art, this.rear, 5, 146, 'starboard chilli');
    this.left.anchor.set(0.529, 0.243);
    this.right.anchor.set(0.529, 0.243);
    this.chair = this.rear.addChild(chair.top);
    this.bird = this.rear.addChild(new Container({ label: 'ejected turkey' }));
    this.bird.scale.set(164 / 288);
    this.bird.pivot.set(13, 29);
    const turkey = splitPainting(
      art.stuntProp('LRXLL', 4),
      COLLAR,
      'gobbling neck',
      'turkey rump',
    );
    this.neck = this.bird.addChild(turkey.top);
    this.neck.pivot.set(-76, -5);
    this.neck.position.set(-76, -1);
    this.bird.addChild(turkey.base);
    this.lip = this.rear.addChild(chair.base);
    this.chair.scale.set(0.817);
    this.lip.scale.set(0.817);
    this.cough = new FinaleScatter(art, this.rear, [
      'spark',
      'spark',
      'spark',
      'eye',
      'spark',
    ]);
    this.blast = new FinaleScatter(art, this.front, [
      'bone',
      'spark',
      'tooth',
      'spark',
      'eye',
      'bone',
      'spark',
    ]);
    this.flutter = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'spark',
      'spark',
    ]);
  }

  /** The chair bucks across the board. On the third ignition its empty springs kick the other way. @hot */
  private rock(f: FinaleFrame, t: number) {
    const enter = ease.outCubic(f.age / 0.227);
    const slide = ease.inOutCubic(
      (f.age - f.first - 0.022) / (f.second - f.first - 0.046),
    );
    const rev = ventImpulse(f.age, f.second, f.last - 0.23, f.last);
    const lurch = ventImpulse(t, -0.124, 0, 0.191);
    const kick = ease.outQuad((f.age - f.last) / 0.321);
    const jolt = Math.sin((f.age - f.second) * 34) * rev;
    this.chair.position.set(
      f.w * (-0.209 + 0.398 * slide - 0.311 * kick - 0.119 * rev) -
        151 * (1 - enter) +
        4 * jolt,
      f.h *
        (0.458 -
          0.116 * 4 * slide * (1 - slide) +
          0.045 * lurch +
          0.022 * kick -
          0.049 * rev) +
        4 * jolt,
    );
    this.chair.rotation =
      0.147 -
      0.31 * slide -
      0.192 * lurch +
      0.259 * kick +
      0.043 * jolt +
      0.324 * rev;
    this.rear.alpha = enter;
    this.lip.position.copyFrom(this.chair.position);
    this.lip.rotation = this.chair.rotation;
  }

  /** Each booster reaches its own nozzle at contact, then hangs under the seat on the bank. @hot */
  private boost(f: FinaleFrame, pepper: Sprite, at: number, side: number) {
    const u = ease.inQuad((f.age - at + 0.245) / 0.245);
    const t = f.age - f.last;
    const flare = ventImpulse(t, -0.113, 0.049, 0.31);
    const release = ease.outQuad(t / 0.49);
    const c = Math.cos(this.chair.rotation);
    const s = Math.sin(this.chair.rotation);
    const grip =
      side * (76 + 37 * ventImpulse(f.age, f.second, f.last - 0.24, f.last)) -
      6;
    const x = this.chair.x + c * grip - s * 66;
    const y = this.chair.y + s * grip + c * 66;
    pepper.visible = u > 0;
    pepper.position.set(
      x + side * (1 - u) * f.w * 0.312 + side * release * 0.29 * f.w,
      y + (1 - u) * f.h * 0.17 - 0.366 * f.h * release,
    );
    pepper.rotation =
      this.chair.rotation - 0.414 + side * (1.153 * (1 - u) + 1.24 * release);
    pepper.alpha =
      ease.outQuad(u * 5) * (1 - ease.smoothstep((release - 0.7) / 0.3));
    const size = ((side < 0 ? 116 : 133) / 288) * (1 + 0.173 * flare);
    pepper.scale.set(size);
    const extension =
      ease.smoothstep((u - 0.327) / 0.673) *
      (1 - ease.smoothstep(release / 0.527));
    this.pipe(pepper, side, extension);
  }

  /** Each brass feed tracks its chilli stem as it unfolds and retracts into the armrest on release. @hot */
  private pipe(pepper: Sprite, side: number, extension: number) {
    const tube = side < 0 ? this.port : this.starboard;
    tube.visible = extension > 0;
    if (!tube.visible) return;
    const c = Math.cos(this.chair.rotation);
    const s = Math.sin(this.chair.rotation);
    const offset = side * 64 - 9;
    tube.position.set(
      this.chair.x + c * offset - s * 38,
      this.chair.y + s * offset + c * 38,
    );
    const along = Math.cos(pepper.rotation) * pepper.scale.x;
    const across = Math.sin(pepper.rotation) * pepper.scale.x;
    const dx = pepper.x - tube.x + 22 * along + 38 * across;
    const dy = pepper.y - tube.y + 22 * across - 38 * along;
    tube.rotation = Math.atan2(dy, dx);
    tube.scale.x = (Math.hypot(dx, dy) * extension) / 96;
  }

  /** The plucked rump rises first, carrying the eyes and feet around for an upside-down landing. @hot */
  private launch(f: FinaleFrame, t: number) {
    const at = f.age - f.last;
    const hop = ventImpulse(t, 0, 0.113, 0.208);
    const turn = ease.outQuad((at - 0.002) / 0.584);
    const height = 4 * turn * (1 - turn);
    const sit = ventImpulse(at, -0.186, -0.027, 0.031);
    const angle = this.chair.rotation;
    const seatY = this.chair.y - 19 + 17 * sit;
    this.bird.position.set(
      this.chair.x - 19 + (0.177 * f.w + 18) * height + 22 * turn,
      seatY -
        17 * hop * (1 - turn) -
        Math.min(0.208 * f.h, seatY - 132) * height -
        22 * turn,
    );
    const cough = ventImpulse(
      f.age,
      f.second + 0.09,
      f.second + 0.398,
      f.last - 0.16,
    );
    this.bird.rotation =
      angle + 0.22 * hop + 0.51 * sit - 3.32 * turn - 0.289 * cough;
    this.bird.y -= 28 * cough;
    this.neck.rotation =
      0.281 * hop -
      0.17 * sit +
      0.127 * Math.sin(18 * f.age) * cough -
      0.204 * height;
    this.neck.position.y = -1 + 5 * hop - 5 * height;
    this.flutter.fly(at - 0.373, this.chair.x, this.chair.y - 22, 85);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const t = f.age - kitchenBeat(f);
    this.rock(f, t);
    this.boost(f, this.left, f.first, -1);
    this.boost(f, this.right, f.second, 1);
    this.launch(f, t);
    this.cough.fly(t, this.chair.x, 0.579 * f.h, 121);
    this.blast.fly(f.age - f.last, this.chair.x, 0.414 * f.h, 167, 1.16);
  }

  /** Every passenger leaves the seat on a different arc, with the triple launch fanned across the top. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const dir = at === f.first ? -1 : 1;
    const fan = at === f.last ? ((place % 3) - 1) * 0.277 : dir * 0.18;
    const thrust = ease.inQuad(u);
    const span = Math.sin(Math.PI * u);
    guest.position.set(
      x + (fan * f.w - x) * thrust + dir * span * 44,
      y - (y - 0.139 * f.h) * ease.outQuad(u) - 12 * span,
    );
    guest.rotation = dir * (2.4 * span + 6.3 * thrust);
  }
}
