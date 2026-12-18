import { Container, type Sprite } from 'pixi.js';
import { type MinistrySheet, officeJoint } from './pieces';

/** A helical cable from the moving cap to the cabinet. Each sprite connects two pins. */
class Flex {
  private readonly pitches: Sprite[] = [];
  private readonly anchor: Sprite;
  private readonly red: boolean;

  constructor(parent: Container, sheet: MinistrySheet, red: boolean) {
    this.red = red;
    const count = red ? 17 : 14;
    for (let i = 0; i < count; i++) {
      this.pitches.push(officeJoint(parent, sheet, 'coil', 0, 0, 1, 8));
    }
    const x = red ? 1258 : 157;
    const y = red ? 610 : 425;
    this.anchor = officeJoint(parent, sheet, 'socket', x, y, 13, 12);
    this.anchor.scale.set(0.84);
  }

  /** Stretch tight across the desk and curl back under gravity with a delayed traveling kink. @hot */
  follow(x: number, y: number, bend: number, pull: number) {
    const dx = this.anchor.x - x;
    const dy = this.anchor.y - y;
    const sag = this.red ? 32 - 12 * pull : 8;
    const slack = this.red ? 11 : -40;
    const thickness = this.red ? 0.82 - pull * 0.15 : 1;
    let px = x;
    let py = y;
    for (let i = 0; i < this.pitches.length; i++) {
      const link = this.pitches[i];
      if (!link) continue;
      const u = (i + 1) / this.pitches.length;
      const curve = 4 * u * (1 - u);
      const swing = (1 - 2 * u) * bend;
      const nx = x + u * dx + curve * (slack + swing);
      const ny = y + u * dy + curve * (sag - swing);
      const vx = nx - px;
      const vy = ny - py;
      link.position.set(px, py);
      link.rotation = Math.atan2(vy, vx);
      link.scale.set(Math.sqrt(vx * vx + vy * vy) / 22, thickness);
      px = nx;
      py = ny;
    }
  }
}

/** Both handsets pivot on their bottom cap, recessed speaker grilles turning into view on pickup. */
export class OfficeTelephone {
  readonly view = new Container();
  private readonly body = new Container({ label: 'receiver' });
  private readonly flex: Flex;
  private readonly contacts: Sprite[] = [];
  private recoil = 0;
  private readonly color: 'red' | 'black';

  constructor(sheet: MinistrySheet, color: 'red' | 'black') {
    this.color = color;
    const red = color === 'red';
    this.view.label = color + ' line';
    this.flex = new Flex(this.view, sheet, red);
    this.view.addChild(this.body);
    officeJoint(this.body, sheet, color, 0, 0, red ? 30 : 104, red ? 177 : 201);
    if (red) {
      this.contacts.push(
        officeJoint(this.body, sheet, 'speaker', -10, -140, 35, 37),
        officeJoint(this.body, sheet, 'speaker', -14, -22, 35, 37),
      );
    }
  }

  /** Pin the flexible lead after perspective and roll, so it cannot detach on a fast arc. @hot */
  private pose(
    x: number,
    y: number,
    roll: number,
    pull: number,
    recoil: number,
  ) {
    const depth = 1 - 0.26 * pull;
    if (
      this.body.x === x &&
      this.body.y === y &&
      this.body.rotation === roll &&
      this.body.scale.y === depth &&
      this.recoil === recoil
    )
      return;
    this.recoil = recoil;
    const width = depth * (1 - pull * 0.13);
    this.body.position.set(x, y);
    this.body.scale.set(width, depth);
    this.body.rotation = roll;
    const red = this.color === 'red';
    const ax = (red ? 25 : -63) * width;
    const ay = (red ? -22 : -28) * depth;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    this.flex.follow(x + c * ax - s * ay, y + s * ax + c * ay, recoil, pull);
  }

  /** The black line calls from across the street before the desk phone answers. */
  call(ring: number, spring: number) {
    this.pose(
      224 - ring * 4,
      345 - 10 * Math.abs(ring),
      0.14 * ring,
      0,
      19 * spring,
    );
  }

  /** The earpiece turns toward the clerk as the receiver crosses the courtyard. */
  answer(
    ring: number,
    pull: number,
    jump: number,
    arc: number,
    spring: number,
  ) {
    const yaw = pull + 0.22 * Math.abs(ring);
    for (let i = 0; i < this.contacts.length; i++) {
      const grille = this.contacts[i];
      if (!grille) continue;
      grille.scale.set(0.19 + yaw * 0.46, 0.61);
      grille.rotation = i === 0 ? 0.01 : 0.41;
      grille.x = (i === 0 ? -12 : -16) - yaw * 2.8;
    }
    const x = 1150 - 276 * pull + 2 * ring;
    const y = 657 - 40 * pull - jump - 9 * Math.abs(ring);
    this.pose(x, y, 0.15 * ring - 0.23 * pull - 0.58 * arc, pull, spring * 20);
  }
}
