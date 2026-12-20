import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

class Second {
  readonly face: Container;
  private readonly spring: Sprite;
  private readonly sleeve: Sprite;
  private readonly hand: Sprite;
  private readonly dust: Sprite;
  private readonly x: number;
  private readonly y: number;
  private readonly dir: number;

  constructor(
    parent: Container,
    art: MidwaySheet,
    x: number,
    y: number,
    dir: number,
  ) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.spring = midwayJoint(parent, art, 'spring', x, y, 5, 49);
    this.face = parent.addChild(new Container());
    if (dir === 1) {
      midwayJoint(this.face, art, 'marshal', 0, 0, 39, 39);
      midwayJoint(this.face, art, 'visor', 11, -1, 30, 30).scale.set(0.81);
    } else {
      midwayJoint(this.face, art, 'brawler', 0, 0, 40, 40);
    }
    this.sleeve = midwayJoint(parent, art, 'horn', 0, 0, 0, 27);
    this.sleeve.scale.y = 0.51;
    this.hand = midwayJoint(parent, art, 'fist', 0, 0, 19, 41);
    this.hand.scale.set(0.63, -dir * 0.64);
    this.dust = midwayJoint(parent, art, 'dust', 0, 0, 27, 26);
  }

  frame(height: number, punch: number, hit: number, tier: Tier) {
    const x = this.x - this.dir * hit * 23;
    const y = this.y - height - 15 * hit;
    const dx = x - this.x;
    const dy = y - this.y;
    this.spring.rotation = Math.atan2(dy, dx) + Math.PI * 0.25;
    this.spring.scale.set(Math.sqrt(dx * dx + dy * dy) / 62.23);
    this.face.position.set(x, y);
    this.face.rotation = this.dir * (0.13 * punch - 0.48 * hit);
    this.dust.visible = tier < 2 && hit > 0;
    this.dust.position.set(x + this.dir * 28, y - 10);
    this.dust.scale.set(hit);
    this.dust.rotation = hit * this.dir;
  }

  /** Both springs must settle before a glove can aim for the other cheek. @hot */
  box(rival: Second, reach: number) {
    const { x, y } = this.face;
    const home = x + 22 * this.dir;
    const fistX = home + reach * (rival.face.x - 29 * this.dir - home);
    const fistY = y + 29 + reach * (rival.face.y - 7 * this.dir - y - 29);
    midwayLink(this.sleeve, fistX, fistY, x, y + 32);
    this.hand.position.set(fistX, fistY);
    this.hand.rotation = this.sleeve.rotation;
  }
}

function jab(t: number) {
  return ease.inQuad(t / 0.25) - ease.outQuad((t - 0.39) / 0.45);
}

/** A boxing bell hangs between the gilded cup and the red corner. */
export class NoonDuel {
  readonly view = new Container({ label: 'High Noon Wake' });
  private readonly red: Second;
  private readonly gold: Second;
  private readonly bell: Sprite;

  constructor(art: MidwaySheet) {
    this.red = new Second(this.view, art, 871, 556, 1);
    this.gold = new Second(this.view, art, 984, 516, -1);
    this.bell = midwayJoint(this.view, art, 'bell', 922, 404, 12, 19);
    midwayJoint(this.view, art, 'cushion', 797, 537);
    midwayJoint(this.view, art, 'chalice', 944, 470);
  }

  /** The gong rings at the start of each exchange. A wreck hands control to the two legs. @hot */
  frame(time: number, tier: Tier, w: MidwayWreck | null) {
    const t = time % 4.52;
    const floor = midwayArc(t - 0.25, 0.79);
    const a = jab(t - 1.1) + jab(t - 3.29);
    const b = jab(t - 2.21) + jab(t - 3.29);
    // Fade the idle exchange alone. The first paid punch is shorter than the fade.
    const idle = 1 - (w?.entered ?? 0);
    const red = w?.left.reach ?? 0;
    const gold = w?.right.reach ?? 0;
    const left = Math.max(a * idle, red);
    const right = Math.max(b * idle, gold);
    const lunge = midwayArc(t - 1.33, 0.52) + midwayArc(t - 3.52, 0.46);
    const glare = midwayArc(t - 2.44, 0.52) + midwayArc(t - 3.52, 0.46);
    const hitRed = Math.max(
      glare * idle,
      ease.smoothstep((gold - 0.58) / 0.42),
    );
    const hitGold = Math.max(
      lunge * idle,
      ease.smoothstep((red - 0.58) / 0.42),
    );
    const winding = Math.sin(time * 4.3);
    this.red.frame(82 + 3 * winding + 17 * floor, left, hitRed, tier);
    this.gold.frame(43 - 3 * winding + 16 * floor, right, hitGold, tier);
    this.red.box(this.gold, left);
    this.gold.box(this.red, right);
    const ring = w ? Math.max(floor * idle, w.impact, w.lift) : floor;
    const swing = 0.24 + 0.19 * winding + 0.67 * Math.sin(19 * time) * ring;
    this.crown(swing, w);
  }

  /** Brass buckles before the handle slips. Transfer the pivot to the lip so
   * the marshal can keep boxing with the bell on his cap. @hot */
  private crown(swing: number, w: MidwayWreck | null) {
    const power = w?.power ?? 0;
    const dent = ease.linear(1.125 * power);
    const fall = ease.smoothstep(9 * power - 8);
    const head = this.red.face;
    const x = head.x + 23 * Math.sin(head.rotation);
    const y = head.y - 23 * Math.cos(head.rotation);
    const tilt = head.rotation + 0.55 + 0.14 * (w?.swing ?? 0);
    this.bell.pivot.set(12 + 37 * fall, 19 + 24 * fall);
    this.bell.position.set(
      (922 - 10 * dent) * (1 - fall) + x * fall,
      (404 - 12 * dent) * (1 - fall) + y * fall - 27 * midwayArc(fall, 1),
    );
    this.bell.rotation = (swing + 0.44 * dent) * (1 - fall) + tilt * fall;
    this.bell.scale.set(1 + 0.25 * dent, 1 - 0.2 * dent);
  }
}
