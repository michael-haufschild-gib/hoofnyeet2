import {
  CanvasTextMetrics,
  Container,
  Graphics,
  Text,
  type TextStyle,
} from 'pixi.js';
import { bossAt, overtime, plusOneAt } from '../sim/content/realms';
import { oppositionLeft } from '../sim/combat/charge';
import { survivingBosses } from '../sim/combat/blast';
import { landedRecently, rampage } from '../sim/combat/slay';
import { nuclearOpening, superName } from '../sim/combat/supers';
import { RAMPAGE_TIME } from '../sim/tuning';
import type { Enemy, FuryState, SuperId } from '../sim/types/types';
import type { FuryArt } from './art';
import { levelTicket, luckyCoin, RagePortrait } from './controls/fair';
import { FightPurse } from './controls/purse';
import { Gauge } from './controls/gauge';
import { fitWord, inkLabel } from './controls/keycap';
import { Captions } from './gear/captions';
import { rasterLabel } from './popups';
import type { Layout } from './stage';

const COMBO_TINTS = [0xffffff, 0xffe066, 0xffa53a, 0xff5a4a, 0xff4fd8];
const INK = 0x201022;
const POINTS = new Intl.NumberFormat('en-US');
type Chamber = 'AUTO' | 'BANKED' | 'NEXT KICK' | 'aim' | 'both';

function chamberOf(s: FuryState): Chamber {
  const { armed, weapon } = s.meter;
  if (!armed) return 'AUTO';
  if (weapon === 'nuke' && s.phase === 'boss') {
    const targets = survivingBosses(s);
    if (targets === 2) return nuclearOpening(s) ?? 'both';
    return targets === 1 ? 'NEXT KICK' : 'BANKED';
  }
  return oppositionLeft(s) ? 'NEXT KICK' : 'BANKED';
}

function cartridgeWord(chamber: Chamber, weapon: SuperId) {
  if (chamber === 'aim') return 'NUKE · WAIT FOR 2';
  if (chamber === 'both') return 'NUKE BOTH!';
  return chamber + ' · ' + superName(weapon);
}

/**
 * Share one set of 44px glyph textures across the three counters. Keep
 * spares on their row so repeated figures need no new canvas or texture.
 */
class Figures extends Container<Text> {
  readonly ink: TextStyle;
  private span = 0;
  private rise = 0;

  constructor(ink?: TextStyle) {
    super();
    this.ink = ink ?? this.addChild(inkLabel('0', 44)).style;
  }

  private figure(at: number, char: string) {
    const here = this.children[at];
    for (let i = at; i < this.children.length; i += 1) {
      const child = this.children[i];
      if (child?.text !== char) continue;
      if (here && child !== here) this.swapChildren(child, here);
      return child;
    }
    const glyph = new Text({ text: char, style: this.ink, anchor: 0.5 });
    return this.addChildAt(glyph, at);
  }

  /** The outline extends beyond the advance only once. The coin carries its own space. */
  write(value: string, layout: Layout) {
    let x = 0;
    let index = 0;
    for (const char of value) {
      const label = this.figure(index++, char === '\u25cf' ? '\u25cf ' : char);
      const metrics = CanvasTextMetrics.measureText(label.text, label.style);
      label.visible = true;
      rasterLabel(
        label,
        (34 * layout.ui) / metrics.height,
        layout.board.density,
      );
      label.x = x + metrics.width / 2;
      this.span = x + metrics.width;
      this.rise = metrics.height;
      x += metrics.maxLineWidth;
    }
    for (let i = index; i < this.children.length; i += 1) {
      const spare = this.children[i];
      if (spare) spare.visible = false;
    }
  }

  /** The outer digits swing into the cutout before the centre of the word does. */
  fit(x: number, y: number, width: number, height: number, right = false) {
    this.position.set(x, y);
    this.pivot.x = right ? this.span : this.span / 2;
    const tilt = Math.abs(this.rotation);
    this.scale.set(
      Math.min(
        width / Math.max(1, this.span + tilt * this.rise),
        height / Math.max(1, this.rise + tilt * this.span),
      ),
    );
  }
}

/**
 * Level, score and cash above two automatic weapons. The middle key owns
 * the manual special. Only the bosses get a life meter.
 */
export class Hud {
  readonly purse = new FightPurse();
  readonly view = new Container();
  private readonly level = inkLabel('', 36);
  private readonly score = new Figures();
  private numbersLayout: Layout | null = null;
  private readonly combo = new Figures(this.score.ink);
  private readonly coins = new Figures(this.score.ink);
  private readonly ticket = new Graphics();
  private readonly stamp = luckyCoin();
  private readonly auto = new Gauge('weapon');
  private readonly rage = new Gauge('rage');
  private readonly mug: RagePortrait;
  private readonly host = new Gauge('boss');
  private readonly guest = new Gauge('boss');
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

  private layScore(s: FuryState, layout: Layout, dt: number) {
    const target = this.purse.score(s);
    this.rolling += (target - this.rolling) * Math.min(1, dt * 12);
    const value = Math.round(target - this.rolling < 5 ? target : this.rolling);
    const { ui, board } = layout;
    const { numbersY: y, head, beforePause } = board;
    if (value !== this.shown.score || this.numbersLayout !== layout) {
      this.shown.score = value;
      this.score.write(POINTS.format(value), layout);
      this.score.fit(board.scoreX, y, board.scoreSpace, 31 * ui);
    }
    const coins = this.purse.balance(s);
    if (coins !== this.shown.coins || this.numbersLayout !== layout) {
      this.shown.coins = coins;
      this.coins.write('\u25cf' + coins, layout);
      this.coins.fit(beforePause, y, head, 26 * ui, true);
      const scale = this.coins.scale.x;
      const mark = this.coins.children[0];
      const diameter = Math.min(21 * ui, (mark?.width ?? 0) * scale * 0.97);
      this.stamp.position.set(
        beforePause - this.coins.pivot.x * scale + diameter * 0.33,
        y,
      );
      this.stamp.scale.set(diameter / 24);
    }
  }

  private layLevel(layout: Layout) {
    const { ui, board } = layout;
    const { left, numbersY: y, head, density } = board;
    this.ticket.position.set(left, y);
    this.ticket.scale.set(ui);
    levelTicket(this.ticket, head / ui);
    fitWord(this.level, left + head / 2, y, head - 15 * ui, 22 * ui, density);
  }

  private layCombo(s: FuryState, layout: Layout, dt: number) {
    const combo = s.tally.combo;
    const changed = combo !== this.shown.combo;
    if (combo > this.shown.combo) this.bump = 1;
    this.shown.combo = combo;
    this.combo.visible = combo >= 2;
    if (!this.combo.visible) return;
    if (changed || this.numbersLayout !== layout) {
      this.combo.write(combo + '\u00D7', layout);
      const heat = Math.min(COMBO_TINTS.length - 1, Math.floor(combo / 12));
      this.combo.tint = COMBO_TINTS[heat] ?? 0xffffff;
    }
    this.bump = Math.max(0, this.bump - dt * 7);
    const height = 26 + Math.min(4, combo * 0.12) + 4 * this.bump;
    const { comboX, comboY, comboSpace, split } = layout.board;
    this.combo.rotation = -0.065 + this.bump * 0.12;
    this.combo.fit(
      comboX,
      comboY,
      comboSpace,
      Math.min(height, split ? 30 : 34) * layout.ui,
    );
  }

  private layMeters(s: FuryState, layout: Layout, dt: number) {
    this.rage.visible = this.auto.visible = !this.purse.present(s, layout);
    if (!this.auto.visible) return;
    const { board } = layout;
    const { left, gaugeY, rageEnd, weaponStart, beforePause } =
      s.phase === 'boss' ? board.bout : board;
    const raging = rampage(s);
    const span = RAMPAGE_TIME * s.mods.furyTime;
    const fill = raging ? (s.meter.until - s.time) / span : s.meter.rage;
    const cold = raging && !landedRecently(s) && oppositionLeft(s);
    this.rage.title.text = cold ? 'KICK!' : raging ? 'RAMPAGE!' : 'RAGE';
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
    this.nameAuto(s);
    this.auto.show(
      layout,
      x,
      y,
      width,
      s.meter.armed ? 1 : s.meter.meter,
      this.chamber === 'both' ? 0x19af93 : 0xff981d,
    );
  }

  private nameAuto(s: FuryState) {
    const { armed, weapon } = s.meter;
    const chamber = chamberOf(s);
    if (this.weapon === weapon && this.chamber === chamber) return;
    this.weapon = weapon;
    this.chamber = chamber;
    this.auto.title.text = cartridgeWord(chamber, weapon);
    this.auto.title.tint = armed ? 0xfff2a8 : 0xffecdb;
  }

  private setLevel(s: FuryState) {
    this.shown.stop = s.stop;
    this.level.text = 'LEVEL ' + (s.stop + 1);
    this.host.title.text = bossAt(s.route, s.stop).name.toUpperCase();
    this.guest.title.text =
      plusOneAt(s.route, s.stop)?.name.toUpperCase() ?? '';
    const status = overtime(s.route, s.stop) ? 'OVERTIME' : 'MADNESS';
    this.mood.text = s.muts.length ? status + ' ×' + s.muts.length : '';
  }

  private drawBoss(
    label: Gauge,
    boss: Enemy | undefined,
    x: number,
    layout: Layout,
  ) {
    label.visible = boss !== undefined;
    if (!boss) return;
    const ratio = boss.hp / boss.maxHp;
    label.show(
      layout,
      x,
      layout.board.bout.statusY,
      layout.board.bout.flank,
      ratio,
      ratio <= 0.5 ? 0xff3a3a : 0xc8203a,
    );
  }

  private layBosses(s: FuryState, layout: Layout, bosses: boolean) {
    const left = layout.board.left;
    const { right, flank } = layout.board.bout;
    const lead = bosses && bossAt(s.route, s.stop);
    const host = lead
      ? s.enemies.find((e) => e.kind === 'boss' && e.actor === lead.actor)
      : undefined;
    const guest = bosses
      ? s.enemies.find((e) => e.kind === 'boss' && e !== host)
      : undefined;
    const flipped = host ? host.side === 1 : guest?.side === -1;
    this.drawBoss(this.host, host, flipped ? right - flank : left, layout);
    this.drawBoss(this.guest, guest, flipped ? left : right - flank, layout);
  }

  private layStatus(
    s: FuryState,
    layout: Layout,
    dt: number,
    introducing: boolean,
  ) {
    const { right, flank, statusY } = layout.board;
    const bosses = s.phase === 'boss';
    this.layBosses(s, layout, bosses && !introducing);
    const playing = bosses || s.phase === 'clear';
    this.captions.update(playing ? null : s.stop, layout, dt);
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
  update(s: FuryState, layout: Layout, dt: number, introducing: boolean) {
    const previous = this.chamber;
    const changed = this.shown.stop !== s.stop;
    if (changed) this.setLevel(s);
    if (changed || this.numbersLayout !== layout) this.layLevel(layout);
    this.layScore(s, layout, dt);
    this.layCombo(s, layout, dt);
    this.numbersLayout = layout;
    this.layMeters(s, layout, dt);
    this.layStatus(s, layout, dt, introducing);
    return previous !== 'both' && this.chamber === 'both';
  }
}
