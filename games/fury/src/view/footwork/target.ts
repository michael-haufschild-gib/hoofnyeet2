import { commandTarget } from '../../sim/combat/perform';
import { commandShow, type CommandStrike } from '../../sim/types/command';
import type { SpecialAttack } from '../../sim/types/special';
import type { FuryState } from '../../sim/types/types';
import type { CastView } from '../cast';
import type { ContactGrid } from './contact';

/** @hot */
function coming(strikes: readonly CommandStrike[], age: number) {
  for (let i = 0; i < strikes.length; i++) {
    const beat = strikes[i];
    if (!beat || beat.tick <= age) continue;
    if (beat.tick - age <= 40 && beat.count !== 'all') return i;
    break;
  }
  return -1;
}

/** A wind-up can follow a visible actor. Only a recorded hit can take that actor. */
export class StrikeTarget {
  private readonly cast: Pick<CastView, 'where'>;
  private readonly move?: SpecialAttack;
  private readonly lead = { strike: -1, x: 0, y: 0, h: 0 };
  private grid?: ContactGrid;
  private source?: ContactGrid;

  constructor(cast: Pick<CastView, 'where'>, move?: SpecialAttack) {
    this.cast = cast;
    this.move = move;
  }

  /** Keep stable camera identity between turns so a victim already in flight only projects once. */
  screen(s: FuryState, layout: ContactGrid) {
    if (
      !this.grid ||
      this.source !== layout ||
      this.grid.ground !== layout.ground ||
      this.grid.zoom !== layout.zoom
    ) {
      this.grid = { zoom: layout.zoom, ground: layout.ground, lead: this.lead };
      this.source = layout;
    }
    this.follow(s);
    return this.grid;
  }

  /** @hot */
  private follow(s: FuryState) {
    const { move, lead } = this;
    lead.strike = -1;
    if (!move?.footwork) return;
    const score = commandShow(move.footwork.code);
    if (move.caught.length === score.limit) return;
    const i = coming(score.strikes, s.step - move.startTick);
    const beat = score.strikes[i];
    if (!beat) return;
    const enemy = commandTarget(s, move, beat, move.footwork);
    if (!enemy) return;
    const body = this.cast.where(enemy.uid, true);
    if (!body) return;
    lead.strike = i;
    lead.x = body.x;
    lead.y = body.y;
    lead.h = body.h;
  }
}
