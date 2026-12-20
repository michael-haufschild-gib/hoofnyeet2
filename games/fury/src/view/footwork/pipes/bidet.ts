import type { Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, type FinaleFrame, FinaleScatter } from '../end/stage';
import { PorcelainJet } from './jet';
import { pipeCel, plumbingBeat } from './plumbing';

// Keep the second and third bursts on distinct seats while their tails overlap.
const FAN = [-1, 1, 0, 1, -1, 0] as const;

/** A recoil-powered pink bidet crosses the stage and scours six different portraits down to bone. */
export class BidetOfReckoning extends EndAct {
  private readonly bowl;
  private readonly jet;
  private readonly clean;
  private readonly bits;
  private readonly gauge;

  constructor(art: FuryArt) {
    super();
    this.bowl = pipeCel(art, this.rear, 4, 216, 'pink bidet');
    this.bowl.anchor.set(136 / 288, 75 / 288);
    this.jet = new PorcelainJet(this.rear, 'water pressure', 'water');
    this.clean = Array.from({ length: 6 }, () =>
      pipeCel(art, this.front, 5, 92, 'rinsed guest'),
    );
    this.bits = new FinaleScatter(art, this.front, [
      'bone',
      'eye',
      'spark',
      'tooth',
      'bone',
      'spark',
    ]);
    this.gauge = pipeCel(art, this.rear, 11, 78, 'pressure cap');
  }

  /** The plumber's last roll spins out of the tap as the fixture bucks from lane to lane. @hot */
  private recoil(f: FinaleFrame, t: number) {
    const enter = ease.outCubic(f.age / 0.196);
    const swing = ease.smoothstep(
      (f.age - f.first - 0.214) / (f.second - f.first - 0.441),
    );
    const thump = ventImpulse(t, -0.233, -0.109, 0.184);
    const jump = 4 * swing * (1 - swing);
    const lift = ease.outQuad((f.age - f.last - 0.13) / 0.517);
    this.bowl.position.set(
      f.w * (0.222 - 0.442 * swing) +
        110 * (1 - enter) +
        23 * (1 - 2 * swing) * thump,
      f.h * (0.448 + 0.048 * thump - 0.092 * jump) -
        22 * Math.sin(Math.PI * lift),
    );
    this.bowl.rotation = -0.414 + 0.438 * swing + 0.156 * thump - 5.84 * lift;
    this.bowl.alpha = enter;
    this.gauge.visible = jump > 0;
    this.gauge.position.set(this.bowl.x + 49 * jump, this.bowl.y - 99 * jump);
    this.gauge.rotation = 9 * swing;
    this.gauge.scale.set(0.328 * jump);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const beat = plumbingBeat(f);
    const t = f.age - beat;
    this.recoil(f, t);
    const x =
      f.w * (beat === f.first ? -0.153 : beat === f.second ? 0.116 : 0.245);
    const y = f.h * (beat === f.last ? 0.758 : 0.723);
    const arch = f.h * (beat === f.last ? 0.413 : 0.346);
    this.jet.run(t, this.bowl.x, this.bowl.y, x, y, arch);
    this.bits.fly(t, x, y, 139);
    for (const bones of this.clean) bones.visible = false;
  }

  /** Expose the skeleton in place before the updraft scatters it. No hit means no skeleton. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const index =
      at === f.first ? place % 2 : at === f.second ? 2 : 3 + (place % 3);
    const skeleton = this.clean[index];
    const shift = ease.smoothstep((u - 0.083) / 0.22);
    const side = at === f.first ? -1 : 1;
    const fan = FAN[index] ?? 0;
    const spread =
      at === f.first
        ? -0.167 + 0.139 * fan
        : at === f.second
          ? 0.035
          : 0.038 + 0.286 * fan;
    const up = Math.min(y * 0.73, f.h * (0.395 + 0.044 * fan));
    const arc = 4 * u * (1 - u);
    guest.position.set(
      x + (spread * f.w - x) * ease.outCubic(u / 0.62),
      y - up * arc - 42 * u,
    );
    guest.rotation =
      side *
      (0.22 * arc + 0.154 * fan * arc + ease.inCubic((u - 0.34) / 0.66) * 6.17);
    guest.alpha *= 1 - shift;
    if (!skeleton || shift <= 0) return;
    skeleton.visible = true;
    skeleton.position.copyFrom(guest.position);
    skeleton.rotation = guest.rotation;
    const size = ((116 + 8 * fan) * (1 - ease.inCubic(u))) / 288;
    skeleton.scale.set(side * size, size);
    skeleton.alpha = shift * (1 - ease.smoothstep((u - 0.777) / 0.223));
  }
}
