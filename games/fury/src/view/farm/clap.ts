import { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { ASSQUAKE_DROP } from '../../rigs/pony-specials';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { Layout } from '../stage';

const LAND_TICK = ASSQUAKE_DROP * SPECIAL_TICKS.quake;
const SLAP = LAND_TICK * STEP;

class Palm {
  private readonly reach;
  private readonly arm;
  private readonly hand;
  private readonly profile;
  private readonly open;
  private readonly stain;
  private readonly hooves;

  constructor(body: Container, art: FuryArt, side: Side) {
    this.reach = body.addChild(new Container({ label: 'shoulder' }));
    this.reach.scale.x = side;
    this.arm = stuntProp(art, 'haywire', this.reach, 2, 144, 'sleeve');
    this.arm.anchor.set(0.04, 0.5);
    this.arm.position.set(100, 32);
    this.hand = this.reach.addChild(new Container({ label: 'black cat hand' }));
    this.profile = stuntProp(
      art,
      'haywire',
      this.hand,
      4,
      134,
      'edge of the hand',
    );
    this.open = stuntProp(art, 'haywire', this.hand, 3, 144, 'open palm');
    this.stain = this.hand.addChild(new Container({ label: 'sheep print' }));
    this.stain.position.set(8, 21);
    this.hooves = Array.from({ length: 4 }, (_, i) => {
      const foot = stuntProp(
        art,
        'paddock',
        this.stain,
        2,
        28,
        'still kicking',
      );
      foot.anchor.set(0.5, 0.07);
      foot.position.set((i % 2 === 0 ? 1 : -1) * (9 + (i > 1 ? 9 : 0)), 6);
      return foot;
    });
    stuntProp(art, 'haywire', this.stain, 5, 75, 'one flat sheep');
  }

  pose(age: number, t: number, caught: boolean) {
    const throwIn = ease.inQuad((age - 0.116) / (SLAP - 0.116));
    const recoil = 1 - ease.outQuad(t / 0.12);
    const reveal = ease.outCubic((t - 0.069) / 0.22);
    const fold = ease.smoothstep((t - 0.108) / 0.14);
    const width = 1 - throwIn;
    this.hand.position.set(
      21 + 124 * width + 110 * reveal,
      -37 + 38 * width + 13 * reveal,
    );
    this.hand.rotation =
      0.3 * width - 0.13 * reveal + 0.08 * Math.sin(12 * t) * reveal;
    const wrist = 36 * this.hand.rotation;
    const dx = this.hand.x - this.arm.x - wrist;
    const dy = this.hand.y + 47 - this.arm.y;
    this.arm.rotation = Math.atan2(dy, dx);
    this.arm.scale.set((Math.sqrt(dx * dx + dy * dy) + 18) / 135, 0.93);
    this.open.visible = fold > 0;
    this.open.scale.x = 0.03 + 0.97 * fold;
    this.profile.visible = fold < 1;
    this.profile.scale.x = (0.93 - fold * 0.7) * (1 - 0.19 * recoil);
    this.hand.scale.y = 1 + 0.14 * throwIn * recoil;
    this.stain.visible = caught && fold > 0;
    this.stain.scale.x = fold;
    for (let i = 0; i < this.hooves.length; i++) {
      const foot = this.hooves[i];
      if (foot) foot.rotation = 0.96 * Math.sin(i * 2.33 + 31 * t);
    }
  }
}

/** One clap per Farm on the exact frame the two rear shoes plant. */
export class BlackCat {
  readonly view = new Container({ label: 'barn cat', visible: false });
  private readonly tail;
  private readonly face;
  private readonly pupils;
  private readonly left;
  private readonly right;
  private startTick: number | null = null;
  private clapped = false;
  private caught = false;
  private side: Side = -1;

  constructor(art: FuryArt) {
    this.tail = stuntProp(art, 'haywire', this.view, 6, 194, 'tail');
    this.tail.anchor.set(0.52, 0.94);
    this.tail.position.set(87, 70);
    const body = stuntProp(art, 'haywire', this.view, 1, 231, 'bell');
    body.y = 48;
    this.face = this.view.addChild(new Container({ label: 'dinner' }));
    stuntProp(art, 'haywire', this.face, 0, 191, 'cat');
    this.pupils = stuntProp(art, 'haywire', this.face, 7, 109, 'eyes');
    this.pupils.y = -2;
    this.left = new Palm(this.view, art, -1);
    this.right = new Palm(this.view, art, 1);
  }

  rise(startTick: number, caught: boolean, busy: Side) {
    if (this.caught) return;
    if (this.startTick !== startTick) {
      this.startTick = startTick;
      this.clapped = false;
      this.side = busy === 1 ? -1 : 1;
    }
    this.caught = caught;
  }

  /** Return the impact edge once. A hitch across the clap does not replay it. */
  frame(time: number, l: Layout) {
    if (this.startTick === null) return false;
    // Form the same tick boundary as the sim, even on the exact landing frame.
    const t = time - (this.startTick + LAND_TICK) * STEP;
    const age = t + SLAP;
    this.view.visible = t < 1.21 && age >= 0;
    if (!this.view.visible) return false;
    const strike = t >= 0 && !this.clapped;
    if (strike) this.clapped = true;
    const rise = ease.outCubic(age / 0.234);
    const leave = ease.smoothstep((t - 0.91) / 0.3);
    const punch = 1 - ease.outCubic(Math.abs(t) / 0.18);
    const scale = Math.min(l.width / 446, l.lane / 281, 1.3 * l.zoom);
    const wide = ease.smoothstep((l.width / l.lane - 1.56) / 1.24);
    const offset = wide * (1 - ease.smoothstep((t - 0.08) / 0.29));
    this.view.alpha = Math.min(1, age * 12, 2.3 * (1 - leave));
    this.view.position.set(
      l.cx + this.side * offset * Math.min(l.width * 0.194, 269 * scale),
      l.lane + scale * (157 * (1 - rise + leave) + 6 - 6 * wide),
    );
    this.view.scale.set(scale);
    this.face.position.set(
      7 * Math.sin(age * 8),
      -72 + 26 * punch - 4 * Math.sin(t * 9),
    );
    this.face.rotation = 0.09 * Math.sin(t * 11);
    this.face.scale.set(1 + 0.23 * punch, 1 - 0.28 * punch);
    this.pupils.scale.y = (109 / 144) * (1 - 0.6 * punch);
    this.tail.rotation = 0.61 + 0.3 * Math.sin(age * 12);
    this.left.pose(age, t, this.caught);
    this.right.pose(age, t, this.caught);
    return strike;
  }
}
