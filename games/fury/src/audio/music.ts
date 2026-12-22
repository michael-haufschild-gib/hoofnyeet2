import {
  type AudioClock,
  type AudioEngine,
  createAudioClock,
  type EngineContext,
  type MusicMeta,
  planMusic,
} from '../../../../packages/audio/src/index';
import {
  DEFAULT_STALL,
  type FramePort,
} from '../../../../packages/core/src/index';
import { TITLE_TRACK, trackBeat, type TrackId } from '../sim/chart/music';
import { realmAt } from '../sim/content/realms';
import type { FuryState, Phase } from '../sim/types/types';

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
  // The brush count-in lasts nine beats. The bass enters on sample 220500.
  afterlife: { sound: 'afterlife', ...LOOP, startSample: 220_500 },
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
  readonly gain: number;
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
  /** Tick zero supplies the cue. A live scene can still stall on its first render. */
  private phase: 'starting' | 'drawing' | 'playing' = 'playing';
  private cued: Cued | null = null;
  /** The context time of sim zero the sounding track was planned on; null while none sounds. */
  private planned: number | null = null;
  /** The clock read at the frame's first tick, nearest the host's own reading. */
  private marked: number | null = null;
  private seen: number | null = null;
  private driftSince: number | null = null;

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
   * with no track sounding, or on the untimed death report.
   */
  get drift(): number | null {
    return this.seen;
  }

  /** A late decode or unlock still needs a frame to start the cued track. */
  get waiting(): boolean {
    return this.cued !== null && this.planned === null;
  }

  /** Keep the recorded track in sync behind a mute. */
  setAudible(enabled: boolean): void {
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

  /** Zero with the host. Held frames have no follow call to schedule the track. */
  begin(launch: 'live' | 'immediate' = 'immediate'): void {
    this.phase = launch === 'live' ? 'drawing' : 'playing';
    this.clock.rebase(0);
    if (this.phase === 'playing') this.start('music');
  }

  /** Play a quiet phrase four bars into the next tune. Its opening still belongs to the fight. */
  demolition(s: Pick<FuryState, 'route' | 'stop' | 'since'>) {
    const track = realmAt(s.route, s.stop).music;
    const rate = 0.9;
    this.cue(track, rate, s.since - 16 * trackBeat(track, rate), 0.56);
  }

  /** Plays `track` at `rate` so its first beat is heard at sim time `zero`, fading out the one before; null fades to silence. */
  cue(track: TrackId | null, rate: number, zero: number, gain = 1): void {
    this.cued = track === null ? null : { track, rate, zero, gain };
    this.planned = null;
    if (track === null) {
      // The last boss takes the remaining scheduled strikes offstage too.
      this.engine.cancel();
      this.engine.music(null);
    } else if (this.phase === 'playing') this.start('music');
  }

  /** The sim's first tick of a display frame: the moment nearest the host's reading of its clock. */
  mark(): void {
    this.marked = this.clock.now();
  }

  private reading() {
    const mark = this.marked;
    this.marked = null;
    if (this.phase === 'playing') return mark ?? this.clock.now();
    // A cold first draw can outlast beat one. On the next frame the host
    // has rebased for any skipped time, so there is only one downbeat.
    if (this.phase === 'drawing' && mark !== null) this.phase = 'playing';
    return null;
  }

  /** A live fight follows host time. Once the pony dies the surviving track has no more beats to meet. */
  follow(hostS: number, phase?: Phase): void {
    const heard = this.reading();
    if (heard === null) return;
    // Runner ticks can skip or rebase under the report. Keep the loop free
    // there, but still join a late decode or a freshly unlocked device once.
    if (phase === 'dead' && this.planned !== null) {
      this.seen = null;
      return;
    }
    const previous = this.seen ?? 0;
    const ahead = heard - hostS;
    const planned = this.planned;
    this.seen =
      planned === null ? null : ahead + this.clock.device(0) - planned;
    // Between songs the Runner can wait on pictures while audio keeps moving.
    // Even a short hold must shift the next downbeat.
    const slack = this.cued === null ? 0 : CLOCK_SLACK_S;
    if (Math.abs(ahead) > slack) this.clock.rebase(this.clock.now() - ahead);
    if (planned === null) this.start('music');
    else if (this.offBeat(planned, previous, hostS)) this.start('reseek');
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

  private offBeat(planned: number, previous: number, hostS: number) {
    const offset = this.clock.device(0) - planned;
    if (Math.abs(offset) <= MUSIC_SLACK_S) {
      this.driftSince = null;
      return false;
    }
    // A single timestamp outage can span several phone callbacks. Confirm
    // drift in the same direction for one tolerance window of host time.
    if (
      this.driftSince === null ||
      Math.sign(offset) * previous <= MUSIC_SLACK_S
    )
      this.driftSince = hostS;
    else if (hostS - this.driftSince >= MUSIC_SLACK_S) return true;
    if (Math.abs(offset) < 0.05) return false;
    const now = this.clock.now();
    if (this.cued !== null && now <= this.cued.zero) return true;
    // A slow tick or missing timestamp can move one reading out and back.
    // Only a gap the Runner skips warrants replacing a live loop on one reading.
    if (Math.abs(offset) <= DEFAULT_STALL.rebaseS) return false;
    // On wake even the reported playhead can lie ahead of the renderer.
    return (
      this.clock.device(now) <= (this.engine.device.context?.currentTime ?? 0)
    );
  }

  /** Plans the cued track on the clock, if it is decoded and the device runs; `how` 'reseek' crossfades from where it was. */
  private start(how: 'music' | 'reseek'): void {
    this.driftSince = null;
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
    const voice = { ...plan, gain: cued.gain };
    const outcome =
      how === 'reseek' ? this.engine.reseek(voice) : this.engine.music(voice);
    const sounding =
      outcome === 'started' || outcome === 'scheduled' || outcome === 'kept';
    this.planned = sounding ? this.clock.device(0) : null;
  }
}
