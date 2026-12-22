import { FuryPrints } from '../prints';
import {
  GUNNER_SHEET,
  STUNT_SHEETS,
  arenaPictures,
  prepareStuntPictures,
} from './footwork/pictures';
import { FURY_CATALOG, pictureUrl } from '../media';
import type { PerkId } from '../sim/types/perk-ids';
import { outfitPages } from '../content/outfit';
import { Texture } from 'pixi.js';
import {
  AssetLoader,
  type LoadFailure,
  type Frame,
  webMedia,
} from '../../../../packages/assets/src/index';
import {
  UPLOAD_POLICY,
  type RenderHost,
} from '../../../../packages/render/src/index';
import { PONY_FACES, type PonyFace } from '../rigs/pony';
import { ENCORES, isEncore, type SpecialId } from '../sim/types/special';
import {
  type CommonArt,
  STUNT_CELLS,
  arrivalOutfit,
  desktopPictures,
  FALLOUT_SHEET,
  MUGS,
  SHOE_SHEET,
} from './pictures';
import type { DemolitionTarget } from '../sim/types/demolition';
import type { FuryState } from '../sim/types/types';
import type { BossActor } from '../sim/content/bosses';
import { venueAt } from '../sim/content/venues';
import {
  actorCrops,
  pictureSheet,
  queueEntrants,
  retireSheetCells,
  sheetFrame,
  uploadCrop,
} from './players/rows';
import { bookSheets, tripPictures, type TripStage } from './players/booking';
import type { RealmId } from '../sim/content/realms';
import {
  costumePath,
  type PartSheet,
  sheetPath,
  scrapSheet,
  actorPath,
  headlinerPath,
  stopArt,
  venuePainting,
} from './players/program';
import { actorDef, SHEETS, type ActorId } from '../sim/content/roster';
import { FANS, FAN_SHEET, railStrip, type FanId } from './arena/supporters';

export { furyMediaPath } from '../media';
export { type CommonArt, GIBS, PONY_BITS } from './pictures';

/** The error a picture that did not load rejects with: worded for players, the failure kept as its cause. */
function unavailable(failure: LoadFailure | undefined) {
  return new Error('Illustration unavailable. Try again.', { cause: failure });
}

/**
 * Textures for the brawl. Pictures load once and are then handed out
 * synchronously; anything not loaded yet draws as nothing rather than failing.
 */
export class FuryArt {
  readonly prints: FuryPrints;
  private readonly files: AssetLoader;
  private work = new AbortController();
  private readonly loaded = new Map<string, Texture>();
  private readonly crops?: WeakMap<Texture, Frame>;
  private readonly cells = new Map<string, Texture>();
  private entrance = 0;
  private readonly waiting = new Set<string>();
  private track: RenderHost['trackPicture'] | undefined;
  private readonly commonOwner = { shared: true };
  private readonly claims = new Map<string, { shared: boolean }>();

  constructor(
    files: AssetLoader = new AssetLoader(FURY_CATALOG, webMedia()),
    stage?: RenderHost['trackPicture'],
  ) {
    this.files = files;
    this.prints = new FuryPrints(files, () => this.work.signal);
    this.track = stage;
    if (stage) this.crops = new WeakMap();
  }

  /** End opening transfers. Held tools may instead arrive with sheets still unregistered. */
  attach(render: Pick<RenderHost, 'trackPicture' | 'uploads'>) {
    if (this.track) {
      this.track = (texture, url, files) => {
        render.uploads.stageOpening(texture, url, files, 'crossfade');
        const image = files.bitmap(url);
        if (image && image.width * image.height * 4 <= UPLOAD_POLICY.frameBytes)
          this.waiting.add(texture.source.label);
      };
      return;
    }
    this.track = desktopPictures(render);
    this.stageDesktop();
  }

  /** A pause, defeat or shop can outlast collection. Only renew pages still in the next fight. */
  stageDesktop(next?: ReadonlySet<string>) {
    if (!this.track || this.crops) return;
    for (const [path, texture] of this.loaded) {
      if (next && !next.has(path) && !this.claims.get(path)?.shared) continue;
      this.track(texture, pictureUrl(path), this.files);
    }
  }

  /** Stop when the renderer declines an offer. The intro can retry that sheet. */
  ridePicture(previous: string) {
    if (this.files.bitmap(pictureUrl(previous))) return null;
    for (const path of this.waiting)
      if (this.files.bitmap(pictureUrl(path))) return this.get(path);
    return null;
  }

  /** A sheet that could not fit beside the outgoing cast. The first draw can already have bound it. */
  introPicture(time?: number) {
    if (time !== undefined && time >= this.entrance) return null;
    for (const path of this.waiting) {
      this.waiting.delete(path);
      if (this.files.bitmap(pictureUrl(path)))
        return this.loaded.get(path) ?? null;
    }
    return null;
  }

  /**
   * Loads one picture, sharing it with every later request. A run that ends
   * mid-download cancels it; that is not a failure, and yields nothing.
   */
  load(path: string) {
    return this.picture(path, true);
  }

  private claim(path: string, shared: boolean) {
    const claim =
      this.claims.get(path) ?? (shared ? this.commonOwner : { shared });
    if (shared) claim.shared = true;
    this.claims.set(path, claim);
    return claim;
  }

  private async picture(path: string, shared: boolean, crop?: Frame) {
    if (this.work.signal.aborted) return Texture.EMPTY;
    const claim = this.claim(path, shared);
    const known = this.loaded.get(path);
    if (known) return known;
    const signal = this.work.signal;
    const url = pictureUrl(path);
    const fetched = await this.files.loadFile(url, 'image', {
      owner: claim,
      signal,
      images: 'open',
      crop: uploadCrop(path, this.crops !== undefined, crop),
    });
    if (signal.aborted || this.claims.get(path) !== claim) return Texture.EMPTY;
    const ready = this.loaded.get(path);
    if (ready) return ready;
    const bitmap = this.files.bitmap(url);
    if (fetched.outcome !== 'loaded' || bitmap === null) {
      // Drop corrupt reservations before Retry so it starts with a fresh request.
      if (claim !== this.commonOwner) this.files.release(claim);
      throw unavailable(fetched.failed[0]);
    }
    const texture = pictureSheet(bitmap, path);
    const actual = this.files.crop(url);
    if (actual) this.crops?.set(texture, actual);
    this.loaded.set(path, texture);
    this.track?.(texture, url, this.files);
    return texture;
  }

  /** Loads the pony, faces and playable performances under the same gate. */
  prepareCommon(s?: FuryState) {
    return prepareStuntPictures(arenaPictures(s), (path) => this.load(path));
  }

  /** The shop previews the options. An acquired piece stays with its owner across trips. */
  prepareOutfit(perks: readonly PerkId[]) {
    if (!perks.length) return null;
    const missing: Promise<Texture>[] = [];
    for (const page of outfitPages(perks)) {
      const path = costumePath(page);
      if (!this.loaded.has(path)) missing.push(this.load(path));
    }
    return missing.length ? Promise.all(missing) : null;
  }
  /** Keep the next cast compressed while the current level is still on screen. */
  async reserveStop(route: readonly RealmId[], stop: number, seed?: number) {
    const paths = stopArt(route, stop, 'travel', undefined, seed);
    await Promise.all(Array.from(paths, (path) => this.reserve(path, 'stop')));
  }

  /** Opening props belong to the run immediately. An unchosen shop item
   * stays cancellable until its download finishes. */
  async reserve(path: string, booking: 'stop' | 'run' | 'opening') {
    if (this.loaded.has(path)) return;
    const claim = this.claim(path, booking === 'opening');
    const fetched = await this.files.loadFile(pictureUrl(path), 'image', {
      owner: claim,
      signal: this.work.signal,
      images: 'encoded',
      priority: booking === 'opening' ? 'prefetch' : 'normal',
    });
    if (fetched.outcome === 'failed') throw unavailable(fetched.failed[0]);
    if (fetched.outcome === 'loaded' && booking === 'run') claim.shared = true;
  }

  /** A failed crossing keeps registered art but lets Retry start fresh requests. */
  cancelTrip() {
    if (this.work.signal.aborted) return;
    this.work.abort();
    this.work = new AbortController();
  }

  /** A live booking names its group. Library tools can collect all stops concurrently. */
  prepareStop(
    route: readonly RealmId[],
    stop: number,
    perks?: readonly PerkId[],
    group?: 'opening' | 'all' | 'travel' | 'demolition',
    seed?: number,
    tutorial?: FuryState['tutorial'],
  ) {
    const costume = this.prepareOutfit(arrivalOutfit(perks ?? [], stop));
    const actors = group && this.crops && new Set<ActorId>();
    // A cold prop needs the crossing cast but must claim the title's files synchronously.
    const cast = group === 'demolition' ? 'travel' : group;
    const paths = stopArt(route, stop, cast, actors, seed, tutorial);
    if (group === 'travel') this.stageDesktop(paths);
    const missing = [...paths].filter((path) => !this.loaded.has(path));
    if (missing.length === 0) return costume;
    const crops = actors && actorCrops(route, stop, actors);
    const load = (path: string) => this.picture(path, false, crops?.get(path));
    if (group === 'travel')
      return Promise.all([
        costume,
        bookSheets(missing, load, {
          sky: venuePainting(venueAt(route, stop)),
          signal: this.work.signal,
        }),
      ]);
    return Promise.all([costume, ...missing.map(load)]);
  }

  /** Once the old set is gone, retry only the performers due on stage first. */
  settleTrip(s: FuryState) {
    this.keepTrip(s.route, s.stop);
    if (this.crops) this.entrance = queueEntrants(this.waiting, s);
  }

  /** Destination stop. Keep only staged props on departure, then the old sky through the fade. */
  keepTrip(
    route: readonly RealmId[],
    stop: number,
    phase: TripStage = 'settled',
  ) {
    this.entrance = 0;
    if (typeof phase === 'object') this.waiting.clear();
    const keep = tripPictures(route, stop, phase);
    retireSheetCells(this.cells, this.claims, keep);
    for (const [path, claim] of this.claims) {
      if (claim.shared || keep.has(path)) continue;
      // A compressed offer can be finishing its run claim at the same time.
      if (typeof phase === 'object' && !this.loaded.has(path)) continue;
      this.claims.delete(path);
      this.loaded.get(path)?.destroy(true);
      this.loaded.delete(path);
      this.waiting.delete(path);
      this.files.release(claim);
    }
  }

  /** Loads the pictures of actors visiting from another world. */
  async prepareActors(actors: readonly ActorId[]) {
    await Promise.all(actors.map((actor) => this.load(actorPath(actor))));
  }

  /** A cold frame needs its sheet before it can bind an actor's textures. */
  ready(path: string) {
    return this.loaded.has(path);
  }

  /** A loaded picture by path, or an empty texture while it is on its way. */
  get(path: string) {
    return this.loaded.get(path) ?? Texture.EMPTY;
  }

  /** A named picture under /art. */
  common(name: CommonArt) {
    return this.get('/art/' + name + '.webp');
  }

  private cell(path: string, size: number, columns: number, index: number) {
    const key = path + '#' + index;
    const known = this.cells.get(key);
    if (known) return known;
    const sheet = this.loaded.get(path);
    if (!sheet) return Texture.EMPTY;
    const x = (index % columns) * size;
    const y = Math.floor(index / columns) * size;
    const frame = sheetFrame(path, this.crops?.get(sheet), x, y, size, size);
    const texture = new Texture({ source: sheet.source, frame });
    this.cells.set(key, texture);
    return texture;
  }

  /** Untrimmed cell coordinates are also the joints of the stunt rigs. */
  stuntProp(family: keyof typeof STUNT_SHEETS, index: number) {
    return this.cell(STUNT_SHEETS[family], 288, 4, index);
  }

  /** The extra cast member in the last VHS premiere has a sheet of his own. */
  gunner(index: number) {
    return this.cell(GUNNER_SHEET, 288, 4, index);
  }

  /** The picture of a castable character. */
  actor(actor: ActorId, offset = 0) {
    const art = actorDef(actor).art;
    if ('file' in art) return this.get(art.file);
    const columns = art.sheet === 'bank' ? 2 : 3;
    const path = sheetPath(art.sheet);
    return this.cell(path, SHEETS[art.sheet], columns, art.cell + offset);
  }

  /** The close-up smile needs larger cells than the four-column costume sheets. */
  cutout(page: PartSheet, index: number) {
    if (page === 'veneers') return this.cell(costumePath(page), 240, 2, index);
    return this.cell(costumePath(page), 144, 4, index);
  }

  /** The mushroom cloud and its debris each cross most of the playfield. */
  fallout(index: number) {
    return this.cell(FALLOUT_SHEET, 472, 2, index);
  }

  /** Six untrimmed cells share the crossing's one short-lived demolition atlas. */
  scrap(target: DemolitionTarget, index: number) {
    return this.cell(scrapSheet(target), 288, 3, index);
  }

  /** The articulated emblem revealed inside the torn sky. */
  seraph(index: number) {
    return this.cell(SHOE_SHEET, 288, 3, index);
  }

  /** The two hand-lettered strikes bookending a bout. */
  handbill(strike: 'challenge' | 'verdict') {
    const page = '/arcade/cast/curtain-call.webp';
    return strike === 'challenge'
      ? this.frame(page, 0, 255, 640, 190)
      : this.frame(page, 0, 0, 640, 255);
  }

  /** Six large cells share their source with the live ammunition of the encore acts. */
  headliner(actor: BossActor) {
    const path = headlinerPath(actor);
    return [0, 1, 2, 3, 4, 5].map((i) => this.cell(path, 288, 3, i));
  }

  /** Cut relative to a full page or an actor. Both share the original page cache,
   * even when only the actor and its one-pixel gutter were uploaded. */
  frame(page: string | Texture, x: number, y: number, w: number, h: number) {
    const path = typeof page === 'string' ? page : page.source.label;
    const sheet = this.loaded.get(path);
    if (!sheet) return Texture.EMPTY;
    const crop = this.crops?.get(sheet);
    if (typeof page !== 'string') {
      x += page.frame.x + (crop?.x ?? 0);
      y += page.frame.y + (crop?.y ?? 0);
    }
    const key = [path, x, y, w, h].join(',');
    const known = this.cells.get(key);
    if (known) return known;
    const frame = sheetFrame(path, crop, x, y, w, h);
    const texture = new Texture({ source: sheet.source, frame });
    this.cells.set(key, texture);
    return texture;
  }

  /** One spectator from the fans sheet. */
  fan(id: FanId) {
    return this.frame(FAN_SHEET, 8 + FANS.indexOf(id) * 168, 0, 128, 128);
  }

  /** The continuous fence behind a world’s running lane. */
  rail(id: RealmId) {
    const { page, y } = railStrip(id);
    return this.frame(page, 0, y, 1024, 62);
  }

  /** One of the pony's alternative heads. */
  face(face: PonyFace) {
    const index = PONY_FACES.indexOf(face);
    const page = MUGS[Math.floor(index / 6)] ?? MUGS[0];
    return this.cell(page, 192, 3, index % 6);
  }

  /** The move on the button, its flying ammunition or a piece of debris. */
  stunt(prop: SpecialId | 'clod' | 'corn' | 'link') {
    if (prop === 'orbital') return this.cutout('orbital', 8);
    if (prop !== 'clod' && prop !== 'corn' && prop !== 'link' && isEncore(prop))
      return this.cell('/arcade/encores.webp', 160, 3, ENCORES.indexOf(prop));
    return this.cell('/arcade/stunts.webp', 160, 3, STUNT_CELLS[prop]);
  }

  /** Releases every picture this run loaded, once its renderer is gone. */
  dispose() {
    this.work.abort();
    this.prints.dispose();
    this.track = undefined;
    this.waiting.clear();
    for (const texture of this.cells.values()) texture.destroy(false);
    for (const texture of this.loaded.values()) texture.destroy(true);
    this.cells.clear();
    this.loaded.clear();
    for (const claim of new Set(this.claims.values()))
      this.files.release(claim);
    this.claims.clear();
  }
}
