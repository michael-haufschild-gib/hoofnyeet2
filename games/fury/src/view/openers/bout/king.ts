import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossBout } from '../../../sim/types/fight';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stagePin } from '../first/cameo';
import { ShellArm } from './shell';

type Boxer = Extract<BossBout, { kind: 'box' }>;
const { smoothstep } = ease;

function teeth() {
  const mouth = new Graphics({ label: 'loose dentures' })
    .roundRect(-27, -7, 54, 17, 7)
    .fill(0xeb4269)
    .stroke({ color: 0x2d1128, width: 4 });
  for (let i = 0; i < 5; i++)
    mouth
      .roundRect(-24 + 10 * i, -13 + Math.abs(i - 2), 9, 13, 3)
      .fill(i === 1 ? 0xffc141 : 0xfff8d6)
      .stroke({ color: 0x360f26, width: 2 });
  return mouth;
}

// After the second counter the posed hand still has to come home before the chin drops.
function punching(e: Enemy, b: Boxer) {
  if (b.move !== 'chin') return b.move;
  if (e.count % 4 === 0) return 'upper';
  return e.count % 4 === 3 ? 'low' : 'cross';
}

/** King Bidet fights from the bowl. The elbow folds around the tooth the hoof actually hit. */
export class RoyalGuard {
  private readonly layer = new Container({ label: 'reef boxing' });
  private readonly suit: Container;
  private readonly head: Container;
  private readonly crown: Container;
  private readonly first: Container;
  private readonly second: Container;
  private readonly left: ShellArm;
  private readonly right: ShellArm;
  private readonly leg = new ShellArm('spiked slipper');
  private readonly plate = teeth();
  private wrap = 0;
  private readonly from = new Point(0, -5);
  private readonly at = new Point();

  constructor(art: FuryArt, root: Container, rig: Container) {
    this.suit = stagePin(rig, 'ermine');
    this.head = stagePin(rig, 'moustache');
    this.crown = stagePin(rig, 'crown');
    this.first = stagePin(rig, 'plunger');
    this.second = stagePin(rig, 'pincer');
    const claw = art.headliner('lobster')[4];
    if (!claw) throw new Error('Missing king’s claw');
    this.left = new ShellArm('left hook', claw);
    this.right = new ShellArm('right hook', claw);
    this.layer.addChild(
      this.leg.view,
      this.left.view,
      this.right.view,
      this.plate,
    );
    root.addChild(this.layer);
    this.hide();
  }

  /** Restore the original hands for the arcing entrance and the tumble. */
  hide() {
    this.layer.visible = false;
    this.first.renderable = true;
    this.second.renderable = true;
  }

  private jaw(e: Enemy, tuck: number, tip: number, time: number, hit: number) {
    const since = time - hit;
    const bruise = smoothstep(since / 0.09) * (1 - smoothstep(since / 0.39));
    const dx =
      tuck * (-e.side * (tip - 33) - this.head.x) + e.side * 39 * bruise;
    const dy = tuck * (-143 - this.head.y) - 13 * bruise;
    this.head.x += dx;
    this.head.y += dy;
    this.head.rotation += e.side * tuck * 0.21;
    this.crown.x += dx;
    this.crown.y += dy - 21 * bruise;
    this.crown.rotation -= e.side * bruise * 0.68;
  }

  private spit(e: Enemy, b: Boxer, time: number, lift: boolean) {
    const jab = b.move === 'chin' ? b.changed : e.at;
    const t = ease.linear((time - jab + 0.08) / 0.54);
    const p = this.plate;
    p.visible = lift && t > 0 && t < 1;
    if (!p.visible) return;
    const arc = Math.sin(t * Math.PI);
    p.position.set(53 + 76 * arc - 17 * t, -177 + 98 * t - 63 * arc);
    p.rotation = -0.45 + 7.2 * t;
  }

  private hands(
    e: Enemy,
    b: Boxer,
    time: number,
    edge: number,
    y: number,
    tuck: number,
  ) {
    const active = punching(e, b);
    const low = active === 'low';
    const lifting = active === 'upper';
    const lead = active === 'jab' || lifting ? this.right : this.left;
    const rear = lead === this.left ? this.right : this.left;
    const contact = smoothstep((edge - 42) / 68);
    const rocked = 1 - smoothstep((time - b.hit) / 0.285);
    const turn =
      -0.93 * (1 - contact) + 0.77 * rocked - (lifting ? contact * 0.39 : 0);
    const fold = low || tuck > 0;
    const twist = fold ? -0.72 : turn;
    const { x, y: neck } = this.layer.toLocal(this.from, this.suit, this.at);
    const knuckles = 64 + 8 * rocked;
    const fist = fold ? knuckles : Math.max(knuckles, edge);
    const chin = neck - 16;
    const height = fold ? chin : chin + (y - chin) * contact;
    lead.pose(x + 18, neck, fist, height, twist, 0.86 + 0.69 * rocked);
    const rest = -54 + 28 * contact + 104 * this.wrap;
    rear.pose(
      x - 22,
      neck + 3,
      rest,
      neck - 49 + 21 * rocked + 15 * this.wrap,
      -1.87 + rocked * 0.35 + this.wrap * 1.6,
      0.8,
    );
    const toe = low && !tuck ? Math.max(18, edge) : 18;
    this.leg.pose(x, neck + 67, toe, -31, -0.16, -0.64);
    this.spit(e, b, time, lifting);
  }

  /** The live hold retracts the fist before the stunned face crosses the same line. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    b: Boxer,
    time: number,
    d: number,
    pin: { x: number; y: number },
  ) {
    this.layer.visible = true;
    this.first.renderable = false;
    this.second.renderable = false;
    this.layer.scale.x = -e.side;
    const unseat = time - e.born - 3 * s.grid.beat;
    this.wrap = 1 - smoothstep(Math.abs(unseat - 0.17) / 0.16);
    this.left.band(smoothstep(unseat / 0.24));
    this.right.band(smoothstep(unseat / 0.31));
    const edge = 250 - d;
    const tuck =
      b.move === 'chin'
        ? smoothstep((time - b.changed - 0.14) / 0.23) * smoothstep(edge / 90)
        : 0;
    const low = punching(e, b) === 'low';
    const upper = punching(e, b) === 'upper';
    const y = low ? -31 : upper ? -68 - Math.min(66, edge * 0.39) : -104;
    this.hands(e, b, time, edge, y, tuck);
    this.jaw(e, tuck, edge, time, b.hit);
    const live = tuck ? edge : Math.max(low ? 18 : 64, edge);
    pin.x = -e.side * live;
    pin.y = tuck ? -108 : y;
  }
}
