import { Container, Graphics } from 'pixi.js';
import { chargedDrive } from '../../sim/combat/missiles';
import { DRIVE_SPEED, STEP } from '../../sim/tuning';
import type { FuryState, Missile } from '../../sim/types/types';
import { laneDepth, laneRise } from '../players/runway';

const INK = 0x32102a;
const RIVETS = [-13, 13] as const;

/** The open end trails the heat of the shoe. Six nail holes keep the silhouette legible in flight. */
export function horseshoe() {
  const iron = new Graphics()
    .moveTo(-16, -17)
    .bezierCurveTo(16, -29, 23, -11, 23, 0)
    .bezierCurveTo(23, 11, 16, 29, -16, 17)
    .lineTo(-13, 7)
    .bezierCurveTo(6, 15, 11, 7, 11, 0)
    .bezierCurveTo(11, -7, 6, -15, -13, -7)
    .closePath()
    .fill(0xffdc6b)
    .stroke({ color: INK, width: 3.8, join: 'round' })
    .moveTo(-14, -16)
    .bezierCurveTo(9, -24, 19, -16, 21, 0)
    .stroke({ color: 0xfffbdc, width: 3.5, cap: 'round' });
  for (const y of RIVETS) {
    iron
      .circle(-8, y, 2.2)
      .circle(2, y * 1.12, 2.2)
      .circle(12, y * 0.82, 2.2)
      .fill(INK);
  }
  return iron;
}

class Wake {
  readonly view = new Container();
  private readonly plume = new Graphics()
    .poly([
      -10, -22, -93, -15, -52, -9, -139, -3, -62, 5, -101, 19, -45, 14, -6, 23,
      18, 10, 24, -8,
    ])
    .fill(0xffffff)
    .stroke({ color: INK, width: 2.4, join: 'round' });
  private readonly core = new Graphics()
    .poly([-5, -14, -62, -13, -32, -5, -110, 0, -43, 6, -73, 11, -2, 13, 12, 4])
    .fill(0xffffff)
    .poly([-42, -16, -103, -23, -79, -16])
    .fill(0xffffff)
    .poly([-10, 20, -72, 25, -39, 17])
    .fill(0xffffff);
  private readonly shoe = horseshoe();

  constructor(layer: Container) {
    this.view.addChild(this.plume, this.core, this.shoe);
    layer.addChild(this.view);
  }

  /** Shorten the tail at the heel. A returned round runs cold, a direct drive red hot. @hot */
  put(m: Missile, d: number, span: number) {
    const depth = laneDepth(span, d);
    const x = d - depth;
    this.view.visible = x < span + 165;
    this.view.position.set(m.side * x, -46 - laneRise(depth));
    this.view.scale.set(m.side, 1);
    const through = Math.max(0, x - 74);
    const emerged = Math.min(1, through / 74);
    const length = Math.min(1, through / 139);
    const curl = Math.sin(d * 0.052);
    const cold = m.cause === 'return';
    this.plume.tint = cold ? 0x31d5ff : 0xff3758;
    this.core.tint = cold ? 0xcffffb : 0xffdf4a;
    this.plume.scale.set(length * (0.88 + 0.12 * curl), emerged);
    this.core.scale.set(length, emerged * (1 - 0.19 * curl));
    this.shoe.scale.set(emerged);
    this.shoe.rotation = 0.35 * curl;
    this.view.alpha = Math.min(1, (m.end - d) / 63);
  }
}

/** Up to two legible wakes in each lane. Keep the latest shot closest to the kicking foot. */
export class DriveWakes {
  private readonly pool: Wake[] = [];
  private readonly counts = { [-1]: 0, 1: 0 };
  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  private draw(s: FuryState, dt: number, span: number) {
    this.counts[-1] = this.counts[1] = 0;
    let slot = 0;
    for (let i = s.missiles.length - 1; i >= 0; i--) {
      const m = s.missiles[i];
      if (!m || !chargedDrive(m)) continue;
      if (this.counts[m.side] >= 2) continue;
      const wake = (this.pool[slot] ??= new Wake(this.layer));
      const d = Math.min(m.end, m.d + dt * DRIVE_SPEED);
      wake.put(m, d, span);
      this.counts[m.side]++;
      slot++;
    }
    return slot;
  }

  /** Follow the physical drive through a bounce. Frozen missiles at death leave no marks. */
  update(s: FuryState, time: number, span: number) {
    const dt = Math.min(STEP, Math.max(0, time - s.time));
    const used = s.phase === 'dead' ? 0 : this.draw(s, dt, span);
    for (let i = used; i < this.pool.length; i++) {
      const wake = this.pool[i];
      if (wake) wake.view.visible = false;
    }
  }

  /** Retire every pooled piece with its world. */
  clear() {
    for (const wake of this.pool)
      wake.view.destroy({ children: true, context: true });
    this.pool.length = 0;
  }
}
