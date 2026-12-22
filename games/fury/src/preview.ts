import type { MediaPath } from '../../../packages/assets/src/index';
import {
  DEVICE_BUDGETS,
  type DeviceClass,
} from '../../../packages/core/src/index';
import type { FuryAudio } from './audio/audio';
import type { FuryMix } from './audio/menu';
import { levelSounds, openingSounds } from './audio/stream';
import { outfitPages } from './content/outfit';
import { fightProps } from './loads';
import { furyMediaPath, isMediaPath } from './media';
import { venueAt } from './sim/content/venues';
import { blankFury, type FuryOptions } from './sim/fresh';
import type { FuryState } from './sim/types/types';
import {
  arrivalOutfit,
  commonPictures,
  encorePictures,
  openingIcons,
} from './view/pictures';
import { costumePath, stopArt, venuePainting } from './view/players/program';

type FileKind = 'audio' | 'image';

/** Interleave audio and images so even a short look at the title helps both. */
function openingFiles(audio: FuryAudio, s: FuryState, mix: FuryMix) {
  const sounds = openingSounds(s);
  const pictures = [
    venuePainting(venueAt(s.route, s.stop)),
    ...Array.from(outfitPages(arrivalOutfit(s.perks, s.stop)), costumePath),
    ...commonPictures(s),
    ...encorePictures(s, 1),
    ...stopArt(s.route, s.stop, 'opening', undefined, s.seed, s.tutorial),
    ...openingIcons(s.perks),
  ];
  const files = new Map<MediaPath, FileKind>();
  for (let i = 0; i < Math.max(pictures.length, sounds.length); i++) {
    const id = sounds[i];
    const sound = id && audio.previewPath(id, mix);
    if (sound) files.set(sound, 'audio');
    const picture = pictures[i];
    if (picture && isMediaPath(picture))
      files.set(furyMediaPath(picture), 'image');
  }
  return files;
}

// A change of level can move an opening cue or perk icon later in the fight.
// Keep only the overlap. The rest of the fight still waits for Play.
function retainForFight(
  audio: FuryAudio,
  s: FuryState,
  mix: FuryMix,
  claims: ReadonlySet<MediaPath>,
  files: Map<MediaPath, FileKind>,
) {
  for (const picture of fightProps(s)) {
    if (!isMediaPath(picture)) continue;
    const path = furyMediaPath(picture);
    if (claims.has(path)) files.set(path, 'image');
  }
  for (const id of levelSounds(s)) {
    const path = audio.previewPath(id, mix);
    if (path && claims.has(path)) files.set(path, 'audio');
  }
}

/**
 * The selected title opening borrows the run's loader. Keep compressed
 * sound until Play so no preview ever competes for a Web Audio decoder.
 */
export class FuryPreview {
  private readonly audio: FuryAudio;
  private readonly cap: number;
  private readonly claims = new Set<MediaPath>();
  private owner: AbortController | null = null;
  private waiting = new Map<MediaPath, FileKind>();
  private busy = 0;

  constructor(audio: FuryAudio, device: DeviceClass) {
    this.audio = audio;
    this.cap = DEVICE_BUDGETS[device].imageCopies;
  }

  /** Take over shared entries before releasing the previous route, including requests still in flight. */
  select(options: FuryOptions, mix: FuryMix) {
    const previous = this.owner;
    this.owner = new AbortController();
    this.busy = 0;
    const s = blankFury(options);
    this.waiting = openingFiles(this.audio, s, mix);
    if (this.claims.size)
      retainForFight(this.audio, s, mix, this.claims, this.waiting);
    for (const path of this.claims) {
      const kind = this.waiting.get(path);
      if (!kind) this.claims.delete(path);
      else this.take(path, kind, 'encoded');
    }
    if (previous) this.audio.files.release(previous);
    this.fill();
  }

  /** One title owner lets Play release all files in one pass after claiming the opening. */
  clear() {
    if (this.owner) this.audio.files.release(this.owner);
    this.owner = null;
    this.busy = 0;
    this.claims.clear();
    this.waiting.clear();
  }

  // Leave four slots free for an immediate Play and room for the last two images to finish.
  private fill() {
    for (const [path, kind] of this.waiting) {
      if (this.busy >= 2) break;
      const compressed =
        kind === 'image' &&
        this.audio.files.cpuBytesOf('image') >= this.cap / 2;
      this.take(path, kind, compressed ? 'encoded' : 'bitmap');
    }
  }

  private take(path: MediaPath, kind: FileKind, images: 'bitmap' | 'encoded') {
    const { owner } = this;
    if (!owner) return;
    const { files } = this.audio;
    this.waiting.delete(path);
    this.claims.add(path);
    this.busy++;
    void files
      .loadFile(path, kind, {
        owner,
        signal: owner.signal,
        images,
        priority: 'prefetch',
      })
      .then((report) => {
        if (owner !== this.owner) return;
        this.busy--;
        if (report.outcome !== 'loaded') this.claims.delete(path);
        // Unexpectedly large replacements must not stay resident on the title.
        if (kind === 'image' && files.cpuBytesOf('image') > this.cap)
          this.clear();
        else if (this.busy < 2) this.fill();
      });
  }
}
