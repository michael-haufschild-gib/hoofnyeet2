import { Container, Sprite, type Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { PonyView } from '../pony-view';

class Puff {
  readonly view = new Container({ visible: false });
  private readonly drops: Sprite[] = [];
  private at = 0;
  private x = 0;
  private y = 0;
  private side: Side = 1;
  private readonly small: boolean;

  constructor(bubble: Texture, small: boolean) {
    this.small = small;
    for (let i = 0; i < (small ? 4 : 9); i++) {
      const cell = this.view.addChild(new Sprite(bubble));
      cell.label = small ? 'nose bubble' : 'breach bubble';
      cell.anchor.set(0.5);
      cell.visible = false;
      this.drops.push(cell);
    }
  }

  start(x: number, y: number, side: Side, time: number) {
    this.view.visible = true;
    this.x = x;
    this.y = y;
    this.side = side;
    this.at = time;
  }

  private pose(bit: Sprite, i: number, u: number) {
    const speed = this.small ? 168 : 259;
    const spread = this.small ? 16 + i * 2 : 27 + ((i * 47) % 82) - 38;
    const cast = ease.outQuad(u * 2.8) * spread;
    const curl = 11 * Math.sin(u * 8.4 + i * 7) * ease.linear(u * 5);
    bit.position.set(
      this.x + this.side * (cast + curl),
      this.y - speed * u * (0.7 + 0.36 * u),
    );
    const size = this.small ? 0.7 - i * 0.13 : 1.19 - (i % 4) * 0.25;
    bit.scale.set(size * (0.42 + 0.58 * ease.outQuad(u * 7)));
    bit.alpha = 0.94 * (1 - ease.smoothstep((u - 0.67) / 0.33));
  }

  /** The mouth may flip immediately after exhaling. The breath stays in world space. @hot */
  frame(time: number, tier: Tier) {
    if (!this.view.visible) return;
    const age = time - this.at;
    this.view.visible = age < 1.24;
    const thin = this.small ? 2 : 4;
    const count = tier >= 2 ? thin : this.drops.length;
    const lag = this.small ? 0.067 : 0.014;
    for (let i = 0; i < this.drops.length; i++) {
      const bit = this.drops[i];
      if (!bit) continue;
      const u = (age - i * lag) / (0.91 + 0.061 * ((i * 7) % 5));
      bit.visible = i < count && u >= 0 && u < 1;
      if (bit.visible) this.pose(bit, i, u);
    }
  }
}

/** Two independent vents on each flank and a separate trail from the solved muzzle. */
export class FlumeAir {
  private readonly spray: Puff[] = [];
  private readonly breath: Puff[] = [];
  private readonly next = { [-1]: 0, 1: 0 };
  private impact = 0;
  private exhale = 0;
  private last = -1;

  constructor(view: Container, bubble: Texture) {
    for (let i = 0; i < 6; i++) {
      const puff = new Puff(bubble, i < 2);
      view.addChild(puff.view);
      if (i < 2) this.breath.push(puff);
      else this.spray.push(puff);
    }
  }

  hit(x: number, y: number, side: Side, time: number) {
    if (time < this.next[side]) return;
    this.next[side] = time + 0.12;
    this.spray[this.impact]?.start(x, y, side, time);
    this.impact = (this.impact + 1) % this.spray.length;
  }

  breathe(pony: PonyView, time: number, tier: Tier) {
    if (time - this.last < 0.79 || !pony.eye) return;
    const side = pony.view.scale.x < 0 ? -1 : 1;
    const puff = this.breath[this.exhale];
    puff?.start(pony.eye.x + side * 21, pony.eye.y + 12, side, time);
    puff?.frame(time, tier);
    this.last = time;
    this.exhale = (this.exhale + 1) % this.breath.length;
  }

  /** @hot */
  frame(time: number, tier: Tier) {
    for (const puff of this.spray) puff.frame(time, tier);
    for (const puff of this.breath) puff.frame(time, tier);
  }
}
