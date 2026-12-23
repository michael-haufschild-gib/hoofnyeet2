import { type Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { rampage } from '../../sim/combat/slay';
import { hatsWorn } from '../../sim/gear/rank';
import type { FuryState } from '../../sim/types/types';
import type { Dressed } from './pins';

/** A bent-up eye spring rides the visor and the veil lifts off the nape. */
export class Bridle {
  private readonly worn: Dressed;
  private readonly gust: Sprite | undefined;

  constructor(w: Dressed, head: Container, tail: Container) {
    this.worn = w;
    w.vows?.fit(head, -16, -21, 65, 0.85, 0.44);
    w.wig?.fit(head, -20, -21, 42, 0.59, 0.145);
    w.molar?.fit(head, -7, -7, 18, 0.5, 0.34);
    if (w.cupid) {
      // The link hangs from the cheek strap at row 24. The heart turns on its lower loop.
      const heart = w.cupid.fit(head, -2, 11, 21, 0.5, 42 / 144);
      const link = w.cupid.joint(9, 13, 'ring');
      link.anchor.set(0.5, 24 / 144);
      heart.y = (link.height * (119 - 24)) / 144;
    }
    w.feather?.fit(head, -9, -28, 41, 0.13, 0.92);
    if (w.feather) w.feather.part.scale.x *= -1;
    if (w.helmet) w.helmet.fit(head, 1, -19, 48, 0.5, 0.88).height = 39;
    w.eyes?.fit(head, 19, -24, 30, 0.41, 0.93);
    w.disco?.fit(head, -6, -20, 21, 0.5, 0.64);
    w.bees?.fit(head, -29, -37, 22);
    w.tailwind?.fit(tail, -7, -2, 36);
    this.gust = w.tailwind?.joint(11, 32, 'squall');
    if (this.gust) this.gust.anchor.set(0.91, 0.5);
  }

  private plume(s: FuryState, time: number, kick: number) {
    const feather = this.worn.feather;
    if (!feather) return;
    const brim = hatsWorn(s.tally.style) > 0;
    feather.view.x = brim ? -17 : -9;
    feather.view.rotation =
      (brim ? -0.63 : -0.11) + kick * 0.35 + Math.sin(time * 6.9) * 0.17;
  }

  private crown(s: FuryState, time: number, kick: number, load: number) {
    const { vows, wig, helmet, eyes } = this.worn;
    const stream = s.phase === 'travel' ? 0.5 : 0;
    if (vows) {
      const pull = kick * 0.48 + vows.force * 0.62 + stream + load * 0.31;
      vows.view.rotation = -0.16 + pull + Math.sin(time * 6) * 0.085;
      vows.view.scale.y = 1 - pull * 0.26;
    }
    if (wig) {
      wig.view.rotation =
        0.19 +
        Math.sin(time * 5.1) * 0.058 -
        kick * 0.39 +
        wig.force * 0.62 +
        load * 0.3;
      wig.view.scale.y = 1 - kick * 0.14;
    }
    if (helmet) {
      const dent = s.pony.helmet ? 0 : 1;
      helmet.view.rotation =
        -0.18 + kick * 0.07 + helmet.force * 0.47 + dent * 0.14;
      helmet.view.scale.y = 1 - dent * 0.16 - helmet.force * 0.2;
    }
    if (eyes) {
      const watch = s.pony.queued[s.pony.aim]?.bided
        ? ease.outBack((time - s.pony.aimedAt) / 0.13)
        : 0;
      const stretch = watch + Math.sin(time * 7.23) * 0.12;
      eyes.view.scale.y = 1 + stretch * 0.37 - kick * 0.31;
      eyes.view.rotation = 0.36 - 0.21 * kick + stretch * 0.17 + load * 0.39;
    }
  }

  /** On a tip of the head the bee hangs back, then follows the nearest eyelash. */
  private bee(time: number, kick: number) {
    const bee = this.worn.bees;
    if (!bee) return;
    const { view, age } = bee;
    const dart = age >= 0 && age < 0.43 ? Math.sin((age * Math.PI) / 0.43) : 0;
    view.x = -29 + Math.sin(time * 3.8) * 6 - dart * 28;
    view.y = -34 + Math.sin(time * 7.2) * 4 - kick * 5 - dart * 19;
    view.rotation = 0.17 * Math.cos(time * 7.2) - dart * 0.67;
    view.scale.y = 1 + Math.sin(time * 47) * 0.086;
  }

  /** The cloud sits on the tail. Its puff unwinds behind Buttercup when she shakes off a hit. */
  private breeze(time: number, kick: number) {
    const cloud = this.worn.tailwind;
    const gust = this.gust;
    if (!cloud || !gust) return;
    const wind = 0.5 + 0.5 * Math.sin(time * 9.8);
    cloud.view.rotation = -0.3 + Math.sin(time * 5) * 0.15 - 0.35 * kick;
    gust.width = 19 + wind * 14 + 22 * Math.max(0, cloud.force);
    gust.position.set(-12, 8 + Math.sin(time * 8) * 2);
    gust.rotation = -0.13 - 0.21 * wind;
  }

  /** The star slides down the visor for a rampage and rides back up as rage runs out. @hot */
  pose(s: FuryState, time: number, kick: number, load: number) {
    this.crown(s, time, kick, load);
    this.plume(s, time, kick);
    this.bee(time, kick);
    this.breeze(time, kick);
    const { disco, cupid, molar } = this.worn;
    if (disco) {
      const down = rampage(s) ? ease.smoothstep((s.meter.until - time) * 4) : 0;
      disco.view.y = -20 + 7 * down - 2 * disco.force;
      disco.view.rotation = -0.23 + 0.17 * down + 0.075 * Math.sin(6 * time);
    }
    if (cupid) {
      cupid.view.rotation = -0.06 - 0.38 * kick + Math.sin(time * 4.3) * 0.105;
      cupid.part.rotation = 0.14 - 0.24 * load + 0.31 * cupid.force;
    }
    if (molar) {
      molar.view.rotation =
        -0.16 + Math.sin(time * 7.21) * 0.09 - 0.25 * kick + 0.34 * load;
      molar.view.scale.set(1 + molar.force * 0.38);
    }
  }
}
