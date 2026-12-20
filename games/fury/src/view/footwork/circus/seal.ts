import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece } from './pieces';

const NOSE = new Point(39, -270);

function head(art: FuryArt, node: Container, index: number) {
  if (index === 0) {
    const clown = circusPiece(
      art,
      node,
      2,
      'clown head',
      143,
      145,
      [
        43, 28, 239, 17, 244, 114, 205, 133, 179, 225, 143, 236, 112, 217, 82,
        131, 44, 124,
      ],
    );
    clown.scale.set(0.278);
  } else if (index === 1) {
    const star = circusPiece(
      art,
      node,
      9,
      'assistant head',
      147,
      74,
      [
        73, 7, 178, 5, 192, 37, 184, 86, 176, 110, 139, 112, 121, 97, 117, 79,
        70, 89,
      ],
    );
    star.scale.set(0.47);
  } else {
    const boss = circusPiece(
      art,
      node,
      11,
      'barker head',
      155,
      137,
      [117, 90, 178, 86, 192, 122, 189, 160, 161, 177, 127, 165, 112, 140],
    );
    boss.scale.set(0.64);
  }
}

class Screamer {
  readonly view: Container;
  private readonly jaw = new Graphics({ label: 'screaming mouth' })
    .ellipse(0, 3, 10, 11)
    .fill(0x531729)
    .ellipse(0, 3, 8, 9)
    .fill(0x270d25)
    .roundRect(-6, -5, 12, 4, 2)
    .fill(0xfff5bf)
    .ellipse(0, 8, 6, 3)
    .fill(0xfc4d60);
  private readonly neck = new Graphics()
    .ellipse(0, 20, 14, 6)
    .fill(0x77112f)
    .ellipse(0, 21, 12, 4)
    .fill(0xee1639)
    .circle(-6, 27, 3)
    .rect(-9, 20, 6, 7)
    .fill(0xe11237);

  constructor(art: FuryArt, stage: Container, index: number) {
    this.view = stage.addChild(new Container({ label: 'screaming head' }));
    this.view.addChild(this.neck);
    head(art, this.view, index);
    this.view.addChild(this.jaw);
  }

  balance(p: TapeFrame, orb: Container, index: number) {
    const { a, b, c, side, tick: t, u } = p;
    const z = index;
    const k = ease.linear((t - a.tick - z * 3) / (25 + z * 3));
    const hit = z === 2 ? b : c;
    const release = ease.linear(
      (t - hit.tick + (z === 2 ? 17 : 29)) / (z === 2 ? 17 : 29),
    );
    const escape = ease.linear((t - hit.tick) / 45);
    const sway = Math.sin(0.092 * t - z * 0.39);
    const x = orb.x + side * u * (5 + z * 8) * sway;
    const y = orb.y - u * (58 + 46 * z);
    const goal = hit.targets[z === 2 ? 0 : z] ?? hit;
    const homeX = a.x + (x - a.x) * k + side * (z - 1) * 271 * u * k * (1 - k);
    const homeY = a.y + (y - a.y) * k - u * 193 * k * (1 - k);
    this.view.visible = k > 0 && escape < 1;
    if (!this.view.visible) return;
    this.view.position.set(
      homeX + (goal.x - homeX) * release + side * escape * p.w * 0.48,
      homeY +
        (goal.y - homeY) * release -
        u * 156 * release * (1 - release) -
        u * 451 * escape * (1 - escape),
    );
    this.view.scale.set(-side * u, u);
    this.view.rotation =
      side * (0.19 * sway - 5.9 * (1 - k) + 6.2 * release + 7 * escape);
    this.view.alpha = 1 - ease.smoothstep((escape - 0.68) / 0.32);
    this.jaw.position.set(
      z === 1 ? 8 : 0,
      5 + z * 2 + 2.5 * Math.sin(t * 0.31 + z),
    );
    this.jaw.rotation = 0.16 * Math.sin(t * 0.17 + z);
  }
}

/** A bouncing ball collects the whole cast. The top head flies first and the other two follow. */
export class BalancingAct {
  readonly view = new Container({
    label: 'Sealed With A Kick',
    visible: false,
  });
  private readonly seal;
  private readonly ball;
  private readonly heads;
  private readonly nose = new Point();

  constructor(art: FuryArt) {
    this.seal = circusPiece(art, this.view, 0, 'balancing seal', 147, 281);
    this.ball = circusPiece(art, this.view, 1, 'circus ball');
    this.heads = Array.from(
      { length: 3 },
      (_, i) => new Screamer(art, this.view, i),
    );
  }

  /** The stack follows the real nose socket while the flippers stay planted. */
  draw(p: TapeFrame) {
    const { u, tick: t, side, a, c } = p;
    const arrive = 1 - ease.outCubic(t / 29);
    const leave = ease.inQuad((t - c.tick - 5) / 51);
    const lean = Math.sin(t * 0.085);
    const throwUp =
      ease.smoothstep((t - 34) / 15) - ease.smoothstep((t - 63) / 14);
    this.seal.position.set(
      p.cx + side * p.w * (0.287 + 0.51 * arrive + 0.57 * leave),
      p.ground - 46 * u * arrive,
    );
    const size = u * (0.461 + 0.117 * p.headroom);
    this.seal.scale.set(-side * size, size);
    this.seal.rotation = side * (0.116 * lean + 0.38 * throwUp + 0.36 * leave);
    this.view.toLocal(NOSE, this.seal, this.nose);
    const hit =
      ease.linear((t - a.tick + 22) / 22) - ease.linear((t - a.tick) / 25);
    const arc = 4 * hit * (1 - hit);
    const y = this.nose.y - 34 * u;
    this.ball.position.set(
      this.nose.x + (a.x - this.nose.x) * hit + side * arc * 77 * u,
      y + (a.y - y) * hit - 77 * arc * u,
    );
    this.ball.scale.set((34 * u) / 138);
    this.ball.rotation = side * (0.099 * t + hit * 2.3);
    for (let i = 0; i < this.heads.length; i++)
      this.heads[i]?.balance(p, this.ball, i);
  }
}
