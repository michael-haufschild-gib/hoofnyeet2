import { Container, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';

const GRAVE = '/art/sprites/grave.webp';
/** Where the reaper waits: right behind the pony, where nobody else stands. */
const POST = -38;
/** World units the reaper stands tall, which is enough to look over a pony. */
const TALL = 172;
/** Where the first grave goes, and how far apart the rest are. */
const PLOT = 152;
const ROW = 40;
/** Most graves put up, however often the level has been lost. */
const PLOTS = 5;

/**
 * Bad signs behind the track. The reaper comes up to watch for as long as the
 * next hit would be the last, and every lost attempt at a level leaves a grave.
 */
export class Omens {
  readonly view = new Container();
  /** True while the pony is one hit from death. */
  dying = false;
  /** Called each time the reaper has come up, with where its head is. */
  onWatch: (x: number, y: number) => void = () => {};
  /** Called when graves go up, with their number and where they stand. */
  onBury: (count: number, x: number, y: number) => void = () => {};
  private readonly art: FuryArt;
  private readonly reaper = new Sprite();
  private readonly graves: Sprite[] = [];
  /** 0..1: how far out of the ground the reaper is. */
  private up = 0;
  private told = false;

  constructor(art: FuryArt) {
    this.art = art;
    this.reaper.anchor.set(0.5, 1);
    this.reaper.tint = 0xd9d2ea;
    this.reaper.visible = false;
    this.view.addChild(this.reaper);
  }

  /** Puts up one grave for each attempt already lost at this level. */
  mark(lost: number) {
    const count = Math.min(PLOTS, lost);
    if (count === this.graves.length) return;
    for (const grave of this.graves.splice(0)) grave.destroy();
    const texture = this.art.get(GRAVE);
    for (let index = 0; index < count; index += 1) {
      const grave = new Sprite(texture);
      grave.anchor.set(0.5, 1);
      const tall = 44 + (index % 2) * 8;
      grave.setSize((tall * texture.width) / Math.max(1, texture.height), tall);
      grave.rotation = (((index * 37) % 7) - 3) * 0.025;
      this.view.addChild(grave);
      this.graves.push(grave);
    }
    if (count > 0) this.onBury(lost, PLOT + ((count - 1) * ROW) / 2, -70);
  }

  private haunt(time: number, dt: number, scroll: number) {
    const reaper = this.reaper;
    this.up += ((this.dying ? 1 : 0) - this.up) * Math.min(1, dt * 2.6);
    reaper.visible = this.up > 0.02;
    if (this.up < 0.2) this.told = false;
    if (!reaper.visible) return;
    if (reaper.texture.width <= 1) reaper.texture = this.art.actor('reaper');
    const texture = reaper.texture;
    reaper.setSize((TALL * texture.width) / Math.max(1, texture.height), TALL);
    reaper.position.set(POST - scroll, -6 + (1 - this.up) * (TALL + 24));
    reaper.rotation = Math.sin(time * 1.3) * 0.045;
    if (this.up < 0.9 || this.told) return;
    this.told = true;
    this.onWatch(reaper.x, -TALL - 10);
  }

  /** Raises or lowers the reaper and keeps the graves where they were dug. */
  update(time: number, dt: number, scroll: number) {
    this.haunt(time, dt, scroll);
    this.graves.forEach((grave, index) => {
      grave.position.set(PLOT + index * ROW - scroll, -5);
    });
  }
}
