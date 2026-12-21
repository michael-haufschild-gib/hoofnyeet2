import type { Texture } from 'pixi.js';
import type { Tier } from '../../../../../../packages/core/src/index';
import { Atlas } from '../../../../../../packages/render/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { finaleMechanism } from '../finale/finale';
import { YolkBelt } from './brooder';
import { LastRitesDiner } from './diner';
import { OmeletteDome } from './dome';
import { FuneraryFlume } from './flume';
import { PorcelainFleet } from './galleon';
import { EggCupNebula } from './nebula';
import {
  MIDWAY_FIT,
  midwayPage,
  type MidwayLevel,
  type MidwaySheet,
} from './pages';
import { PartedWash } from './parting';
import { SecondhandSouls } from './souls';
import { EggWash } from './washer';
import { MidwayWreck } from './wreck';

function mechanism(level: MidwayLevel, parts: MidwaySheet, art: FuryArt) {
  switch (level) {
    case 17:
      return new EggCupNebula(parts);
    case 18:
      return new FuneraryFlume(parts);
    case 19:
      return new PorcelainFleet(parts);
    case 20:
      return new LastRitesDiner(parts, art);
    case 29:
      return new YolkBelt(parts);
    case 30:
      return new SecondhandSouls(parts);
    case 31:
      return new EggWash(parts);
    case 32:
      return new OmeletteDome(parts);
    default:
      return finaleMechanism(level, parts);
  }
}

/** One moving assembly in the painting's coordinate system. The scene owns both images. */
export class MidwayMotion {
  beltAge: number | undefined;
  readonly view;
  private readonly stage: ReturnType<typeof mechanism>;
  private readonly ridge: number;
  private readonly sheet;
  private readonly damage = new MidwayWreck();

  constructor(
    level: MidwayLevel,
    picture: Texture,
    sheet: Texture,
    art: FuryArt,
  ) {
    const parts = new Atlas(sheet, midwayPage(level).frames);
    this.sheet = parts;
    this.stage = mechanism(level, parts, art);
    this.view = this.stage.view;
    this.view.once('destroyed', () => parts.destroy());
    this.view.scale.set(picture.width / 1536, picture.height / 1024);
    this.ridge = MIDWAY_FIT[level].ridge;
  }

  /** Only the main print lends its foam and damage history to the full-width wash. */
  partSea(picture: Texture) {
    return this.stage instanceof EggWash
      ? new PartedWash(picture, this.sheet, this.damage)
      : null;
  }

  /** The crop can change in mid-flight without resetting the mechanism. */
  fitSky(top: number, visible: number) {
    if (this.stage instanceof LastRitesDiner) this.stage.fitSky(top);
    this.dome?.fitSky(top, visible);
  }

  /** The same district can have a different machine on its next visit. */
  get dome() {
    return this.stage instanceof OmeletteDome ? this.stage : null;
  }

  /** The first successful special or first boss wound starts the one persistent wreck. @hot */
  wreck(seconds: number) {
    this.damage.begin(seconds);
  }

  /** Every connected leg winds its own side, including simultaneous left and right kicks. @hot */
  kick(seconds: number, side: Side) {
    this.damage.kick(seconds, side);
  }

  /** Hold the opening pose through the dissolve, even if a frame skips the end of it. @hot */
  frame(seconds: number, tier: Tier, cutoff: number, fadeDuration: number) {
    const active = cutoff >= this.ridge - 0.004 && seconds >= fadeDuration;
    const t = active ? seconds - fadeDuration : 0;
    this.stage.frame(
      t,
      tier,
      active ? this.damage.sample(seconds) : null,
      this.beltAge,
    );
  }
}
