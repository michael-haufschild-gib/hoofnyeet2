import type { Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { SwivelChair } from './seat';
import type { RidgeFrame } from './ridge';

const STACK = 5;
const LIFT = 0.48;
const SPAN = 0.43;

class Print {
  readonly page: Sprite;
  private side: Side = 1;
  private stamp = -1;
  private index = -1;
  private posted = false;
  private due: number | null = null;
  private readonly stage;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    this.page = stuntProp(art, 'wrecks', stage.view, 10, 66, 'rear copy');
    this.page.visible = false;
  }

  /** Each hoof has its own copy, even a simultaneous pair from one input frame. */
  eject(time: number, side: Side, index: number) {
    if (this.page.parent !== this.stage.view)
      this.stage.view.addChild(this.page);
    this.side = side;
    this.stamp = time;
    this.index = index;
    this.posted = false;
    this.due = null;
  }

  /** The first sheets make a messy in-tray. The headliner's chair pulls them up in reverse order. @hot */
  private collect(seconds: number, stack: number) {
    const age = seconds - this.stamp;
    const u = ease.linear(age / LIFT);
    const flick = midwayArc(u, 1);
    const squeeze = ease.smoothstep(age / 0.115);
    const x = 103 + this.side * 6;
    const y = 72 - (this.index % STACK) * 5;
    this.page.position.set(
      22 + (x - 22) * u + this.side * flick * 26,
      28 + (y - 28) * u - 71 * flick,
    );
    this.page.rotation = 0.48 * this.side - 1.03 * this.side * flick + 0.87 * u;
    const size = 0.54 * squeeze;
    this.page.scale.set(size * (1 - 0.34 * u), size);
    this.page.skew.x = 0.39 * flick * this.side;
    return stack < STACK || u < 1 || this.due !== null;
  }

  /** @hot */
  private deliver(seconds: number, chair: SwivelChair, at: number) {
    if (seconds >= at + SPAN) {
      this.posted = true;
      chair.catch(at + SPAN);
      this.page.visible = false;
      return;
    }
    const u = ease.linear((seconds - at) / SPAN);
    const { x, y } = chair.bearing;
    const arch = midwayArc(u, 1);
    const pull = 1 - ease.inQuad((u - 0.68) / 0.32);
    this.page.x += (x - this.page.x) * u;
    this.page.y += (y - this.page.y) * u - 112 * arch;
    this.page.rotation += u * (this.side * 4.2);
    this.page.skew.x += arch * Math.sin(u * 8) * 0.65;
    this.page.scale.set((0.3564 + 0.17 * arch) * pull, 0.54 * pull);
    const layer = u > 0.49 ? this.stage.flight : this.stage.view;
    if (this.page.parent !== layer) layer.addChild(this.page);
  }

  /** @hot */
  frame(seconds: number, total: number, chair: SwivelChair) {
    if (this.index < 0 || this.posted) return;
    const behind = total - this.index - 1;
    this.page.visible = this.collect(seconds, behind);
    this.posted = !this.page.visible;
    if (this.posted || chair.ready === null) return;
    this.due ??= Math.max(
      this.stamp + LIFT,
      chair.ready + Math.min(behind, STACK) * 0.069,
    );
    if (seconds >= this.due) this.deliver(seconds, chair, this.due);
  }
}

/** At most two new sheets per leg lock. Hold the last five in the tray in addition to those aloft. */
export class Outbox {
  private readonly forms: Print[] = [];
  private serial = 0;

  constructor(stage: RidgeFrame, art: FuryArt) {
    for (let i = 0; i < 32; i++) this.forms.push(new Print(stage, art));
  }

  get empty() {
    return this.serial === 0;
  }

  print(time: number, side: Side) {
    const sheet = this.forms[this.serial % this.forms.length];
    sheet?.eject(time, side, this.serial++);
  }

  /** @hot */
  frame(seconds: number, chair: SwivelChair) {
    for (let i = 0; i < Math.min(this.serial, this.forms.length); i++)
      this.forms[i]?.frame(seconds, this.serial, chair);
  }
}
