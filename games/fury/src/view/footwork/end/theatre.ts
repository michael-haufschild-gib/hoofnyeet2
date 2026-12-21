import { Container, type Texture } from 'pixi.js';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { ContactGrid } from '../contact';
import { EndAct, FinaleFrame } from './stage';
import { FinaleCast } from './guests';

/** Shared projection, score and cast for the pipe, inferno and apocalypse acts. */
export abstract class FinaleStage {
  readonly view = new Container({ label: 'command stage', visible: false });
  protected readonly art;
  private readonly roles = new Map<FootCode, EndAct>();
  private readonly cast;
  private readonly frame = new FinaleFrame();
  private readonly filled: number[] = [];
  private side: Side = -1;
  private active: EndAct | null = null;
  private camera?: ContactGrid;

  constructor(art: FuryArt) {
    this.art = art;
    this.cast = new FinaleCast(art);
    this.view.addChild(this.cast.view);
  }

  protected abstract role(code: FootCode): EndAct | null;

  /** The first press mirrors the whole set, including its working hinges. */
  start(code: FootCode, side: Side, practice = false) {
    this.stop();
    const act = this.roles.get(code) ?? this.role(code);
    if (!act) return;
    if (!this.roles.has(code)) {
      this.roles.set(code, act);
      this.view.addChild(act.view);
    }
    this.active = act;
    this.side = side;
    this.frame.setScore(code);
    this.filled.length = 0;
    act.view.addChildAt(this.cast.view, 1);
    this.cast.start(this.frame, practice);
    this.view.visible = act.view.visible = true;
  }

  /** A live hit is measured at its body centre in CSS pixels from the playfield's top left. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    const blow = this.frame.score.strikes[strike];
    if (!this.active || !blow) return false;
    const n = this.filled[strike] ?? 0;
    if (n === blow.count) return false;
    const taken = this.cast.hit(x, y, tall, texture, strike, blow.tick);
    if (taken) {
      this.filled[strike] = n + 1;
      this.frame.age = -1;
    }
    return taken;
  }

  /** No local clock. The payoff lands on the score even when a display frame skips the backswing. @hot */
  draw(
    ageSeconds: number,
    width: number,
    height: number,
    grid?: ContactGrid,
  ): boolean {
    const act = this.active;
    if (!act) return false;
    const f = this.frame;
    if (ageSeconds >= f.last + 0.9) {
      this.stop();
      return false;
    }
    this.view.visible = width > 0 && height > 0;
    if (!this.view.visible) return true;
    const unit = Math.min(width / 540, height / 500);
    const changed =
      f.age !== ageSeconds ||
      f.w !== width / unit ||
      f.h !== height / unit ||
      this.camera !== grid;
    this.camera = grid;
    f.w = width / unit;
    f.h = height / unit;
    f.age = ageSeconds;
    this.view.position.set(width / 2, 0);
    this.view.scale.set(-this.side * unit, unit);
    act.view.alpha = 1 - Math.max(0, ageSeconds - f.last - 0.67) / 0.23;
    f.begin(unit, -this.side, grid);
    this.cast.prepare(f, this.side, unit, grid);
    if (changed) act.pose(f);
    this.cast.perform(f, act);
    return true;
  }

  /** Interrupt the coda at any frame. A new take can reuse every stage and portrait. */
  stop() {
    if (this.active) this.active.view.visible = false;
    this.active = null;
    this.camera = undefined;
    this.cast.clear();
    this.view.visible = false;
  }

  /** Release owned geometry once, leaving the loader's shared art intact. */
  dispose() {
    if (this.view.destroyed) return;
    this.stop();
    this.view.destroy({ children: true, context: true });
    this.roles.clear();
  }
}
