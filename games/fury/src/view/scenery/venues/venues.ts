import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { VenueImpact } from './response';
import { AirMail } from './airmail';
import { ToeTagAlps } from './alps';
import { DraftBands } from './breeze';
import { Brood } from './brood';
import { IcingChapel } from './chapel';
import { EggClaw } from './claw';
import { ShellacFalls } from './falls';
import { Headland } from './headland';
import { Hearse } from './hearse';
import { CoffinWheel } from './wheel';
import { RETURN_FRAMING } from './framing';

/** Stage the return visits by their painting number, including on reordered tours. */
export class ReturnVenue {
  readonly view = new Container({ label: 'return-venue' });
  readonly headland;
  private readonly impact = new VenueImpact();
  private readonly act;
  private readonly air;
  private readonly sea;
  private readonly height: number;
  private readonly lowest: number;

  constructor(level: number, picture: Texture, parts?: Texture) {
    if (parts?.width === 1) parts = undefined;
    const width = level === 15 || level === 27 ? 1536 : 1368;
    this.height = (width * 2) / 3;
    this.lowest = RETURN_FRAMING[level]?.[3] ?? this.height + 1;
    const art = { picture, width, height: this.height };
    this.view.scale.set(picture.width / width, picture.height / this.height);
    switch (level) {
      case 13:
        this.act = new Hearse(this.view, art, parts);
        break;
      case 14:
        this.act = new IcingChapel(this.view, art);
        break;
      case 15:
        this.air = new DraftBands(this.view, art, 'ribbon', [
          [1479, 247, 1535, 350],
          [1346, 425, 1416, 497],
        ]);
        this.sea = new DraftBands(this.view, art, 'tideline', [
          [0, 650, 421, 689],
        ]);
        if (parts) this.act = new CoffinWheel(this.view, parts);
        break;
      case 16:
        this.headland = new Headland(picture, level);
        this.act = new ToeTagAlps(this.view, art, parts);
        break;
      case 25:
        this.act = new Brood(this.view, art, parts);
        break;
      case 26:
        this.act = new ShellacFalls(this.view, art);
        break;
      case 27:
        this.headland = new Headland(picture, level);
        this.air = new DraftBands(this.view, art, 'breeze', [
          [56, 18, 622, 449],
          [1241, 9, 1535, 388],
        ]);
        this.sea = new DraftBands(this.view, art, 'tideline', [
          [177, 680, 466, 706],
        ]);
        if (parts) this.act = new EggClaw(this.view, parts);
        break;
      case 28:
        this.act = new AirMail(this.view, art, parts);
        break;
    }
  }

  /** The first successful special or boss wound breaks this painting once. */
  wreck(seconds: number) {
    this.impact.wreck(seconds);
  }

  /** A landed swing drives the broken mechanism, including both legs of a simultaneous kick. */
  kick(seconds: number, side: Side) {
    this.impact.kick(seconds, side);
  }

  /** Match the resting pose through the handoff. Never double-paint an
   * incoming transparent sky or let a moving mechanism enter the lane.
   * @hot
   */
  frame(time: number, tier: number, cutoff: number, fadeDuration: number) {
    const age = time - fadeDuration;
    const lane = cutoff * this.height;
    this.view.visible =
      age >= 0 && lane >= this.lowest && !this.headland?.covered;
    if (!this.view.visible) return;
    this.view.alpha = fadeDuration > 0 ? ease.smoothstep(age / 0.26) : 1;
    const t = fadeDuration > 0 ? Math.max(0, age - 0.26) : age;
    this.impact.frame(time);
    this.air?.frame(t, lane, this.impact.hit);
    this.sea?.frame(t, lane);
    this.act?.frame(t, lane, this.impact, tier);
  }
}
