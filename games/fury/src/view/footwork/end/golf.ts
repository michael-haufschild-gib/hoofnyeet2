import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { Singularity } from '../../fx/singularity';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  endCel,
  type FinaleFrame,
  FinaleScatter,
  propEyes,
} from './stage';

function startTee(width: number) {
  return -Math.min(0.32 * width, width * 0.5 - 111);
}

class Cup {
  readonly root;
  private readonly hole = new Singularity();
  private readonly flag;
  private readonly pennant;

  constructor(layer: Container) {
    this.root = layer.addChild(new Container({ label: 'gravity cup' }));
    this.flag = this.root.addChild(new Container({ label: 'last green' }));
    this.flag.position.set(19, 2);
    this.flag
      .addChild(new Graphics())
      .moveTo(0, 0)
      .lineTo(0, -137)
      .stroke({ color: 0x421a33, width: 11 })
      .moveTo(0, 0)
      .lineTo(0, -137)
      .stroke({ color: 0xffe2a5, width: 6 })
      .circle(0, -139, 8)
      .fill(0xffc533)
      .stroke({ color: 0x401417, width: 3 });
    this.pennant = this.flag
      .addChild(new Graphics())
      .poly([2, 0, 62, 22, 2, 43])
      .fill(0xff3548)
      .stroke({ color: 0x461c37, width: 5, join: 'round' })
      .poly([9, 8, 27, 14, 9, 17])
      .fill(0xffd79e);
    this.pennant.y = -132;
    this.root.addChild(this.hole.view);
  }

  /** Drop the green under the next victim. The second putt hooks the pennant and its owner. @hot */
  pose(f: FinaleFrame) {
    const leave = ease.inQuad((f.age - f.last - 0.36) / 0.38);
    const arrive = ease.outBack((f.age - 0.05) / 0.43);
    const far = f.age > f.first + 0.45;
    const t = f.age - (far ? f.last : f.first);
    const aim = f.aim(far ? 1 : 0);
    const lock =
      ease.smoothstep((t + 0.32) / 0.32) *
      (1 - ease.smoothstep((t - 0.08) / 0.36));
    const stake = Math.min(0.25 * f.w, 233);
    const x = aim ? Math.max(110, Math.min(f.w / 2 - 55, aim.x)) : stake;
    const y = aim ? Math.min(f.floor - 75, aim.y - 22) : f.floor - 68;
    const rise = f.floor * 0.62;
    this.root.position.set(
      stake + (x - stake) * lock,
      rise + (y - rise) * lock,
    );
    const sink = ventImpulse(t, -0.22, 0.04, 0.42);
    const radius = (59 + 14 * sink) * arrive * (1 - leave);
    this.hole.view.rotation = -0.21 + 0.07 * Math.sin(t * 5) - 0.25 * sink;
    this.hole.spin(f.age, radius, Math.max(sink, leave), f.unit);
    this.flag.rotation =
      0.11 * Math.sin(f.age * 14) + 4.4 * leave + 0.23 * sink;
    this.flag.scale.set(arrive * (1 - leave));
    this.pennant.scale.x = 0.91 + 0.12 * Math.sin(f.age * 19);
    this.pennant.skew.y = 0.22 * Math.sin(f.age * 16 + 1.4);
    this.root.visible = arrive > 0 && leave < 1;
  }
}

/** A plaid golfer drives a pair of eyes down the same funnel and follows his second putt. */
export class GalacticGolf extends EndAct {
  private readonly cup;
  private readonly player;
  private readonly club;
  private readonly first;
  private readonly last;
  private readonly scatter;

  constructor(art: FuryArt) {
    super();
    this.cup = new Cup(this.rear);
    this.player = this.rear.addChild(new Container({ label: 'mole golfer' }));
    endCel(art, this.player, 2, 207, 'plaid waistcoat');
    this.club = endCel(art, this.player, 3, 173, 'steel putter');
    this.club.anchor.set(0.35, 0.415);
    this.club.position.set(42, 17);
    [this.first, this.last] = propEyes(art, this.front, 42);
    this.first.label = 'first putt';
    this.last.label = 'second putt';
    this.scatter = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'spark',
      'eye',
      'spark',
      'spark',
    ]);
  }

  /** The iron toe and ball meet before the ball reaches the crowd. @hot */
  private ball(f: FinaleFrame, node: typeof this.first, t: number) {
    node.visible = t >= -0.67 && t < 0.145;
    if (!node.visible) return;
    const u = ease.linear((t + 0.16) / 0.16);
    const sink = ease.linear(t / 0.145);
    const arrive = ease.outCubic((t + 0.67) / 0.25);
    const x = startTee(f.w) + 141;
    const y = f.floor - 17;
    const hole = this.cup.root;
    const bounce = 4 * u * (1 - u);
    node.position.set(
      x + (hole.x - x) * u - 16 * u * (1 - sink),
      y +
        (hole.y - y) * u -
        (149 + 0.11 * (f.h - 500)) * bounce -
        118 * (1 - arrive),
    );
    node.rotation = -1.5 + 9 * u + 5 * sink;
    node.height = (1 - ease.inQuad(sink)) * 43;
    node.width = node.height;
    node.alpha = arrive;
  }

  /** Captured bodies orbit, stretch and taper to a point at the moving centre. @hot */
  override carry(
    guest: Sprite,
    _f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    _at: number,
    place: number,
  ) {
    const cup = this.cup.root;
    const bend = 4 * u * (1 - u);
    const twist = place * 1.42 - 0.32 + u * (5.8 + u * 4);
    const to = ease.outQuad(u);
    guest.position.set(
      x + (cup.x - x) * to + Math.cos(twist) * bend * 81,
      y + (cup.y - y) * to + Math.sin(twist) * bend * 36 - bend * 52,
    );
    guest.rotation = twist * u;
    guest.scale.x *= 1 + 0.47 * bend;
    guest.scale.y *= 1 - 0.46 * bend;
  }

  /** Pull the golfer into the cup only after he has hit the last ball. @hot */
  pose(f: FinaleFrame) {
    const dt = f.age - f.last;
    const second = f.age >= f.first + 0.37;
    const t = second ? dt : f.age - f.first;
    const swing = t + 0.16;
    const arrive = ease.outBack(f.age / 0.36);
    const wind = ventImpulse(swing, -0.5, -0.195, 0);
    const follow = ventImpulse(swing, 0, 0.142, 0.37);
    const trip = ease.inOutCubic((dt + 0.026) / 0.47);
    this.cup.pose(f);
    const cup = this.cup.root;
    const tee = startTee(f.w);
    const turf = f.floor - 127;
    this.player.position.set(
      tee - 184 * (1 - arrive) + (cup.x - tee) * trip,
      turf -
        16 * wind +
        19 * follow +
        (cup.y - turf) * trip -
        (601 + 0.34 * (f.h - 500)) * trip * (1 - trip),
    );
    this.player.alpha = arrive * (1 - ease.smoothstep((trip - 0.89) / 0.11));
    this.player.rotation = -0.32 * wind + 0.17 * follow + trip * 6.2;
    this.player.scale.set(1 - 0.95 * ease.inQuad(trip));
    this.club.rotation = 1.63 * wind - 1.77 * follow + 4.6 * trip;
    this.ball(f, this.first, f.age - f.first);
    this.ball(f, this.last, dt);
    this.scatter.fly(f.held(second ? 1 : 0) ? t : -1, cup.x, cup.y, 127);
  }
}
