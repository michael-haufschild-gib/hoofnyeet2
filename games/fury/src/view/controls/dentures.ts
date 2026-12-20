import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { SPECIAL_TEETH } from '../../sim/types/special';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';

const FLIGHT = 0.25;
const SCATTER = 0.31;
const MID = (SPECIAL_TEETH - 1) / 2;
const EMPTY = 0xa65bb6;

/** Partial teeth count each landed kick. Keep the full grin until the player fires. */
export class Dentures extends Container {
  private readonly gums = new Graphics();
  private readonly lip = new Graphics();
  private readonly teeth: Sprite[] = [];
  private readonly shade = new Sprite();
  private readonly crops: Texture[] = [];
  private readonly art: FuryArt;
  private cost = 0;
  private seen = -1;
  private side: Side = 1;
  private pitch = 0;
  private left = 0;

  constructor(art: FuryArt) {
    super();
    this.art = art;
    const texture = art.common('carnage/tooth');
    this.socketStrip();
    this.addChild(this.gums);
    for (let i = 0; i < SPECIAL_TEETH; i += 1) {
      const tooth = this.addChild(new Sprite(texture));
      tooth.anchor.set(0.5);
      this.teeth.push(tooth);
    }
    this.shade.label = 'unfilled teeth';
    this.shade.tint = EMPTY;
    this.addChild(this.shade, this.lip);
  }

  private get parts() {
    return this.cost / SPECIAL_TEETH;
  }

  private reprice(cost: number) {
    this.cost = cost;
    this.seen = -1;
    this.left = 0;
    this.crops.length = 0;
    const texture = this.art.common('carnage/tooth');
    // One cropped overlay follows the active socket, even in flight. No masks or extra passes.
    for (let part = 1; part < this.parts; part++) {
      const x = (part * texture.width) / this.parts;
      this.crops.push(
        this.art.frame(
          '/art/carnage/tooth.webp',
          x,
          0,
          texture.width - x,
          texture.height,
        ),
      );
    }
  }

  /** Never replay the hits from an earlier checkpoint or from a refunded move. */
  setCharge(
    amount: number | null,
    side: Side | null,
    x: number,
    y: number,
    pitch: number,
    cost: number,
  ) {
    if (this.cost !== cost) this.reprice(cost);
    const value = amount ?? -1;
    const casting = amount === null;
    if (value !== this.seen) this.receive(value, side);
    this.visible = !casting || this.left > 0;
    this.shade.visible = value % this.parts > 0;
    this.gums.visible = !casting;
    this.lip.visible = value === this.cost;
    if (!this.visible) return;
    this.position.set(x, y);
    if (this.pitch !== pitch) {
      this.pitch = pitch;
      this.gums.scale.set(pitch);
      this.lip.scale.set(pitch);
    }
    for (const [i, tooth] of this.teeth.entries()) {
      const k = i - MID;
      tooth.tint = casting || i * this.parts < value ? 0xffffff : EMPTY;
      tooth.position.set(k * pitch, -k * k * pitch * 0.025);
      tooth.rotation = -0.09 * k;
      tooth.setSize(pitch * 0.88, pitch * 1.09);
    }
    this.alignShade();
  }

  private alignShade() {
    if (!this.shade.visible) return;
    const tooth = this.teeth[Math.floor(this.seen / this.parts)];
    if (!tooth) return;
    this.shade.position.copyFrom(tooth.position);
    this.shade.rotation = tooth.rotation;
    this.shade.scale.copyFrom(tooth.scale);
  }

  private receive(amount: number, side: Side | null) {
    const earned = side !== null && this.seen >= 0 && amount > this.seen;
    const spent = amount < 0 && this.seen === this.cost;
    this.left = earned ? FLIGHT : 0;
    if (spent) this.left = SCATTER;
    const part = amount % this.parts;
    const crop = this.crops[part - 1];
    if (crop) {
      this.shade.texture = crop;
      // Keep the full tooth's pivot so the unfilled edge follows its spin.
      this.shade.anchor.set((this.parts / 2 - part) / (this.parts - part), 0.5);
    }
    this.seen = amount;
    if (side !== null) this.side = side;
  }

  private socketStrip() {
    const w = SPECIAL_TEETH * 0.5 + 0.15;
    this.gums
      .roundRect(-w, -0.67, 2 * w, 1.4, 0.51)
      .fill(0xba4977)
      .roundRect(-w, -0.73, 2 * w, 1.33, 0.52)
      .fill(0x300f38)
      .stroke({ color: 0x210e21, width: 0.12 })
      .roundRect(-w + 0.3, -0.69, 2 * w - 0.6, 0.18, 0.09)
      .fill(0x7d1746);
    // Five loose teeth grow a lower jaw as soon as the bank is full.
    this.lip
      .moveTo(-2.59, -0.11)
      .quadraticCurveTo(-2.1, 0.36, -1.46, 0.13)
      .quadraticCurveTo(-1, 0.43, -0.51, 0.2)
      .quadraticCurveTo(0, 0.46, 0.51, 0.2)
      .quadraticCurveTo(1, 0.43, 1.46, 0.13)
      .quadraticCurveTo(2.1, 0.36, 2.59, -0.11)
      .bezierCurveTo(2.65, 1.24, -2.65, 1.24, -2.59, -0.11)
      .fill(0xf53c55)
      .stroke({ color: 0x210e21, width: 0.13, join: 'round' })
      .moveTo(-1.68, 0.41)
      .quadraticCurveTo(-1.24, 0.6, -0.62, 0.6)
      .stroke({ color: 0xffb4aa, width: 0.15, cap: 'round' });
  }

  /** Recompute the arc from the live pad boxes so a phone can turn mid-kick. */
  advance(layout: Layout, dt: number) {
    if (!this.left) return;
    this.left = Math.max(0, this.left - dt);
    if (this.seen < 0) {
      this.scatter(layout);
      return;
    }
    const socket = Math.floor((this.seen - 1) / this.parts);
    const tooth = this.teeth[socket];
    if (!tooth) return;
    const { L, S, R } = layout.pads;
    const origin = this.side === -1 ? L : R;
    const k = socket - MID;
    const x = k * this.pitch;
    const y = -k * k * this.pitch * 0.025;
    const dx =
      origin.x + origin.w * (0.5 - this.side * 0.26) - S.x - this.x - x;
    const dy = origin.y + origin.h * 0.8 - S.y - this.y - y;
    const t = this.left / FLIGHT;
    const arc = t * (1 - t);
    tooth.position.set(x + dx * t, y + dy * t - arc * S.h * 1.85);
    tooth.rotation = -0.09 * k + this.side * t * Math.PI * 2;
    const wide = this.pitch * (0.88 + arc * 2);
    tooth.setSize(wide, wide * 1.24);
    this.alignShade();
  }

  /** How much of the key is free after the teeth leave their sockets. */
  get clearance() {
    return ease.smoothstep((0.76 - this.left / SCATTER) / 0.61);
  }

  private scatter(layout: Layout) {
    this.visible = this.left > 0;
    if (!this.visible) return;
    const fall = 1 - this.left / SCATTER;
    const { h, w } = layout.pads.S;
    for (let i = 0; i < this.teeth.length; i += 1) {
      const tooth = this.teeth[i];
      if (!tooth) continue;
      const k = i - MID;
      tooth.position.set(
        k * (this.pitch + w * fall * 0.13),
        h * fall * (2.8 * fall - 1.85 + Math.abs(k) * 0.33),
      );
      tooth.rotation = fall * (4 * k - this.side);
    }
  }
}
