import { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { ActorId } from '../../sim/content/roster';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { Layout } from '../stage';
import { luckyCoin } from './fair';
import { fitWord, inkLabel } from './keycap';

type Receipt = Extract<
  FuryEvent,
  { type: 'coins' | 'kill' | 'scatter' | 'rank' }
>;
const NUMBER = new Intl.NumberFormat('en-US');

/** Pool both sides and the last volley into one visible payout on the two idle meters. */
export class FightPurse extends Container {
  private readonly payout = inkLabel('', 42);
  private readonly cash = inkLabel('', 42);
  private readonly medal = luckyCoin();
  last: ActorId | null = null;
  private points = 0;
  private coins = 0;
  private layout: Layout | null = null;

  constructor() {
    super({ label: 'knockout purse' });
    this.visible = false;
    this.payout.tint = 0xffe051;
    this.cash.label = 'winning coins';
    this.cash.tint = 0xffef9c;
    this.addChild(this.payout, this.cash, this.medal);
  }

  /** Count the actual rewards already posted by the simulation, including coin modifiers. */
  add(ev: Receipt) {
    if (ev.type === 'kill' && ev.kind === 'boss') this.last = ev.actor;
    if (ev.type === 'coins') this.coins += ev.n;
    else this.points += ev.points ?? 0;
    this.layout = null;
  }

  /** The counters collect what the player just saw burst out of the boss. */
  private banked(s: FuryState) {
    return s.phase === 'clear' && s.time - s.since < 0.86;
  }

  /** Score to display before the star and the coins fly into the scoreboard. */
  score(s: FuryState) {
    return s.tally.score - (this.banked(s) ? this.points : 0);
  }

  /** Coins to display while the purse is on the way. */
  balance(s: FuryState) {
    return s.tally.coins - (this.banked(s) ? this.coins : 0);
  }

  private typeset(layout: Layout) {
    const { board, ui } = layout;
    const { left, beforePause, flank, gaugeY, density } = board;
    this.payout.text = 'K.O.  +' + NUMBER.format(this.points);
    this.cash.text = '+' + this.coins;
    this.payout.label = 'winning blow';
    const wide = Math.min(218 * ui, flank);
    const h = 30 * ui;
    fitWord(this.payout, left + wide * 0.5, gaugeY, wide, h, density);
    const width = Math.min(wide, 110 * ui);
    const x = beforePause - width * 0.5;
    fitWord(this.cash, x + h * 0.4, gaugeY, width - h, h, density);
    this.medal.position.set(
      this.cash.x - this.cash.width * 0.5 - h * 0.42,
      gaugeY,
    );
    this.medal.scale.set(h * 0.033);
    this.layout = layout;
  }

  /** Hold a clean frame for the hit. Then claim the idle meters until the cards come up. */
  present(s: FuryState, layout: Layout) {
    const age = s.time - s.since;
    const active = this.points > 0 && s.phase === 'clear';
    if (this.visible && !active) {
      this.payout.unload();
      this.cash.unload();
      this.layout = null;
    }
    this.visible = active && age >= 0.68;
    if (!active) {
      this.last = null;
      this.points = this.coins = 0;
      return false;
    }
    if (!this.visible) return true;
    if (layout !== this.layout) this.typeset(layout);
    const pull = 1 - ease.outCubic((age - 0.68) / 0.2);
    this.alpha = 1 - pull;
    // Stamp into the vacant gauges without sliding through the player's gear.
    this.pivot.y = layout.board.gaugeY;
    this.y = this.pivot.y;
    this.scale.y = 1 - 0.74 * pull;
    this.medal.scale.x = this.medal.scale.y * Math.cos(pull * Math.PI * 2);
    this.payout.rotation = pull * 0.095;
    return true;
  }
}
