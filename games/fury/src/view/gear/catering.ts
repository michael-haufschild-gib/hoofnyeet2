import { ease } from '../../../../../packages/core/src/index';
import { DROP_TIME } from '../../sim/gear/gadgets';
import { OPEN_DOOR } from '../../sim/gear/freezer';
import { beforeDeadline } from '../../sim/tuning';
import type { FuryState, Side } from '../../sim/types/types';
import type { CastView } from '../cast';
import { laneDepth, laneRise } from '../players/runway';
import type { Theatre } from '../supers/weapon';
import { ColdCase } from './coldcase';
import { FrogVolley } from './frogs';
import { Sight, type Discharge } from './sight';

/** The freezer stays behind the queue. Flying teeth pass under the pony’s jumping pose. */
export class Catering {
  private readonly on: Theatre;
  private readonly cast: CastView;
  private readonly prop: ColdCase;
  private volley?: FrogVolley;
  private readonly aim = new Sight();
  private mark = 0;
  private land = 0;
  private leaving = 0;
  private facing: Side = 1;
  private opening = false;
  private shot: { start: number; span: number } | null = null;

  constructor(on: Theatre, cast: CastView) {
    this.on = on;
    this.cast = cast;
    const prop = new ColdCase(on.art);
    prop.view.zIndex = -1;
    prop.shot.zIndex = 6;
    on.stage.actors.addChild(prop.view, prop.shot);
    this.prop = prop;
  }

  private place() {
    const depth = laneDepth(this.on.stage.layout.span, Math.abs(this.mark));
    const { view, shot } = this.prop;
    view.position.set(
      this.mark - Math.sign(this.mark) * depth,
      -laneRise(depth),
    );
    shot.position.copyFrom(view.position);
  }

  stage(ev: Discharge, time: number) {
    if (ev.target === undefined) {
      this.mark = ev.x;
      this.land = time + ev.delay;
      this.opening = true;
      this.leaving = 0;
      this.shot = null;
      this.facing = ev.side === 1 ? -1 : 1;
      this.volley?.clear();
      this.prop.stock(this.on.art, !!ev.frogs);
      if (ev.frogs) {
        this.volley ??= new FrogVolley(this.on, this.prop.door);
        this.volley.load(ev.frogs, this.facing, time);
      }
      this.on.cues.play('fridge-fall');
      return;
    }
    this.place();
    this.shot = { start: time, span: ev.delay };
    const { stage } = this.on;
    this.aim.mark(ev, this.cast, stage.actors, stage.layout.span);
    this.facing = this.aim.x < this.prop.view.x ? -1 : 1;
    this.on.cues.play('glove-boing');
  }

  private bite(time: number) {
    if (!this.shot) return;
    const { start, span } = this.shot;
    const k = beforeDeadline(time, start + span)
      ? ease.linear((time - start) / span)
      : 1;
    const { view } = this.prop;
    const { stage } = this.on;
    this.aim.follow(this.cast, stage.actors);
    this.prop.pose(
      'fire',
      k,
      this.aim.x - view.x,
      this.aim.y - view.y,
      this.facing,
    );
    if (k >= 1) {
      this.shot = null;
      this.on.cues.play('beans-squish', this.on.roll());
    }
  }

  /** stepBossPhase cancels the remaining strikes after the winning tick.
   * A capped display frame can straddle both the winning hit and a cancelled one. */
  private settle(s: FuryState) {
    const end = s.phase === 'clear' ? s.since : s.time;
    this.volley?.update(end, this.prop.view);
    if (s.phase !== 'clear') return;
    this.volley?.clear();
    if (this.shot && beforeDeadline(end, this.shot.start + this.shot.span))
      this.shot = null;
  }

  update(s: FuryState, dt: number) {
    if (!this.mark) return;
    if (
      s.phase === 'dead' ||
      (s.phase === 'clear' && beforeDeadline(s.since, this.land))
    )
      return this.clear();
    this.place();
    const age = s.time - this.land;
    if (beforeDeadline(s.time, this.land))
      return this.prop.pose(
        'fall',
        ease.linear(1 + age / DROP_TIME),
        this.facing,
        0,
      );
    if (this.opening) {
      this.opening = false;
      this.on.cues.play('fridge-land');
    }
    this.settle(s);
    if (this.shot) return this.bite(s.time);
    if (age < OPEN_DOOR)
      return this.prop.pose('land', age / OPEN_DOOR, this.facing, 0);
    if (s.freezer)
      return this.prop.pose('wait', age - OPEN_DOOR, this.facing, 0);
    this.leaving += dt;
    this.prop.pose('leave', ease.linear(this.leaving / 0.24), this.facing, 0);
    if (this.leaving >= 0.24) this.clear();
  }

  clear() {
    this.volley?.clear();
    this.shot = null;
    this.mark = 0;
    this.prop.view.visible = false;
    this.prop.shot.visible = false;
  }
}
