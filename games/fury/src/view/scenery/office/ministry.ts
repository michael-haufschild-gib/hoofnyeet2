import { Container, type Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { Atlas } from '../../../../../../packages/render/src/index';
import { MinistryClerk } from './clerk';
import { MinistryPaperwork } from './paper';
import { MINISTRY_PARTS } from './pieces';
import { OfficeTelephone } from './telephone';

const CALL = 8.4;

function bell(t: number) {
  if (t < 0 || t > 0.67) return 0;
  return Math.sin(32 * t) * Math.sin((t * Math.PI) / 0.67);
}

function bounce(t: number, duration: number) {
  const u = ease.linear(t / duration);
  return 4 * u * (1 - u);
}

function complaint(t: number) {
  return ease.smoothstep(t / 0.075) - ease.smoothstep((t - 0.21) / 0.145);
}

/** The office switchboard. A call travels from the distant black phone to the judge's door. */
export class MinistryOffice {
  readonly view = new Container({ label: 'Ministry of Horse Affairs' });
  private readonly black: OfficeTelephone;
  private readonly red: OfficeTelephone;
  private readonly clerk: MinistryClerk;
  private readonly paper: MinistryPaperwork;

  constructor(picture: Texture, sheet: Texture) {
    const parts = new Atlas(sheet, MINISTRY_PARTS);
    this.view.once('destroyed', () => parts.destroy());
    this.view.scale.set(picture.width / 1536, picture.height / 1024);
    this.black = new OfficeTelephone(parts, 'black');
    this.red = new OfficeTelephone(parts, 'red');
    this.clerk = new MinistryClerk(picture, parts);
    this.paper = new MinistryPaperwork(parts);
    this.view.addChild(
      this.black.view,
      this.paper.view,
      this.clerk.view,
      this.red.view,
    );
  }

  /** Trailing flex lags the handset by a fraction of a ring and recoils after the slam. */
  private phones(t: number) {
    const ring = bell(t - 0.31) + bell(t - 1.2);
    const wire = bell(t - 0.38) + bell(t - 1.27) + bell(t - 4.58);
    const pull =
      ease.smoothstep((t - 1.91) / 0.54) - ease.smoothstep((t - 4.16) / 0.42);
    const outbound = bounce(t - 1.91, 0.54);
    const slam = bounce(t - 4.16, 0.42);
    const rebound = bounce(t - 4.58, 0.2) + 0.36 * bounce(t - 4.78, 0.13);
    const height = outbound * 104 + slam * 77 + 12 * rebound;
    const roll = outbound - slam * 0.97 - 0.1 * rebound;
    this.red.answer(ring, pull, height, roll, wire - outbound + slam);
    const black = bell(t - 0.02) + bell(t - 5.42) + bell(t - 6.31);
    this.black.call(black, bell(t - 0.11) + bell(t - 5.51) + bell(t - 6.4));
  }

  /** Frame the landing above the fight. A smaller transitional crop leaves the desk at rest. @hot */
  frame(seconds: number, tier: Tier, cutoff: number, fadeDuration: number) {
    const time = cutoff >= 0.67 ? Math.max(seconds - fadeDuration, 0) : 0;
    const t = time % CALL;
    const third = Math.floor(time / CALL) % 3 === 1 ? complaint(t - 3.15) : 0;
    const honk = complaint(t - 2.66) + third + complaint(t - 3.55);
    const wig = 0.24 * bounce(t - 2.77, 0.42) + bounce(t - 3.61, 0.72);
    this.phones(t);
    this.clerk.frame(t, honk, wig);
    this.paper.frame(time, t, tier);
  }
}
