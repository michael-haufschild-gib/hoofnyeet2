import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

/** The missing link tries to eat a drumstick. Swallowing it completes his evolution. */
export class CretaceousChick {
  readonly view = new Container({ label: 'The First Chicken' });
  private readonly animal = new Container({ label: 'missing link' });
  private readonly skull = new Container({ label: 'snout' });
  private readonly jaw: Sprite;
  private readonly comb: Sprite;
  private readonly talon: Sprite;
  private readonly foot: Sprite;
  private readonly bow: Sprite;
  private readonly wing: Sprite;
  private readonly rope: Sprite;
  private readonly bait: Sprite;
  private readonly yolk: Sprite;
  private readonly chips: Sprite[] = [];

  constructor(art: MidwaySheet) {
    this.view.addChild(this.animal);
    const torso = midwayJoint(this.animal, art, 'fossil', 0, 0, 136, 37);
    torso.scale.x = -1;
    torso.rotation = -0.33;
    this.animal.addChild(this.skull);
    this.skull.pivot.set(104, 108);
    this.jaw = midwayJoint(this.skull, art, 'jawbone', 85, 65, 68, 18);
    midwayJoint(this.skull, art, 'saurian');
    this.comb = midwayJoint(this.skull, art, 'comb', 78, 15, 42, 50);
    this.bow = midwayJoint(this.animal, art, 'cravat', -7, 21, 31, 31);
    midwayJoint(this.view, art, 'crag', 826, 287);
    this.foot = midwayJoint(this.view, art, 'talon', 875, 573, 38, 38);
    this.foot.scale.set(0.77);
    this.talon = midwayJoint(this.view, art, 'talon', 863, 504, 38, 38);
    this.wing = midwayJoint(this.view, art, 'plumage', 0, 0, 71, 67);
    this.rope = midwayJoint(this.view, art, 'twine', 0, 0, 0, 6);
    this.rope.scale.y = 0.31;
    this.bait = midwayJoint(this.view, art, 'bait', 0, 0, 49, 16);
    this.yolk = midwayJoint(this.view, art, 'yolk', 0, 0, 24, 24);
    for (let i = 0; i < 4; i++)
      this.chips.push(midwayJoint(this.view, art, 'boulder', 0, 0, 10, 10));
  }

  private baitLine(time: number, t: number, w: MidwayWreck | null) {
    const s = Math.sin(this.skull.rotation);
    const c = Math.cos(this.skull.rotation);
    const x = this.animal.x - 56 * c + 33 * s;
    const y = this.animal.y - 56 * s - 33 * c;
    const yank =
      ease.outCubic((t - 1.49) / 0.39) - ease.inQuad((t - 2.88) / 1.02);
    const swing = Math.sin(3.32 * time);
    const hookX = 758 + 24 * swing - 36 * yank;
    const hookY = 412 - 94 * yank - 7 * swing * swing;
    const bite = w?.entered ?? 0;
    const swallowed = w ? ease.smoothstep((w.elapsed - 0.47) / 0.32) : 0;
    const bx = hookX + (x + 17 - hookX) * bite;
    const by = hookY + (y - 25 - hookY) * bite;
    midwayLink(
      this.rope,
      671,
      267,
      bx + (722 + 20 * swing - bx) * swallowed,
      by - 92 * swallowed,
    );
    this.bait.position.set(bx, by);
    this.bait.rotation = 0.21 * swing + 0.19 * yank;
    this.bait.scale.set(1 - swallowed);
    const spit = w ? ((w.elapsed + 0.1) % 1.73) / 0.83 : 0;
    const flight = midwayArc(spit, 1) * swallowed;
    this.yolk.visible = flight > 0;
    this.yolk.position.set(x - 176 * spit, y + 88 * spit - 76 * flight);
    this.yolk.rotation = 5.13 * spit;
    this.yolk.scale.set(flight);
  }

  private grit(time: number, tier: Tier, hit: number) {
    let i = 0;
    for (const chip of this.chips) {
      const u = (i * 0.26 + time * 1.18) % 1;
      const arc = midwayArc(u, 1);
      chip.visible = tier < 2;
      chip.position.set(
        868 - (53 + hit * 47) * u,
        515 + u * 118 - arc * (23 + 11 * i),
      );
      chip.rotation = i + 4.2 * u;
      chip.scale.set(arc * (0.49 + 0.27 * hit));
      i++;
    }
  }

  /** The cord snaps back bare. Kicks keep the dinosaur clucking and pecking. @hot */
  frame(time: number, tier: Tier, w: MidwayWreck | null) {
    const t = time % 4.15;
    const stalk =
      ease.outQuad((t - 0.2) / 1.06) - ease.inOutQuad((t - 2.16) / 1.31);
    const snap = midwayArc(t - 1.36, 0.84);
    const strain = w?.lift ?? 0;
    const lean = w?.mix(stalk, 0.89 + strain * 0.17) ?? stalk;
    const bend = w?.mix(snap, 0.39 * Math.sin(4 * time)) ?? snap;
    const x = 908 - 82 * lean - 24 * bend;
    const y = 510 - 20 * lean - 13 * bend + 4 * Math.sin(5 * time);
    this.animal.position.set(x, y);
    this.skull.rotation =
      0.11 * Math.sin(4 * time) + 0.17 * bend - 0.26 * strain;
    this.jaw.rotation =
      -0.19 - 0.13 * Math.sin(7 * time) - 0.29 * strain + 0.17 * bend;
    const pluck = w ? ease.outBack((w.elapsed - 0.63) / 0.41) : 0;
    this.comb.scale.set(pluck);
    this.comb.rotation = 0.24 * Math.sin(8 * time) + 0.19 * (w?.swing ?? 0);
    this.wing.position.set(x + 12, y + 39);
    this.bow.rotation = this.skull.rotation * 0.6;
    this.foot.y = 575 - 11 * lean + 5 * strain;
    this.foot.rotation = 0.1 + 0.19 * Math.sin(3.2 * time);
    this.wing.scale.set(-1.14 * pluck, 1.13 * pluck);
    this.wing.rotation = 0.84 * Math.sin(12.1 * time) + 0.37;
    this.talon.rotation = -0.31 + 0.22 * Math.sin(5 * time) - 0.23 * strain;
    this.talon.y = 516 - 17 * lean - 9 * strain;
    this.grit(time, tier, strain);
    this.baitLine(time, t, w);
  }
}
