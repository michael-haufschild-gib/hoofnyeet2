import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCues } from '../../audio/player';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import { pictureOf, stuntProp } from '../gear/acts';
import { flungActor, type Remains } from '../players/fall';
import type { PonyView } from '../pony-view';

const SQUEEZE = 0.44;
const GULP = 0.72;
const SPAN = 1.04;

interface Jumper {
  readonly sprite: Container;
  readonly skin: Remains;
  readonly side: Side;
  readonly sx: number;
  readonly sy: number;
}

function eject(jumper: Jumper, age: number, i: number, span: number) {
  const { sprite, skin, side, sx, sy } = jumper;
  const gather = ease.outQuad(age / SQUEEZE);
  const t = ease.linear((age - SQUEEZE) / (0.35 + 0.038 * (i % 4)));
  const lift = Math.sin(t * Math.PI);
  const from = skin.x - side * Math.min(31, 0.1 * Math.abs(skin.x)) * gather;
  const to = side * (span + skin.width + 82);
  skin.player?.flail(3.7 * age + 0.32 * i);
  sprite.position.set(
    from + (to - from) * t,
    skin.y - 18 * gather - lift * (102 + 25 * (i % 4)) + 12 * t,
  );
  sprite.rotation = (skin.rotation ?? 0) + side * (6.85 * t - 0.43 * gather);
  const pressure = 0.26 * gather * (1 - ease.outCubic(t / 0.33));
  sprite.scale.set(sx * (1 - pressure + 0.15 * lift), sy * (1 + pressure));
  sprite.visible = t < 1;
}

function hug(arm: Sprite, side: Side, close: number, crush: number) {
  const shoulder = 39 * side;
  const release = Math.sin(close * Math.PI);
  const paw = side * (104 - 131 * close - 10 * crush);
  const x = paw - shoulder;
  const y = -39 + close * (55 + 9 * side) + 89 * release;
  arm.position.set(shoulder, -12);
  arm.rotation = Math.atan2(-y, -x) + 0.14;
  arm.scale.x = Math.sqrt(x * x + y * y) / 99;
  arm.scale.y = -side * (0.8 + 0.21 * crush);
}

class Plush {
  readonly view = new Container({ label: 'Punch' });
  private readonly body: Sprite;
  private readonly face: Sprite;
  private readonly near: Sprite;
  private readonly far: Sprite;

  constructor(art: FuryArt) {
    this.body = stuntProp(art, 'overstuffed', this.view, 9, 146, 'burst seam');
    this.face = stuntProp(art, 'overstuffed', this.view, 8, 142, 'ape');
    this.far = stuntProp(art, 'overstuffed', this.view, 10, 117, 'left arm');
    this.near = stuntProp(art, 'overstuffed', this.view, 10, 117, 'right arm');
    this.far.anchor.set(0.85, 0.46);
    this.near.anchor.set(0.85, 0.46);
  }

  seam(layer: Container, out: { x: number; y: number }) {
    out.x = 36;
    out.y = 7;
    layer.toLocal(out, this.body, out);
  }

  pose(age: number, side: Side) {
    const enter = ease.outBack((age - 0.046) / 0.252);
    const close =
      ease.smoothstep((age - 0.245) / 0.176) -
      ease.outQuad((age - 0.54) / 0.22);
    const crush = Math.sin(Math.PI * ease.linear((age - 0.353) / 0.183));
    const recoil = Math.sin(Math.PI * ease.linear((age - 0.48) / 0.287));
    const away = ease.inQuad((age - 0.637) / 0.316);
    this.view.position.set(
      side * (144 + 59 * (1 - enter) + 166 * away - 19 * close),
      -135 - 51 * (1 - enter) - 24 * recoil + 210 * away,
    );
    this.view.rotation =
      side * ((1 - enter) * 0.43 - 0.17 * close + 0.27 * recoil + 2.8 * away);
    const k = Math.max(0.02, enter) * (1 - 0.99 * away);
    this.view.scale.set(side * k, k);
    this.view.alpha = Math.min(1, 4 * enter, 2 * (1 - away));
    this.body.setSize(146 - 43 * crush + 17 * recoil, 146 + 37 * crush);
    this.body.rotation = 0.09 * Math.sin(22 * age);
    this.face.position.set(
      -4 - 11 * close,
      -84 - 3 * Math.cos(31 * age) + 22 * crush,
    );
    this.face.rotation =
      0.21 * Math.sin(14 * age) + 0.19 * close - 0.38 * recoil;
    this.face.setSize(142 + 19 * crush, 142 - 20 * crush);
    hug(this.far, -1, close, crush);
    hug(this.near, 1, close, crush);
  }
}

/** Punch catches the pony's soul between both real hands and stuffs it into the moving muzzle. */
export class Punch {
  private readonly view = new Container({ label: 'defibrillator' });
  private readonly plush: Plush;
  private readonly soul: Sprite;
  private readonly mouth: Container;
  private readonly lip = { x: 0, y: 0 };
  private readonly origin = { x: 0, y: 0 };
  private readonly seat = { x: 0, y: 0 };
  private readonly seam = { x: 0, y: 0 };
  private readonly side: Side;
  private readonly cues: Pick<FuryCues, 'play'>;
  private readonly cotton: Sprite[] = [];
  private readonly mob: Jumper[] = [];
  private readonly at: number;
  private beat: 'escape' | 'crush' | 'swallowed' = 'escape';

  constructor(
    art: FuryArt,
    fx: Container,
    pony: Pick<PonyView, 'rig' | 'view'>,
    cues: Pick<FuryCues, 'play'>,
    time: number,
  ) {
    this.cues = cues;
    this.at = time;
    fx.addChild(this.view);
    const head = pony.view
      .getChildByLabel(pony.rig.id)
      ?.getChildByLabel('head');
    if (!head) throw new RangeError('Missing Buttercup head');
    this.mouth = head;
    this.lips();
    this.side = this.lip.x < 0 ? -1 : 1;
    this.origin.x = this.lip.x;
    this.origin.y = this.lip.y;
    this.soul = pictureOf(art.common('sprites/ghost-head'), 80);
    this.soul.label = 'escaping Buttercup';
    this.plush = new Plush(art);
    this.view.addChild(this.plush.view, this.soul);
    for (let i = 0; i < 16; i++) {
      const wad = stuntProp(
        art,
        'overstuffed',
        this.view,
        11,
        19 + (i % 4) * 7,
        'stuffing',
      );
      wad.visible = false;
      this.cotton.push(wad);
    }
    this.view.visible = false;
  }

  /** Only the unfrozen bodies removed by this exact rescue can join the blast. */
  collect(
    time: number,
    span: number,
    uid: number,
    side: Side,
    cast: Pick<CastView, 'outside' | 'take'>,
  ) {
    if (time !== this.at || this.mob.length >= 6 || cast.outside(uid, span))
      return false;
    const skin = cast.take(uid, true);
    if (!skin) return false;
    const sprite = this.view.addChildAt(flungActor(skin), 0);
    this.mob.push({
      sprite,
      skin,
      side,
      sx: sprite.scale.x,
      sy: sprite.scale.y,
    });
    return true;
  }

  private lips() {
    this.lip.x = 31;
    this.lip.y = 5;
    this.view.toLocal(this.lip, this.mouth, this.lip);
  }

  private tuck(held: boolean) {
    const layer = held ? this.plush.view : this.view;
    if (this.soul.parent === layer) return;
    if (held) layer.addChildAt(this.soul, 2);
    else layer.addChild(this.soul);
  }

  private spirit(age: number) {
    const { soul, origin, lip, seat } = this;
    if (age >= GULP && this.beat === 'swallowed') return;
    this.lips();
    if (age >= GULP) {
      this.tuck(false);
      soul.position.copyFrom(lip);
      soul.visible = false;
      return;
    }
    const escape = ease.outCubic(age / 0.333);
    const dive = ease.inQuad((age - 0.495) / (GULP - 0.495));
    const hug = Math.sin(Math.PI * ease.linear((age - 0.36) / 0.168));
    const arc = 4 * escape * (1 - escape);
    seat.x = -8;
    seat.y = -17 + 12 * hug;
    this.view.toLocal(seat, this.plush.view, seat);
    const x = origin.x + (seat.x - origin.x) * escape;
    const y = origin.y + (seat.y - origin.y) * escape - 87 * arc;
    const tuck = age >= 0.246 && age < 0.503;
    this.tuck(tuck);
    const size = (0.22 + 0.78 * ease.outBack(age / 0.19)) * (1 - dive);
    soul.visible = true;
    soul.alpha = ease.linear(age / 0.046);
    soul.rotation =
      -this.side * (0.14 + 0.24 * Math.sin(age * 23) + dive * 1.8);
    soul.setSize(size * (82 - 47 * hug), size * (89 + 38 * hug + 63 * dive));
    if (tuck) {
      soul.position.set(-8, -17 + 12 * hug);
      soul.scale.x = Math.abs(soul.scale.x);
    } else {
      soul.position.set(
        x + (lip.x - x) * dive,
        y + (lip.y - y) * dive - 46 * Math.sin(Math.PI * dive),
      );
      soul.scale.x = this.side * Math.abs(soul.scale.x);
    }
  }

  private burst(age: number) {
    if (age < SQUEEZE) return;
    this.plush.seam(this.view, this.seam);
    for (let i = 0; i < this.cotton.length; i++) {
      const wad = this.cotton[i];
      if (!wad) continue;
      const t = ease.linear((age - SQUEEZE - (i % 5) * 0.016) / 0.49);
      wad.visible = t > 0 && t < 1;
      if (!wad.visible) continue;
      const angle = 2.4 * i;
      const distance = (110 + (i % 7) * 27) * ease.outCubic(t);
      const free = ease.smoothstep(t / 0.28);
      const x = this.seam.x + (this.side * 155 - this.seam.x) * free;
      const y = this.seam.y + (-134 - this.seam.y) * free;
      wad.position.set(
        x + Math.cos(angle) * distance,
        y + 184 * t * t + Math.sin(angle) * distance * 0.79,
      );
      wad.rotation = angle + t * (i % 2 ? -6 : 7);
      wad.alpha = 1 - ease.inQuad((t - 0.44) / 0.56);
    }
  }

  /** A held clock never advances an embrace or repeats a syllable. */
  pose(time: number, span: number) {
    const age = time - this.at;
    if (age >= SPAN) return false;
    this.view.visible = true;
    this.plush.pose(age, this.side);
    this.spirit(age);
    this.burst(age);
    for (let i = 0; i < this.mob.length; i++) {
      const body = this.mob[i];
      if (body) eject(body, age, i, span);
    }
    if (age >= SQUEEZE && this.beat === 'escape') {
      this.beat = 'crush';
      if (age < GULP) this.cues.play('stuffing');
    }
    if (age >= GULP && this.beat === 'crush') {
      this.beat = 'swallowed';
      this.cues.play('gulp');
    }
    return true;
  }

  /** Dispose all borrowed joints before the next level can unload their art. */
  clear() {
    this.view.destroy({ children: true });
  }
}
