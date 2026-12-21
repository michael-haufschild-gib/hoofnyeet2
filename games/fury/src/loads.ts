import type { PhysicsLoader } from '../../../packages/physics/src/index';
import type { FuryKeyboard } from './keyboard';
import type { FuryAudio } from './audio/audio';
import { levelSounds, ORBITAL_RECORDINGS } from './audio/stream';
import { orbitalBooked } from './content/specials';
import { bookPractice } from './modules';
import { realmAt } from './sim/content/realms';
import { blankFury, checkpointOf } from './sim/fresh';
import { awardAfter } from './sim/types/lessons';
import { PERK_IDS } from './sim/types/perk-ids';
import { ENCORES, ORBITAL_STOP } from './sim/types/special';
import type { FuryState } from './sim/types/types';
import type { FuryArt } from './view/art';
import { bookTour } from './view/footwork/performance';
import { arenaPages, billPictures } from './view/footwork/pictures';
import { LOOT_ART } from './view/gear/loot';
import {
  FALLOUT_SHEET,
  SHOE_SHEET,
  fightPictures,
  offerPictures,
} from './view/pictures';
import { bookSheets } from './view/players/booking';
import { BANNER_PILOT, costumePath } from './view/players/program';

/** A level borrows these resources from the page that prepared the fight. */
export interface FurySupplies {
  readonly art: FuryArt;
  readonly audio: FuryAudio;
  readonly physics: PhysicsLoader;
  readonly keyboard?: FuryKeyboard;
}

// Rerolls expose every basic plate. Only an equipped fridge needs the falling fish.
const CARDS = PERK_IDS.filter((id) => id !== 'fridge');
// A long boss fight can unlock every regular act, then throw every prize at K.O.
const PRIZES = [
  BANNER_PILOT,
  '/arcade/honours.webp',
  FALLOUT_SHEET,
  SHOE_SHEET,
  ...ENCORES.map(costumePath),
  ...LOOT_ART,
];

const LASER = costumePath('orbital');
const EARLY_PRIZES = PRIZES.filter((path) => path !== LASER);

/** Claim every file synchronously so a title or perk preview can safely let go. */
export async function prepareFight(
  art: FuryArt,
  audio: FuryAudio,
  s: FuryState,
  when: 'all' | 'travel' = 'all',
  ready?: () => void,
  reserve?: ReadonlySet<string>,
) {
  const cast =
    when === 'all' && s.checkpoint.pending === 'demolition'
      ? 'demolition'
      : when;
  const prizes = orbitalBooked(s) ? PRIZES : EARLY_PRIZES;
  const paths = new Set([...prizes, ...fightPictures(s)]);
  const props = reserve
    ? [...reserve].filter((path) => paths.delete(path))
    : [];
  const sound = audio.prepareLevel(levelSounds(s));
  const pages = arenaPages(s);
  const shared = Promise.all([
    art.prepareCommon(s),
    bookTour(pages),
    pages ? bookPractice('load') : undefined,
  ]);
  const portraits = art.prints.prepare(s.stop);
  const venue = art.prepareStop(
    s.route,
    s.stop,
    undefined,
    cast,
    s.seed,
    s.tutorial,
  );
  const combat = Promise.all([
    art.prepareOutfit(s.perks.includes('fridge') ? PERK_IDS : CARDS),
    ...Array.from(paths, (path) => art.load(path)),
  ]);
  // Reserve every verdict download now. A phone can close each decoded prop
  // as it arrives once the full cast and scenery have first claim on the GPU.
  const gear = props.length
    ? Promise.all([
        ...props.map((path) => art.reserve(path, 'opening')),
        Promise.all([shared, venue, combat]).then(() =>
          bookSheets(props, (path) => art.load(path)),
        ),
      ])
    : combat;
  // One rivet per playable set. Compressed previews and failed requests don't count.
  const sets = [sound, shared, portraits, venue, gear];
  await Promise.all(sets.map((set) => Promise.resolve(set).then(ready)));
}

/** The player has banked the choice. Include the incoming recruit, route and new weapon unlocks. */
export async function prepareTrip(
  art: FuryArt,
  audio: FuryAudio,
  s: FuryState,
  ready?: () => void,
) {
  const next = blankFury({
    seed: s.seed,
    route: s.route,
    resume: checkpointOf(s, 'next'),
  });
  try {
    await prepareFight(art, audio, next, 'travel', ready);
  } catch (error) {
    art.cancelTrip();
    throw error;
  }
}

/** Only the next stop may load after control. Its failures belong to this session. */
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

  /** The first stop is ready on Play. A traveling level crosses only after the same check. */
  enter() {
    this.lastFailedLoad = null;
  }

  /** The perk panel can hide most of the trip without competing with a single kick. */
  anticipate(s: FuryState) {
    if (!s.rerolls) this.reserveArrival(s);
    for (const path of offerPictures(s))
      this.track(this.art.reserve(path, 'run'));
    if (!s.rerolls) this.track(this.art.prints.reserve(s.stop + 1));
  }

  private reserveArrival(s: FuryState) {
    const stop = s.stop + 1;
    this.track(this.audio.reserve(realmAt(s.route, stop).music));
    this.track(this.art.reserveStop(s.route, stop, s.seed));
    // The incoming fight's medal opens before its own crossing.
    const page = awardAfter({ seed: s.seed, stop });
    if (page) {
      for (const path of billPictures(page))
        if (!this.art.ready(path)) this.track(this.art.reserve(path, 'run'));
    }
    if (stop === ORBITAL_STOP) {
      this.track(this.art.reserve(LASER, 'run'));
      for (const id of ORBITAL_RECORDINGS) this.track(this.audio.reserve(id));
    }
  }

  /** Settles once every load the level has started has finished. */
  async idle() {
    while (this.pending.size > 0) await Promise.allSettled(this.pending);
  }

  /** Pending work can still serve Again. Its outcomes belong to this attempt alone. */
  dispose() {
    this.closed = true;
    this.art.prints.cancelReservation();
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
