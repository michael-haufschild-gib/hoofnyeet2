import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { realmArt } from '../../sim/content/realms';
import type { ActorId } from '../../sim/content/roster';
import type { Enemy, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { costumePath, DUCK_FLOAT, sheetPath } from '../players/program';
import { HighDive } from './splash/dive';
import { Unravelling } from './splash/friars';
import { Backwash } from './splash/reef';
import { VenueImpact } from './venues/response';
import { WaterChutes } from './water-chutes';
import { WaterFoam, type WetWorld } from './water-foam';
import { GutFlow } from './water-gut';
import { ReefCurrent } from './water-reef';
import { WaterTube } from './water-tube';

const BILL: Partial<Record<number, WetWorld>> = {
  6: 'afterlife',
  7: 'reef',
  11: 'gut',
};
const COSTUMES: Record<WetWorld, readonly string[]> = {
  afterlife: [DUCK_FLOAT, costumePath('nightshift')],
  reef: [costumePath('soak'), costumePath('lads'), sheetPath('kit-reef')],
  gut: [costumePath('acid')],
};

function dressed(realm: WetWorld, art: FuryArt) {
  for (const path of COSTUMES[realm])
    if (art.get(path).width <= 1) return false;
  return realm === 'gut'
    ? art.rail('gut').width > 1
    : art.fan('guardFan').width > 1;
}

/** The sheet can arrive before the borrowed actors finish decoding on a trip. */
export function waterReady(level: number, art: FuryArt) {
  if (level === 18) return art.get(realmArt('reef')).width > 1;
  const realm = BILL[level];
  return !realm || dressed(realm, art);
}

/** A second, moving layer in the painting's own upper-left coordinate system. */
export class Waterworks {
  readonly view = new Container({ label: 'waterworks' });
  private readonly art = new Container();
  private readonly height: number;
  private readonly current?: ReefCurrent;
  private readonly gut?: GutFlow;
  private readonly runoff?: WaterChutes;
  private readonly foam: WaterFoam;
  private readonly tube?: WaterTube;
  private readonly show?: HighDive | Backwash | Unravelling;
  private readonly impact = new VenueImpact();
  private first = -1;
  private feed = -1;
  private clock = 0;
  private top = 0;
  private visible = 1;

  constructor(
    realm: WetWorld,
    picture: Texture,
    lifering?: Texture,
    cast?: FuryArt,
  ) {
    const width = realm === 'afterlife' ? 1536 : 1368;
    this.height = (width * 2) / 3;
    const panel = { picture, width, height: this.height };
    this.view.addChild(this.art);
    this.art.scale.set(picture.width / width, picture.height / this.height);
    if (realm === 'reef') {
      this.current = new ReefCurrent(panel);
      this.art.addChild(this.current.patches, this.current.flags);
    } else {
      this.runoff = new WaterChutes(panel, realm);
      this.art.addChild(this.runoff.spindrift, this.runoff.mesh);
    }
    if (realm === 'gut') {
      this.gut = new GutFlow(panel);
      this.art.addChild(this.gut.lining, this.gut.drops);
    }
    this.foam = new WaterFoam(panel, realm);
    this.art.addChild(this.foam.mesh);
    if (realm === 'afterlife' && lifering) {
      this.tube = new WaterTube(panel, lifering);
      this.art.addChild(this.tube.rider, this.tube.crown);
    }
    if (
      !cast ||
      cast.get(costumePath('ringpull')).width <= 1 ||
      !dressed(realm, cast)
    )
      return;
    switch (realm) {
      case 'afterlife':
        this.show = new HighDive(cast);
        break;
      case 'reef':
        this.show = new Backwash(cast);
        break;
      case 'gut':
        this.show = new Unravelling(cast, panel);
        break;
    }
    this.art.addChild(this.show.view);
  }

  /** Both prints carry the same clock, including the one beyond the edge of the screen. */
  wreck(time: number) {
    if (this.first >= 0) return;
    this.first = time;
    this.impact.wreck(time);
  }

  /** Queue an early second blow until the two divers have actually reached the ring. */
  kick(time: number, side: Side) {
    if (this.first < 0 || time < this.first || !this.show) return;
    if (this.feed < 0) this.feed = Math.max(time, this.first + this.show.ready);
    this.impact.kick(time, side);
  }

  /** The crop and the fighting lane are in fractions of the full painting. */
  fitSky(top: number, visible: number) {
    this.top = top;
    this.visible = visible;
  }

  /** Only the live bowl can take a return. The second print stops at the drain. */
  rival(e: Enemy, boss: Container) {
    if (this.show instanceof Backwash && e.actor === 'lobster')
      this.show.throne(boss)?.wound(this.clock, e);
  }

  /** Hold the departing king precisely through the second bounce. */
  finish(actor: ActorId, boss: Container) {
    if (this.show instanceof Backwash && actor === 'lobster')
      return this.show.throne(boss)?.flop(this.clock);
    return undefined;
  }

  /** Keep the entire throw between the score and the lane without moving the waterline.
   * @hot
   */
  private stage(time: number, tier: number, lane: number) {
    const show = this.show;
    if (!show) return;
    const air = lane + this.top * this.height;
    show.view.visible = air > 36;
    if (!show.view.visible) return;
    const width = this.height * 1.5;
    const room = width * this.visible;
    const size = Math.min(1.3, room / 682, (air - 12) / 403);
    const span = ease.smoothstep((room / size - 694) / 832);
    const x = width * 0.5 + room * (0.042 - 0.03 * span);
    // In portrait the safety board cuts across the left bank. Use the spare sky.
    const floor = lane - 9 - 0.025 * air - 0.31 * Math.max(0, air - 414 * size);
    show.view.position.set(x, floor);
    show.view.scale.set(size);
    this.impact.frame(time);
    show.frame(
      time,
      this.feed < 0 ? -1 : time - this.feed,
      this.impact,
      span,
      tier,
    );
  }

  /** Repainting any material during the world's dissolve would expose a hard patch.
   * cutoff is the top of the fighting lane as a fraction of the painting's height.
   * @hot
   */
  frame(time: number, tier: number, cutoff: number, fadeDuration: number) {
    this.clock = time;
    const lane = cutoff * this.height;
    this.art.visible = time >= fadeDuration;
    if (!this.art.visible) return;
    this.art.alpha = fadeDuration
      ? ease.smoothstep((time - fadeDuration) / 0.3)
      : 1;
    this.current?.frame(time, lane);
    this.runoff?.frame(time, tier, lane);
    this.gut?.frame(time, lane);
    this.foam.frame(time, lane);
    this.tube?.frame(Math.max(0, time - fadeDuration), lane);
    this.stage(time, tier, lane);
  }
}
