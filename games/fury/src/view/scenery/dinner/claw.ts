import { Container, type Sprite } from 'pixi.js';
import { dinnerJoint, type OrbitArt } from './pieces';

/** A flexible, socketed grabber. The arm follows the ship at one end and the crown at the other. */
export class RoyalClaw {
  private readonly socket: Sprite;
  private readonly wrist: Container;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly hose: Sprite[] = [];

  constructor(parent: Container, parts: OrbitArt) {
    for (let i = 0; i < 6; i++)
      this.hose.push(dinnerJoint(parent, parts.frame('cable'), 0, 0, 3, 14));
    this.socket = dinnerJoint(parent, parts.frame('wrist'), 0, 0, 23, 23);
    this.socket.label = 'mount';
    this.socket.scale.set(0.39);
    this.socket.rotation = -Math.PI / 2;
    this.wrist = parent.addChild(
      new Container({ label: 'grabber', scale: 0.64 }),
    );
    this.left = dinnerJoint(
      this.wrist,
      parts.frame('left claw'),
      -11,
      -11,
      50,
      22,
    );
    this.right = dinnerJoint(
      this.wrist,
      parts.frame('right claw'),
      -12,
      10,
      46,
      9,
    );
    dinnerJoint(this.wrist, parts.frame('wrist'), 0, 0, 23, 23);
  }

  /** Each cut segment overlaps its neighbour outside the two pins. @hot */
  private connect(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    bend: number,
  ) {
    const slack = Math.max(0, by - ay) * 0.3;
    const curl = Math.max(-slack, Math.min(slack, bend));
    this.socket.position.set(ax, ay);
    let x = ax;
    let y = ay;
    for (let i = 0; i < this.hose.length; i++) {
      const link = this.hose[i];
      if (!link) continue;
      const u = (i + 1) / this.hose.length;
      const nextX = ax + (bx - ax) * u + 4 * curl * u * (1 - u);
      const nextY = ay + (by - ay) * u;
      const dx = nextX - x;
      const dy = nextY - y;
      link.position.set(x, y);
      link.scale.set(Math.sqrt(dx * dx + dy * dy) / 17, 0.58);
      link.rotation = Math.atan2(dy, dx);
      x = nextX;
      y = nextY;
    }
  }

  /** The gem sits 34 source px from the knuckle, with the hose socket 9 px behind it. @hot */
  reach(
    ship: Sprite,
    x: number,
    y: number,
    angle: number,
    open: number,
    bend: number,
  ) {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    this.wrist.position.set(x + 34 * sin, y - 34 * cos);
    this.wrist.rotation = angle - Math.PI / 2;
    this.left.rotation = 0.1 + 0.42 * open;
    this.right.rotation = -this.left.rotation;
    this.connect(
      ship.x - 17 * Math.sin(ship.rotation),
      ship.y + 17 * Math.cos(ship.rotation),
      x + 43 * sin,
      y - 43 * cos,
      bend,
    );
  }
}
