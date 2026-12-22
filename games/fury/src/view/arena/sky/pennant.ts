import { Container, Graphics } from 'pixi.js';
import type { FuryArt } from '../../art';
import { boardLine } from '../sign';
import { AirFreight } from './freight';

const INK = 0x271027;
const PAPER = 0xfff3d6;

function cord() {
  return new Graphics()
    .moveTo(0, 0)
    .lineTo(1, 0)
    .stroke({ color: INK, width: 2.6 });
}

/** One flexible span. The tow end is stitched to the pilot, the far edge can catch a turning axle. */
export class Pennant {
  readonly view = new Container({ label: 'air mail' });
  private readonly rope = cord();
  private readonly lead = cord();
  private readonly cloth = new Container({ label: 'banner' });
  private readonly paper = new Graphics();
  readonly print = boardLine(16, INK, 0);
  readonly freight = new AirFreight();
  width = 0;

  constructor() {
    this.cloth.addChild(this.paper, this.print, this.freight.view);
    this.view.addChild(this.rope, this.lead, this.cloth);
  }

  unload() {
    if (this.print.visible) this.print.unload();
    this.freight.clear();
  }

  advert(line: string, art: FuryArt) {
    const paper = !this.freight.load(art);
    this.paper.visible = paper;
    this.print.visible = paper;
    if (!paper) {
      this.width = this.freight.width;
      return;
    }
    this.print.text = line;
    this.width = this.print.width + 26;
    const half = this.width / 2;
    this.paper
      .clear()
      .roundRect(-half, -15, this.width, 30, 4)
      .fill(PAPER)
      .roundRect(-half, -15, this.width, 30, 4)
      .stroke({ color: INK, width: 3 })
      .rect(-half + 4, -12, 3, 24)
      .rect(half - 7, -12, 3, 24)
      .fill(0xe64236);
  }

  /** The leader takes up the hitch's vertical travel so tumbling cargo stays in its own lane. */
  carry(x: number, y: number, dx: number) {
    this.view.position.set(x, y);
    this.lead.visible = false;
    this.rope.rotation = Math.atan2(-y, dx * 33);
    this.rope.scale.x = Math.hypot(33, y);
    this.cloth.visible = true;
    this.cloth.position.set(dx * (33 + this.width / 2), -y);
    this.cloth.rotation = 0;
    this.cloth.scale.set(1);
    this.freight.view.scale.x = -dx;
  }

  /** World rotation is free. The sponsor insists the lettering always reads left to right. */
  stretch(x: number, y: number, endX: number, endY: number, lift: number) {
    this.view.position.set(x, y);
    // A high axle catches the cord. Keep the lettering below the running commentary.
    const fold =
      Math.sign(endX - x) * Math.min(lift * 0.76, Math.abs(endX - x) * 0.32);
    const dx = endX - x - fold;
    const dy = endY - y + lift;
    this.lead.visible = lift > 0;
    if (this.lead.visible) {
      this.lead.position.set(dx, dy);
      this.lead.scale.x = Math.sqrt(fold * fold + lift * lift);
      this.lead.rotation = Math.atan2(-lift, fold);
    }
    const distance = Math.sqrt(dx * dx + dy * dy);
    const span = Math.min(this.width, Math.max(0, distance - 26));
    const tow = distance - span;
    const angle = Math.atan2(dy, dx);
    this.rope.rotation = angle;
    this.rope.scale.x = tow;
    this.cloth.visible = span > 1;
    if (!this.cloth.visible) return;
    const mid = (tow + span / 2) / distance;
    this.cloth.position.set(dx * mid, dy * mid);
    this.cloth.rotation = dx < 0 ? angle - Math.PI : angle;
    this.freight.view.scale.x = dx < 0 ? 1 : -1;
    this.cloth.scale.set(span / this.width, Math.min(1, span / 23));
  }
}
