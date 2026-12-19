import type { Container } from 'pixi.js';
import type { FuryEvent, Side } from '../../sim/types/types';
import type { CastView } from '../cast';
import { laneDepth, laneRise } from '../players/runway';

/** One machine firing on either bank. */
export type Discharge = Extract<FuryEvent, { type: 'gadget' }>;

/**
 * Mark the actual moving joint before a fatal hit removes the actor. A survivor
 * takes the far end along for the ride. The last contact pins the outgoing flash.
 */
export class Sight {
  x = 0;
  y = 0;
  private uid = 0;
  private side: Side = 1;

  mark(ev: Discharge, cast: CastView, layer: Container, span: number) {
    this.uid = ev.target ?? 0;
    this.side = ev.side;
    const depth = laneDepth(span, Math.abs(ev.x));
    this.x = ev.x - ev.side * depth;
    this.y = -64 - laneRise(depth);
    this.follow(cast, layer);
  }

  follow(cast: CastView, layer: Container) {
    if (this.uid && !cast.target(this.uid, this.side, layer, this))
      this.uid = 0;
  }
}
