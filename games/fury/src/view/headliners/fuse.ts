import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { makingEntrance } from '../../sim/combat/blast';
import { BARREL_LIFT, nuclearOpening } from '../../sim/combat/supers';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { HeadlinerPerformance } from './performance';

function fuseStage(s: FuryState, e: Enemy) {
  if (!makingEntrance(e)) return null;
  if (e.intercepted?.cause === 'super' && s.meter.sweep.side === 0)
    return e.intercepted.damage >= e.hp ? 'lit' : 'singed';
  if (s.meter.armed && s.meter.weapon === 'nuke') return nuclearOpening(s);
  return null;
}

/** The trefoil rides the moving hand. A direct hit lights the round, splash only smokes. */
export class BarrelFuse {
  readonly view = new Container({ label: 'backfire fuse' });
  private readonly disc;
  private readonly star;
  private readonly jet;
  private readonly smoke;
  private readonly wire = new Graphics({ label: 'lead' });

  constructor(art: FuryArt) {
    const layer = this.view;
    for (const [width, color] of [
      [8, 0x230c22],
      [4, 0xf09021],
    ] as const) {
      this.wire
        .moveTo(0, 0)
        .bezierCurveTo(7, 15, -16, 32, 0, 50)
        .stroke({ color, width, cap: 'round' });
    }
    layer.addChild(this.wire);
    this.jet = stuntProp(art, 'bunker', layer, 5, 53, 'wick');
    this.disc = stuntProp(art, 'bunker', layer, 4, 44, 'detonator');
    this.star = stuntProp(art, 'bunker', layer, 3, 39, 'spark');
    this.smoke = stuntProp(art, 'bunker', layer, 11, 52, 'sizzle');
    layer.visible = false;
  }

  /** Keep both charges in step even if a frame straddles the lift. @hot */
  update(s: FuryState, e: Enemy, puppet: HeadlinerPerformance, time: number) {
    const stage = fuseStage(s, e);
    const layer = this.view;
    layer.visible = stage !== null;
    if (!layer.visible) return;
    const lit = stage === 'lit';
    const locked = stage === 'both';
    const scorched = stage === 'singed';
    const p = puppet.entrance;
    const wind = Math.min(1, p / BARREL_LIFT);
    const snap = Math.min(1, Math.max(0, 1 - (p - BARREL_LIFT) * 7));
    const size = Math.min(1, 0.48 + wind);
    const back = e.side;
    const r = Math.max(34, puppet.shotHeight * 0.48);
    layer.position.set(puppet.muzzle.x, puppet.muzzle.y);
    this.disc.visible = !scorched;
    this.wire.visible = !scorched;
    this.jet.visible = lit;
    this.star.visible = lit || locked;
    this.smoke.visible = scorched;
    if (scorched) {
      this.smoulder(time - e.born, r);
      return;
    }
    const y = -r - 12 - (1 - ease.outCubic(wind)) * 58;
    const x = back * (14 * (1 - wind) - r * 0.53);
    this.wire.rotation = Math.atan2(-x, y);
    this.wire.scale.set(back, Math.hypot(x, y) / 50);
    const badge = (locked ? 42 + 22 * snap : lit ? 37 : 32) * size;
    this.disc.position.set(x, y);
    this.disc.rotation = back * (1 - wind) * 5;
    this.disc.setSize(badge);
    if (this.star.visible) {
      this.star.position.set(x + badge * 0.29, y - badge * 0.28);
      this.star.rotation = time * 8;
      this.star.setSize(locked ? 29 + 17 * snap : 21);
    }
    if (lit) {
      this.jet.rotation = -Math.PI / 2 + Math.sin(time * 20) * 0.22;
      this.jet.position.set(x, y - 15);
      this.jet.setSize(52 + Math.sin(time * 28) * 8, 42);
    }
  }

  private smoulder(age: number, r: number) {
    const t = (age * 2.4) % 1;
    this.smoke.position.set(Math.sin(t * 4) * 12, -r - 33 * t);
    this.smoke.setSize(24 + 36 * t, 18 + 16 * t);
    this.smoke.alpha = 1 - t;
  }
}
