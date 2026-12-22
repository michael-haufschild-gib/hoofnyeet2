import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

const INK = 0x290e22;
const GOLD = 0xffbd16;
const SHELL = 0xff3821;
const RUBY = 0xa81124;
const WHITE = 0xfff2cf;

function shell(shin: boolean) {
  return new Graphics({ label: shin ? 'shin' : 'upper cut' })
    .roundRect(-13, -15, 85, 30, 15)
    .fill(RUBY)
    .stroke({ color: INK, width: 5 })
    .roundRect(-9, -13, 73, 18, 9)
    .fill(SHELL)
    .roundRect(3, -10, 25, 4, 2)
    .fill(0xffae76)
    .circle(64, 0, 13)
    .fill(GOLD)
    .stroke({ color: INK, width: 4 })
    .circle(60, -5, 4)
    .fill(WHITE);
}

function wrap() {
  return new Graphics({ label: 'hand tape' })
    .roundRect(-12, -21, 32, 42, 7)
    .fill(0xfacca3)
    .stroke({ color: INK, width: 5 })
    .roundRect(-9, -20, 28, 26, 6)
    .fill(WHITE)
    .moveTo(-7, 18)
    .lineTo(8, -20)
    .moveTo(7, 18)
    .lineTo(18, -10)
    .stroke({ color: 0x845044, width: 3 })
    .circle(11, 6, 6)
    .fill(GOLD)
    .stroke({ color: INK, width: 3 });
}

function boot() {
  return new Graphics({ label: 'dirty boot' })
    .moveTo(-72, -26)
    .lineTo(-39, -34)
    .quadraticCurveTo(-37, -19, -24, -19)
    .bezierCurveTo(-1, -23, 12, -3, -2, 12)
    .lineTo(-66, 19)
    .closePath()
    .fill(RUBY)
    .stroke({ color: INK, width: 5, join: 'round' })
    .roundRect(-46, -14, 48, 19, 7)
    .fill(SHELL)
    .moveTo(-38, -20)
    .lineTo(-34, -8)
    .moveTo(-27, -20)
    .lineTo(-24, -9)
    .stroke({ color: GOLD, width: 5 })
    .roundRect(-68, 5, 72, 13, 5)
    .fill(INK)
    .roundRect(-20, -13, 13, 5, 2)
    .fill(WHITE)
    .moveTo(-8, 13)
    .lineTo(-12, 24)
    .lineTo(-18, 13)
    .moveTo(-29, 13)
    .lineTo(-34, 24)
    .lineTo(-39, 13)
    .fill(GOLD)
    .stroke({ color: INK, width: 3, join: 'round' });
}

function link(bone: Container, x: number, y: number, dx: number, dy: number) {
  bone.position.set(x, y);
  bone.scale.x = Math.hypot(dx, dy) / 64;
  bone.rotation = Math.atan2(dy, dx);
}

/** Two shell sections meet at the elbow. The striking tip stays put as the joint buckles. */
export class ShellArm {
  readonly view: Container;
  private readonly arm = shell(false);
  private readonly wrist = shell(true);
  private readonly tip = new Container({ label: 'striking edge' });
  private readonly tape = wrap();
  private readonly reach: number;

  constructor(label: string, pincer?: Texture) {
    this.view = new Container({ label });
    this.reach = pincer ? 89 : 54;
    this.view.addChild(this.arm, this.wrist, this.tip);
    if (pincer) {
      // Anchor the leading tooth. The diagonal from that tooth to the ball
      // joint is 270 pixels on the 288px lobster cutting.
      const fist = new Sprite(pincer);
      fist.anchor.set(243 / 288, 34 / 288);
      fist.scale.set(this.reach / 270);
      fist.rotation = Math.PI / 4;
      this.tip.addChild(fist);
    } else this.tip.addChild(boot());
    this.tip.addChild(this.tape);
    this.tape.x = -this.reach + 11;
  }

  /** The loose band tightens around the claw as the other hand pulls away. @hot */
  band(tension: number) {
    this.tape.scale.y = 0.26 + 0.74 * tension;
    this.tape.x = -this.reach + 11 - (1 - tension) * 9;
    this.tape.skew.x = (1 - tension) * 0.48;
  }

  /** Keep motion and contact continuous when a late kick turns the arm back. @hot */
  pose(
    x: number,
    y: number,
    tx: number,
    ty: number,
    turn: number,
    fold: number,
  ) {
    const dx = tx - this.reach * Math.cos(turn) - x;
    const dy = ty - this.reach * Math.sin(turn) - y;
    const bend = Math.sqrt(Math.max(35, 59 * 59 - (dx * dx + dy * dy) / 4));
    const midX = dx * 0.5 - 0.24 * bend;
    const midY = dy * 0.5 + fold * bend;
    link(this.arm, x, y, midX, midY);
    link(this.wrist, x + midX, y + midY, dx - midX, dy - midY);
    this.tip.position.set(tx, ty);
    this.tip.rotation = turn;
    this.tape.rotation = -0.19 * fold;
  }
}
