/**
 * MetronomeProbe: a presenter for host tests, in the shape of design
 * section 3.3's Presenter, that draws nothing and writes down every call it
 * takes. Probes that share a journal show the order the host calls them in;
 * one made with `failOnFrame` throws from that frame, for the host's
 * frame-failure path.
 */

import type { DeepReadonly, FrameContext } from '../../../core/src/index.ts';
import type { MetronomeEvent, MetronomeState } from './sim.ts';

/** One call a probe took: its name, the hook, and the tick it saw. */
export type ProbeCall =
  | {
      readonly probe: string;
      readonly hook: 'tick';
      readonly tick: number;
      readonly inFrame: number;
      /** The types of the tick's events, in order. */
      readonly events: readonly MetronomeEvent['type'][];
    }
  | {
      readonly probe: string;
      readonly hook: 'frame';
      readonly tick: number;
      readonly alpha: number;
    }
  | { readonly probe: string; readonly hook: 'reset'; readonly tick: number }
  | { readonly probe: string; readonly hook: 'layout' | 'dispose' };

/** A presenter that records its calls into `journal`. */
export class MetronomeProbe {
  /** frame() calls so far. */
  frames = 0;

  readonly name: string;
  readonly journal: ProbeCall[];
  private readonly failOnFrame: number | null;

  /**
   * A probe named `name` writing to `journal` (its own by default);
   * frame() throws on call number `failOnFrame` (1 is the first), never
   * when it is null.
   */
  constructor(
    name: string,
    journal: ProbeCall[] = [],
    failOnFrame: number | null = null,
  ) {
    this.name = name;
    this.journal = journal;
    this.failOnFrame = failOnFrame;
  }

  /** A tick the sim stepped: its number, its place in the frame, its events. */
  tick(
    _s: DeepReadonly<MetronomeState>,
    events: readonly MetronomeEvent[],
    t: { readonly tick: number; readonly inFrame: number },
  ): void {
    this.journal.push({
      probe: this.name,
      hook: 'tick',
      tick: t.tick,
      inFrame: t.inFrame,
      events: events.map((event) => event.type),
    });
  }

  /** A display frame: the tick reached and alpha toward the next. */
  frame(_s: DeepReadonly<MetronomeState>, f: FrameContext): void {
    this.frames += 1;
    if (this.frames === this.failOnFrame)
      throw new Error(`${this.name} failed on frame ${this.frames}`);
    this.journal.push({
      probe: this.name,
      hook: 'frame',
      tick: f.tick,
      alpha: f.alpha,
    });
  }

  /** A new layout. */
  layout(): void {
    this.journal.push({ probe: this.name, hook: 'layout' });
  }

  /** The run started over (Again) at `s`. */
  reset(s: DeepReadonly<MetronomeState>): void {
    this.journal.push({ probe: this.name, hook: 'reset', tick: s.tick });
  }

  dispose(): void {
    this.journal.push({ probe: this.name, hook: 'dispose' });
  }
}
