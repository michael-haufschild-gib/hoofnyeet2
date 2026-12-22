import type { DeepReadonly } from '../../../../packages/core/src/index';
import type { CuePlayer } from '../../../../packages/host/src/index';
import type { RigEvent } from '../../../../packages/rig/src/index';
import { PONY_LOOPING } from '../rigs/pony-moves';
import { rampage } from '../sim/combat/slay';
import { KNOCKOUT_TIME } from '../sim/tuning';
import type { FuryState, Phase } from '../sim/types/types';
import type { FuryAudio } from './audio';
import { FURY_CUES, type FuryCue, ponyCue } from './cues';

/** Distinct keys a view's draw (Show.roll) gives one cue. */
const DRAWS = 1024;
const CROSSING = new Set<Phase>(['clear', 'pick', 'travel', 'intro']);
const STANCES: ReadonlySet<string> = PONY_LOOPING;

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
 * plays. A phone can punctuate a big hit even when the sound is off.
 */
export class FuryCues {
  private readonly player: CuePlayer;
  private readonly audio: FuryAudio;
  private tick = 0;
  private plays = 0;
  private closeUp = false;
  private carrying = false;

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
    const move = s.meter.special;
    if (
      move?.startTick === s.step &&
      !move.footwork &&
      !this.player.suppressHaptics
    )
      this.audio.vibration?.pulse(22);
    const closing = s.phase === 'clear' && s.time - s.since < KNOCKOUT_TIME;
    if (closing && !this.closeUp) this.audio.music.hold();
    this.closeUp = closing;
  }

  /** Keep the victory stomp. The tray freezes Rampage while the hidden rig still loops. */
  pony(s: FuryState, events: readonly RigEvent[]): void {
    const quiet = CROSSING.has(s.phase) || this.carrying;
    // An old stance resumes after the first press, sometimes long after the crossing.
    this.carrying = s.meter.opening === 'remaining' || (quiet && rampage(s));
    for (const event of events) {
      if (quiet && STANCES.has(event.clip)) continue;
      const cue = ponyCue(event.name);
      if (cue !== null) this.play(cue);
    }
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
    if (typeof buzz === 'number' && !this.player.suppressHaptics)
      this.audio.vibration?.pulse(buzz);
  }
}
