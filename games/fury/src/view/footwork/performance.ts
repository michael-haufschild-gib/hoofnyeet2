import { Container, type Texture } from 'pixi.js';
import { FOOTWORK } from '../../sim/footwork';
import {
  FOOT_ENDS,
  type FootCode,
  type FOOT_STARTS,
} from '../../sim/types/footwork';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { ContactGrid } from './contact';
import type { CourtShow } from './court/show';
type Family = (typeof FOOT_STARTS)[number];

type Tour = typeof import('./tour').TOURING_ACTS;
type Production = CourtShow | InstanceType<Tour[keyof Tour]>;

// Only the constructors survive a change of scene. Each instance owns its stage and cast.
let court: typeof CourtShow | undefined;
let touring: Tour | undefined;

/** A borrowed set cannot fetch the rest of its players behind an open pause screen. */
export function tourReady(earned = FOOTWORK.length) {
  return (
    earned === 0 ||
    (court !== undefined &&
      (earned <= FOOT_ENDS.length || touring !== undefined))
  );
}

/** Each troupe arrives with the first medal that can demonstrate one of its moves. */
export async function bookTour(earned = FOOTWORK.length) {
  if (tourReady(earned)) return;
  const [first, rest] = await Promise.all([
    court ?? import('./court/show').then((m) => m.CourtShow),
    earned > FOOT_ENDS.length
      ? (touring ?? import('./tour').then((m) => m.TOURING_ACTS))
      : undefined,
  ]);
  court = first;
  if (rest) touring = rest;
}

/** The same performance in play and rehearsal. The earned bill is resident, one troupe is on stage. */
export class FootworkShow {
  readonly view = new Container({ label: 'Power moves', visible: false });
  private readonly art: FuryArt;
  private performance?: Production;
  private family?: Family;

  constructor(art: FuryArt) {
    this.art = art;
  }

  /** True when this set can be used again without rebuilding its props. */
  matches(code: FootCode) {
    return this.family === code.slice(0, code.indexOf('.'));
  }

  /** An incoming performance owns every seat from its first hit, even on a dropped frame. */
  start(code: FootCode, side: Side, practice = false) {
    const figure = FOOTWORK.find((move) => move.code === code);
    if (!figure) throw new Error('Unscored move ' + code);
    if (!this.performance || this.family !== figure.opening) {
      this.retire();
      this.family = figure.opening;
      const Act = figure.opening === 'LLRR' ? court : touring?.[figure.opening];
      if (!Act) throw new Error('Unprepared POWER move ' + code);
      this.performance = new Act(this.art);
      this.view.addChild(this.performance.view);
    }
    this.view.visible = true;
    this.performance.start(code, side, practice);
  }

  /** Pass the actual opponent and its last drawn size to its own scheduled strike. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    return (
      this.view.visible &&
      this.performance?.hit(x, y, tall, texture, strike) === true
    );
  }

  /** Local show time includes its comic release after the last damaging beat. */
  draw(
    ageSeconds: number,
    width: number,
    height: number,
    press = 0,
    grid?: ContactGrid,
  ): boolean {
    if (!this.performance || !this.view.visible) return false;
    if (court && this.performance instanceof court)
      this.performance.press = press;
    this.view.visible = this.performance.draw(ageSeconds, width, height, grid);
    return this.view.visible;
  }

  /** A pause preserves the score. A new act, exit or retry returns borrowed cast art. */
  stop() {
    this.performance?.stop();
    this.view.visible = false;
  }

  private retire() {
    if (!this.performance) return;
    this.stop();
    this.performance.view.destroy({ children: true, context: true });
    this.performance = undefined;
    this.family = undefined;
  }

  /** The session owns its display objects, FuryArt owns their textures. */
  dispose() {
    this.retire();
    if (!this.view.destroyed) this.view.destroy();
  }
}
