import type { DeepReadonly } from '../../../../packages/core/src/index';
import type { CuePlayer } from '../../../../packages/host/src/index';
import { KNOCKOUT_TIME } from '../sim/tuning';
import type { FuryState } from '../sim/types/types';
import type { FuryAudio } from './audio';
import { FURY_CUES, type FuryCue } from './cues';

/** Distinct keys a view's draw (Show.roll) gives one cue. */
const DRAWS = 1024;

// A finishing blow purges every escort too. Give the held frame one
// impact, then the breakup, bell and prize, even when two bosses go.
const CLOSE_UP: ReadonlySet<FuryCue> = new Set<FuryCue>([
  'kick-good',
  'kick-perfect',
  'super-wood',
  'boss-wind',
  'unminced',
  'catch-link',
  'leg-it',
  'boss-crack',
  'boss-slam',
  'boss-pop',
  'jaw-pop',
  'ice-pop',
  'grill-pop',
  'nova-boom',
  'nova-glass',
  'loot-coin',
  'last-bell',
  'boss-cheer',
  'judges',
  'clear',
]);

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
  private closeUp = false;

  /** Cues played through the host's `player`, buzzing through `audio`. */
  constructor(player: CuePlayer, audio: FuryAudio) {
    this.player = player;
    this.audio = audio;
  }

  /** Fade old tails before the winning tick can start its own sounds. */
  at(tick: number, s: DeepReadonly<FuryState>): void {
    if (tick === this.tick) return;
    this.tick = tick;
    this.plays = 0;
    const closing = s.phase === 'clear' && s.time - s.since < KNOCKOUT_TIME;
    if (closing && !this.closeUp) this.audio.music.hold();
    this.closeUp = closing;
  }

  /**
   * Plays `cue` now. `draw`, a number in [0, 1) the view drew for this
   * moment from its own stream, picks which of the cue's pitches and levels
   * it gets, so the sound varies with what it is heard with.
   */
  play(cue: FuryCue, draw = 0): void {
    if (this.closeUp && !CLOSE_UP.has(cue)) return;
    this.plays += 1;
    const variant = Math.floor(draw * DRAWS);
    this.player.play(cue, `${cue}:${this.tick}:${this.plays}:${variant}`);
    const buzz = FURY_CUES.named[cue].hapticMs;
    if (buzz !== undefined) this.audio.buzz(buzz);
  }
}
