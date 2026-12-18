import { Container, Graphics, Text } from 'pixi.js';
import { visionAt, visionDef, type VisionId } from '../sim/gear/visions';
import { bossAt, overtime, plusOneAt } from '../sim/content/realms';
import { rampage } from '../sim/combat/slay';
import { superName } from '../sim/combat/supers';
import { RAMPAGE_TIME } from '../sim/tuning';
import type { FuryState } from '../sim/types/types';
import { Captions } from './gear/captions';
import { DISPLAY_FONT } from './popups';
import type { Layout } from './stage';

function label(size: number, color = 0xffffff) {
  const text = new Text({
    text: '',
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: size,
      fill: color,
      stroke: { color: 0x1c0a14, width: Math.max(4, size / 6), join: 'round' },
    },
  });
  text.anchor.set(0.5, 0);
  return text;
}

/** Perk icons in one row of the strip under the rage meter. */
export const PERKS_PER_ROW = 5;

/** Scale of HUD elements for a screen: 1 on a phone held upright. */
export function uiScale(layout: Layout) {
  return Math.min(
    1.7,
    Math.max(0.8, Math.min(layout.width, layout.play) / 420),
  );
}

const COMBO_TINTS = [0xffffff, 0xffe066, 0xffa53a, 0xff5a4a, 0xff4fd8];

/**
 * Score, streak, the rage and super meters and the boss's health, in screen
 * pixels. There is no life meter: the colour grade reddens instead.
 */
export class Hud {
  readonly view = new Container();
  private readonly score = label(44);
  private readonly combo = label(34);
  private readonly coins = label(26, 0xffd75a);
  private readonly bars = new Graphics();
  private readonly furyLabel = label(18);
  private readonly rageLabel = label(18);
  private readonly bossLabel = label(20, 0xffb0b0);
  private readonly whereLabel = label(15, 0xc9f2a0);
  private readonly captions = new Captions();
  private vision: VisionId | null = null;
  private shown = { score: -1, combo: -1, coins: -1, stop: -1 };
  /** Most health the bosses of this fight have had between them. */
  private bossMax = 0;
  private rolling = 0;
  private bump = 0;

  constructor() {
    this.coins.anchor.set(1, 0);
    this.rageLabel.anchor.set(0, 0);
    this.whereLabel.anchor.set(0, 0);
    this.whereLabel.style.lineHeight = 17;
    this.furyLabel.anchor.set(0.5, 1);
    this.view.addChild(this.bars, this.score, this.combo, this.coins);
    this.view.addChild(this.furyLabel, this.rageLabel, this.bossLabel);
    this.view.addChild(this.whereLabel, this.captions.view);
  }

  private layScore(s: FuryState, layout: Layout, ui: number, dt: number) {
    const target = s.tally.score;
    this.rolling += (target - this.rolling) * Math.min(1, dt * 12);
    const value = Math.round(target - this.rolling < 5 ? target : this.rolling);
    if (value !== this.shown.score) {
      this.shown.score = value;
      this.score.text = value.toLocaleString('en-US');
    }
    this.score.scale.set(ui * 0.8);
    this.score.position.set(layout.cx, 8 * ui);
    if (s.tally.coins !== this.shown.coins) {
      this.shown.coins = s.tally.coins;
      this.coins.text = '\u25CF ' + s.tally.coins;
    }
    this.coins.scale.set(ui * 0.8);
    this.coins.position.set(layout.width - 62 * ui, 14 * ui);
  }

  private layCombo(s: FuryState, layout: Layout, ui: number, dt: number) {
    const combo = s.tally.combo;
    if (combo !== this.shown.combo) {
      if (combo > this.shown.combo) this.bump = 1;
      this.shown.combo = combo;
      this.combo.text = combo + '\u00D7';
    }
    this.bump = Math.max(0, this.bump - dt * 7);
    this.combo.visible = combo >= 2;
    const heat = Math.min(COMBO_TINTS.length - 1, Math.floor(combo / 12));
    this.combo.tint = COMBO_TINTS[heat] ?? 0xffffff;
    const grow = 1 + Math.min(0.5, combo / 120);
    this.combo.scale.set(ui * grow * (1 + this.bump * 0.35));
    this.combo.position.set(layout.cx, 46 * ui);
  }

  /** The super: fills with every hit and goes off on the tap after it is full. */
  private laySuper(s: FuryState, layout: Layout, ui: number, time: number) {
    const side = layout.portrait ? 20 * ui : 190 * ui;
    const width = Math.min(420 * ui, layout.width - side * 2);
    const height = 16 * ui;
    const x = layout.cx - width / 2;
    const y = (layout.portrait ? layout.play : layout.height) - 30 * ui;
    const armed = s.meter.armed;
    const flash = armed && Math.floor(time * 12) % 2 === 0;
    this.bars
      .roundRect(x - 4, y - 4, width + 8, height + 8, height)
      .fill({ color: 0x1c0a14, alpha: 0.85 })
      .roundRect(x, y, width * Math.min(1, s.meter.meter), height, height)
      .fill(flash ? 0xfff2a8 : 0xff9a2a);
    const name = superName(s.meter.weapon);
    const text = armed ? name + ' READY \u2022 TAP!' : name;
    if (this.furyLabel.text !== text) this.furyLabel.text = text;
    this.furyLabel.scale.set(ui * (armed ? 1.25 : 0.85));
    this.furyLabel.tint = armed ? 0xfff2a8 : 0xffc890;
    this.furyLabel.position.set(layout.cx, y - 5 * ui);
  }

  /** Rage: banked by kicking with style, spent all at once on a rampage. */
  private layRage(s: FuryState, ui: number, time: number) {
    const raging = rampage(s);
    const span = RAMPAGE_TIME * s.mods.furyTime;
    const fill = raging ? (s.meter.until - time) / span : s.meter.rage;
    const x = 14 * ui;
    const y = 34 * ui;
    const width = 118 * ui;
    const height = 12 * ui;
    const flash = raging && Math.floor(time * 12) % 2 === 0;
    this.bars
      .roundRect(x - 3, y - 3, width + 6, height + 6, height)
      .fill({ color: 0x1c0a14, alpha: 0.85 })
      .roundRect(x, y, width * Math.max(0, Math.min(1, fill)), height, height)
      .fill(flash ? 0xfff2a8 : 0xff4fd8);
    const text = raging ? 'RAMPAGE!' : 'RAGE';
    if (this.rageLabel.text !== text) this.rageLabel.text = text;
    this.rageLabel.scale.set(ui * (raging ? 1.1 : 0.8));
    this.rageLabel.tint = raging ? 0xfff2a8 : 0xff9ad8;
    this.rageLabel.position.set(x, 8 * ui);
  }

  /**
   * Which level this is, and how much of the world has gone wrong by now. It
   * sits under the strip of perk icons, however many rows that has grown to.
   */
  private layWhere(s: FuryState, ui: number) {
    if (this.shown.stop !== s.stop) {
      this.shown.stop = s.stop;
      const vision = visionAt(s.seed, s.stop, s.muts.includes('dark'));
      this.vision = vision;
      const lines = ['LEVEL ' + (s.stop + 1)];
      if (s.muts.length > 0) lines.push('MADNESS \u00D7' + s.muts.length);
      if (vision) lines.push(visionDef(vision).name);
      if (overtime(s.route, s.stop)) lines.push('OVERTIME');
      this.whereLabel.text = lines.join('\n');
    }
    const rows = Math.ceil(new Set(s.perks).size / PERKS_PER_ROW);
    this.whereLabel.scale.set(ui * 0.8);
    this.whereLabel.position.set(14 * ui, (54 + rows * 29) * ui);
  }

  private layBoss(s: FuryState, layout: Layout, ui: number) {
    const bosses = s.enemies.filter((e) => e.kind === 'boss');
    this.bossLabel.visible = bosses.length > 0;
    if (bosses.length === 0) {
      this.bossMax = 0;
      return;
    }
    const full = bosses.reduce((sum, e) => sum + e.maxHp, 0);
    const hp = bosses.reduce((sum, e) => sum + Math.max(0, e.hp), 0);
    this.bossMax = Math.max(this.bossMax, full);
    const width = Math.min(layout.width - 40, 320 * ui);
    const x = layout.cx - width / 2;
    const y = 100 * ui;
    const left = hp / this.bossMax;
    this.bars
      .roundRect(x - 3, y - 3, width + 6, 16 * ui + 6, 6)
      .fill({ color: 0x1c0a14, alpha: 0.85 })
      .roundRect(x, y, width * left, 16 * ui, 4)
      .fill(left <= 0.5 ? 0xff3a3a : 0xc8203a);
    const guest = plusOneAt(s.route, s.stop);
    const hosts =
      bossAt(s.route, s.stop).name + (guest ? '\n+ ' + guest.name : '');
    const name = hosts.toUpperCase();
    if (this.bossLabel.text !== name) this.bossLabel.text = name;
    this.bossLabel.scale.set(ui * 0.9);
    this.bossLabel.position.set(layout.cx, y + 18 * ui);
  }

  /** Redraws the HUD for this frame. */
  update(s: FuryState, layout: Layout, time: number, dt: number) {
    const ui = uiScale(layout);
    this.bars.clear();
    this.layScore(s, layout, ui, dt);
    this.layCombo(s, layout, ui, dt);
    this.laySuper(s, layout, ui, time);
    this.layRage(s, ui, time);
    this.layWhere(s, ui);
    this.layBoss(s, layout, ui);
    this.captions.update(this.vision, layout, ui, dt);
  }
}
