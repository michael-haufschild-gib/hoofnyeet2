import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { contactDamage } from '../../../sim/combat/contact';
import { CONTACT } from '../../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import type { Layout } from '../../stage';

const INK = 0x241224;
const REACH = 70;
const GRIP = 32;
const SEAT = CONTACT + REACH + GRIP;
const CROSS = 0.21;

function envelope() {
  return new Graphics()
    .roundRect(-45, -34, 90, 68, 8)
    .fill(0xee3b51)
    .stroke({ width: 4, color: INK })
    .roundRect(-40, -29, 80, 58, 5)
    .fill(0xfff2d3)
    .moveTo(-40, -8)
    .lineTo(0, 16)
    .lineTo(40, -8)
    .stroke({ width: 4, color: 0xcf6934 })
    .roundRect(-35, -31, 70, 20, 9)
    .fill(INK);
}

function stamp(x: number) {
  const seal = new Graphics()
    .star(0, 0, 5, 9, 5)
    .fill(0xffdd36)
    .stroke({ width: 1, color: 0xfff8ab });
  seal.label = 'postage';
  seal.position.set(x, -21);
  return seal;
}

// Commit to the nearest open lane. A pair in step must not keep changing the fan's mind.
function threat(s: FuryState, seat: Side) {
  let side = seat;
  let distance = 310;
  for (const e of s.enemies) {
    if (e.shove || e.path.type === 'arc' || e.path.type === 'hold') continue;
    const d = e.d + (e.side === seat ? 0 : 26);
    if (d >= distance || contactDamage(s, e, 0) !== 2) continue;
    side = e.side;
    distance = d;
  }
  return side;
}

/** The volunteer catches the extra blow on a placard, behind the fighters. */
export class FanMail {
  private readonly view = new Container({ label: 'fan mail', visible: false });
  private readonly staff = new Container();
  private readonly letter = new Container({ label: 'love letter' });
  private readonly postage = [stamp(-22), stamp(0), stamp(22)];
  private readonly wing: Sprite;
  private readonly cow: Sprite;
  private readonly burnt: Sprite;
  private readonly thumb: Sprite;
  private readonly love: Sprite;
  private readonly shock: Sprite;
  private act: 'out' | 'cheer' | 'save' | 'retire' = 'out';
  private side: Side = 1;
  private from = SEAT;
  private change = 0;
  private since = 0;

  constructor(layer: Container, art: FuryArt) {
    layer.addChild(this.view);
    this.wing = stuntProp(art, 'bunker', this.view, 1, 45, 'volunteer wing');
    this.wing.anchor.set(0.14, 0.88);
    this.wing.scale.x *= -1;
    this.wing.position.set(-21, 16);
    this.staff.position.set(GRIP, 0);
    this.letter.y = -REACH;
    this.staff.addChild(
      new Graphics()
        .roundRect(-4, -49, 8, 61, 3)
        .fill(0xeea04a)
        .stroke({ width: 3, color: INK }),
      this.letter,
    );
    this.love = pictureOf(art.face('smitten'), 48);
    this.shock = pictureOf(art.face('aghast'), 48);
    this.love.y = this.shock.y = 10;
    this.letter.addChild(envelope(), this.love, this.shock, ...this.postage);
    this.view.addChild(this.staff);
    this.cow = this.view.addChild(pictureOf(art.fan('cowFan'), 93));
    this.burnt = stuntProp(art, 'bunker', this.view, 7, 99, 'well done');
    this.thumb = stuntProp(
      art,
      'bunker',
      this.view,
      8,
      48,
      'still your biggest fan',
    );
    this.thumb.anchor.set(0.78, 0.88);
    this.thumb.scale.x *= -1;
  }

  /** No passenger or old receipt follows a restart. */
  clear() {
    this.view.visible = false;
    this.act = 'out';
  }

  private crossing(time: number) {
    return (
      this.from +
      (this.side * SEAT - this.from) *
        ease.smoothstep((time - this.change) / CROSS)
    );
  }

  private cheer(s: FuryState) {
    if (this.act !== 'cheer') {
      this.act = 'cheer';
      this.since = s.time;
      this.change = s.time - 1;
      this.side = threat(s, 1);
      this.from = SEAT * this.side;
    }
    if (
      s.meter.guard ||
      s.meter.special ||
      s.time < s.pony.invuln ||
      s.time - this.change < 0.58
    )
      return;
    const side = threat(s, this.side);
    if (side === this.side) return;
    this.from = this.crossing(s.time);
    this.side = side;
    this.change = s.time;
  }

  /** Contact, including a saved blow between draws, belongs to the attacker on the receipt. */
  read(s: FuryState, count: number, events?: readonly FuryEvent[]) {
    if (!count && this.act === 'out') return;
    if (s.phase === 'dead' || s.phase === 'travel' || s.phase === 'pick')
      return this.clear();
    if (count > 0 && s.phase !== 'clear') this.cheer(s);
    else if (this.act === 'cheer') {
      this.from = this.crossing(s.time);
      this.since = s.time;
      this.act = 'retire';
      const saved = events?.find((e) => e.type === 'hurt');
      if (saved?.fan) {
        this.act = 'save';
        this.side = saved.side;
      }
    }
    let rank = 0;
    for (const seal of this.postage) seal.visible = rank++ < count;
  }

  private cheerPose(t: number, time: number, height: number) {
    const x = this.crossing(time);
    const rise = ease.outBack(t / 0.32);
    const wave = Math.sin(time * 7.2);
    this.view.position.set(
      x,
      -54 - (height - 54) * rise - 4 * wave + 12 * (1 - Math.abs(x / SEAT)),
    );
    this.view.scale.x = Math.max(-1, Math.min(1, -x / 88));
    this.view.rotation = 0.04 * wave;
    this.wing.rotation = 0.45 * Math.sin(time * 19);
    this.staff.rotation = 0.24 + 0.13 * Math.sin(7.2 * time - 0.82);
    this.letter.rotation = -0.7 * this.staff.rotation;
  }

  private rescue(t: number, layout: Layout, height: number) {
    const rush = ease.outQuad(t / 0.067);
    const rebound = ease.outQuad((t - 0.09) / 0.19);
    const u = ease.linear((t - 0.26) / 0.69);
    const path = this.from + (this.side * SEAT - this.from) * rush;
    const altitude = Math.max(
      32,
      Math.min(105, (layout.ground - layout.board.bottom) / layout.zoom - 166),
    );
    this.view.position.set(
      path + this.side * (layout.span + 149 - SEAT) * u * u,
      -height +
        (height - 111) * rush -
        53 * rebound -
        4 * altitude * u * (1 - u),
    );
    this.view.scale.x = Math.max(-1, Math.min(1, -path / 88));
    this.view.rotation =
      this.side * (Math.PI * 2 * u * u * u - 0.14 * rush + 0.19 * rebound);
    this.wing.rotation = 0.46 * rush + 5 * u;
    this.staff.rotation = 0.22 + 1.55 * rush - 1.14 * rebound + 2 * u * u;
    this.letter.rotation = -0.14 + 0.34 * rush - 0.56 * rebound;
    const salute = ease.outBack((t - 0.14) / 0.16);
    this.thumb.position.set(24, 34 - 11 * salute);
    this.thumb.rotation = 1.28 - 1.42 * salute;
  }

  /** The pole pivots in the foam finger. On an ordinary wound it leaves in one piece. @hot */
  pose(time: number, layout: Layout) {
    if (this.act === 'out') return;
    const t = Math.max(0, time - this.since);
    const save = this.act === 'save';
    if (this.act !== 'cheer' && t >= (save ? 0.95 : 0.52)) return this.clear();
    const smoked = save && t >= 0.055;
    this.view.visible = true;
    this.cow.visible = this.love.visible = !smoked;
    this.burnt.visible = this.shock.visible = smoked;
    this.thumb.visible = save && t >= 0.14;
    const height = Math.max(
      134,
      Math.min(218, (layout.ground - layout.sky.bottom) / layout.zoom - 94),
    );
    if (save) return this.rescue(t, layout, height);
    this.cheerPose(t, time, height);
    if (this.act === 'retire') {
      const u = ease.inQuad(t / 0.52);
      this.view.x =
        this.from + (this.side * (layout.span + 149) - this.from) * u;
      this.view.y = -height + (height - 80) * ease.outQuad(t / 0.42);
      this.staff.rotation = 1.35 * ease.outQuad(t / 0.3);
    }
  }
}
