import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { type MinistrySheet, officeJoint } from './pieces';

/** A creased form. Its two leaves share the same center pin as it turns edge on. */
class Form {
  private readonly view = new Container({ label: 'filing' });
  private readonly left: Sprite;
  private readonly right: Sprite;

  constructor(parent: Container, parts: MinistrySheet) {
    parent.addChild(this.view);
    this.left = officeJoint(this.view, parts, 'left leaf', 0, 0, 32, 20);
    this.right = officeJoint(this.view, parts, 'right leaf', 0, 0, 0, 20);
  }

  /** Each upward flick loses speed, then slips edge-first into the neighboring pile. @hot */
  fly(t: number, x: number, y: number, dx: number, dy: number, high: number) {
    this.view.visible = t > 0 && t < 1;
    if (!this.view.visible) return;
    const arc = 4 * t * (1 - t);
    const side = Math.sign(dx);
    const spin = t * Math.PI * 3;
    const fold = Math.sin(spin);
    const roll = Math.cos(1.47 * spin);
    this.view.position.set(
      x + dx * ease.outQuad(t) - 12 * arc * roll,
      y + dy * t * t - arc * (high + roll * 9),
    );
    this.view.rotation = 0.56 * side * (1 - 2 * t) + 0.22 * arc * fold;
    this.view.scale.set(0.47 + 0.2 * arc, 0.61 * fold);
    this.left.skew.y = roll * 0.34;
    this.right.skew.y = -roll * 0.34;
  }
}

// Paper edges, pivots, stroke lengths, and the top corners of the next two in-trays.
const SEALS = {
  rose: [370, 478, 49, 90, 61, -101, 48, 128, 64],
  gold: [1074, 270, 38, 65, 44, -89, 176, 122, 133],
  bronze: [1311, 562, 55, 112, 74, -149, 87, 136, 37],
} as const;

class Seal {
  private readonly handle: Sprite;
  private readonly first: Form;
  private readonly second: Form;
  private readonly data: (typeof SEALS)[keyof typeof SEALS];

  constructor(
    parent: Container,
    sheet: MinistrySheet,
    name: keyof typeof SEALS,
  ) {
    this.data = SEALS[name];
    const [x, y, px, py] = this.data;
    this.first = new Form(parent, sheet);
    this.second = new Form(parent, sheet);
    this.handle = officeJoint(parent, sheet, name, x, y, px, py);
  }

  /** Seconds on either side of the instant the rubber strikes the desk. @hot */
  press(t: number, tier: Tier) {
    const [x, y, , , stroke, x1, y1, x2, y2] = this.data;
    const hoist =
      ease.smoothstep((t + 0.82) / 0.52) - ease.inCubic((t + 0.19) / 0.19);
    const bounce = ease.linear(t / 0.24);
    const lift = stroke * hoist + 7 * bounce * (1 - bounce) * 4;
    this.handle.position.set(x + 5 * hoist, y - lift);
    this.handle.rotation = -0.13 * hoist + 0.03 * Math.sin(Math.PI * bounce);
    this.first.fly(t / 1.49, x - 9, y, x1 + 9, y1, stroke * 1.58);
    this.second.fly(
      tier < 2 ? (t - 0.07) / 1.17 : -1,
      x + 12,
      y,
      x2 - 12,
      y2,
      stroke * 1.1,
    );
  }
}

class Teletype {
  private readonly drum = new Container({ label: 'roller' });
  private readonly teeth: Sprite;
  private readonly rows: Sprite[] = [];
  private readonly sheet: Form;

  constructor(parent: Container, parts: MinistrySheet) {
    const hub = parent.addChild(new Container());
    hub.position.set(432, 591);
    hub.scale.x = 0.49;
    hub.addChild(this.drum);
    officeJoint(this.drum, parts, 'bearing', 0, 0, 25, 26).scale.x = 1 / 0.49;
    this.teeth = officeJoint(parent, parts, 'teeth', 506, 590, 22, 16);
    for (let i = 0; i < 6; i++) {
      this.rows.push(officeJoint(parent, parts, 'ink', 0, 0, 26, 13));
    }
    this.sheet = new Form(parent, parts);
  }

  /** Type across the spool, snap the carriage home and advance the paper one line. @hot */
  feed(t: number) {
    const stroke = t / 0.94;
    const f = stroke - Math.floor(stroke);
    const travel = ease.linear(f / 0.78) - ease.smoothstep((f - 0.78) / 0.22);
    this.teeth.x = 480 + 50 * travel;
    this.teeth.y = 590 + 1.4 * travel;
    const line = Math.floor(stroke) + ease.outQuad((f - 0.76) / 0.24);
    this.drum.rotation = 0.83 * line;
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      if (!row) continue;
      const h = (line * 10 + i * 11) % 66;
      const blank = ease.smoothstep((Math.abs(32 - h) - 2) / 9);
      row.position.set(479 + h * 0.28 + (i % 2) * 45, 557 + h);
      row.scale.set(0.87, blank * Math.min(1, h / 6, (66 - h) / 6));
    }
    this.sheet.fly(((t + 0.61) % 3.76) / 1.8, 500, 559, 188, 57, 109);
  }
}

/** Asynchronous machines flank the landing. The bronze seal answers the judge's gavel. */
export class MinistryPaperwork {
  readonly view = new Container({ label: 'in trays' });
  private readonly bronze: Seal;
  private readonly rose: Seal;
  private readonly gold: Seal;
  private readonly printer: Teletype;

  constructor(parts: MinistrySheet) {
    this.rose = new Seal(this.view, parts, 'rose');
    this.gold = new Seal(this.view, parts, 'gold');
    this.bronze = new Seal(this.view, parts, 'bronze');
    this.printer = new Teletype(this.view, parts);
  }

  /** The two more distant stamps have different gear ratios. */
  frame(time: number, call: number, tier: Tier) {
    this.bronze.press(call - 4.58, tier);
    this.rose.press(((time + 0.33) % 4.82) - 1.59, tier);
    this.gold.press(((time + 1.22) % 5.94) - 1.68, tier);
    this.printer.feed(time);
  }
}
