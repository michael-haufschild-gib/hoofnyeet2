import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece } from './pieces';

const NOSE = new Point(39, -270);

function head(art: FuryArt, node: Container, index: number, jaw: Graphics) {
  if (index === 0) {
    const clown = circusPiece(
      art,
      node,
      2,
      'clown head',
      143,
      145,
      [
        35, 33, 124, 4, 234, 3, 245, 103, 202, 127, 194, 139, 179, 191, 171,
        214, 157, 227, 144, 231, 128, 226, 113, 211, 104, 185, 93, 145, 79, 126,
        49, 113,
      ],
    );
    clown.scale.set(0.278);
    jaw.position.set(0.3, -1.3);
    jaw.scale.x = 1.03;
  } else if (index === 1) {
    const star = circusPiece(
      art,
      node,
      9,
      'assistant head',
      147,
      74,
      [
        73, 7, 191, 6, 190, 81, 177, 94, 171, 102, 159, 110, 144, 109, 133, 102,
        128, 93, 119, 93, 115, 83, 106, 82, 98, 84, 84, 75, 74, 62,
      ],
    );
    star.scale.set(0.47);
    jaw.position.set(2, 4.05);
    jaw.scale.x = 0.755;
  } else {
    const boss = circusPiece(
      art,
      node,
      11,
      'barker head',
      155,
      137,
      [
        119, 120, 123, 116, 128, 115, 135, 98, 171, 94, 176, 112, 174, 121, 180,
        123, 181, 129, 180, 140, 185, 140, 189, 137, 187, 145, 182, 149, 174,
        151, 168, 163, 160, 171, 151, 174, 142, 172, 133, 167, 128, 160, 126,
        151, 119, 148, 116, 143, 118, 137,
      ],
    );
    boss.scale.set(0.64);
    jaw.position.set(-2.2, 1);
    jaw.scale.x = 1.05;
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
    this.jaw.pivot.y = -8;
    head(art, this.view, index, this.jaw);
    if (index === 1) this.neck.position.set(3, -3);
    this.view.addChild(this.jaw);
  }

  balance(p: TapeFrame, orb: Container, index: number) {
    const { a, b, c, side, tick: t, u } = p;
    const z = index;
    const k = ease.linear((t - a.tick - z * 3) / (25 + z * 3));
    const hit = z === 2 ? b : c;
    const release = ease.smoothstep(
      (t - hit.tick + (z === 2 ? 17 : 29)) / (z === 2 ? 17 : 29),
    );
    const escape = ease.linear((t - hit.tick - 3) / 42);
    const sway = Math.sin(0.092 * t - z * 0.39);
    const weight = 0.9 + 0.45 * p.headroom;
    const x = orb.x + side * u * (5 + z * 8) * sway;
    const y = orb.y - 138 * orb.scale.y - u * weight * (23 + 47 * z);
    const goal = hit.targets[z === 2 ? 0 : z] ?? hit;
    const homeX = a.x + (x - a.x) * k + side * (z - 1) * 271 * u * k * (1 - k);
    const homeY = a.y + (y - a.y) * k - u * 193 * k * (1 - k);
    this.view.visible = a.held && k > 0 && escape < 1;
    if (!this.view.visible) return;
    this.view.position.set(
      homeX + (goal.x - homeX) * release + side * escape * p.w * 0.48,
      homeY +
        (goal.y - homeY) * release -
        u * 156 * release * (1 - release) -
        u * 451 * escape * (1 - escape),
    );
    const size = u * weight * ease.outQuad(k * 3.6);
    this.view.scale.set(-side * size, size);
    this.view.rotation =
      side * (0.19 * sway - 5.9 * (1 - k) + 6.2 * release + 7 * escape);
    this.view.alpha = 1 - ease.smoothstep((escape - 0.68) / 0.32);
    // Open below the upper teeth, keeping the lip clear of eyes and noses.
    this.jaw.scale.y =
      this.jaw.scale.x * (0.81 + 0.08 * Math.sin(t * 0.31 + z));
    this.jaw.rotation = 0.054 * Math.sin(t * 0.17 + z);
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
    const { u, tick: t, side, a, b, c } = p;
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
    // Without a first catch the seal must juggle the ball itself for the next two blows.
    const target = a.held || t < 113 ? a : t < 171 ? b : c;
    const age = t - target.tick;
    const hit =
      ease.smoothstep((age + 19) / 19) - ease.smoothstep((age - 3) / 17);
    const arc = 4 * hit * (1 - hit);
    const radius = (34 + 8 * p.headroom) * u;
    const y = this.nose.y - radius;
    this.ball.position.set(
      this.nose.x + (target.x - this.nose.x) * hit + side * arc * 66 * u,
      y + (target.y - y) * hit - 65 * arc * u,
    );
    const squash =
      ease.linear((age + 1) / 3) * (1 - ease.outQuad((age - 3) / 8));
    this.ball.scale.set(
      (radius * (1 + 0.34 * squash)) / 138,
      (radius * (1 - 0.29 * squash)) / 138,
    );
    this.ball.rotation = side * (0.099 * t + hit * 2.3);
    for (let i = 0; i < this.heads.length; i++)
      this.heads[i]?.balance(p, this.ball, i);
  }
}
