import type { DeepReadonly } from '../../../../packages/core/src/index';
import { FURY_SOUNDS, FurySound } from '../audio/sound';
import { TRACKS, type TrackId } from '../sim/chart/music';
import { realmAt, REALMS } from '../sim/content/realms';
import type { FuryOptions } from '../sim/fresh';
import { createFury } from '../sim/sim';
import type { FuryState } from '../sim/types/types';
import { FuryArt } from './art';
import type { FurySession } from '../session';

/** Seconds FurySound's clock may part from the host's before the music is cued on it again. */
const DRIFT_S = 0.1;

/** A track as last cued, at host sim time `zero`. */
interface Cued {
  readonly track: TrackId;
  readonly rate: number;
  readonly zero: number;
}

/**
 * What Fury's scene is made with beyond the host's ViewContext: the run's
 * pictures, the page's sound, and the level on screen, which the scene
 * fills in for the debug handle.
 */
export interface FuryKit {
  readonly art: FuryArt;
  readonly sound: HostSound;
  /** The views of the level on screen; null until the host starts one. */
  session: FurySession | null;
}

/**
 * FurySound on the host's clock. The host's sim time is 0 when a level
 * starts, and FurySound's clock, zeroed in the same task, reads its start
 * lead (and the output latency) behind it, so a track cued for sim time
 * `zero` is cued that much earlier to be heard on the host's beat.
 *
 * FurySound keeps its own audio context, which the host's clock does not
 * see: the host skips the time of a frame over 0.25 s, and it and
 * FurySound wake from a pause at different moments. `follow` compares the
 * two clocks every frame and, once they part by more than DRIFT_S or the
 * device has woken, zeroes FurySound's clock at the host's time and cues
 * the track again there.
 */
export class HostSound extends FurySound {
  /** Host sim time less FurySound's. */
  private lead = 0;
  private cued: Cued | null = null;
  /** True once the device has woken since the clock was last zeroed: a clock zeroed asleep reads the wall. */
  private woke = false;
  /** What follow last read, before it put the music back; null before the level's first running frame. */
  private seen: number | null = null;

  override startClock() {
    super.startClock();
    this.lead = -this.now();
    this.seen = null;
  }

  override cue(track: TrackId | null, rate: number, zero: number) {
    this.cued = track === null ? null : { track, rate, zero };
    super.cue(track, rate, zero - this.lead);
  }

  override async unlock() {
    await super.unlock();
    this.woke = true;
  }

  override async resume() {
    await super.resume();
    this.woke = true;
  }

  /**
   * Seconds the music was ahead of the run when the last running frame
   * compared them (follow), before it put the music back; null before the
   * level's first. Read at the frame, it counts no frame work done since.
   */
  get drift(): number | null {
    return this.seen;
  }

  /** Puts the clock and the track back on host sim time `simS` when they have parted from it. */
  follow(simS: number) {
    const drift = this.now() + this.lead - simS;
    this.seen = drift;
    if (!this.woke && Math.abs(drift) <= DRIFT_S) return;
    this.woke = false;
    super.startClock();
    this.lead = simS - this.now();
    const cued = this.cued;
    if (cued !== null) super.cue(cued.track, cued.rate, cued.zero - this.lead);
  }
}

/**
 * Loads what the level `o` opens with before the host starts it, as a run
 * mounted before its clock started: the common pictures and the level's
 * world, the effects and its track, and the display font. Resolves the
 * run's kit; the scene frees its pictures when the run ends.
 */
export async function prepareFury(sound: HostSound, o: FuryOptions) {
  const art = new FuryArt();
  const s = createFury(o);
  const realm = realmAt(s.route, s.stop);
  await Promise.all([
    art.prepareCommon(),
    art.prepareRealm(realm),
    sound.load([...FURY_SOUNDS, realm.music]),
    document.fonts.load('40px "Lilita One"'),
  ]);
  const kit: FuryKit = { art, sound, session: null };
  return kit;
}

function isTrack(key: string): key is TrackId {
  return key in TRACKS;
}

/** Tooling seam: fetches every world's art, every sound and every track. */
export async function preloadEverything(kit: FuryKit) {
  const tracks = Object.keys(TRACKS).filter(isTrack);
  await Promise.all([
    ...REALMS.map((realm) => kit.art.prepareRealm(realm)),
    kit.art.prepareActors(['sun']),
    kit.sound.load([...FURY_SOUNDS, ...tracks]),
  ]);
}

/**
 * True for every state the host hands Fury: it is the FuryState its Runner
 * steps, read-only only in type so that views never write it.
 */
function isLive(
  _s: DeepReadonly<FuryState>,
): _s is DeepReadonly<FuryState> & FuryState {
  return true;
}

/** The FuryState the host's read-only view `s` is, for the views written against it. */
export function liveFury(s: DeepReadonly<FuryState>): FuryState {
  if (isLive(s)) return s;
  throw new TypeError('[AGENT FIX]: isLive holds for every state; restore it.');
}
