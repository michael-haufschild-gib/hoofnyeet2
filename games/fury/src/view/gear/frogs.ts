import type { Sprite } from 'pixi.js';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { laneDepth, laneRise } from '../players/runway';
import type { Theatre } from '../supers/weapon';
import type { Discharge } from './sight';
import { pictureOf } from './acts';

/** Keep a falling frog on its strike clock and leave it parked on a frozen frame. */
export class RainFrog {
  readonly view: Sprite;

  constructor(art: FuryArt) {
    this.view = pictureOf(
      art.frame('/arcade/weather.webp', 516, 242, 238, 236),
      64,
    );
  }

  private land(on: Theatre, side: Side, d: number) {
    const { arena, gore, cues, roll, stage } = on;
    const back = laneDepth(stage.layout.span, d);
    const x = side * (d - back);
    const floor = laneRise(back);
    const texture = this.view.texture;
    const squashed = arena.leave(texture, x, 44, 22);
    squashed.y -= floor;
    gore.spray(x, -20 - floor, 0x7ed321, 12, 0);
    cues.play('frog', roll());
  }

  private mark = 0;
  private spin = 0;
  private start = 0;
  private span = 0;
  private side: Side = 1;

  drop(on: Theatre, ev: Discharge, time: number) {
    this.mark = Math.abs(ev.x);
    this.side = ev.side;
    this.start = time;
    this.span = ev.delay;
    this.spin = (on.roll() - 0.5) * 7;
    this.view.visible = true;
    this.place(on, 0);
  }

  private place(on: Theatre, k: number) {
    const back = laneDepth(on.stage.layout.span, this.mark);
    this.view.position.set(
      this.side * (this.mark - back),
      -760 + k * k * (730 - laneRise(back)),
    );
    this.view.rotation = this.spin * (1 - k);
  }

  /** The view's dt can stop short of the simulation's strike time on a busy frame. */
  update(on: Theatre, s: FuryState) {
    if (!this.view.visible) return;
    if (s.phase === 'dead') {
      this.view.visible = false;
      return;
    }
    if (s.time < this.start + this.span) {
      this.place(on, (s.time - this.start) / this.span);
      return;
    }
    this.view.visible = false;
    this.land(on, this.side, this.mark);
  }
}
