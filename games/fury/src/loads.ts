import type { FuryAudio } from './audio/audio';
import { openingSounds, fightSounds, specialSounds } from './audio/stream';
import { bossTrack } from './sim/chart/music';
import { realmAt } from './sim/content/realms';
import type { FuryEvent, FuryState } from './sim/types/types';
import { BANNER_PILOT } from './view/arena/flyby';
import type { FuryArt } from './view/art';
import { prepareEncores } from './view/encores/company';
import { LOOT_ART } from './view/gear/loot';
import { fightPictures } from './view/pictures';

/** The loads belonging to a single level. Again keeps the art and sound banks but starts a fresh set of observers. */
export class FuryLoads {
  readonly art: FuryArt;
  readonly audio: FuryAudio;
  private readonly pending = new Set<Promise<unknown>>();
  private closed = false;
  /** The most recent background failure, retained for diagnostics until a new level. */
  lastFailedLoad: unknown = null;

  constructor(art: FuryArt, audio: FuryAudio) {
    this.art = art;
    this.audio = audio;
  }

  /** Reuse the active loops on Again. A failed first load gets another chance. */
  enter(s: FuryState) {
    this.lastFailedLoad = null;
    const { music } = realmAt(s.route, s.stop);
    this.audio.pin([music, bossTrack(s.stop)]);
    this.track(
      this.audio.load(this.audio.failures.size ? openingSounds(s) : [music]),
    );
  }

  /** Queue the boss and current combat before the optional trophy art. */
  fight(s: FuryState) {
    this.track(this.audio.reserve(bossTrack(s.stop)));
    this.track(this.audio.load(fightSounds(s)));
    this.track(prepareEncores(this.art, s));
    for (const path of fightPictures(s)) this.track(this.art.load(path));
    this.track(this.art.load(BANNER_PILOT));
    for (const path of LOOT_ART) this.track(this.art.load(path));
  }

  /** The fading painting still borrows its old cast. Let them leave before we decode the next one. */
  nextTrip({ route, stop }: FuryState) {
    this.art.keepTrip(route, stop);
    this.track(this.art.prepareStop(route, stop + 1));
  }

  /** Bring the next special and the next field in while their predecessors are still on stage. */
  anticipate(s: FuryState, ev: FuryEvent) {
    if ((ev.type === 'phase' && ev.phase === 'pick') || ev.type === 'reroll')
      this.track(this.art.prepareOutfit(s.perks.concat(s.offer)));
    if (ev.type === 'special') {
      this.track(prepareEncores(this.art, s));
      this.track(this.audio.load(specialSounds(s)));
    }
    if (ev.type === 'music' && ev.track === bossTrack(s.stop))
      this.track(this.audio.reserve(realmAt(s.route, s.stop + 1).music));
    if (ev.type !== 'phase') return;
    if (ev.phase === 'wave' && s.wave === 0)
      this.track(this.audio.load([bossTrack(s.stop)]));
    if (ev.phase === 'travel') {
      const next = realmAt(s.route, s.stop + 1).music;
      this.audio.pin([bossTrack(s.stop), next]);
      this.track(this.audio.load(openingSounds(s, s.stop + 1)));
    }
  }

  /** Settles once every load the level has started has finished. */
  async idle() {
    while (this.pending.size > 0) await Promise.allSettled(this.pending);
  }

  /** Pending work can still serve Again. Its outcomes belong to this attempt alone. */
  dispose() {
    this.closed = true;
    this.pending.clear();
  }

  /** Background work is optional for this fight. Required pictures block the trip if missing. */
  track(work: Promise<unknown> | null) {
    if (!work) return;
    this.pending.add(work);
    const settle = () => this.pending.delete(work);
    void work.then(settle, (error: unknown) => {
      settle();
      if (!this.closed) this.lastFailedLoad = error;
    });
  }
}
