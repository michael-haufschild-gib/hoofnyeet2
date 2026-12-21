import type { Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, type FinaleFrame, FinaleScatter } from '../end/stage';
import { PorcelainJet } from './jet';
import { pipeBurst, pipeCel, plumbingBeat } from './plumbing';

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
    const side = 1 - 2 * swing;
    const angle = side * (-0.196 + 0.27 * thump) - 5.84 * lift;
    const sy = 0.741 - 0.119 * thump;
    const sx = 0.741 + 0.069 * thump;
    const base = 202 * sy * Math.cos(angle) + 17 * sx * Math.sin(angle);
    const lane = Math.min(0.329 * f.w, 218);
    this.bowl.position.set(
      side * (lane + 19 * thump) + 217 * (1 - enter) - lift * 263,
      f.floor -
        base -
        Math.min(f.floor - 275, 197) * jump -
        223 * Math.sin(Math.PI * lift),
    );
    this.bowl.scale.set(sx, sy);
    this.bowl.rotation = angle;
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
    const strike = beat === f.first ? 0 : beat === f.second ? 1 : 2;
    const target = f.aim(strike);
    const x = target?.x ?? (strike === 0 ? -163 : 178);
    const y = target?.y ?? f.floor - 27;
    const arch = Math.min(f.floor * 0.49, Math.min(y, this.bowl.y) * 0.78);
    this.jet.run(t, this.bowl.x, this.bowl.y, x, y, arch, !!target);
    pipeBurst(f, this.bits, strike, t, 139);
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
    const spread = side * (at === f.first ? 102 : 43) + 154 * fan;
    const up = Math.min(y * 0.74, f.floor * (0.539 + 0.045 * fan));
    const arc = 4 * u * (1 - u);
    guest.position.set(
      x +
        (spread - x) * ease.smoothstep((u - 0.041) / 0.37) +
        fan * 86 * ease.inQuad((u - 0.46) / 0.54),
      y - up * arc - 124 * u,
    );
    guest.rotation =
      side *
      (0.22 * arc + 0.154 * fan * arc + ease.inCubic((u - 0.34) / 0.66) * 6.17);
    guest.alpha *= 1 - shift;
    if (!skeleton || shift <= 0) return;
    skeleton.visible = true;
    skeleton.position.copyFrom(guest.position);
    skeleton.rotation = guest.rotation;
    const size = ((132 + 9 * fan) * (1 - ease.inCubic(u))) / 288;
    skeleton.scale.set(side * size, size);
    skeleton.alpha = shift * (1 - ease.smoothstep((u - 0.777) / 0.223));
  }
}
