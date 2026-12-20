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

type Frame = readonly [
  focusX: number,
  portraitX: number,
  ridge: number,
  lowest: number,
  minimumSpan?: number,
  halfClearance?: number,
];

// Horizontal focus uses the shipped 1368-wide pictures. The lowest point
// is measured in the rig's own space (1536-wide for the two machines).
const FRAMING: Partial<Record<number, Frame>> = {
  13: [1040, 0.64, 0.675, 609],
  14: [850, 0.53, 0.668, 603],
  15: [824, 0.48, 0.68, 689],
  16: [879, 0.58, 0.691, 630, 0.85, 0.125],
  25: [796, 0.55, 0.756, 685],
  26: [750, 0.52, 0.729, 657],
  27: [804, 0.52, 0.679, 689, 0.87, 0.106],
  28: [915, 0.57, 0.69, 620],
};

/** Keep the point of contact on a portrait screen while leaving room for shake. */
export function frameReturnVenue(
  level: number,
  width: number,
  ground: number,
  lane: number,
) {
  const framing = FRAMING[level];
  if (!framing) return null;
  const [x, fraction, ridge, , field = 1.04, clearance = 0] = framing;
  // Expose the right mountain or pier from the adjacent print on short screens.
  // The sign stays far enough from the join that its reflection cannot enter.
  // Lower corners of the rolling track drop furthest at desktop widths.
  const guard =
    field < 1 ? Math.min(1.1, 1.065 + Math.max(0, width - 1280) / 25000) : 1.1;
  const artwork = Math.max(
    width * field,
    ((lane + 4) * 1.5) / ridge,
    ((ground - lane) * 1.5 * guard) / (1 - ridge),
  );
  const span = Math.abs(artwork - width * 1.04) < 1 ? width * 1.04 : artwork;
  const height = span / 1.5;
  const room = (span - 1.04 * width) * 0.5;
  if (room < 0) {
    const sweep = Math.min(span * 0.05, span * clearance + room, -room);
    return { span, top: lane - ridge * height, pan: room - sweep };
  }
  const desired = (fraction - 0.5) * width - (x / 1368 - 0.5) * span;
  return {
    span,
    top: lane - ridge * height,
    pan: room > 0 ? Math.max(-room, Math.min(room, desired)) : 0,
  };
}

/** The short panorama uses both prints. Ease towards the seam limit instead
 * of letting a long slide expose the far edge of the paired background.
 * @hot
 */
export function rollReturnVenue(
  shift: number,
  pan: number,
  span: number,
  margin: number,
) {
  if (margin <= span + 0.25) return shift + pan;
  const range = span + Math.abs(pan) - margin;
  return pan + (range * shift) / (range + Math.abs(shift));
}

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
    this.lowest = FRAMING[level]?.[3] ?? this.height + 1;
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
