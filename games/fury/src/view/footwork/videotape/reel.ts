import { Container, Graphics, type Texture } from 'pixi.js';
import { STEP } from '../../../sim/tuning';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { ContactGrid } from '../contact';
import { TapeFrame } from './projection';
import { MovieExtra } from './rushes';

interface Feature {
  readonly view: Container;
  draw(p: TapeFrame): void;
}

/** One set of indexed extras for all the films in a family. */
export class StuntReel {
  readonly view = new Container({ label: 'screening', visible: false });
  private readonly stage = new Container();
  private readonly clip = new Graphics().rect(0, 0, 1, 1).fill(0xffffff);
  private readonly frame = new TapeFrame();
  private readonly extras;
  private readonly bill: Partial<Record<FootCode, Feature>>;
  private active: Feature | undefined;

  constructor(art: FuryArt, bill: Partial<Record<FootCode, Feature>>) {
    this.bill = bill;
    this.view.addChild(this.stage, this.clip);
    this.stage.mask = this.clip;
    for (const film of Object.values(bill)) this.stage.addChild(film.view);
    const cast = this.stage.addChild(new Container());
    const fx = this.stage.addChild(new Container());
    this.extras = Array.from(
      { length: 6 },
      () => new MovieExtra(art, cast, fx, !!bill['LLXRR.LLR']),
    );
  }

  /** A repeat or interruption gets a clean sheet, including the drill. */
  start(code: FootCode, side: Side, practice = false) {
    this.stop();
    this.active = this.bill[code];
    if (!this.active) return;
    this.frame.start(code, side, practice);
    this.active.view.visible = this.view.visible = true;
    this.stage.visible = false;
  }

  /** Multi-target impacts arrive front to back, indexed within each scheduled strike. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    if (!this.active || this.frame.practice) return false;
    const take = this.frame.takes[strike];
    if (!take || take.hits >= take.capacity) return false;
    const extra = this.extras[take.first + take.hits];
    if (!extra) return false;
    if (extra.hit(x, y, tall, texture)) take.loans++;
    take.hits++;
    return true;
  }

  private contacts(width: number, height: number, grid?: ContactGrid) {
    for (const take of this.frame.takes) {
      take.sumX = take.sumY = 0;
      for (let i = 0; i < take.hits; i++) {
        const point = this.extras[take.first + i]?.project(width, height, grid);
        if (!point) continue;
        take.targets[i]?.copyFrom(point);
        take.sumX += point.x;
        take.sumY += point.y;
      }
    }
  }

  /** Project directly from elapsed time. Replaying, skipping and resizing never advance a second clock. */
  draw(age: number, width: number, height: number, grid?: ContactGrid) {
    if (!this.active) return false;
    const tick = age / STEP + 1e-7;
    if (tick >= this.frame.exit) {
      this.stop();
      return false;
    }
    this.stage.visible = width > 0 && height > 0;
    if (!this.stage.visible) return true;
    this.clip.scale.set(width, height);
    if (!this.frame.practice) this.contacts(width, height, grid);
    this.frame.sample(tick, width, height, grid);
    this.active.draw(this.frame);
    for (const take of this.frame.takes) {
      for (let i = 0; i < take.capacity; i++)
        this.extras[take.first + i]?.draw(this.frame, take, i);
    }
    return true;
  }

  /** Release all stop-local images before the crossing releases the cast. */
  stop() {
    if (this.active) this.active.view.visible = false;
    this.active = undefined;
    for (const extra of this.extras) extra.clear();
    this.view.visible = false;
  }
}
