import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';

/** Six untrimmed cells. Only the first three carry whole bodies. */
export type ScrapCell = (index: 0 | 1 | 2 | 3 | 4 | 5) => Texture;

type Plate = readonly [
  edge: number,
  leftPost: number,
  rightPost: number,
  lintel: number,
  freshFloor: number,
  bentFloor: number,
  wreckFloor: number,
];

// Locate the joints on structural seams, clear of the printed covers.
const PLATES: Record<DemolitionTarget, Plate> = {
  trabant: [116, 108, 181, 109, 219, 218, 189],
  challenger: [116, 96, 208, 98, 256, 256, 228],
  orphanage: [108, 96, 192, 119, 284, 284, 258],
  box: [116, 56, 206, 78, 284, 270, 259],
  binder: [110, 53, 224, 35, 284, 284, 284],
  moon: [104, 91, 197, 86, 284, 284, 251],
  planet: [88, 97, 188, 66, 284, 284, 277],
  cabinet: [86, 75, 189, 81, 284, 284, 284],
};

const UNIT = 240 / 288;

/** Own the joint's UVs but never dispose the level's shared texture source. */
export function scrapJoint(
  parent: Container,
  cell: Texture,
  label: string,
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const frame = new Rectangle(
    cell.frame.x + left,
    cell.frame.y + top,
    width,
    height,
  );
  const texture = new Texture({ source: cell.source, frame });
  const sprite = parent.addChild(new Sprite({ texture, label }));
  sprite.once('destroyed', () => texture.destroy(false));
  return sprite;
}

class PanelSet {
  readonly view = new Container();
  private readonly left;
  private readonly right;
  private readonly roof;
  private readonly x1;
  private readonly x2;
  private readonly y;

  constructor(face: Texture, plate: Plate, floor: number) {
    const [, x1, x2, top] = plate;
    const box = this.view;
    box.scale.set(UNIT);
    this.x1 = x1 - 144;
    this.x2 = x2 - 144;
    this.y = top - floor;
    // A pixel under each hinge keeps the background out even on a fractional projection.
    this.left = scrapJoint(box, face, 'left panel', 0, 0, x1 + 1, floor);
    this.left.anchor.set(1, 1);
    this.right = scrapJoint(
      box,
      face,
      'right panel',
      x2 - 1,
      0,
      289 - x2,
      floor,
    );
    this.right.anchor.set(0, 1);
    const waist = scrapJoint(box, face, 'spine', x1, top, x2 - x1, floor - top);
    waist.anchor.set(0, 1);
    waist.x = this.x1;
    this.roof = scrapJoint(box, face, 'roof hinge', x1, 0, x2 - x1, top + 1);
    this.roof.anchor.set(0.5, 1);
  }

  pose(bend: number, left: number, right: number, lift: number) {
    const tuck = bend * 3;
    this.left.x = this.x1 + 1 + tuck + 6 * left;
    this.right.x = this.x2 - 1 - tuck - 6 * right;
    this.left.rotation = bend * 0.016 + left * 0.049;
    this.right.rotation = -bend * 0.016 - right * 0.049;
    this.roof.position.set(
      (this.x1 + this.x2) / 2,
      this.y + 1 + bend * 4 - lift,
    );
    this.roof.rotation = (left - right) * 0.09 + bend * 0.018;
  }
}

class Recoil {
  at = -10;
  power = 0;

  press(time: number, force: number) {
    this.at = time;
    this.power = force;
  }

  displacement(time: number) {
    const t = time - this.at;
    if (t < 0 || t > 0.38) return 0;
    return this.power * Math.exp(-13 * t) * Math.cos(31 * t);
  }
}

/** A planted body with independently folding ends. All kicks, including pairs, contribute. */
export class BreakingShell {
  readonly view = new Container({ label: 'chassis' });
  readonly shadow = new Graphics({ label: 'ground shadow' });
  private readonly whole;
  private readonly bent;
  private readonly wreck;
  private readonly left = new Recoil();
  private readonly right = new Recoil();
  readonly reach: number;
  edge: number;
  bend = 0;
  jolt = 0;
  private broken = -10;
  private force = 0;

  constructor(id: DemolitionTarget, cell: ScrapCell) {
    const plate = PLATES[id];
    this.reach = this.edge = plate[0];
    this.whole = new PanelSet(cell(0), plate, plate[4]);
    this.bent = new PanelSet(cell(1), plate, plate[5]);
    this.view.addChild(this.whole.view, this.bent.view);
    this.wreck = scrapJoint(this.view, cell(2), 'wreck', 0, 0, 288, plate[6]);
    this.wreck.anchor.set(0.5, 1);
    this.wreck.scale.set(UNIT);
    this.shadow
      .ellipse(0, -1, this.reach * 1.03, 12)
      .fill({ color: 0x240c20, alpha: 0.55 });
  }

  hit(time: number, side: Side, hard: boolean, bend: number) {
    const broken = Math.floor(bend) > Math.floor(this.bend);
    const force = (hard ? 1 : 0.7) * (broken ? 1.28 : 1);
    if (broken) {
      this.broken = time;
      this.force = bend >= 4 ? 275 : 155;
    }
    this.bend = bend;
    (side === -1 ? this.left : this.right).press(time, force);
  }

  /** Opposing hits compress both ends without moving the centre of mass sideways. */
  pose(time: number) {
    const left = this.left.displacement(time);
    const right = this.right.displacement(time);
    const age = time - this.broken;
    const jump = Math.max(0, age * (this.force - 955 * age));
    const yaw = (left - right) * 0.035;
    this.jolt = left - right;
    this.edge = this.reach - 2.5 * this.bend - 5 * Math.max(left, right);
    this.view.position.set(this.jolt * 6, -jump - Math.abs(yaw) * this.reach);
    this.view.rotation = yaw;
    this.whole.view.visible = this.bend < 2;
    this.bent.view.visible = this.bend >= 2 && this.bend < 4;
    this.wreck.visible = this.bend >= 4;
    if (this.wreck.visible) return;
    const current = this.whole.view.visible ? this.whole : this.bent;
    current.pose(this.bend, left, right, jump * 0.65);
  }
}
