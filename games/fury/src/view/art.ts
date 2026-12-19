import type { PerkId } from '../sim/types/perk-ids';
import { outfitPages } from './outfit/packing';
import { recruitAt, withCrew } from '../sim/gear/crew';
import { Rectangle, Texture } from 'pixi.js';
import {
  AssetLoader,
  defineCatalog,
  type LoadFailure,
  type MediaPath,
  webMedia,
} from '../../../../packages/assets/src/index';
import {
  bitmapTexture,
  type RenderHost,
} from '../../../../packages/render/src/index';
import { PONY_FACES, type PonyFace } from '../rigs/pony';
import { ENCORES, isEncore, type SpecialId } from '../sim/types/special';
import { HATS } from '../sim/gear/rank';
import type { BossActor } from '../sim/content/bosses';
import type { RealmId } from '../sim/content/realms';
import {
  costumePath,
  type PartSheet,
  sheetPath,
  actorPath,
  headlinerPath,
  tinyScenery,
  stopArt,
} from './players/program';
import { actorDef, SHEETS, type ActorId } from '../sim/content/roster';
import {
  FANS,
  FAN_SHEET,
  TOUR_RAILS,
  railStrip,
  tracksideFiles,
  type FanId,
} from './arena/supporters';

/** Organs thrown by a kick and dropped by the rain. */
export const GIBS = [
  'carnage/brain',
  'carnage/heart',
  'carnage/tooth',
  'carnage/sausage',
  'carnage/skin',
  'sprites/bone',
  'sprites/eye',
  'sprites/teeth',
] as const;

/** Loose pictures every world needs: the pony, the gore and the props. */
const COMMON = [
  'sprites/torso',
  'sprites/head',
  'sprites/tail',
  'sprites/straightLeg',
  'sprites/surprisedHead',
  'sprites/offended-head',
  'sprites/ghost-head',
  'sprites/wing-left',
  'sprites/jetpack',
  'sprites/crown',
  ...GIBS,
  'carnage/droplet',
  'carnage/splat',
  'carnage/nuclear-cloud',
  'carnage/camera',
] as const;

/** Name of one always-loaded picture under /art. */
export type CommonArt = (typeof COMMON)[number];

const STUNTS = {
  quake: 0,
  dung: 1,
  copter: 2,
  clod: 3,
  corn: 4,
  link: 5,
} as const;

/** What is left of the pony when a death takes it apart. */
export const PONY_BITS = [
  { name: 'skeletal-torso', width: 96, height: 58 },
  { name: 'skeletal-hind-leg', width: 40, height: 76 },
  { name: 'skeletal-front-leg-bent', width: 36, height: 74 },
  { name: 'skeletal-front-leg-straight', width: 30, height: 76 },
  { name: 'skeletal-hind-leg-flailing', width: 44, height: 70 },
  { name: 'bentLeg', width: 34, height: 76 },
  { name: 'eyeball-right', width: 22, height: 22 },
  { name: 'eyeball-up', width: 22, height: 22 },
] as const;

const MUGS = [
  '/arcade/faces.webp',
  '/arcade/mugshots.webp',
  '/arcade/reactions.webp',
] as const;

/** Pictures the supers and the scenery need whatever the world. */
const EXTRAS = [
  costumePath('tribunal'),
  costumePath('overstuffed'),
  costumePath('bonebroth'),
  costumePath('objection'),
  costumePath('aftershock'),
  costumePath('shitstorm'),
  costumePath('bunker'),
  '/arcade/cast/fallout.webp',
  '/arcade/cast/curtain-call.webp',
  '/arcade/cast/sacred-shoe.webp',
  costumePath('forelock'),
  '/arcade/stunts.webp',
  '/arcade/encores.webp',
  '/art/sprites/helmet.webp',
  '/arcade/lodger-0.webp',
  '/arcade/lodger-1.webp',
  '/arcade/lodger-2.webp',
  '/arcade/lodger-3.webp',
  '/arcade/gnashers.webp',
  '/arcade/weather.webp',
  '/art/sprites/bonepile.webp',
  '/art/sprites/hay.webp',
  '/art/sprites/bean-propulsion-cloud.webp',
  headlinerPath('baler'),
  '/art/sprites/piano.webp',
  '/art/sprites/ufo.webp',
  '/art/sprites/jam.webp',
  '/art/sprites/cube.webp',
  '/art/sprites/grave.webp',
  '/arcade/bandwagon.webp',
  '/arcade/kit-rally.webp',
  '/arcade/kit-surgery.webp',
  ...HATS.map((hat) => '/art/costumes/' + hat.id + '.webp'),
  ...PONY_BITS.map((bit) => '/art/sprites/' + bit.name + '.webp'),
];

/** Fury's pictures are files no catalog lists yet: the loader fetches them by path. */
const NO_ENTRIES = defineCatalog({
  images: {},
  sounds: {},
  fonts: {},
  groups: {},
  sizes: {},
});

/** True for a public path, which is how Fury names every picture and sound. */
function isMediaPath(path: string): path is MediaPath {
  return path.startsWith('/');
}

declare const __HOOF_COURSE_MEDIA__: Readonly<Record<string, string>>;

/**
 * `path` at this build's version. The build injects its version table as
 * __HOOF_COURSE_MEDIA__ (tooling/vite/media-version.ts), which the loader's
 * own versioning (@kiln/assets#mediaUrl) does not read; under the dev
 * server and in node nothing is injected and the path stays as it is.
 */
export function furyMediaPath(path: MediaPath): MediaPath {
  if (typeof __HOOF_COURSE_MEDIA__ === 'undefined') return path;
  const versioned = __HOOF_COURSE_MEDIA__[path];
  return versioned !== undefined && isMediaPath(versioned) ? versioned : path;
}

/** The error a picture that did not load rejects with: worded for players, the failure kept as its cause. */
function unavailable(failure: LoadFailure | undefined) {
  return new Error('Illustration unavailable. Try again.', { cause: failure });
}

/**
 * Textures for the brawl. Pictures load once and are then handed out
 * synchronously; anything not loaded yet draws as nothing rather than failing.
 */
export class FuryArt {
  private readonly files = new AssetLoader(NO_ENTRIES, webMedia());
  private readonly work = new AbortController();
  private readonly loaded = new Map<string, Texture>();
  private readonly cells = new Map<string, Texture>();
  private render: RenderHost | null = null;
  private readonly commonOwner = { shared: true };
  private readonly claims = new Map<string, { shared: boolean }>();

  /** Start applying the host's copy policy before the first sprite binds a sheet. */
  attach(render: RenderHost) {
    this.render = render;
    for (const [path, texture] of this.loaded)
      if (isMediaPath(path))
        render.trackPicture(texture, furyMediaPath(path), this.files);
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

  private async picture(path: string, shared: boolean) {
    if (this.work.signal.aborted) return Texture.EMPTY;
    const claim = this.claim(path, shared);
    const known = this.loaded.get(path);
    if (known) return known;
    if (!isMediaPath(path))
      throw new Error(
        `[AGENT FIX]: FuryArt.load(${path}) needs a public path from /, as /art/sprites/hay.webp.`,
      );
    const signal = this.work.signal;
    const url = furyMediaPath(path);
    const fetched = await this.files.loadFile(url, 'image', {
      owner: claim,
      signal,
    });
    if (signal.aborted || this.claims.get(path) !== claim) return Texture.EMPTY;
    const ready = this.loaded.get(path);
    if (ready) return ready;
    const bitmap = this.files.bitmap(url);
    if (fetched.outcome !== 'loaded' || bitmap === null)
      throw unavailable(fetched.failed[0]);
    const texture = bitmapTexture(bitmap, path);
    if (tinyScenery(path)) {
      texture.source.autoGenerateMipmaps = true;
      texture.source.mipmapFilter = 'linear';
    }
    this.loaded.set(path, texture);
    this.render?.trackPicture(texture, url, this.files);
    return texture;
  }

  /** Loads the pony, the gore and the faces. */
  async prepareCommon() {
    const paths = COMMON.map((name) => '/art/' + name + '.webp');
    const sheets = [...MUGS, FAN_SHEET, TOUR_RAILS, ...EXTRAS];
    await Promise.all(
      [...paths, ...sheets, ...tracksideFiles()].map((p) => this.load(p)),
    );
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
  /** An empty opening game never needs the outfit pages. */
  prepareStop(
    route: readonly RealmId[],
    stop: number,
    perks?: readonly PerkId[],
  ) {
    // A machine the player has just bought can report for duty again
    // on arrival. The free promotion must be on board before the cut.
    const packed = withCrew(perks ?? [], stop - 1);
    const recruit = recruitAt(stop);
    if (recruit) packed.push(recruit);
    const costume = this.prepareOutfit(packed);
    const missing = [...stopArt(route, stop)].filter(
      (path) => !this.loaded.has(path),
    );
    if (missing.length === 0) return costume;
    return Promise.all([
      costume,
      ...missing.map((path) => this.picture(path, false)),
    ]);
  }

  /** Once the fading sky has left, retain only the current and next casts and the shared pictures. */
  keepTrip(route: readonly RealmId[], stop: number) {
    const keep = stopArt(route, stop);
    for (const path of stopArt(route, stop + 1)) keep.add(path);
    for (const [key, texture] of this.cells) {
      const path = texture.source.label;
      const claim = this.claims.get(path);
      if (claim && !claim.shared && !keep.has(path)) {
        this.cells.delete(key);
        texture.destroy(false);
      }
    }
    for (const [path, claim] of this.claims) {
      if (claim.shared || keep.has(path)) continue;
      this.claims.delete(path);
      this.loaded.get(path)?.destroy(true);
      this.loaded.delete(path);
      this.files.release(claim);
    }
  }

  /** Loads the pictures of actors visiting from another world. */
  async prepareActors(actors: readonly ActorId[]) {
    await Promise.all(actors.map((actor) => this.load(actorPath(actor))));
  }

  /** A loaded picture by path, or an empty texture while it is on its way. */
  get(path: string) {
    return this.loaded.get(path) ?? Texture.EMPTY;
  }

  /** One of the always-loaded pictures. */
  common(name: CommonArt) {
    return this.get('/art/' + name + '.webp');
  }

  private cell(path: string, size: number, columns: number, index: number) {
    const key = path + '#' + index;
    const known = this.cells.get(key);
    if (known) return known;
    const sheet = this.loaded.get(path);
    if (!sheet) return Texture.EMPTY;
    const frame = new Rectangle(
      (index % columns) * size,
      Math.floor(index / columns) * size,
      size,
      size,
    );
    const texture = new Texture({ source: sheet.source, frame });
    this.cells.set(key, texture);
    return texture;
  }

  /** The picture of a castable character. */
  actor(actor: ActorId, offset = 0) {
    const art = actorDef(actor).art;
    if ('file' in art) return this.get(art.file);
    const columns = art.sheet === 'bank' ? 2 : 3;
    return this.cell(
      sheetPath(art.sheet),
      SHEETS[art.sheet],
      columns,
      art.cell + offset,
    );
  }

  /** The close-up smile needs larger cells than the four-column costume sheets. */
  cutout(page: PartSheet, index: number) {
    if (page === 'veneers') return this.cell(costumePath(page), 240, 2, index);
    return this.cell(costumePath(page), 144, 4, index);
  }

  /** The mushroom cloud and its debris each cross most of the playfield. */
  fallout(index: number) {
    return this.cell('/arcade/cast/fallout.webp', 472, 2, index);
  }

  /** The articulated emblem revealed inside the torn sky. */
  seraph(index: number) {
    return this.cell('/arcade/cast/sacred-shoe.webp', 288, 3, index);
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

  /** A rectangle cut out of a loaded picture. */
  frame(path: string, x: number, y: number, w: number, h: number) {
    const key = [path, x, y, w, h].join(',');
    const known = this.cells.get(key);
    if (known) return known;
    const sheet = this.loaded.get(path);
    if (!sheet) return Texture.EMPTY;
    const texture = new Texture({
      source: sheet.source,
      frame: new Rectangle(x, y, w, h),
    });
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
    if (prop === 'orbital') return this.cutout('orbital', 4);
    if (prop !== 'clod' && prop !== 'corn' && prop !== 'link' && isEncore(prop))
      return this.cell('/arcade/encores.webp', 160, 3, ENCORES.indexOf(prop));
    return this.cell('/arcade/stunts.webp', 160, 3, STUNTS[prop]);
  }

  /** Releases every picture this run loaded, once its renderer is gone. */
  dispose() {
    this.work.abort();
    this.render = null;
    for (const texture of this.cells.values()) texture.destroy(false);
    for (const texture of this.loaded.values()) texture.destroy(true);
    this.cells.clear();
    this.loaded.clear();
    for (const claim of new Set(this.claims.values()))
      this.files.release(claim);
    this.claims.clear();
  }
}
