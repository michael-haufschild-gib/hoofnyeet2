import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Enemy, FuryState } from '../../../sim/types/types';

/** The second performer braces the load until a real hit pulls the partner out of line. */
export class SecondHand {
  private readonly rig: Container;

  constructor(rig: Container) {
    this.rig = rig;
  }

  /** The brace rises with the shared fight. Once alone, commit the whole shoulder. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    time: number,
    d: number,
    pin: { x: number; y: number },
  ) {
    const b = e.bout;
    if (b?.kind !== 'second' || e.path.type === 'arc' || e.ammo) {
      this.finish();
      return;
    }
    const arm = 250 - d;
    const drive = ease.smoothstep(arm / 110);
    const slip =
      b.move === 'slip' ? 1 - ease.smoothstep((time - b.changed) / 0.45) : 0;
    const pitch =
      -e.side * (0.33 * slip - (e.count % 2 ? 0.24 : -0.16) * drive);
    const c = Math.cos(pitch);
    const sin = Math.sin(pitch);
    const x = c * pin.x - sin * pin.y;
    const y = c * pin.y + sin * pin.x;
    const answering = b.free !== undefined;
    const low = answering || e.count % 2 === 0;
    const arc = 18 * Math.sin((time - s.since) * 8);
    this.rig.rotation = pitch;
    this.rig.x = drive * (-e.side * arm - x);
    this.rig.y = drive * ((low ? -51 : -102) - y) + arc * slip;
    pin.x = this.rig.x + x;
    pin.y = this.rig.y + y;
  }

  /** Put the recoil and final break-up back in the actor's original space. */
  finish() {
    this.rig.rotation = 0;
    this.rig.position.set(0, 0);
  }
}
