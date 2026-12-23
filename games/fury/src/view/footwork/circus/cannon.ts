import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece, rigLine, ringBurst } from './pieces';

const MOUTH = new Point(118, -122);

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
    this.crown = left ? new Point(-62, -4) : new Point(54, 7);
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
    for (const pin of this.pins) this.view.addChild(pin.line);
    // The painted suspension threads belong to neither piece once the canopy opens.
    this.owner = circusPiece(
      art,
      this.view,
      11,
      'ringmaster',
      154,
      149,
      [
        0, 88, 78, 87, 81, 78, 86, 70, 92, 69, 98, 66, 106, 69, 111, 74, 113,
        82, 110, 89, 111, 98, 117, 111, 120, 116, 127, 116, 137, 97, 165, 96,
        176, 113, 174, 122, 181, 124, 184, 128, 193, 117, 201, 103, 204, 98,
        205, 88, 212, 82, 223, 79, 232, 86, 237, 98, 248, 110, 288, 110, 288,
        288, 0, 288,
      ],
    );
    this.tube = circusPiece(art, this.view, 10, 'human cannon', 117, 200);
    this.toupee = circusPiece(
      art,
      this.view,
      11,
      'parachute wig',
      154,
      61,
      [
        0, 0, 288, 0, 288, 110, 239, 105, 232, 88, 225, 82, 219, 80, 212, 83,
        207, 88, 204, 97, 201, 97, 188, 87, 174, 83, 165, 79, 145, 76, 127, 76,
        116, 86, 111, 84, 109, 74, 105, 70, 99, 68, 91, 70, 84, 74, 79, 83, 0,
        86,
      ],
    );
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
      const f = ease.smoothstep((t - mark.tick + 14) / 14);
      const skid = ease.linear((t - mark.tick - 3) / 16);
      ball.visible = f > 0 && skid < 1;
      if (!ball.visible) continue;
      ball.position.set(
        this.muzzle.x + (mark.x - this.muzzle.x) * f - p.side * skid * 138 * u,
        this.muzzle.y +
          (mark.y - this.muzzle.y) * f -
          u * 363 * f * (1 - f) +
          u * skid * (296 * skid - 215),
      );
      ball.rotation = -p.side * (f * 6 + skid * 4);
      ball.alpha = 1 - ease.smoothstep((skid - 0.7) / 0.3);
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

  private landing(p: TapeFrame) {
    const { u, side, w, tick: t, c, d } = p;
    const fly = ease.smoothstep((t - 101) / (c.tick - 101));
    const mark = t < d.tick - 40 ? c : d;
    const wind = mark === c ? 20 : 35;
    const stamp =
      ease.smoothstep((t - mark.tick + wind) / wind) -
      ease.smoothstep((t - mark.tick - 3) / 25);
    const bounce = ease.outCubic((t - d.tick - 3) / 30);
    const leave = ease.inQuad((t - d.tick - 22) / 36);
    const x =
      p.cx + side * (w * (0.128 + leave) + 56 * u * Math.sin(t * 0.094));
    const rise = Math.min(215, p.ground / u - 199);
    const y = p.ground - u * (rise + 47 * bounce + 296 * leave * (1 - leave));
    this.owner.visible = fly > 0 && leave < 1;
    const bodyScale = u * (0.41 + 0.26 * fly);
    const spin =
      side *
      (0.19 * Math.sin(t * 0.094) * (1 - stamp) + 1.2 * bounce + 5.12 * leave);
    const dx = 8 * side * bodyScale,
      dy = 130 * bodyScale;
    const foot = mark.targets[0];
    const landX = foot.x - dx * Math.cos(spin) + dy * Math.sin(spin);
    const landY = foot.y - dy * Math.cos(spin) - dx * Math.sin(spin);
    const sx = this.muzzle.x + (x - this.muzzle.x) * fly;
    const sy =
      this.muzzle.y + (y - this.muzzle.y) * fly - 211 * u * fly * (1 - fly);
    this.owner.position.set(
      sx + (landX - sx) * stamp,
      sy + (landY - sy) * stamp,
    );
    this.owner.scale.set(-side * bodyScale, bodyScale);
    this.owner.rotation = spin;
    const squash = ease.outCubic((t - d.tick) / 24);
    this.crush.visible = d.struck && squash > 0 && squash < 1;
    this.crush.position.copyFrom(d.targets[0]);
    this.crush.scale.set(u * squash * 1.68, u * squash * 1.09);
    this.crush.alpha = 1 - squash;
  }

  private parachute(p: TapeFrame) {
    const { u, side, tick: t, c, d } = p;
    const open =
      ease.outCubic((t - c.tick + 5) / 19) -
      ease.inQuad((t - d.tick + 13) / 13);
    const wobble = Math.sin(t * 0.094) * open;
    const loose = ease.linear((t - d.tick - 3) / 51);
    const drift = ease.inQuad((t - d.tick - 22) / 36);
    const tip = this.owner.rotation;
    const bodyScale = this.owner.scale.y;
    const height = 88 * bodyScale + u * 77 * open;
    this.toupee.visible = this.owner.visible;
    this.toupee.position.set(
      this.owner.x +
        height * Math.sin(tip) +
        10 * u * wobble -
        side * p.w * (loose + drift),
      this.owner.y - height * Math.cos(tip) - 212 * u * loose * (1 - loose),
    );
    this.toupee.scale.set(
      -side * (bodyScale + 0.51 * open * u),
      bodyScale + 0.213 * open * u,
    );
    this.toupee.rotation = tip - 0.23 * wobble - side * loose * 10;
    this.toupee.alpha = 1 - ease.smoothstep((loose - 0.78) / 0.22);
    for (const pin of this.pins)
      pin.draw(this.view, this.owner, this.toupee, u, open);
  }

  /** The two cords follow the moving hands and the two independent edges of the wig. */
  draw(p: TapeFrame) {
    p.c.carrier = this.toupee;
    this.swivel(p);
    this.shoot(p);
    this.smoke(p);
    this.landing(p);
    this.parachute(p);
  }
}
