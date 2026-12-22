/**
 * The host's lifecycle as a pure table: what each page, device and run
 * event does to a run's state, and the effects the run then carries out
 * in order (design §3.2, hostReducer rows).
 */

import type { LifecycleEvent, PauseReason, Visibility } from '@kiln/core';
import type { AudioState } from '@kiln/audio';
import type { RenderEvent } from '@kiln/render';
import type { Outcome, SettleWhy } from './game.ts';
import type { FailKind, RunStatus } from './status.ts';

/** What a run is doing: loading its level, playing it, done with it, or failed. */
export type HostPhase = 'loading' | 'running' | 'ended' | 'failed';

/** A failed run's error, whether Retry may help, and the error for logs. */
export interface HostFailure {
  readonly error: FailKind;
  readonly retry: boolean;
  readonly detail: string;
}

/** What the reducer knows of a run and its page. */
export interface HostState {
  readonly phase: HostPhase;
  /** Why the run is paused; empty while it plays. */
  readonly reasons: readonly PauseReason[];
  readonly page: Visibility;
  readonly gpu: 'ready' | 'lost' | 'failed';
  readonly failure: HostFailure | null;
}

/** A run that has started loading, on a visible page with a drawing GPU. */
export const INITIAL_HOST: HostState = Object.freeze({
  phase: 'loading',
  reasons: Object.freeze([]),
  page: 'visible',
  gpu: 'ready',
  failure: null,
});

/** What the page and the devices report. */
export type PlatformEvent =
  | { readonly type: 'life'; readonly event: LifecycleEvent }
  | { readonly type: 'audio'; readonly state: AudioState }
  | { readonly type: 'gpu'; readonly event: RenderEvent }
  /** The Runner paused itself on a stall. */
  | { readonly type: 'stall' };

/** What the run and its player ask. */
export type HostCommand =
  | { readonly type: 'pause' | 'resume'; readonly reason?: 'user' | 'loading' }
  | { readonly type: 'restart' }
  | { readonly type: 'loaded'; readonly audio?: AudioState }
  | { readonly type: 'outcome'; readonly outcome: Outcome }
  | ({ readonly type: 'fail' } & HostFailure);

/**
 * What the run carries out, in order: pause or resume the Runner, suspend
 * or resume audio (inside the gesture that resumes), bank the run, flush
 * the save, write the resume record ('unclean': a level is live; 'clean':
 * the page left on purpose; 'clear': nothing to offer), check the GPU and
 * audio after a back-forward restore, stop drawing and sound after a
 * failure, or move the screen flow.
 */
export type HostEffect =
  | { readonly type: 'pause'; readonly reason: PauseReason }
  | { readonly type: 'resume' | 'flush' | 'check' | 'stop' }
  | { readonly type: 'audio'; readonly to: 'suspend' | 'resume' }
  | { readonly type: 'settle'; readonly why: SettleWhy }
  | { readonly type: 'token'; readonly to: 'unclean' | 'clean' | 'clear' }
  | { readonly type: 'flow'; readonly event: 'end' | 'again' };

/** A state and the effects that lead there. */
export type HostStep = readonly [HostState, readonly HostEffect[]];

const SUSPEND: HostEffect = { type: 'audio', to: 'suspend' };
const FLUSH: HostEffect = { type: 'flush' };
const WAKE: HostEffect = { type: 'audio', to: 'resume' };

/** The first real pause also suspends audio, even during a wait for assets. */
function pauseFor(s: HostState, reason: PauseReason): HostStep {
  if (s.phase !== 'running' || s.reasons.includes(reason)) return [s, []];
  const pause: HostEffect = { type: 'pause', reason };
  const reasons = [...s.reasons, reason];
  const suspend =
    reason !== 'loading' && s.reasons.every((held) => held === 'loading');
  return [{ ...s, reasons }, suspend ? [pause, SUSPEND] : [pause]];
}

/**
 * The page hid ('hidden') or is being left ('pagehide'): pause, bank,
 * store, write the resume record. A pagehide marks the exit clean in every
 * phase, so a page left after a failure or during a load counts no crash.
 */
function hide(s: HostState, to: 'unclean' | 'clean'): HostStep {
  const hidden: HostState = { ...s, page: 'hidden' };
  const token: HostEffect = { type: 'token', to };
  const left: readonly HostEffect[] = to === 'clean' ? [token] : [];
  // A visible or restored event may arrive before the Runner exists to pause.
  if (s.phase === 'loading') return [{ ...hidden, reasons: ['hidden'] }, left];
  if (s.phase === 'ended') return [hidden, [SUSPEND, FLUSH, ...left]];
  if (s.phase !== 'running') return [hidden, left];
  if (s.reasons.includes('hidden')) return [hidden, [FLUSH, token]];
  const [paused, effects] = pauseFor(hidden, 'hidden');
  const banked: HostEffect = { type: 'settle', why: 'hidden' };
  return [paused, [...effects, banked, FLUSH, token]];
}

/** A lifecycle change; a shown page stays paused until Run.resume. */
function life(s: HostState, event: LifecycleEvent): HostStep {
  switch (event) {
    case 'hidden':
      return hide(s, 'unclean');
    case 'pagehide':
      return hide(s, 'clean');
    case 'blur':
      return pauseFor(s, 'blur');
    case 'visible':
      return [{ ...s, page: 'visible' }, []];
    case 'restored':
      return [{ ...s, page: 'visible' }, [{ type: 'check' }]];
    case 'focus':
      return [s, []];
  }
}

/** The run fails: a live one is banked and stored first; drawing and sound stop. */
function fail(s: HostState, failure: HostFailure): HostStep {
  if (s.phase === 'failed') return [s, []];
  const failed: HostState = { ...s, phase: 'failed', failure };
  if (s.phase !== 'running') return [failed, [{ type: 'stop' }]];
  const banked: HostEffect = { type: 'settle', why: 'quit' };
  return [failed, [banked, FLUSH, { type: 'stop' }]];
}

/** The render host's news: a loss pauses, a restore leaves the run paused, a failure fails it. */
function gpu(s: HostState, event: RenderEvent): HostStep {
  if (event === 'lost') return pauseFor({ ...s, gpu: 'lost' }, 'context-lost');
  if (event !== 'failed') return [{ ...s, gpu: 'ready' }, []];
  const detail = 'the GPU failed twice within a minute';
  return fail({ ...s, gpu: 'failed' }, { error: 'gpu', retry: false, detail });
}

/** An asset completion cannot wake the device or release a later pause. */
function wake(s: HostState, reason: 'user' | 'loading' = 'user'): HostStep {
  if (s.phase !== 'running' || s.reasons.length === 0) return [s, []];
  // Pictures can finish behind a player pause, even in a background tab.
  if (s.reasons.includes('loading') !== (reason === 'loading')) return [s, []];
  if (reason === 'loading' && s.reasons.length > 1) {
    const reasons = s.reasons.filter((held) => held !== 'loading');
    return [{ ...s, reasons }, []];
  }
  if (s.page !== 'visible' || s.gpu !== 'ready') return [s, []];
  const resume: HostEffect = { type: 'resume' };
  return [
    { ...s, reasons: [] },
    reason === 'loading' ? [resume] : [WAKE, resume],
  ];
}

/** A device may have been interrupted before the run could listen for it. */
function loaded(s: HostState, audio: AudioState | undefined): HostStep {
  if (s.phase !== 'loading') return [s, []];
  const running: HostState = { ...s, phase: 'running', reasons: [] };
  const token: HostEffect = { type: 'token', to: 'unclean' };
  const hidden = s.page === 'hidden' || s.reasons.includes('hidden');
  if (!hidden && audio !== 'interrupted') return [running, [token]];
  const [paused, effects] = pauseFor(
    running,
    hidden ? 'hidden' : 'audio-interrupted',
  );
  return [paused, [token, ...effects]];
}

/** A sim event's outcome: bank it; a death or the final level ends the run. */
function outcome(s: HostState, o: Outcome): HostStep {
  if (s.phase !== 'running') return [s, []];
  const why: SettleWhy = o === 'death' ? 'death' : 'level';
  const banked: HostEffect = { type: 'settle', why };
  if (o === 'level') return [s, [banked, { type: 'token', to: 'unclean' }]];
  const end: HostEffect[] = [FLUSH, { type: 'token', to: 'clear' }];
  return [
    { ...s, phase: 'ended' },
    [banked, ...end, { type: 'flow', event: 'end' }],
  ];
}

/**
 * Again: the run loads its level anew, a failed one only when Retry may
 * help. Audio resumes inside the gesture that asked, whatever stopped it
 * (a pause, a hide on the result screen, the platform): the run resumes a
 * suspended or interrupted device.
 */
function restart(s: HostState): HostStep {
  if (s.phase === 'failed' && s.failure?.retry !== true) return [s, []];
  const again: HostState = {
    ...s,
    phase: 'loading',
    reasons: [],
    failure: null,
  };
  // A manual restart abandons a live attempt. A death or failure already banked it.
  const flow: HostEffect = { type: 'flow', event: 'again' };
  return [
    again,
    s.phase === 'running'
      ? [WAKE, { type: 'settle', why: 'quit' }, FLUSH, flow]
      : [WAKE, flow],
  ];
}

/** Commands of the run and its player. */
function command(s: HostState, e: HostCommand): HostStep {
  switch (e.type) {
    case 'pause':
      return pauseFor(s, e.reason ?? 'user');
    case 'resume':
      return wake(s, e.reason);
    case 'loaded':
      return loaded(s, e.audio);
    case 'restart':
      return restart(s);
    case 'outcome':
      return outcome(s, e.outcome);
    case 'fail':
      return fail(s, { error: e.error, retry: e.retry, detail: e.detail });
  }
}

/**
 * The host's lifecycle table, pure: the run's next state and the effects to
 * carry out. Every pause lasts until Run.resume; a hidden page, a lost
 * context and an interrupted device each add their reason. Rows:
 * - 'hidden' and 'pagehide': pause, suspend audio, bank ('hidden'), flush
 *   the save and write the resume record ('pagehide' marks the exit clean,
 *   in every phase); frames stop by themselves while the page hides.
 * - 'restored' (a back-forward pageshow): visible, still paused; check the
 *   GPU and audio, which the browser may have stopped meanwhile.
 * - audio 'interrupted' (a call, Siri): paused until resumed in a gesture.
 * - 'stall' (the Runner paused itself), GPU 'lost': paused; 'restored' and
 *   'recreated' leave it paused; 'failed' fails the run ('gpu', no retry).
 * - 'restart' (Again): loading anew, audio resumed inside its gesture.
 */
export function hostReducer(
  s: HostState,
  e: PlatformEvent | HostCommand,
): HostStep {
  switch (e.type) {
    case 'life':
      return life(s, e.event);
    case 'audio':
      return e.state === 'interrupted'
        ? pauseFor(s, 'audio-interrupted')
        : [s, []];
    case 'gpu':
      return gpu(s, e.event);
    case 'stall':
      return pauseFor(s, 'stall');
    default:
      return command(s, e);
  }
}

/** The status the UI reads for state `s`, with `progress` while it loads. */
export function statusOf(s: HostState, progress: number): RunStatus {
  if (s.failure !== null) return { kind: 'failed', ...s.failure };
  if (s.phase === 'loading') return { kind: 'loading', progress };
  if (s.phase === 'ended') return { kind: 'ended' };
  if (s.reasons.length > 0) return { kind: 'paused', reasons: s.reasons };
  return { kind: 'running' };
}
