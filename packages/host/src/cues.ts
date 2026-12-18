/**
 * The run's cue planner: every tick, each event's rule of the game's cue
 * table becomes a voice (@kiln/audio#planCue) and the named cues due within
 * CUE_LOOKAHEAD_S are handed to the engine ahead of time.
 */

import {
  type AudioEngine,
  type CueRule,
  type CueTable,
  CUE_LOOKAHEAD_S,
  type EngineContext,
  planCue,
  type VoicePlan,
} from '@kiln/audio';
import {
  type DeepReadonly,
  hashSeed,
  type HapticsPort,
  stream,
} from '@kiln/core';
import type { Placer } from './clock.ts';

/** True when `ev` is the member of the event union whose type is `type`. */
function isType<E extends { readonly type: string }, T extends E['type']>(
  ev: E,
  type: T,
): ev is Extract<E, { readonly type: T }> {
  return ev.type === type;
}

/** The rule `table` has for events of `ev`'s type. */
function ruleOf<S, E extends { readonly type: string }, T extends E['type']>(
  table: CueTable<S, E>,
  ev: Extract<E, { readonly type: T }>,
): CueRule<S, Extract<E, { readonly type: T }>> | undefined {
  const on: CueTable<S, E>['on'] = table.on;
  return on[ev.type];
}

/** Plans the cues of one run's ticks on one engine. */
export class CuePlanner<S, E extends { readonly type: string }> {
  private readonly table: CueTable<S, E>;
  private readonly audio: AudioEngine<EngineContext>;
  private readonly haptics: HapticsPort | null;
  private readonly place: Placer;
  /** The view seed of the level being played, which keys every cue's stream. */
  seed = 0;

  /** A planner for `table` on `audio`; `haptics` buzzes for rules with hapticMs (null: none, as in a replay). */
  constructor(
    table: CueTable<S, E>,
    audio: AudioEngine<EngineContext>,
    haptics: HapticsPort | null,
    place: Placer,
  ) {
    this.table = table;
    this.audio = audio;
    this.haptics = haptics;
    this.place = place;
  }

  /** Plays the cues of tick `tick`'s events, keyed '<type>:<tick>:<index>', then the named cues due ahead. */
  tick(
    tick: number,
    hz: number,
    events: readonly E[],
    s: DeepReadonly<S>,
  ): void {
    const whenS = this.place(tick / hz);
    events.forEach((ev, index) => {
      this.event(ev, ev.type, s, tick, index, whenS);
    });
    this.ahead(tick / hz, s);
  }

  /** Stops the voices not started yet, so they can be planned again: after a rebase, or a death. */
  cancel(): void {
    this.audio.cancel();
  }

  /** Plays the named cue `cue` now, once per `key`. */
  named(cue: string, key: string, s: DeepReadonly<S>): void {
    const plan = this.plan(cue, key, 0, s);
    if (plan !== null) this.audio.play(plan);
  }

  /** Plays the cue of event `ev`, the `index`-th of tick `tick`, and buzzes when its rule says so. */
  private event<T extends E['type']>(
    ev: E,
    type: T,
    s: DeepReadonly<S>,
    tick: number,
    index: number,
    whenS: number,
  ): void {
    if (!isType(ev, type)) return;
    const rule = ruleOf(this.table, ev);
    if (rule === undefined) return;
    const at = { cue: type, key: `${type}:${tick}:${index}`, whenS };
    const plan = planCue(
      rule,
      ev,
      s,
      at,
      stream(this.seed, `cue:${type}`, tick, index),
    );
    if (plan !== null) this.audio.play(plan);
    if (rule.hapticMs !== undefined) this.haptics?.pulse(rule.hapticMs);
  }

  /** The named cues due within CUE_LOOKAHEAD_S of `fromS`, handed to the engine every tick. */
  private ahead(fromS: number, s: DeepReadonly<S>): void {
    const due = this.table.ahead?.(s, fromS, fromS + CUE_LOOKAHEAD_S) ?? [];
    const plans: VoicePlan[] = [];
    for (const cue of due) {
      const plan = this.plan(cue.cue, cue.key, this.place(cue.atS), s);
      if (plan !== null) plans.push(plan);
    }
    this.audio.ahead(plans);
  }

  /** The voice of named cue `cue` at context time `whenS`, drawn from a stream keyed by `key`. */
  private plan(
    cue: string,
    key: string,
    whenS: number,
    s: DeepReadonly<S>,
  ): VoicePlan | null {
    const rule = this.table.named[cue];
    if (rule === undefined)
      throw new RangeError(
        `[AGENT FIX]: the cue table has no named cue ${JSON.stringify(cue)}; add it to CueTable.named or fix the name.`,
      );
    const rng = stream(this.seed, `cue:${cue}`, hashSeed(key));
    return planCue(rule, undefined, s, { cue, key, whenS }, rng);
  }
}
