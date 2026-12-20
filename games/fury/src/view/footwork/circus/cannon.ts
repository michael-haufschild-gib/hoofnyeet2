import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece, rigLine, ringBurst } from './pieces';

const MOUTH = new Point(118, -122);
const EDGE = [
  52, 87, 75, 87, 84, 71, 102, 65, 113, 71, 115, 82, 145, 73, 178, 79, 201, 92,
  206, 82, 223, 78, 235, 87, 239, 101, 254, 105,
];

function shot() {
  return new Graphics({ label: 'cannonball' })
    .circle(0, 0, 36)
    .fill(0x250b27)
    .circle(-1, -2, 32)
    .fill(0x615079)
    .circle(2, 2, 29)
    .fill(0x302040)
    .ellipse(-11, -19, 12, 7)
    .fill(0xffeac0)
    .poly([
      -12, 8, -3, 4, -1, -6, 5, 3, 15, 4, 8, 10, 11, 20, 1, 15, -9, 20, -7, 11,
    ])
    .fill(0xf8a325);
}

function cord() {
  return new Graphics({ label: 'hair cord' })
    .rect(0, -2.3, 1, 4.6)
    .fill(0x4e1032)
    .rect(0, -1, 1, 2)
    .fill(0xffdd84);
}

class Bridle {
  readonly line = cord();
  private readonly hand: Point;
  private readonly crown: Point;
  private readonly start = new Point();
  private readonly end = new Point();
  constructor(left: boolean) {
    this.hand = left ? new Point(-58, -70) : new Point(66, -61);
    this.crown = left ? new Point(-62, 11) : new Point(54, 17);
  }

  draw(
    stage: Container,
    owner: Container,
    hair: Container,
    u: number,
    opening: number,
  ) {
    this.line.visible = opening > 0;
    if (!this.line.visible) return;
    stage.toLocal(this.hand, owner, this.start);
    stage.toLocal(this.crown, hair, this.end);
    rigLine(this.line, this.start.x, this.start.y, this.end.x, this.end.y, u);
  }
}

/** The second shot stands the gun upright. The owner goes next and his hair gets there first. */
export class HumanCannonbill {
  readonly view = new Container({ label: 'Human Cannonbill', visible: false });
  private readonly tube;
  private readonly owner;
  private readonly toupee;
  private readonly pins = [new Bridle(true), new Bridle(false)];
  private readonly muzzle = new Point();
  private readonly balls;
  private readonly report = ringBurst();
  private readonly crush = ringBurst();

  constructor(art: FuryArt) {
    this.owner = circusPiece(art, this.view, 11, 'ringmaster', 154, 149, [
      0,
      85,
      ...EDGE,
      288,
      111,
      288,
      288,
      0,
      288,
    ]);
    this.tube = circusPiece(art, this.view, 10, 'human cannon', 117, 200);
    for (const pin of this.pins) this.view.addChild(pin.line);
    this.toupee = circusPiece(art, this.view, 11, 'parachute wig', 154, 61, [
      0,
      85,
      ...EDGE,
      288,
      111,
      288,
      0,
      0,
      0,
    ]);
    this.balls = Array.from({ length: 2 }, () => this.view.addChild(shot()));
    this.view.addChild(this.report, this.crush);
  }

  private swivel(p: TapeFrame) {
    const { a, b, tick: t, side, w, u } = p;
    const entry = 1 - ease.outCubic(t / 23);
    const one =
      ease.outCubic((t - a.tick + 12) / 6) -
      ease.smoothstep((t - a.tick + 6) / 16);
    const two =
      ease.outCubic((t - b.tick + 12) / 6) -
      ease.smoothstep((t - b.tick + 6) / 18);
    const turn = ease.smoothstep((t - b.tick) / 31);
    const back = ease.inQuad((t - 112) / 37);
    const exit = ease.linear((t - 106) / 33);
    const spring = one + two;
    this.tube.visible = back < 1;
    this.tube.position.set(
      p.cx + side * (w * (0.272 + 0.62 * entry) + 39 * u * spring),
      p.ground - u * (54 + 43 * turn - 18 * spring),
    );
    this.tube.scale.set(-side * 0.787 * u, 0.787 * u);
    this.tube.rotation = side * (0.09 + 0.18 * spring + turn * 0.79);
    // The passenger keeps his launch point when the empty barrel tumbles offstage.
    this.view.toLocal(MOUTH, this.tube, this.muzzle);
    this.tube.x += side * w * 0.64 * back;
    this.tube.y -= u * 185 * exit * (1 - exit);
    this.tube.rotation += side * exit * 5.2;
  }

  private shoot(p: TapeFrame) {
    const { a, b, tick: t, u } = p;
    for (let i = 0; i < this.balls.length; i++) {
      const ball = this.balls[i];
      if (!ball) continue;
      const mark = i === 0 ? a : b;
      const f = ease.linear((t - mark.tick + 14) / 14);
      ball.visible = f > 0 && t < mark.tick + 2;
      if (!ball.visible) continue;
      ball.position.set(
        this.muzzle.x + (mark.x - this.muzzle.x) * f,
        this.muzzle.y + (mark.y - this.muzzle.y) * f - u * 363 * f * (1 - f),
      );
      ball.rotation = -p.side * f * 6;
      ball.scale.set(0.79 * u);
    }
  }

  private smoke(p: TapeFrame) {
    const { tick: t, a, b, u } = p;
    const fired = t < b.tick - 14 ? a.tick - 14 : t < 101 ? b.tick - 14 : 101;
    const fire = ease.outCubic((t - fired) / 19);
    this.report.visible = fire > 0 && fire < 1;
    this.report.position.copyFrom(this.muzzle);
    this.report.scale.set(fire * 1.37 * u);
    this.report.alpha = 1 - fire;
  }

  private parachute(p: TapeFrame) {
    const { u, side, w, tick: t, c, d } = p;
    const fly = ease.linear((t - 101) / (c.tick - 101));
    const land = ease.inQuad((t - c.tick) / (d.tick - c.tick));
    const open =
      ease.outCubic((t - c.tick + 5) / 19) -
      ease.inQuad((t - d.tick + 13) / 13);
    const wobble = Math.sin(t * 0.094) * open;
    const leave = ease.inQuad((t - d.tick - 12) / 42);
    const x = p.cx + side * (w * leave + 62 * u * wobble);
    const rise = Math.min(215, p.ground / u - 199);
    const y =
      p.ground - u * (rise - (rise - 88) * land + 592 * leave * (1 - leave));
    this.owner.visible = this.toupee.visible = fly > 0 && leave < 1;
    const bodyScale = u * (0.41 + 0.26 * fly);
    this.owner.position.set(
      this.muzzle.x + (x - this.muzzle.x) * fly,
      this.muzzle.y + (y - this.muzzle.y) * fly - 125 * u * fly * (1 - fly),
    );
    this.owner.scale.set(-side * bodyScale, bodyScale);
    const tip = side * (0.19 * wobble + 5.51 * leave);
    this.owner.rotation = tip;
    const height = u * (53 + 77 * open - 38 * land);
    this.toupee.position.set(
      this.owner.x + height * Math.sin(tip) + 10 * u * wobble,
      this.owner.y - height * Math.cos(tip),
    );
    this.toupee.scale.set(
      -side * (bodyScale + 0.51 * open * u),
      bodyScale + 0.213 * open * u,
    );
    this.toupee.rotation = tip - 0.23 * wobble;
    for (const pin of this.pins)
      pin.draw(this.view, this.owner, this.toupee, u, open);
    const squash = ease.outCubic((t - d.tick) / 24);
    this.crush.visible = squash > 0 && squash < 1;
    this.crush.position.set(p.cx, p.ground - 21 * u);
    this.crush.scale.set(u * squash * 2.41, u * squash * 1.49);
    this.crush.alpha = 1 - squash;
  }

  /** The two cords follow the moving hands and the two independent edges of the wig. */
  draw(p: TapeFrame) {
    this.swivel(p);
    this.shoot(p);
    this.smoke(p);
    this.parachute(p);
  }
}
