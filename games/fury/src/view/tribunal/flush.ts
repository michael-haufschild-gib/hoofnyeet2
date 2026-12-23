import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Rank } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { luckyCoin } from '../controls/fair';
import { stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';
import { Magistrate, scoreCard } from './outfit';

/** The lever releases the water at the bottom of its stroke. */
export const FLUSH_PULL = 1.08;
const LAND = 1.39;
/** Polar offset from the cuff to the palm at (54,58) on the 144 px cutout. */
const PALM = {
  distance: Math.hypot(26.64, 60.08),
  tilt: Math.atan2(60.08, -26.64),
};

function cut(
  parent: Container,
  name: string,
  tex: Texture,
  x: number,
  y: number,
) {
  const pic = new Sprite(tex);
  pic.label = name;
  pic.anchor.set(x, y);
  parent.addChild(pic);
  return pic;
}

/** The handle and lid pivot independently of the bucking cistern. */
class Throne {
  readonly view = new Container({ label: 'toilet' });
  readonly lever: Sprite;
  private readonly tank = new Container({ label: 'pump' });
  private readonly seat: Sprite;
  private readonly jet: Sprite;
  private readonly bowl: Sprite;
  private readonly board: Container;

  constructor(art: FuryArt, word: string) {
    this.view.x = 100;
    this.view.addChild(this.tank);
    this.tank.x = -23;
    this.tank.scale.set(-0.53, 0.53);
    const page = costumePath('objection');
    stuntProp(art, 'objection', this.tank, 10, 144, 'cistern');
    const patch = cut(
      this.tank,
      'porcelain',
      art.frame(page, 308, 335, 45, 36),
      0,
      0,
    );
    patch.position.set(-6, -25);
    patch.width = 56;
    this.lever = cut(
      this.tank,
      'lever',
      art.frame(page, 354, 337, 55, 32),
      0.2,
      0.45,
    );
    this.lever.position.set(9, -9);
    this.seat = stuntProp(art, 'objection', this.view, 9, 85, 'seat');
    this.seat.anchor.set(0.48, 0.93);
    this.seat.position.set(21, -62);
    this.jet = cut(
      this.view,
      'jet',
      art.frame(page, 458, 350, 118, 82),
      0.74,
      0.97,
    );
    this.bowl = stuntProp(art, 'objection', this.view, 8, 85, 'bowl');
    this.bowl.position.set(3, -38);
    this.board = scoreCard(art, word, false);
    this.view.addChild(this.board);
  }

  pose(t: number, clogged: boolean) {
    const time = t - 0.18;
    this.view.visible = time > 0;
    this.view.y =
      122 * (1 - ease.outBack(time / 0.22) + ease.inCubic((t - 1.93) / 0.18));
    const pull =
      ease.smoothstep((t - 0.95) / 0.13) -
      ease.smoothstep((t - FLUSH_PULL - 0.07) / 0.18);
    const fire = ease.outQuad((t - FLUSH_PULL) / 0.14);
    const settle = ease.smoothstep((t - LAND) / 0.32);
    const recoil = fire - settle;
    const tremble = Math.sin(t * 75) * recoil;
    this.lever.rotation = 1.05 * pull + 0.21 * tremble;
    this.tank.rotation = 0.035 * pull - 0.14 * recoil + 0.035 * tremble;
    this.tank.y = -81 + 7 * pull - 6 * recoil;
    this.seat.rotation =
      -1.95 + 1.58 * ease.outBack(time / 0.29) + 0.54 * recoil + 0.07 * tremble;
    if (clogged) this.seat.rotation -= 1.5 * settle;
    this.bowl.rotation = tremble * 0.061;

    const up = ease.outBack((t - 0.51) / 0.25) - ease.inQuad((t - 1.88) / 0.21);
    this.board.visible = up > 0;
    this.board.position.set(-2, -30 + 13 * up);
    this.board.scale.set(ease.outQuad(up * 1.8), ease.outQuad(up));
  }

  /** Keep the spout attached to its cargo until it breaks free at the apex. */
  spray(p: number, x: number, height: number) {
    const water = 1 - ease.smoothstep((p - 0.37) / 0.39);
    this.jet.visible = p > 0 && water > 0;
    this.jet.position.set(6, -60);
    this.jet.scale.set(
      Math.max(0.28, x / 62) * water,
      Math.max(0, height / 79) * water,
    );
    this.jet.rotation = x < 12 ? 0.23 : 0;
  }
}

/** The Admiral personally operates the flush and regrets his decision. */
export class RoyalFlush {
  readonly view = new Container({ label: 'chamber' });
  private readonly grade: Rank;
  private readonly spill: boolean;
  private readonly admiral: Magistrate;
  private readonly whiskers: Sprite;
  private readonly toilet: Throne;
  private readonly pile = new Container({ label: 'meringue' });
  private readonly tip = { x: 31, y: 6 };
  private readonly brow = { x: 2, y: -53 };
  private readonly spot = { x: 0, y: 0 };

  constructor(
    art: FuryArt,
    grade: Rank,
    third: string,
    word: string,
    dirty: boolean,
  ) {
    this.grade = grade;
    this.spill = grade === 'C' || grade === 'S' || dirty;
    this.admiral = new Magistrate(art, 'general', third);
    this.whiskers = stuntProp(
      art,
      'tribunal',
      this.admiral.neck,
      11,
      64,
      'whiskers',
    );
    this.toilet = new Throne(art, dirty ? 'DIRTY\nMONEY' : word);
    this.view.addChild(this.toilet.view, this.admiral.view, this.pile);
    const page = costumePath('objection');
    // The flush is painted as a single swoosh. Follow its curve to leave the jet behind.
    const swirl = (x: number, y: number, w: number, h: number) => {
      const part = cut(this.pile, 'turd', art.frame(page, x, y, w, h), 0, 0);
      part.scale.set(0.76);
      part.position.set((x - 470) * 0.76, (y - 344) * 0.76);
    };
    swirl(436, 289, 69, 46);
    swirl(438, 335, 61, 3);
    swirl(441, 338, 53, 3);
    swirl(444, 341, 44, 3);
    swirl(449, 344, 33, 3);
    if (grade === 'S') {
      const gem = cut(
        this.pile,
        'royal warrant',
        art.frame(page, 217, 0, 66, 38),
        0.44,
        0.88,
      );
      gem.position.set(2, -31);
      gem.scale.set(0.49);
      gem.rotation = -0.12;
    } else if (dirty) {
      const coin = this.pile.addChild(luckyCoin());
      coin.label = 'dirty money';
      coin.position.set(2, -33);
    }
  }

  /** The other two can react only once the mess has landed. Return elapsed splash time. @hot */
  pose(t: number) {
    const soaked = this.spill && t >= LAND;
    const shock = soaked
      ? Math.sin(ease.linear((t - LAND) / 0.23) * Math.PI)
      : 0;
    const grunt = Math.sin(ease.linear((t - 0.87) / 0.39) * Math.PI);
    const high = this.grade === 'S' || this.grade === 'A';
    const proud = (high && t > 0.63 && !soaked) || grunt > 0.62;
    // The smile changes on its cue. The lean and whiskers have weight.
    const lift = high
      ? ease.smoothstep((t - 0.57) / 0.12)
      : ease.smoothstep((grunt - 0.3) / 0.64);
    const slump = this.spill ? ease.smoothstep((t - LAND) / 0.12) : 0;
    const chin = lift * (1 - slump);
    const lean = -0.04 + 0.18 * chin + 0.17 * grunt - 0.32 * shock;
    const recoil =
      (2.3 * Math.sin(26 * t) + 6 * grunt) * (1 - slump) + 13 * shock;
    this.admiral.sit(t, proud, recoil, lean);
    this.admiral.wig.position.set(10, -46 + shock * 4);
    this.admiral.wig.rotation += 0.34;
    this.toilet.pose(t, this.grade === 'C');
    this.reach(t);
    this.whiskers.position.set(-17, -20 - 2 * chin);
    this.whiskers.rotation =
      0.09 * Math.sin(32 * t) + 0.31 * grunt - 0.57 * shock;
    this.pour(t, this.spill);
    return soaked ? t - LAND : 0;
  }

  /** Put the palm on the lever for its entire downward stroke. */
  private reach(t: number) {
    this.admiral.view.toLocal(this.tip, this.toilet.lever, this.spot);
    const pull =
      ease.smoothstep((t - 0.65) / 0.29) - ease.smoothstep((t - 1.1) / 0.22);
    const elbow = this.admiral.arm;
    // Aim from the planted shoulder even while the cuff is still reaching.
    const x = 33,
      y = -53;
    const dx = this.spot.x - x;
    const dy = this.spot.y - y;
    elbow.position.set(21 + (x - 21) * pull, -38 + (y + 38) * pull);
    const salute = 0.54 + 0.29 * Math.sin(t * 16);
    const angle = Math.atan2(dy, dx) + PALM.tilt;
    elbow.rotation = salute + (angle - salute) * pull;
    elbow.scale.set(
      0.45 + (Math.sqrt(dx * dx + dy * dy) / PALM.distance - 0.45) * pull,
    );
  }

  private pour(t: number, spill: boolean) {
    const p = ease.linear((t - FLUSH_PULL) / (LAND - FLUSH_PULL));
    this.pile.visible = p > 0 && (spill || p < 1);

    const peak = this.grade === 'B' ? 58 : 95;
    const arc = 4 * p * (1 - p);
    const slip = this.grade === 'C' ? ease.inQuad((t - LAND - 0.14) / 0.32) : 0;
    this.brow.x = 2 - 16 * slip;
    this.brow.y = -53 + 21 * slip;
    this.view.toLocal(this.brow, this.admiral.neck, this.spot);
    const x = spill ? this.spot.x : 103;
    const y = spill ? this.spot.y : -53;
    this.pile.position.set(
      106 + (x - 106) * p,
      -57 + (y + 57) * p - peak * arc,
    );
    this.toilet.spray(p, 106 - this.pile.x, -57 - this.pile.y);
    const crash = spill
      ? Math.sin(Math.PI * ease.linear((t - LAND) / 0.19))
      : 0;
    this.pile.rotation = -0.27 * arc + p * this.admiral.neck.rotation;
    const size =
      ease.outCubic(p * 4) * (spill ? 1 : ease.outCubic((1 - p) * 4));
    this.pile.scale.set(size * (1 + 0.48 * crash), size * (1 - 0.46 * crash));
  }
}
