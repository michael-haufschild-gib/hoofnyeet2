import { ease } from '../../../../../packages/core/src/index';
import {
  DEMOLITION_FLIGHT,
  demolitionFlight,
  demolitionSide,
} from '../../sim/demolition';
import type { Demolition, DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';

// Inset from each flank, the two solid impact bands, then the lift
// needed to clear loose fittings. The shuttle fin is well above its cabin.
const PROFILE: Record<
  DemolitionTarget,
  readonly [inset: number, belt: number, crown: number, lift: number]
> = {
  trabant: [12, 64, 110, 136],
  challenger: [14, 97, 122, 225],
  orphanage: [18, 78, 188, 226],
  box: [23, 58, 188, 236],
  binder: [15, 72, 213, 248],
  moon: [22, 104, 151, 253],
  planet: [22, 105, 179, 226],
  cabinet: [16, 70, 204, 241],
};

class Stud {
  x = 0;
  y = 0;
  private across = 0;
  private offset = 0;

  // Two shoes, separated vertically on a door and horizontally on the roof.
  hit(
    key: Side,
    lane: number,
    belt: number,
    roof: number,
    target: DemolitionTarget,
  ) {
    const high = 1 - lane * lane;
    this.across = lane;
    this.offset = 12 * key * high;
    // Clear the windscreen and keep both heels on the shuttle's narrow nose.
    const crown = target === 'trabant' ? high * high * high : high;
    const split = target === 'challenger' ? 7 : 12;
    this.y = -belt - (roof - belt) * crown + key * lane * split;
  }

  hold(edge: number) {
    this.x = this.across * edge + this.offset;
  }
}

/** The shared arc drives the runner, her shadow and the two contact points. */
export class ScrapVault {
  readonly shoes = { [-1]: new Stud(), 1: new Stud() };
  readonly lift;
  readonly belt;
  readonly inset;
  private readonly roof;
  private readonly round;
  private readonly span;
  private lane = 0;
  x = 0;
  side: Side;
  rise = 0;
  turn = 0;
  crouch = 0;

  constructor(round: Readonly<Demolition>, reach: number) {
    this.round = round;
    [this.inset, this.belt, this.roof, this.lift] = PROFILE[round.target];
    this.span = reach + 91;
    this.side = demolitionSide(round);
  }

  /** Take off from the breaking blow, coast at the top and absorb the landing on bent knees. @hot */
  pose(tick: number) {
    const round = this.round;
    const landing = demolitionSide(round);
    const flight = demolitionFlight(round, tick);
    const t = ease.linear((flight - 0.08) / 0.84);
    this.lane = landing * (2 * ease.smoothstep(t) - 1);
    this.side = flight < 0.5 ? (landing === 1 ? -1 : 1) : landing;
    this.x = this.span * this.lane;
    this.rise = 4 * t * (1 - t);
    this.turn = 1 - ease.smoothstep(Math.abs(this.lane) * 1.6);
    const plant =
      round.jumpedAt === undefined
        ? 14
        : tick - round.jumpedAt - DEMOLITION_FLIGHT;
    const gather =
      ease.smoothstep(flight / 0.08) *
      (1 - ease.smoothstep((flight - 0.08) / 0.12));
    this.crouch =
      gather +
      ease.smoothstep((plant + 4) / 6) *
        (1 - ease.smoothstep((plant - 2) / 12));
  }

  /** Keep each planted strike on its panel through the turn. @hot */
  strike(key: Side, edge: number) {
    const shoe = this.shoes[key];
    shoe.hit(key, this.lane, this.belt, this.roof, this.round.target);
    shoe.hold(edge);
    return shoe;
  }
}
