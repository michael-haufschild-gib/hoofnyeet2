import { bankedAttack } from '../specials/bank';
import { type Container, Texture } from 'pixi.js';
import type { FuryCue } from '../../audio/cues';
import {
  nextSpecial,
  oppositionLeft,
  specialCharge,
} from '../../sim/combat/charge';
import { GAVEL, NAPALM } from '../../sim/combat/special';
import {
  FORECAST,
  specialCost,
  isEncore,
  type EncoreId,
  type SpecialAttack,
  type SpecialId,
} from '../../sim/types/special';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { costumePath } from '../players/program';
import type { Show } from '../show';
import { HolyCow } from './bovine';
import { Motherclucker } from './cluck';
import type { Encore } from './duet';
import { Gavelanche } from './gavel';
import { Bombers } from './napalm';
import { WeatherReport } from './orbital';
import { PainTrain } from './runaway';
import { Trojans } from './trojan';

const CAST: Record<
  EncoreId,
  new (decor: Container, art: FuryArt, overhead?: Container) => Encore
> = {
  trojan: Trojans,
  napalm: Bombers,
  bovine: HolyCow,
  runaway: PainTrain,
  gavel: Gavelanche,
  cluck: Motherclucker,
  orbital: WeatherReport,
};

type Beat = readonly [time: number, cue: FuryCue, weight: number];

const BEATS: Record<EncoreId, readonly Beat[]> = {
  trojan: [
    [0.15, 'clang', 0.08],
    [0.53, 'splinter', 0.22],
    [0.72, 'boot-slam', 0.31],
  ],
  napalm: [
    [NAPALM[0][0], 'air-raid', 0.26],
    [NAPALM[1][0], 'boot-boom', 0.24],
    [NAPALM[2][0], 'blast', 0.42],
  ],
  bovine: [
    [0.17, 'milk-jet', 0.12],
    [0.47, 'smack', 0.37],
    [0.81, 'sheep-pop', 0.19],
  ],
  runaway: [
    [0.18, 'clang', 0.19],
    [0.41, 'splinter', 0.23],
    [0.7, 'train-wreck', 0.52],
  ],
  gavel: [
    [GAVEL[0][0], 'bench-slam', 0.21],
    [GAVEL[1][0], 'bench-slam', 0.32],
    [GAVEL[2][0], 'bench-slam', 0.46],
  ],
  cluck: [
    [0.212, 'shell-crack', 0.18],
    [0.56, 'smack', 0.29],
    [0.83, 'chipper-wet', 0.31],
  ],
  orbital: [
    [FORECAST.press, 'peck-it', 0.12],
    [FORECAST.fire, 'forecast', 0.25],
    [FORECAST.split, 'world-cracks', 0.43],
    [FORECAST.hatch, 'shellshock', 0.18],
  ],
};

/** Costumes stay in the wings until their icon appears. Only one act performs at a time. */
export class Company {
  private readonly actors: Partial<Record<EncoreId, Encore>> = {};
  private readonly decor: Container;
  private readonly art: FuryArt;
  private readonly overhead: Container | undefined;
  private standing: Encore | undefined;
  private sounded = 0;
  private bout = false;
  private preparedUses = -1;
  private waiting: Encore | undefined;

  constructor(decor: Container, art: FuryArt, overhead?: Container) {
    this.overhead = overhead;
    this.decor = decor;
    this.art = art;
  }

  /** A missed press can repeat the same move. Reset both the pose and sound cursor. */
  clear(phase: FuryState['phase'] = 'wave') {
    // A wave can end mid-act. Keep the same blocking through its last frame.
    this.bout = phase === 'boss' || phase === 'clear';
    if (this.standing) this.standing.view.visible = false;
    if (this.standing instanceof WeatherReport)
      this.standing.sky.visible = false;
    this.standing = undefined;
    this.sounded = 0;
  }

  /** Two fresh kicks and SPECIAL can all land on the next tick, even as another act ends. */
  anticipate(s: FuryState) {
    const uses = s.tally.lastSpecial?.uses ?? 0;
    if (
      this.preparedUses === uses ||
      specialCharge(s) < specialCost(s.stop) - 2 ||
      !oppositionLeft(s)
    )
      return;
    const id = nextSpecial(s);
    if (isEncore(id) && !this.actors[id]) {
      if (bankedAttack(s)?.id === id) return;
      this.waiting = this.warm(id);
      if (!this.waiting) return;
    }
    this.preparedUses = uses;
  }

  /** A ready cue can beat the first draw. A slow page can miss both. */
  warm(id: SpecialId): Encore | undefined {
    if (!isEncore(id)) return;
    const known = this.actors[id];
    if (known) {
      // Keep the depth of the original entrance if another prop arrived in the meantime.
      if (known === this.waiting) {
        if (this.decor.children.at(-1) !== known.view)
          this.decor.addChild(known.view);
        this.waiting = undefined;
      }
      return known;
    }
    if (this.art.get(costumePath(id)) === Texture.EMPTY) return;
    const actor = new CAST[id](this.decor, this.art, this.overhead);
    this.actors[id] = actor;
    return actor;
  }

  /** A catch-up frame gets the latest accent, never a stack of identical gavel cracks. */
  pose(
    show: Show,
    move: SpecialAttack,
    t: number,
    reach: number,
    left: number,
    right: number,
    leftHit = left,
    rightHit = right,
  ) {
    const { id, caught } = move;
    if (!isEncore(id)) return;
    this.standing = this.warm(id);
    if (!this.standing) return;
    this.standing.view.visible = true;
    const { span, ground, sky, board, zoom } = show.stage.layout;
    const ceiling = (ground - Math.max(sky.bottom, board.bottom)) / zoom;
    if (this.standing instanceof WeatherReport)
      this.standing.frame(show.stage.layout, this.bout);
    this.standing.pose(
      t,
      reach,
      span,
      left,
      right,
      ceiling,
      leftHit,
      rightHit,
      this.bout,
    );
    if (caught.length && this.standing instanceof WeatherReport)
      this.standing.intercept(caught, show.cast.blows);
    const beats = BEATS[id];
    let beat = beats[this.sounded];
    if (!beat || beat[0] > t) return this.standing.view;
    this.sounded++;
    let later = beats[this.sounded];
    while (later && later[0] <= t) {
      beat = later;
      later = beats[++this.sounded];
    }
    show.cues.play(beat[1]);
    show.stage.shake(beat[2]);
    return this.standing.view;
  }
}
