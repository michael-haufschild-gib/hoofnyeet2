import {
  type AudioClock,
  type AudioEngine,
  createAudioClock,
  CUE_LOOKAHEAD_S,
  type EngineContext,
  type MusicMeta,
  musicLead,
  planMusic,
} from '../../../../packages/audio/src/index';
import type {
  DeepReadonly,
  FramePort,
} from '../../../../packages/core/src/index';
import { TITLE_TRACK, type TrackId } from '../sim/chart/music';
import type { FuryState } from '../sim/types/types';
import { STEP } from '../sim/tuning';
import { type FuryNote, playAlong, playOvation } from './accompaniment';

/** What tooling/assets/mp3.mjs reads from every level and boss loop in public/audio: 30 s at 44.1 kHz. */
const LOOP = {
  rate: 44_100,
  samples: 1_323_000,
  delaySamples: 1105,
  paddingSamples: 695,
} as const;

/** Every track's measured length and LAME delay and padding, which put its first beat on the sim's. */
export const FURY_TRACKS: Readonly<Record<TrackId, MusicMeta<TrackId>>> = {
  farm: { sound: 'farm', ...LOOP },
  candy: { sound: 'candy', ...LOOP },
  carnival: { sound: 'carnival', ...LOOP },
  office: { sound: 'office', ...LOOP },
  moon: { sound: 'moon', ...LOOP },
  afterlife: { sound: 'afterlife', ...LOOP },
  'boss-act1': { sound: 'boss-act1', ...LOOP },
  'boss-act2': { sound: 'boss-act2', ...LOOP },
  'boss-act3': { sound: 'boss-act3', ...LOOP },
  [TITLE_TRACK]: {
    sound: TITLE_TRACK,
    rate: 44_100,
    samples: 1_852_200,
    delaySamples: 1105,
    paddingSamples: 263,
  },
};

/** Seconds Fury's clock may read apart from the host's before it is put back on it. */
const CLOCK_SLACK_S = 0.02;
/** Seconds the music may stand off the sim's beat before it is started again where it should be. */
const MUSIC_SLACK_S = 0.015;

/** A track as the sim last cued it: beat 1 heard at sim time `zero`. */
interface Cued {
  readonly track: TrackId;
  readonly rate: number;
  readonly zero: number;
}

/**
 * The music, on the host's sim time. The host's run clock is its own, so
 * this keeps an AudioClock of the same device, zeroed with the host's at
 * each level's tick 0 (begin). Whatever parts them later (a hitch the host
 * skips, a pause the device took a moment to make, a source switch) is
 * read every running frame (follow): the clock is put back on the host's
 * time, and the track is started again on its beat.
 */
export class FuryMusic {
  private readonly engine: AudioEngine<EngineContext>;
  private readonly clock: AudioClock;
  /** 'starting' from a level's tick 0 until its views are built (begin): a cue then waits for the new time. */
  private phase: 'starting' | 'playing' = 'playing';
  private cued: Cued | null = null;
  /** The context time of sim zero the sounding track was planned on; null while none sounds. */
  private planned: number | null = null;
  /** The clock read at the frame's first tick, nearest the host's own reading. */
  private marked: number | null = null;
  private seen: number | null = null;
  private audible = true;
  private lastEighth = -1;

  /** The music of `engine`, on a clock of its device over the page clock `page` the host's shares. */
  constructor(
    engine: AudioEngine<EngineContext>,
    page: Pick<FramePort, 'now'>,
  ) {
    this.engine = engine;
    this.clock = createAudioClock(engine.device, page);
  }

  /**
   * Seconds the music was ahead of the run at the last running frame
   * (follow), before it was put back; null before the level's first, or
   * with no track sounding.
   */
  get drift(): number | null {
    return this.seen;
  }

  /** Keep the backing track in sync behind a mute. Nobody needs the extra notes while muted. */
  setAudible(enabled: boolean): void {
    this.audible = enabled;
    this.engine.mute('music', enabled ? 'audible' : 'muted');
  }

  /** A level's tick 0 is under way: the track before is forgotten, and what the tick cues waits for begin(). */
  restart(): void {
    this.phase = 'starting';
    this.cued = null;
    this.planned = null;
    this.marked = null;
    this.seen = null;
  }

  /** Tick 0's views are built: sim time starts now, as the host's does, and the track the tick cued starts on it. */
  begin(): void {
    this.phase = 'playing';
    this.clock.rebase(0);
    this.start('music');
  }

  /** Plays `track` at `rate` so its first beat is heard at sim time `zero`, fading out the one before; null fades to silence. */
  cue(track: TrackId | null, rate: number, zero: number): void {
    this.cued = track === null ? null : { track, rate, zero };
    this.planned = null;
    this.lastEighth = -1;
    if (track === null) {
      // The last boss takes the remaining scheduled strikes offstage too.
      this.engine.cancel();
      this.engine.music(null);
    } else if (this.phase === 'playing') this.start('music');
  }

  /** Follow the loop's subdivisions until the final blow hands the beat to the animation. */
  accompany(s: DeepReadonly<FuryState>): void {
    if (!this.audible) return;
    if (s.phase === 'clear') return this.ovation(s);
    const track = this.cued;
    if (!track || track.track === TITLE_TRACK || this.planned === null) return;
    const step = s.grid.beat * 0.5;
    // Leave at least one 30 Hz frame and the mixer's delay after a slow
    // output device has taken its share of the scheduling window.
    const lead = Math.max(CUE_LOOKAHEAD_S, this.clock.latencyS + 0.05);
    const eighth = Math.floor((s.time + lead - track.zero) / step);
    if (eighth <= this.lastEighth) return;
    this.lastEighth = eighth;
    const at = track.zero + step * eighth;
    if (at < s.time) return;
    const note = playAlong(s, track.track, track.rate, eighth);
    if (note)
      this.strike(
        note,
        `band:${track.track}:${track.zero}:${eighth}`,
        this.planned + at,
      );
  }

  private ovation(s: DeepReadonly<FuryState>): void {
    const tick = Math.round((s.time - s.since) / STEP);
    const accent = playOvation(s, tick);
    if (!accent) return;
    // Play on the visible tick like the hit SFX. Scheduling the next
    // stroke ahead steals the current one early and outlives a pause.
    const key = `victory:${s.since}:${tick}`;
    this.strike(accent[0], key, 0);
    if (accent[1]) this.strike(accent[1], `backing:${key}`, 0, 'backing');
  }

  private strike(
    { instrument, gain, rate }: FuryNote,
    key: string,
    whenS: number,
    cue: 'accompaniment' | 'backing' = 'accompaniment',
  ): void {
    const buffer = this.engine.sounds.buffer(instrument.sound);
    if (!buffer) return;
    this.engine.play({
      sound: instrument.sound,
      gain,
      rate,
      bus: 'music',
      cue,
      key,
      whenS,
      offsetS: musicLead(instrument, buffer.duration),
      priority: 0,
      max: 1,
    });
  }

  /** The sim's first tick of a display frame: the moment nearest the host's reading of its clock. */
  mark(): void {
    this.marked = this.clock.now();
  }

  /** A running frame at host sim time `hostS`: puts the clock and the track back on it when they have parted from it. */
  follow(hostS: number): void {
    if (this.phase === 'starting') return;
    const heard = this.marked ?? this.clock.now();
    this.marked = null;
    const ahead = heard - hostS;
    const planned = this.planned;
    this.seen =
      planned === null ? null : ahead + this.clock.device(0) - planned;
    if (Math.abs(ahead) > CLOCK_SLACK_S)
      this.clock.rebase(this.clock.now() - ahead);
    if (planned === null) this.start('music');
    else if (Math.abs(this.clock.device(0) - planned) > MUSIC_SLACK_S)
      this.start('reseek');
  }

  /** Fade the fight for a menu or winning blow. A surviving loop resumes on the next running frame. */
  hold(): void {
    this.engine.stop();
    this.planned = null;
    this.marked = null;
  }

  /** Stops watching the device. */
  dispose(): void {
    this.clock.dispose();
  }

  /** Plans the cued track on the clock, if it is decoded and the device runs; `how` 'reseek' crossfades from where it was. */
  private start(how: 'music' | 'reseek'): void {
    const cued = this.cued;
    if (cued === null) return;
    const buffer = this.engine.sounds.buffer(cued.track);
    if (buffer === null) return;
    const plan = planMusic(FURY_TRACKS[cued.track], {
      rate: cued.rate,
      zeroS: cued.zero,
      nowS: this.clock.now(),
      decodedS: buffer.duration,
      device: (simS) => this.clock.device(simS),
    });
    const outcome =
      how === 'reseek' ? this.engine.reseek(plan) : this.engine.music(plan);
    const sounding =
      outcome === 'started' || outcome === 'scheduled' || outcome === 'kept';
    this.planned = sounding ? this.clock.device(0) : null;
    this.lastEighth = -1;
  }
}
