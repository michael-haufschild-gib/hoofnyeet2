import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossActor } from '../../../sim/content/bosses';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { RoyalGuard } from './king';

/** Pull a named bone into the kick lane, keeping the planted silhouette visible. */
export class Prizefighter {
  private readonly guard?: RoyalGuard;
  private readonly rig: Container;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    if (actor === 'lobster') this.guard = new RoyalGuard(art, root, rig);
  }

  /** The charged flank is the jaw, stamp, drill or joint already chosen by the actor. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    time: number,
    d: number,
    pin: { x: number; y: number },
  ) {
    const b = e.bout;
    if (b?.kind !== 'box' || e.path.type === 'arc' || e.ammo) {
      this.finish();
      return;
    }
    if (this.guard) return this.guard.pose(s, e, b, time, d, pin);
    const edge = 250 - d;
    const follow = ease.smoothstep(edge / 112);
    const under = b.move === 'upper';
    let height = b.move === 'low' ? -40 : -92;
    if (under) height = -43 - ease.smoothstep((edge - 50) / 105) * 90;
    const wind =
      e.path.type === 'lunge'
        ? ease.smoothstep((time - b.changed) / 0.17) * (1 - follow)
        : 0;
    const guard = b.move === 'cross' ? 26 : 13;
    this.rig.x = (-e.side * edge - pin.x) * follow + e.side * guard * wind;
    this.rig.y = (height - pin.y) * follow + (under ? 20 : -8) * wind;
    pin.x += this.rig.x;
    pin.y += this.rig.y;
  }

  /** Let the original broken jaw fly clear. */
  finish() {
    this.guard?.hide();
    this.rig.position.set(0, 0);
  }
}
