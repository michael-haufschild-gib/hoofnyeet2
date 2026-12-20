import { Container, type Texture } from 'pixi.js';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { ContactGrid } from '../contact';
import { EndAct, FinaleFrame } from './stage';
import { FinaleCast } from './guests';
/** Reusable playable-box projection, score and cast for the final two families of commands. */
export abstract class FinaleStage {
  readonly view = new Container({ label: 'command stage', visible: false });
  protected readonly art;
  private readonly roles = new Map<FootCode, EndAct>();
  private readonly cast;
  private readonly frame = new FinaleFrame();
  private side: Side = -1;
  private active: EndAct | null = null;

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
    act.view.addChildAt(this.cast.view, 1);
    this.cast.start(code, this.frame, practice);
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
    if (!this.active || !blow) return;
    this.cast.hit(x, y, tall, texture, strike, blow.tick);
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
      f.age !== ageSeconds || f.w !== width / unit || f.h !== height / unit;
    f.w = width / unit;
    f.h = height / unit;
    f.age = ageSeconds;
    this.view.position.set(width / 2, 0);
    this.view.scale.set(-this.side * unit, unit);
    act.view.alpha = 1 - Math.max(0, ageSeconds - f.last - 0.67) / 0.23;
    if (changed) act.pose(f);
    this.cast.perform(f, this.side, unit, act, grid);
    return true;
  }

  /** Interrupt the coda at any frame. A new take can reuse every stage and portrait. */
  stop() {
    if (this.active) this.active.view.visible = false;
    this.active = null;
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
