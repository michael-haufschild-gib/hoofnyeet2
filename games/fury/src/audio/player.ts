import type { CuePlayer } from '../../../../packages/host/src/index';
import type { FuryAudio } from './audio';
import { FURY_CUES, type FuryCue } from './cues';

/** Distinct keys a view's draw (Show.roll) gives one cue. */
const DRAWS = 1024;

/**
 * The views' way to sound a named cue of FURY_CUES: each play is its own
 * voice, keyed by the tick being staged and its place among that tick's
 * plays, and the phone buzzes with the cues that say so while effects are
 * on.
 */
export class FuryCues {
  private readonly player: CuePlayer;
  private readonly audio: FuryAudio;
  private tick = 0;
  private plays = 0;

  /** Cues played through the host's `player`, buzzing through `audio`. */
  constructor(player: CuePlayer, audio: FuryAudio) {
    this.player = player;
    this.audio = audio;
  }

  /** The tick the views stage from now on. */
  at(tick: number): void {
    if (tick === this.tick) return;
    this.tick = tick;
    this.plays = 0;
  }

  /**
   * Plays `cue` now. `draw`, a number in [0, 1) the view drew for this
   * moment from its own stream, picks which of the cue's pitches and levels
   * it gets, so the sound varies with what it is heard with.
   */
  play(cue: FuryCue, draw = 0): void {
    this.plays += 1;
    const variant = Math.floor(draw * DRAWS);
    this.player.play(cue, `${cue}:${this.tick}:${this.plays}:${variant}`);
    const buzz = FURY_CUES.named[cue].hapticMs;
    if (buzz !== undefined) this.audio.buzz(buzz);
  }
}
