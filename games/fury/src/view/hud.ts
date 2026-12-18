import { CanvasTextMetrics, Container, Graphics, Text } from 'pixi.js';
import { bossAt, overtime, plusOneAt } from '../sim/content/realms';
import { rampage } from '../sim/combat/slay';
import { superName } from '../sim/combat/supers';
import { RAMPAGE_TIME } from '../sim/tuning';
import type { Enemy, FuryState } from '../sim/types/types';
import { fitWord, inkLabel } from './controls/keycap';
import { Captions } from './gear/captions';
import { rasterLabel } from './popups';
import type { Layout } from './stage';

const COMBO_TINTS = [0xffffff, 0xffe066, 0xffa53a, 0xff5a4a, 0xff4fd8];
const INK = 0x201022;
const POINTS = new Intl.NumberFormat('en-US');

/** Keep the type in reading order, including repeated figures, and the spares on the same layer. */
function figure(row: Container<Text>, at: number, char: string) {
  for (let i = at; i < row.children.length; i += 1) {
    const child = row.children[i];
    if (child?.text === char) return row.addChildAt(child, at);
  }
  const style = row.children[0]?.style;
  const glyph = style
    ? new Text({ text: char, style, anchor: 0.5 })
    : inkLabel(char, 44);
  return row.addChildAt(glyph, at);
}

/**
 * Pixi shares one texture per character while any copy lives. Redistribute
 * those glyphs as the score rolls instead of painting the whole number on
 * each tick. The outline extends beyond each figure's advance only once.
 */
function placeScore(row: Container<Text>, value: number, layout: Layout) {
  const { board, ui } = layout;
  let x = 0;
  let width = 0;
  let height = 0;
  let index = 0;
  for (const char of POINTS.format(value)) {
    const label = figure(row, index++, char);
    const metrics = CanvasTextMetrics.measureText(char, label.style);
    label.visible = true;
    rasterLabel(label, (31 * ui) / metrics.height, board.density);
    label.x = x + metrics.width / 2;
    width = x + metrics.width;
    height = metrics.height;
    x += metrics.maxLineWidth;
  }
  for (let i = index; i < row.children.length; i += 1) {
    const spare = row.children[i];
    if (spare) spare.visible = false;
  }
  row.pivot.x = width / 2;
  row.position.set(board.scoreX, board.numbersY);
  row.scale.set(
    Math.min(
      board.scoreSpace / Math.max(width, 1),
      (31 * ui) / Math.max(height, 1),
    ),
  );
}

/** The name always sits inside its trough, even while the bar is empty. */
function gauge(
  bars: Graphics,
  label: Text,
  x: number,
  y: number,
  width: number,
  layout: Layout,
  fill: number,
  color: number,
) {
  const { ui, board } = layout;
  const h = 22 * ui;
  const r = h * 0.45;
  const w = Math.max(width, 1);
  const offset = y - h / 2;
  bars
    .roundRect(x, offset, w, h, r)
    .fill(0x40243e)
    .stroke({ color: INK, width: 4 * ui });
  const span = w * Math.min(1, fill);
  if (span > 0) {
    bars.roundRect(x, offset, span, h, Math.min(r, span / 2)).fill(color);
  }
  bars
    .roundRect(
      x + 4 * ui,
      offset + 1.5 * ui,
      Math.max(1, w - 8 * ui),
      4 * ui,
      2 * ui,
    )
    .fill({ color: 0xffffff, alpha: 0.2 });
  fitWord(
    label,
    x + w / 2,
    y,
    Math.max(1, w - 9 * ui),
    h * 0.93,
    board.density,
  );
}

/**
 * Level, score and cash above two automatic weapons. The middle key owns
 * the manual special. Only the bosses get a life meter.
 */
export class Hud {
  readonly view = new Container();
  private readonly level = inkLabel('', 28);
  private readonly score = new Container<Text>();
  private scoreLayout: Layout | null = null;
  private readonly combo = inkLabel('', 46);
  private readonly coins = inkLabel('', 26);
  private readonly bars = new Graphics();
  private readonly auto = inkLabel('', 23);
  private readonly rage = inkLabel('', 23);
  private readonly host = inkLabel('', 22);
  private readonly guest = inkLabel('', 22);
  private readonly mood = inkLabel('', 21);
  private readonly captions = new Captions();
  private shown = { score: -1, combo: -1, coins: -1, stop: -1 };
  private rolling = 0;
  private bump = 0;

  constructor() {
    this.level.tint = 0xffed9c;
    this.coins.tint = 0xffd245;
    this.mood.tint = 0xd4ffa1;
    this.view.addChild(
      this.bars,
      this.level,
      this.score,
      this.combo,
      this.coins,
    );
    this.view.addChild(this.auto, this.rage, this.host, this.guest);
    this.view.addChild(this.mood, this.captions.view);
  }

  private layScore(s: FuryState, layout: Layout, dt: number) {
    const target = s.tally.score;
    this.rolling += (target - this.rolling) * Math.min(1, dt * 12);
    const value = Math.round(target - this.rolling < 5 ? target : this.rolling);
    if (value !== this.shown.score || this.scoreLayout !== layout) {
      this.shown.score = value;
      this.scoreLayout = layout;
      placeScore(this.score, value, layout);
    }
    if (s.tally.coins !== this.shown.coins) {
      this.shown.coins = s.tally.coins;
      this.coins.text = '\u25cf ' + s.tally.coins;
    }
    const { ui, board } = layout;
    const { left, numbersY: y, head, density, beforePause } = board;
    fitWord(this.level, left, y, head, 26 * ui, density);
    this.level.x += this.level.width / 2;
    fitWord(this.coins, beforePause, y, head, 26 * ui, density);
    this.coins.x -= this.coins.width / 2;
  }

  private layCombo(s: FuryState, layout: Layout, dt: number) {
    const combo = s.tally.combo;
    if (combo !== this.shown.combo) {
      if (combo > this.shown.combo) this.bump = 1;
      this.shown.combo = combo;
      this.combo.text = combo + '\u00D7';
    }
    this.combo.visible = combo >= 2;
    if (!this.combo.visible) return;
    this.bump = Math.max(0, this.bump - dt * 7);
    const heat = Math.min(COMBO_TINTS.length - 1, Math.floor(combo / 12));
    this.combo.tint = COMBO_TINTS[heat] ?? 0xffffff;
    const height = 26 + Math.min(4, combo * 0.12) + 4 * this.bump;
    const { comboX, comboY, comboSpace, split } = layout.board;
    fitWord(
      this.combo,
      comboX,
      comboY,
      comboSpace,
      (split ? 30 : 34) * layout.ui,
      layout.board.density,
    );
    this.combo.rotation = -0.065 + this.bump * 0.12;
    // The outer digits swing into the cutout before the centre of the word does.
    const tilt = Math.abs(this.combo.rotation);
    const bounds = this.combo.bounds;
    const room = Math.min(height, split ? 30 : 34) * layout.ui;
    this.combo.scale.set(
      Math.min(
        comboSpace / Math.max(1, bounds.width + tilt * bounds.height),
        room / Math.max(1, bounds.height + tilt * bounds.width),
      ),
    );
  }

  private layMeters(s: FuryState, layout: Layout) {
    const { board } = layout;
    const { left, gaugeY, rageEnd, weaponStart, beforePause } =
      s.phase === 'boss' ? board.bout : board;
    const raging = rampage(s);
    const span = RAMPAGE_TIME * s.mods.furyTime;
    const fill = raging ? (s.meter.until - s.time) / span : s.meter.rage;
    this.rage.text = raging ? 'RAMPAGE!' : 'RAGE';
    this.rage.tint = raging ? 0xfff2a8 : 0xffd0ec;
    gauge(
      this.bars,
      this.rage,
      left,
      gaugeY,
      rageEnd - left,
      layout,
      fill,
      0xee3f85,
    );
    const armed = s.meter.armed;
    this.auto.text =
      (armed ? 'NEXT KICK · ' : 'AUTO · ') + superName(s.meter.weapon);
    this.auto.tint = armed ? 0xfff2a8 : 0xffecdb;
    gauge(
      this.bars,
      this.auto,
      weaponStart,
      gaugeY,
      beforePause - weaponStart,
      layout,
      armed ? 1 : s.meter.meter,
      0xff8d20,
    );
  }

  private setLevel(s: FuryState) {
    this.shown.stop = s.stop;
    this.level.text = 'LEVEL ' + (s.stop + 1);
    this.host.text = bossAt(s.route, s.stop).name.toUpperCase();
    this.guest.text = plusOneAt(s.route, s.stop)?.name.toUpperCase() ?? '';
    const status = overtime(s.route, s.stop) ? 'OVERTIME' : 'MADNESS';
    this.mood.text = s.muts.length ? status + ' ×' + s.muts.length : '';
  }

  private drawBoss(
    label: Text,
    boss: Enemy | undefined,
    x: number,
    layout: Layout,
  ) {
    label.visible = boss !== undefined;
    if (!boss) return;
    const ratio = boss.hp / boss.maxHp;
    gauge(
      this.bars,
      label,
      x,
      layout.board.bout.statusY,
      layout.board.bout.flank,
      layout,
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
    this.captions.update(bosses ? null : s.stop, layout, dt);
    this.mood.visible =
      !bosses && !!this.mood.text && !this.captions.view.visible;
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

  /** A score and combo can grow indefinitely without crowding out the controls. */
  update(s: FuryState, layout: Layout, dt: number, introducing: boolean) {
    if (this.shown.stop !== s.stop) this.setLevel(s);
    this.bars.clear();
    this.layScore(s, layout, dt);
    this.layCombo(s, layout, dt);
    this.layMeters(s, layout);
    this.layStatus(s, layout, dt, introducing);
  }
}
