import { billedLead } from './controls/billing';
import { type BitmapText, Container, Graphics } from 'pixi.js';
import { bossAt, overtime, plusOneAt } from '../sim/content/realms';
import { entryTime } from '../sim/chart/compose';
import { oppositionLeft } from '../sim/combat/charge';
import { survivingBosses } from '../sim/combat/blast';
import { landedRecently, rampage } from '../sim/combat/slay';
import {
  autoInSight,
  nuclearOpening,
  superName,
  SWEEP_TIME,
} from '../sim/combat/supers';
import { RAMPAGE_TIME } from '../sim/tuning';
import type { FuryState, Side, SuperId } from '../sim/types/types';
import type { FuryArt } from './art';
import { levelTicket, luckyCoin, RagePortrait } from './controls/fair';
import { FightPurse } from './controls/purse';
import { BossGauge, Gauge } from './controls/gauge';
import { fitWord, inkLabel } from './controls/keycap';
import { Captions } from './gear/captions';
import { ringLettering } from './controls/print';
import type { Layout } from './stage';

const COMBO_TINTS = [0xffffff, 0xffe066, 0xffa53a, 0xff5a4a, 0xff4fd8];
const INK = 0x201022;
const POINTS = new Intl.NumberFormat('en-US');
type Chamber =
  | 'AUTO'
  | 'BANKED'
  | 'NEXT KICK'
  | 'KICK LEFT'
  | 'KICK RIGHT'
  | 'LEFT'
  | 'RIGHT'
  | 'EITHER'
  | 'aim'
  | 'both';

function rageTitle(s: FuryState, raging: boolean) {
  if (s.phase === 'boss' && s.meter.rage === 1) return 'BANKED';
  if ((raging || s.meter.rage === 1) && !landedRecently(s) && oppositionLeft(s))
    return 'KICK!';
  return raging ? 'RAMPAGE!' : 'RAGE';
}

function laneWord(side: Side, compact: boolean): Chamber {
  if (side === -1) return compact ? 'LEFT' : 'KICK LEFT';
  return compact ? 'RIGHT' : 'KICK RIGHT';
}

// Only the opening volley holds the same perch. Once charges start, a boss
// can cross and the escort can switch sides while the weapon is sweeping.
function openingAim(s: FuryState, compact: boolean): Chamber {
  const lead = s.enemies.find((e) => e.kind === 'boss');
  if (!lead || lead.hard || lead.count > 1) return 'NEXT KICK';
  if (s.enemies.some((e) => e.side !== lead.side && e.kind !== 'vip'))
    return 'NEXT KICK';
  const end = s.time + SWEEP_TIME;
  for (const note of s.chart) {
    if (entryTime(note) > end) break;
    if (note.side !== lead.side) return 'NEXT KICK';
  }
  return laneWord(lead.side, compact);
}

function waveAim(s: FuryState, compact: boolean): Chamber {
  const left = autoInSight(s, -1);
  const right = autoInSight(s, 1);
  if (left && right) return compact ? 'EITHER' : 'NEXT KICK';
  if (left || right) return laneWord(left ? -1 : 1, compact);
  return 'BANKED';
}

function chamberOf(s: FuryState, compact: boolean): Chamber {
  const { armed, weapon } = s.meter;
  if (!armed) return 'AUTO';
  if (weapon === 'nuke' && s.phase === 'boss') {
    const targets = survivingBosses(s);
    if (targets === 2) return nuclearOpening(s) ?? 'both';
    return targets === 1 ? 'NEXT KICK' : 'BANKED';
  }
  if (!oppositionLeft(s)) return 'BANKED';
  return s.phase === 'wave' ? waveAim(s, compact) : openingAim(s, compact);
}

function cartridgeWord(chamber: Chamber, weapon: SuperId) {
  if (chamber === 'aim') return 'NUKE · WAIT FOR 2';
  if (chamber === 'both') return 'NUKE BOTH!';
  return chamber + ' · ' + superName(weapon);
}

/** Keep the rotating combo inside the cutout and reserve the coin's diameter and gutter. */
function fitFigures(
  row: BitmapText,
  x: number,
  y: number,
  width: number,
  height: number,
  coin = false,
) {
  row.position.set(x, y);
  const { width: span, height: rise } = row.bounds;
  const tilt = Math.abs(row.rotation);
  row.scale.set(
    Math.min(
      width / Math.max(1, span + (tilt + (coin ? 0.91 : 0)) * rise),
      height / Math.max(1, rise + tilt * span),
    ),
  );
}

/**
 * Level, score and cash above two automatic weapons. The middle key owns
 * the manual special. Only the bosses get a life meter.
 */
export class Hud {
  readonly purse = new FightPurse();
  readonly view = new Container();
  private readonly level = inkLabel('', 36);
  private readonly score = ringLettering(44);
  private numbersLayout: Layout | null = null;
  private clearing = false;
  private readonly combo = ringLettering(44);
  private readonly coins = ringLettering(44);
  private readonly ticket = new Graphics();
  private readonly stamp = luckyCoin();
  private readonly auto = new Gauge('weapon');
  private readonly rage = new Gauge('rage');
  private readonly mug: RagePortrait;
  private readonly host = new BossGauge();
  private readonly guest = new BossGauge();
  private readonly mood = inkLabel('', 21);
  private readonly captions = new Captions();
  private shown = { score: -1, combo: -1, coins: -1, stop: -1 };
  private weapon: SuperId | null = null;
  private chamber: Chamber = 'AUTO';
  private rolling = 0;
  private bump = 0;

  constructor(art: FuryArt) {
    this.level.style.stroke = { color: INK, width: 0 };
    this.level.tint = INK;
    this.mug = new RagePortrait(art);
    this.rage.addChild(this.mug);
    this.mug.setSize(35);
    this.mug.position.set(-14, 0);
    this.coins.anchor.x = 1;
    this.coins.tint = 0xffd245;
    this.mood.tint = 0xd4ffa1;
    this.view.addChild(
      this.ticket,
      this.level,
      this.score,
      this.combo,
      this.coins,
      this.stamp,
    );
    this.view.addChild(this.auto, this.rage, this.host, this.guest);
    this.view.addChild(this.mood, this.captions.view, this.purse);
  }

  // Without a split, the crown rises through the numbers. The right
  // status slot is free of heckles and boss plates throughout the payout.
  private placeScore(layout: Layout) {
    const { board, sky, ui } = layout;
    let { scoreX: x, numbersY: y, scoreSpace: width } = board;
    if (this.clearing && !layout.portrait) {
      const room = board.shallow
        ? board.right - sky.verdict.right - 5 * ui
        : board.flank;
      width = Math.max(1, Math.min(width, room));
      x = board.right - width / 2;
      y = board.statusY;
    }
    fitFigures(this.score, x, y, width, 31 * ui);
  }

  private layScore(s: FuryState, layout: Layout, dt: number, refit: boolean) {
    const target = this.purse.score(s);
    if (!this.numbersLayout) this.rolling = s.checkpoint.tally.score;
    this.rolling += (target - this.rolling) * Math.min(1, dt * 12);
    const value = Math.round(target - this.rolling < 5 ? target : this.rolling);
    const { ui, board } = layout;
    const { numbersY: y, head, cashX } = board;
    if (value !== this.shown.score || refit) {
      this.shown.score = value;
      this.score.text = POINTS.format(value);
      this.placeScore(layout);
    }
    const coins = this.purse.balance(s);
    if (coins !== this.shown.coins || this.numbersLayout !== layout) {
      this.shown.coins = coins;
      this.coins.text = String(coins);
      fitFigures(this.coins, cashX, y, head, 26 * ui, true);
      const diameter = this.coins.height * 0.8;
      this.stamp.position.set(cashX - this.coins.width - diameter * 0.61, y);
      this.stamp.scale.set(diameter / 24);
    }
  }

  private layLevel(s: FuryState, layout: Layout) {
    this.host.nameBoss(billedLead(s), layout);
    this.guest.nameBoss(plusOneAt(s.route, s.stop), layout);
    const { ui, board } = layout;
    const { left, numbersY: y, head, density } = board;
    const label = board.short && head < 66 ? 'LV ' : 'LEVEL ';
    this.level.text = label + (s.stop + 1);
    this.ticket.position.set(left, y);
    this.ticket.scale.set(ui);
    levelTicket(this.ticket, head / ui);
    fitWord(this.level, left + head / 2, y, head - 15 * ui, 22 * ui, density);
  }

  private placeCombo(layout: Layout, height: number) {
    const { board, ui } = layout;
    let { comboX: x, comboY: y, comboSpace: width } = board;
    if (this.clearing && layout.portrait) x = board.right - width / 2;
    else if (this.clearing) {
      const left = board.left + board.head + 5 * ui;
      width = Math.max(1, Math.min(width, board.left + board.flank - left));
      x = left + width / 2;
      y = board.numbersY;
    }
    const cap = board.split ? 30 : 34;
    fitFigures(this.combo, x, y, width, Math.min(height, cap) * ui);
  }

  private layCombo(s: FuryState, layout: Layout, dt: number, refit: boolean) {
    const combo = s.tally.combo;
    const changed = combo !== this.shown.combo;
    if (combo > this.shown.combo) this.bump = 1;
    this.shown.combo = combo;
    this.combo.visible = combo >= 2;
    if (!this.combo.visible) return;
    if (changed) {
      this.combo.text = combo + '\u00D7';
      const heat = Math.min(COMBO_TINTS.length - 1, Math.floor(combo / 12));
      this.combo.tint = COMBO_TINTS[heat] ?? 0xffffff;
    } else if (!refit && this.bump === 0) return;
    this.bump = Math.max(0, this.bump - dt * 7);
    const height = 26 + Math.min(4, combo * 0.12) + 4 * this.bump;
    this.combo.rotation = -0.065 + this.bump * 0.12;
    this.placeCombo(layout, height);
  }

  private layMeters(s: FuryState, layout: Layout, dt: number) {
    this.rage.visible = this.auto.visible = !this.purse.present(s, layout);
    if (!this.auto.visible) return;
    const { board } = layout;
    const { left, gaugeY, rageEnd, weaponStart, beforePause } =
      s.phase === 'boss' ? board.bout : board;
    const raging = s.meter.opening === 'remaining' || rampage(s);
    const span = RAMPAGE_TIME * s.mods.furyTime;
    const fill = raging ? (s.meter.until - s.time) / span : s.meter.rage;
    this.rage.title.text = rageTitle(s, raging);
    this.rage.title.tint = raging ? 0xfff2a8 : 0xffd0ec;
    this.mug.visible = rageEnd - left >= 99 * layout.ui;
    const start = left + (this.mug.visible ? 28 * layout.ui : 0);
    if (this.mug.visible) this.mug.update(fill, raging, dt);
    this.rage.show(layout, start, gaugeY, rageEnd - start, fill, 0xfa3473);
    this.layWeapon(s, layout, weaponStart, gaugeY, beforePause - weaponStart);
  }

  private layWeapon(
    s: FuryState,
    layout: Layout,
    x: number,
    y: number,
    width: number,
  ) {
    // Keep the weapon legible beside the cue on a short landscape screen.
    this.nameAuto(s, width < 180 * layout.ui);
    this.auto.show(
      layout,
      x,
      y,
      width,
      s.meter.armed ? 1 : s.meter.meter,
      this.chamber === 'both' ? 0x19af93 : 0xff981d,
    );
  }

  private nameAuto(s: FuryState, compact: boolean) {
    const { armed, weapon } = s.meter;
    const chamber = chamberOf(s, compact);
    if (this.weapon === weapon && this.chamber === chamber) return;
    this.weapon = weapon;
    this.chamber = chamber;
    this.auto.title.text = cartridgeWord(chamber, weapon);
    this.auto.title.tint = armed ? 0xfff2a8 : 0xffecdb;
  }

  private setLevel(s: FuryState) {
    this.shown.stop = s.stop;
    const status = overtime(s.route, s.stop) ? 'OVERTIME' : 'MADNESS';
    this.mood.text = s.muts.length ? status + ' ×' + s.muts.length : '';
  }

  private layBosses(s: FuryState, layout: Layout, bosses: boolean) {
    const lead = bosses && bossAt(s.route, s.stop);
    const host = lead
      ? s.enemies.find((e) => e.kind === 'boss' && e.actor === lead.actor)
      : undefined;
    const guest = bosses
      ? s.enemies.find((e) => e.kind === 'boss' && e !== host)
      : undefined;
    const flipped = host ? host.side === 1 : guest?.side === -1;
    this.host.track(s, host, layout, !flipped);
    this.guest.track(s, guest, layout, flipped);
  }

  private layStatus(s: FuryState, layout: Layout, dt: number) {
    const { right, flank, statusY } = layout.board;
    const bosses = s.phase === 'boss';
    this.layBosses(s, layout, bosses);
    const playing = bosses || s.phase === 'clear';
    // The stage keeps ticking under the perk tray with the departing stop's number.
    const heckling =
      s.phase === 'intro' || s.phase === 'wave' || s.phase === 'lull';
    this.captions.update(heckling ? s.stop : null, layout, dt);
    this.mood.visible =
      !playing && !!this.mood.text && !this.captions.view.visible;
    if (this.mood.visible) {
      fitWord(
        this.mood,
        right,
        statusY,
        flank,
        22 * layout.ui,
        layout.board.density,
      );
      this.mood.x -= this.mood.width / 2;
    }
  }

  /** Return true on the exact frame both bosses become targets for the armed nuke. */
  update(s: FuryState, layout: Layout, dt: number) {
    const previous = this.chamber;
    const changed = this.shown.stop !== s.stop;
    if (changed) this.setLevel(s);
    if (changed || this.numbersLayout !== layout) this.layLevel(s, layout);
    const clearing = s.phase === 'clear' && !layout.board.split;
    const refit = this.numbersLayout !== layout || clearing !== this.clearing;
    this.clearing = clearing;
    this.layScore(s, layout, dt, refit);
    this.layCombo(s, layout, dt, refit);
    this.numbersLayout = layout;
    this.layMeters(s, layout, dt);
    this.layStatus(s, layout, dt);
    return previous !== 'both' && this.chamber === 'both';
  }
}
