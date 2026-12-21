import { Container, Point, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { bossAt } from '../../sim/content/realms';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { PINCHED_DEED } from '../openers/third/postage';
import { SHOE_SHEET } from '../pictures';
import { headlinerPath } from '../players/program';
import type { Layout } from '../stage';
import type { HeadlinerPart } from './headliner';
import { centenaryInk, Indenture, solarWax } from './postmark';

const { breakup, verdict, rank } = KNOCKOUT_CUES;
const { smoothstep, outCubic, linear } = ease;
const TURN = verdict - 0.12;
type Finish = Extract<FuryEvent, { type: 'kill' }>;

// The loose claw is centred on its 288px cell. Its hinge is at (245, 139).
function unpin(grip: HeadlinerPart, texture: Texture): HeadlinerPart {
  const c = Math.cos(grip.rotation);
  const s = Math.sin(grip.rotation);
  const x = (PINCHED_DEED.x / 120 + (245 - 144) / 288) * grip.width * grip.flip;
  const y = (PINCHED_DEED.y / 120 + (139 - 144) / 288) * grip.height;
  const size = PINCHED_DEED.width / 120;
  return {
    texture,
    x: grip.x + x * c - y * s,
    y: grip.y + y * c + x * s,
    width: grip.width * size,
    height: grip.height * size,
    flip: grip.flip,
    rotation: grip.rotation,
  };
}

/** The career count keeps running when the tour wraps; the late guest does not own the deed. */
export function deedNight(s: FuryState) {
  return s.stop === 99 && bossAt(s.route, s.stop).actor === 'postmaster';
}

/** An incoming letter turns over and takes the place of the ordinary victory print. */
export class FarmDeed extends Container {
  private readonly letter: Sprite;
  private readonly hammer: Sprite;
  private readonly page: Indenture;
  private readonly figures = centenaryInk();
  private readonly seal: Container;
  private readonly grip: Texture | undefined;
  private readonly world: Container;
  private readonly start: Point;
  private readonly at = new Point();
  private mail?: HeadlinerPart;
  private cuff?: HeadlinerPart;
  private claw?: HeadlinerPart;

  /** The first winning blow reserves one impression for the entire volley. */
  static issue(art: FuryArt, world: Container, s: FuryState, ev: Finish) {
    if (!deedNight(s)) return;
    if (!art.ready(headlinerPath('postmaster')) || !art.ready(SHOE_SHEET))
      return;
    return new FarmDeed(art, world, ev);
  }

  private constructor(art: FuryArt, world: Container, ev: Finish) {
    super({ label: 'farm deed', visible: false });
    this.world = world;
    this.start = new Point(ev.x, -ev.y - 85);
    this.grip = art.ready(headlinerPath('claw'))
      ? art.headliner('claw')[2]
      : undefined;
    const [, , , rubber, heart] = art.headliner('postmaster');
    this.letter = this.addChild(new Sprite(heart));
    this.letter.label = 'love letter';
    this.letter.anchor.set(0.5);
    this.page = this.addChild(new Indenture(art));
    this.page.addChild(this.figures);
    this.seal = this.page.addChild(solarWax(art));
    this.hammer = this.addChild(new Sprite(rubber));
    this.hammer.label = 'postal hammer';
  }

  /** Take the two props off the breaking puppet. The claw can still fling the letter if it outlives him. */
  carry(part: HeadlinerPart) {
    if (part.texture === this.letter.texture) this.mail = part;
    else if (part.texture === this.hammer.texture) this.cuff = part;
    else {
      if (part.texture === this.grip)
        this.claw = unpin(part, this.letter.texture);
      return false;
    }
    return true;
  }

  /** Camera recoil belongs to the source. The landing spot stays with the handbill. */
  private takeoff(part?: HeadlinerPart) {
    const source = part ?? this.cuff ?? this.claw ?? this.start;
    return this.toLocal(source, this.world, this.at);
  }

  private toss(age: number) {
    const { letter } = this;
    const mail = this.mail ?? this.claw;
    letter.visible = age < TURN;
    if (!letter.visible) return;
    const at = this.takeoff(mail);
    const k = linear((age - breakup) / (TURN - breakup));
    const travel = smoothstep(k);
    const scale = this.world.scale.x / this.scale.x;
    const widen = outCubic(k);
    const rip = smoothstep((k - 0.72) / 0.28);
    const arc = 4 * k * (1 - k);
    const direction = Math.sign(at.x);
    letter.position.set(
      at.x * (1 - travel) + direction * 66 * arc,
      at.y * (1 - ease.outQuad(k)) - 10 * arc,
    );
    const tilt = mail ? mail.rotation + this.world.rotation : direction * 0.8;
    letter.rotation = tilt * (1 - travel) - direction * 0.21 * arc;
    const w = scale * (mail?.width ?? 0) * (1 - widen) + 255 * widen;
    const h = scale * (mail?.height ?? 0) * (1 - widen) + 242 * widen;
    letter.scale.set(((mail?.flip ?? 1) * w) / 288, (h * (1 - rip)) / 288);
  }

  private print(age: number) {
    const t = age - verdict;
    const open = outCubic((age - TURN) / 0.12);
    const close = smoothstep((age - rank + 0.13) / 0.13);
    const punch = outCubic(t / 0.047) * (1 - smoothstep((t - 0.047) / 0.092));
    const { page, figures, seal } = this;
    page.visible = age >= TURN;
    page.stretch(open * (1 - close));
    page.scale.set(
      1 + 0.018 * punch,
      outCubic((age - TURN) / 0.082) * (1 - 0.13 * punch) * (1 - close),
    );
    page.y = 8 * punch;
    page.rotation = 0.043 * punch - 0.06 * (1 - open);
    figures.visible = seal.visible = t >= 0;
    figures.scale.set(0.97 - 0.48 * close, 0.92 - 0.18 * punch);
    seal.x = 166 - 106 * close;
    seal.scale.set(1 - 0.43 * close);
    seal.rotation = 0.26 * (1 - smoothstep(t / 0.19));
  }

  private strike(age: number, shallow: boolean) {
    const { hammer, cuff } = this;
    const t = age - verdict;
    hammer.visible = t < 0.18;
    if (!hammer.visible) return;
    const at = this.takeoff(cuff);
    const rise = linear((age - breakup) / 0.29);
    const close = smoothstep(rise);
    const down = ease.inQuad((t + 0.1) / 0.1);
    const rebound = smoothstep((t - 0.04) / 0.14);
    const flight = 4 * rise * (1 - rise);
    const lift = shallow ? 14 : 56;
    const scale = this.world.scale.x / this.scale.x;
    const span = (shallow ? 189 : 229) * (1 - rebound);
    const turn = smoothstep((rise - 0.24) / 0.51);
    const flip = cuff?.flip ?? 1;
    hammer.anchor.set(0.5 - 0.29 * close, 0.5 + 0.235 * close);
    hammer.position.set(
      at.x * (1 - close) +
        close * (this.seal.x + 38 * (1 - down) + 113 * rebound),
      at.y * (1 - ease.outQuad(rise)) -
        lift * 0.88 * flight +
        close *
          (this.page.y +
            this.seal.x * this.page.rotation -
            lift * (1 - down + rebound)),
    );
    const angle = shallow ? 0.56 : -0.25;
    hammer.rotation =
      ((cuff?.rotation ?? 0) + this.world.rotation) * (1 - close) +
      close * (angle + 0.65 * (1 - down) + 1.7 * rebound) -
      flip * flight * (1 - close);
    const w = scale * (cuff?.width ?? 0) * (1 - turn) + span * turn;
    const height = scale * (cuff?.height ?? 0) * (1 - turn) + span * turn;
    hammer.scale.set((w * (flip + (1 - flip) * turn)) / 288, height / 288);
  }

  /** Breakup, verdict and rank run on the same cue as the wings behind the paper. */
  pose(s: FuryState, layout: Layout, age: number, ink: Texture | undefined) {
    if (s.phase !== 'clear' || !ink || age >= rank) {
      this.destroy({ children: true, context: true });
      return undefined;
    }
    this.visible = age >= breakup;
    if (!this.visible) return this;
    const { left, right, top, bottom } = layout.sky;
    const room = bottom - top;
    const slot = room - Math.min(42 * layout.ui, room * 0.29);
    const height = Math.min(122 * layout.ui, slot);
    this.scale.set(Math.min(height / 160, (right - left) / 600));
    this.position.set((left + right) / 2, top + slot / 2);
    this.toss(age);
    this.print(age);
    this.strike(age, top < height);
    return this;
  }
}
