import { CanvasTextMetrics, Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Enemy, FuryState } from '../../sim/types/types';
import { isSolarBoss, type BossActor } from '../../sim/content/bosses';
import { windedBoss } from '../../sim/combat/blast';
import type { Layout } from '../stage';
import { fitWord, inkLabel } from './keycap';

const INK = 0x210d25;
const MAX_SQUEEZE = 1.32;
const MARGIN = 8;

const RING_NAMES: Partial<Record<BossActor, string>> = {
  baler: 'COMBINE',
  officeGoose: 'HR GOOSE',
  mothership: 'MOTHERSHIP',
  reaper: 'LIFEGUARD',
  boar: 'TRUFFLOSAURUS',
  diva: 'BAA BRAVA',
  frostbite: 'FROSTBITE',
  shitbeard: 'SHITBEARD',
  dove: 'MOURNING DOVE',
  chef: 'CANNIBALEGG',
};

type Instrument = 'rage' | 'weapon' | 'boss';

function fuse(frame: Graphics, w: number) {
  frame
    .moveTo(7, -12.5)
    .lineTo(w - 15, -12.5)
    .lineTo(w, -12)
    .lineTo(w - 6, -5)
    .lineTo(w, -4)
    .lineTo(w - 7, 4)
    .lineTo(w - 2, 4)
    .lineTo(w - 10, 12.5)
    .lineTo(7, 12.5)
    .quadraticCurveTo(-2, 12.5, -2, 0)
    .quadraticCurveTo(-2, -12.5, 7, -12.5)
    .closePath()
    .fill(0x44102e)
    .stroke({ color: INK, width: 2.4, join: 'round' })
    .poly([6, 8, w - 9, 8, w - 12, 11, 6, 11])
    .fill(0x9d284d)
    .poly([5, -10, w - 25, -10, w - 27, -8, 4, -8])
    .fill(0xac3460);
}

function cartridge(frame: Graphics, w: number) {
  frame
    .roundRect(-1.5, -13, w + 3, 26, 5)
    .fill(INK)
    .roundRect(1, -10, w - 2, 20, 3)
    .fill(0x432338);
  for (let x = w - 14; x > 9; x -= 11) {
    frame.poly([x, -10, x + 6, -10, x - 2, 10, x - 8, 10]);
  }
  frame.fill(0x5a3344);
}

/** The scale, glass and lettering stay put while the charge drains below them. */
export class Gauge extends Container {
  readonly title = inkLabel('', 36);
  protected readonly frame = new Graphics();
  protected readonly column = new Graphics();
  protected readonly glass = new Graphics();
  private readonly kind: Instrument;
  private widthInUnits = 0;
  private layout: Layout | null = null;
  private word = '';

  constructor(kind: Instrument) {
    super();
    this.kind = kind;
    this.addChild(this.frame, this.column, this.glass, this.title);
    this.column.x = 1;
  }

  /** Leave the name readable across either side of the moving boundary. */
  show(
    layout: Layout,
    left: number,
    y: number,
    span: number,
    fill: number,
    color: number,
  ) {
    this.position.set(left, y);
    const { ui, board } = layout;
    const w = Math.max(20, span / ui);
    const resize = this.widthInUnits !== w || this.layout !== layout;
    if (resize || this.word !== this.title.text) {
      this.layout = layout;
      this.widthInUnits = w;
      this.word = this.title.text;
      this.scale.set(ui);
      this.refit(w, board.density, ui, resize);
    }
    this.column.tint = color;
    this.column.scale.x = Math.max(0, Math.min(1, fill));
  }

  private refit(w: number, density: number, ui: number, resize: boolean) {
    const rage = this.kind === 'rage';
    const bolt = rage && (w > 104 || this.word.length < 6);
    if (resize || rage) this.shape(w, bolt);
    const margin = bolt ? 16 : rage ? 8 : 0;
    const room = Math.max(12, w - margin);
    const { width, height } = this.title.bounds;
    const natural = (22.5 * width) / Math.max(1, height);
    const squeeze = Math.min(
      MAX_SQUEEZE,
      Math.max(1, natural / (room - MARGIN)),
    );
    fitWord(
      this.title,
      room / 2,
      -0.6,
      (room - MARGIN) * squeeze,
      22.5,
      density,
      ui,
    );
    this.title.scale.x /= squeeze;
  }

  protected shape(w: number, bolt: boolean) {
    this.frame.clear();
    if (this.kind === 'rage') fuse(this.frame, w);
    else cartridge(this.frame, w);
    this.glass.clear();
    if (bolt) this.flames(w);
    const edge = w - (this.kind === 'rage' ? 12 : 2);
    this.column
      .clear()
      .moveTo(0, -5)
      .quadraticCurveTo(0, -10, 5, -10)
      .lineTo(edge - 4, -10)
      .quadraticCurveTo(edge, -10, edge, -6)
      .lineTo(edge - 4, 7)
      .quadraticCurveTo(edge - 5, 10, edge - 9, 10)
      .lineTo(5, 10)
      .quadraticCurveTo(0, 10, 0, 5)
      .closePath()
      .fill(0xffffff)
      .poly([1, 4, edge - 4, 4, edge - 6, 9, 4, 9])
      .fill(0xc48095);
    this.glass
      .roundRect(4, -9.5, edge - 6, 2.3, 1.15)
      .fill({ color: 0xffebc2, alpha: 0.33 })
      .roundRect(5, -9.5, 6, 2.3, 1.15)
      .fill({ color: 0xfff6ca, alpha: 0.62 });
  }

  private flames(w: number) {
    this.glass
      .poly([
        w - 18,
        -3,
        w - 5,
        -10,
        w - 12,
        -1,
        w - 5,
        -2,
        w - 16,
        9,
        w - 14,
        1,
        w - 20,
        2,
      ])
      .fill(0xff4673)
      .stroke({ color: INK, width: 1.7, join: 'round' })
      .poly([w - 16, -2, w - 10, -6, w - 15, 0, w - 11, -0.3, w - 15, 5])
      .fill(0xffde57);
  }
}

/** Armour plates below the name. A white scar leaves the old extent readable after a burst. */
export class BossGauge extends Gauge {
  private readonly loss = new Graphics();
  private billing = '';
  private hp = 0;
  private max = 0;
  private from = 0;
  private struck = -1;
  private left = false;
  private bars = 0;

  constructor() {
    super('boss');
    this.column.label = 'armour';
    this.loss.label = 'broken armour';
    this.column.x = this.loss.x = 2;
    this.loss.visible = false;
    this.addChildAt(this.loss, 1);
  }

  /** Keep the full billing until even condensed letters would fall below the 18px phone line. */
  nameBoss(boss: { actor: BossActor; name: string } | null, layout: Layout) {
    if (!boss) {
      this.hp = this.max = 0;
      this.billing = '';
      return;
    }
    const full = boss.name.toUpperCase();
    const { width, height } = CanvasTextMetrics.measureText(
      full,
      this.title.style,
    );
    const room = layout.board.bout.flank - MARGIN * layout.ui;
    this.billing =
      width * 18 <= room * MAX_SQUEEZE * height
        ? full
        : (RING_NAMES[boss.actor] ?? full.replace(/^THE (?:LATE )?/u, ''));
  }

  private retire() {
    if (this.visible && this.title.text) this.title.unload();
    this.visible = false;
  }

  /** Keep the same corner after the last hit, even across a phone turn. */
  track(s: FuryState, boss: Enemy | undefined, layout: Layout, left: boolean) {
    if (s.phase !== 'boss' && s.phase !== 'clear') {
      this.retire();
      this.hp = this.max = 0;
      this.struck = -1;
      return;
    }
    if (boss || s.phase === 'boss') this.left = left;
    if (boss && boss.maxHp !== this.max) {
      this.max = boss.maxHp;
      this.hp = boss.hp;
      this.struck = -1;
      this.bars = 0;
    }
    if (!this.max) return this.retire();
    const age = this.hurt(s, boss?.hp ?? 0);
    // Let the empty sockets register through contact, then clear the face before the jaws close.
    this.alpha = boss ? 1 : 1 - ease.smoothstep((age - 0.075) / 0.1);
    if (!this.alpha) return this.retire();
    this.visible = true;
    this.drawArmour(layout, age, boss, s);
  }

  private drawArmour(
    layout: Layout,
    age: number,
    boss: Enemy | undefined,
    s: FuryState,
  ) {
    const winded = !!boss && windedBoss(s, boss);
    // The last plate can catch at the perch. Leave kick timing to the pads.
    this.title.text =
      boss?.hard && !isSolarBoss(boss.actor)
        ? '1 KICK AWAY'
        : winded
          ? 'KICKS ×2'
          : this.billing;
    const { flank, right } = layout.board.bout;
    const x = this.left ? layout.board.left : right - flank;
    const ratio = this.hp / this.max;
    this.show(
      layout,
      x,
      layout.board.plateY,
      flank,
      ratio,
      ratio <= 0.5 ? 0xff613f : 0xff2954,
    );
    this.scale.y = layout.board.plateScale;
    const drain = boss
      ? ease.smoothstep((age - 0.12) / 0.31)
      : ease.smoothstep((age - 0.05) / 0.1);
    this.loss.visible = drain < 1;
    this.loss.scale.x = ratio + (this.from - ratio) * (1 - drain);
    this.title.tint = winded || ratio <= 0.5 ? 0xffe185 : 0xfff5e6;
    this.plates(flank / layout.ui);
  }

  private hurt(s: FuryState, hp: number) {
    if (hp < this.hp) {
      this.from = Math.max(
        this.hp / this.max,
        this.loss.visible ? this.loss.scale.x : 0,
      );
      this.struck = s.phase === 'clear' ? s.since : s.time;
    }
    this.hp = hp;
    return s.time - this.struck;
  }

  private plates(w: number) {
    // An overtime boss can outgrow a pixel-wide socket. Group neighbouring plates then.
    const count = Math.min(this.max, Math.max(1, Math.floor((w - 4) / 7)));
    if (count === this.bars) return;
    this.bars = count;
    this.glass
      .clear()
      .roundRect(3, 10.5, w - 6, 1.8, 0.9)
      .fill({ color: 0xffddbd, alpha: 0.38 });
    for (let i = 1; i < count; i++) {
      const x = 2 + ((w - 4) * i) / count;
      this.glass.poly([x - 1, 9, x + 1, 9, x, 19, x - 2, 19]);
    }
    if (count > 1) this.glass.fill(INK);
  }

  protected override shape(w: number) {
    this.bars = 0;
    this.frame
      .clear()
      .roundRect(-1.5, -13, w + 3, 35, 6)
      .fill(INK)
      .roundRect(0.7, -11.3, w - 1.4, 20.5, 4)
      .fill(0x8c203c)
      .roundRect(0.7, -9.5, w - 1.4, 18, 4)
      .fill(0x541531)
      .roundRect(2, 10, w - 4, 9, 2)
      .fill(0x593449);
    this.loss
      .clear()
      .roundRect(0, 10, w - 4, 9, 2)
      .fill(0xffebb2);
    this.column
      .clear()
      .roundRect(0, 10, w - 4, 9, 2)
      .fill(0xffffff)
      .rect(0, 16, w - 4, 2)
      .fill(0xb07497);
    this.frame.rect(3, -11, w - 6, 1.2).fill(0xdf4453);
  }
}
