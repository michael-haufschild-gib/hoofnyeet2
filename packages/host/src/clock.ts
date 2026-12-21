/**
 * The clocks a run steps on: the audio clock of @kiln/audio, or the page
 * clock, and how either places a cue in the audio context's time.
 */

import {
  type AudioClock,
  type AudioDevice,
  createAudioClock,
  type DeviceContext,
} from '@kiln/audio';
import type { ClockPort, FramePort } from '@kiln/core';

/**
 * The page clock as a ClockPort: seconds of FramePort.now(), which input
 * stamps share, rebased by the Runner. It always runs.
 */
export class PageClock implements ClockPort {
  readonly running = true;
  private readonly frames: Pick<FramePort, 'now'>;
  private anchorS = 0;
  private anchorMs: number;

  /** A clock reading 0 now. */
  constructor(frames: Pick<FramePort, 'now'>) {
    this.frames = frames;
    this.anchorMs = frames.now();
  }

  now(): number {
    return this.at(this.frames.now());
  }

  at(eventMs: number): number {
    return this.anchorS + (eventMs - this.anchorMs) / 1000;
  }

  rebase(simS: number): void {
    this.anchorMs = this.frames.now();
    this.anchorS = simS;
  }
}

/** Where a sim time falls in the audio context's time, for VoicePlan.whenS. */
export type Placer = (simS: number) => number;

/**
 * Cue placing on the page clock: the context time now, plus how far
 * `simS` is ahead of the clock; 0 (start at once) without a context.
 */
export function pagePlacer(
  clock: ClockPort,
  device: AudioDevice<DeviceContext>,
): Placer {
  return (simS) => {
    const context = device.context;
    return context === null ? 0 : context.currentTime + simS - clock.now();
  };
}

/** A run's clock, disposable when it is the audio clock, and where it places cues. */
export interface RunClock {
  readonly clock: ClockPort & Partial<Pick<AudioClock, 'dispose'>>;
  readonly place: Placer;
}

/**
 * The clock GameDef.clock names: the audio clock over `device` (cues at
 * AudioClock.device of their sim time), or the page clock of `frames`.
 */
export function runClock(
  kind: 'audio' | 'performance',
  device: AudioDevice<DeviceContext>,
  frames: Pick<FramePort, 'now'>,
): RunClock {
  if (kind === 'audio') {
    const clock = createAudioClock(device, frames, 'continue');
    return { clock, place: (simS) => clock.device(simS) };
  }
  const clock = new PageClock(frames);
  return { clock, place: pagePlacer(clock, device) };
}
