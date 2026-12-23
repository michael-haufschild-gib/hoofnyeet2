import { Container, Sprite, Texture } from 'pixi.js';
import { type CapsPort, ease } from '../../../../../../packages/core/src/index';
import { actorDef, type ActorId } from '../../../sim/content/roster';
import type { FuryArt } from '../../art';
import { stained } from '../litter';
import { signGrip } from '../placards';
import type { FanId } from '../supporters';
import type { CrowdTicket } from './seating';
import { TicketMask } from '../../ward/gallery';

// Socket centre and vector between the pupils in hundredths of the drawing.
// The saucer's pilot and the goose are in profile, the doughnut is all mouth.
type Sockets = readonly [x: number, y: number, gap: number, rise: number];
const EYES: Partial<Record<FanId | ActorId, Sockets>> = {
  cowFan: [45, 26.5, 15, -5],
  gummyFan: [43, 37, 20, -5],
  sealFan: [43, 37, 0, 0],
  clerkFan: [45, 32, 17, -7],
  mouseFan: [50, 39, 15, -4],
  sheep: [71, 32.5, 18, -5],
  goose: [39, 16, 0, 0],
  officeGoose: [52, 14, 10, -1],
  ghost: [69, 33, 18, -3],
  skeleton: [75, 23, 0, 0],
  ufo: [51, 44, 0, 0],
  siren: [50, 34, 16, -4],
  gravy: [54, 22, 10, -2],
  hamlet: [40, 28, 18, 4],
  vibrato: [50, 29, 12, 1],
  friar: [38, 21, 16, 6],
  snooze: [43, 52, 26, 1],
};

/** A seat's size and launch variation, independent of the show's dice. */
export function seatVariation(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const ABSENCE = 4;

function arc(t: number) {
  return t > 0 && t < 1 ? 4 * t * (1 - t) : 0;
}

// A long snout needs a shorter bow. Leave eight units of the half-seat
// for the pole and eight for the pupils at full extension. An ordinary
// lean, look and rave together can swing through 0.63 radians.
function bowRoom(eyes: Sockets | undefined, width: number, height: number) {
  if (!eyes) return 1;
  const [x, y, gap, rise] = eyes;
  const snout = (Math.abs(x - 50) + gap / 2) * width * 0.01;
  const sweep = (100 - y + Math.abs(rise) / 2) * height * 0.01 * 0.63;
  return Math.max(0, Math.min(1, (48 - snout) / sweep));
}

/** Acting keyed by track position, so a fan keeps its timing and stains when the camera pans. */
export class Spectator {
  readonly picture: Texture;
  readonly sockets: Sockets | undefined;
  readonly mask?: TicketMask;
  readonly sign;
  readonly reach: number;
  private readonly normal: number;
  private readonly size: number;
  private readonly balance: number;
  private readonly delay: number;
  private readonly tempo: number;
  private readonly cell: number;
  private readonly act: CrowdTicket['act'];
  private encore = false;
  private missing?: Spectator;
  private side = 0;
  private salute = -9;
  private reaction = -9;
  private shove = 0;
  private strength = 0;
  private blood = 0;
  private aim = 0;
  private target = 0;
  tint = 0xffffff;
  out = 0;
  shield = 0;
  stare = 0;
  gaze = 1;

  constructor(
    art: FuryArt,
    cell: number,
    ticket: CrowdTicket,
    covered: boolean,
  ) {
    const { who } = ticket;
    this.act = ticket.act;
    this.cell = cell;
    this.picture = 'fan' in who ? art.fan(who.fan) : art.actor(who.actor);
    this.sockets = EYES['fan' in who ? who.fan : who.actor];
    if (covered) this.mask = new TicketMask(art, who);
    this.normal =
      'fan' in who || who.actor === 'officeGoose'
        ? 1
        : actorDef(who.actor).face;
    this.delay = seatVariation(cell + 3);
    this.tempo = 0.82 + seatVariation(cell + 7) * 0.37;
    this.sign = signGrip(cell, who);
    const tall = 76 + seatVariation(cell + 9) * 22;
    this.size = tall / this.picture.height;
    this.balance = bowRoom(this.sockets, this.picture.width * this.size, tall);
    this.reach = Math.max(
      this.sign ? 174 : 0,
      this.picture.width * this.size * 0.64 + tall * 0.66,
    );
  }

  /** The cheer reaches the next seat later. A second kick can redirect a look mid-jump. */
  cheer(now: number, distance: number) {
    this.target = Math.sign(distance);
    if (now - this.salute <= 0.56) return;
    this.salute = now + Math.abs(distance) / 2400;
    this.encore = !this.encore;
  }

  /** A neighbour ducks at a near miss as well as a direct hit. */
  private flinch(now: number, direction: number, force: number) {
    if (now - this.reaction < 0.36) {
      this.strength = Math.max(this.strength, force);
      return;
    }
    this.reaction = now;
    this.strength = force;
    this.shove = direction;
  }

  /** Fresh blood makes the spectator hide briefly, then look at what hit them. */
  splash(now: number, direction: number, color: number, amount: number) {
    this.blood = Math.min(0.85, this.blood + amount);
    this.tint = stained(color, this.blood);
    this.flinch(now, direction, Math.min(1, amount * 4.5));
  }

  /** Folds behind the rail, whips back up and blinks in disbelief. */
  private duck(age: number) {
    const brace = ease.outQuad(age / 0.085);
    const release = ease.smoothstep((age - 0.14) / 0.2);
    return this.strength * brace * (1 - release);
  }

  private look(cue: number, toward: number, dt: number, recoil: number) {
    const stareAt = cue < 0.85 ? this.target : toward;
    this.aim += (stareAt - this.aim) * Math.min(1, dt * 14);
    this.gaze = recoil > 0 ? -this.shove : stareAt;
  }

  /** A knock cancels the spectator's own interest in a missing neighbour. */
  leave() {
    this.out = ABSENCE;
    this.missing = undefined;
  }

  /** Follow the seat itself so an interrupted or off-camera return can't
   * leave a ghost reaction on a timer. */
  witness(now: number, side: number, victim: Spectator) {
    if (this.out > 0) return;
    this.missing = victim;
    this.side = side;
    this.flinch(now, -side, 0.74);
  }

  private doubleTake(left: number) {
    if (left <= 0) return 0;
    const t = ABSENCE - left - 0.62 - this.delay * 0.14;
    return arc(t / 0.53) + arc((t - 0.6) / 0.31) * 0.64;
  }

  private jump(early: number, late: number, cheer: number, rave: number) {
    switch (this.act) {
      case 'point':
        return Math.max(cheer * 9, rave * 0.35);
      case 'duck':
        return Math.max(late * 18, rave * 0.56);
      case 'bounce':
        return Math.max(
          this.encore ? early * 22 + late * 31 : early * 31 + late * 22,
          rave,
        );
    }
  }

  private tip(early: number, late: number) {
    switch (this.act) {
      case 'point':
        return early * 0.49 - late * 0.2;
      case 'duck':
        return late * 0.17 - early * 0.35;
      case 'bounce':
        return (early - late) * (this.encore ? 0.23 : -0.23);
    }
  }

  private sway(
    cycle: number,
    toward: number,
    peek: number,
    chant: number,
    wild: number,
  ) {
    const wind = Math.sin(3.4 * cycle + this.cell);
    const idle = toward * (0.07 + 0.19 * peek) + this.aim * 0.12 + wind * 0.05;
    if (wild <= 0) return idle;
    return idle + wild * Math.sin(chant * Math.PI * 2 + this.cell) * 0.2;
  }

  private jolt(age: number, brace: number, spring: number, recoil: number) {
    if (recoil <= 0) return 0;
    return (
      this.shove *
      (brace * 0.45 - spring * 0.22 + recoil * Math.sin(age * 42) * 0.24)
    );
  }

  /** Plants the feet at the seat. Its x also aims the incoming body, so lean at the waist. */
  pose(
    body: Sprite,
    time: number,
    dt: number,
    phase: number,
    frenzy: number,
    motion: CapsPort['motion'],
  ) {
    const age = time - this.reaction;
    const recoil = age < 0.62 ? this.strength * (1 - age / 0.62) : 0;
    const brace = age < 0.34 ? this.duck(age) : 0;
    const spring = this.strength * arc((age - 0.23) / 0.32);
    const toward = body.x > 0 ? -1 : 1;
    const cue = time - this.salute;
    this.look(cue, toward, dt, recoil);
    const cycle = time * this.tempo + this.delay * 7;
    const wild = Math.min(1, frenzy * 4);
    const chant = (cycle % 0.91) / 0.91;
    const chantHop = arc(chant * 1.8) * 25;
    const chantSkip = arc((chant - 0.56) * 3) * 11;
    const rave = wild * (chantHop + chantSkip);
    const swing = motion === 'full' ? 1 : 0.25;
    const early = arc((cue - 0.08) / 0.17);
    const late = arc((cue - 0.27) / 0.17);
    const cheer = arc((cue - 0.08) / 0.36);
    const stomp = arc(cue / 0.08) + arc((cue - 0.44) / 0.14);
    const cringe = this.act === 'duck' ? arc(cue / 0.3) : 0;
    const left = this.missing?.out ?? 0;
    const watch = this.doubleTake(left);
    const shock = arc((0.31 - left) / 0.31);
    const witness = Math.max(watch, shock) * (1 - recoil);
    if (witness > 0.15) this.gaze = this.side;
    const jump = this.jump(early, late, cheer, rave);
    const hop = swing * (jump * (1 - witness) + shock * 17 * (1 - recoil));
    const fold = swing * cringe * (1 - witness);
    const peek = arc((cycle % 5.9) / 1.1);
    const start = this.sway(cycle, toward, peek, chant, swing * wild);
    const gesture = toward * this.tip(early, late);
    const turn = start * (1 - swing * Math.max(early, late)) + swing * gesture;
    const glance = this.side * (watch * 0.49 - shock * 0.42);
    const tilt =
      this.balance * turn * (1 - witness) + swing * glance * (1 - recoil);
    const climb = ease.outBack(1 - this.out / 0.35);
    const squash =
      Math.max(brace * 0.51, fold * 0.4, swing * stomp * 0.14) - spring * 0.14;
    const bob = 2 - 2 * Math.cos((phase + this.delay) * Math.PI * 2);
    body.y = -12 - bob - (hop * (1 - brace) + spring * 12) * climb;
    body.rotation = tilt * (1 - brace) + this.jolt(age, brace, spring, recoil);
    body.scale.set(
      this.size * (this.normal * toward || 1) * (1 + squash * 0.42),
      this.size * climb * (1 - squash),
    );
    body.tint = this.tint;
    this.shield = Math.max(brace, peek * 0.45, fold, shock * swing);
    const gape = this.cell % 2 === 0 ? cheer * 0.92 : peek * peek * 0.77;
    this.stare = Math.max(spring, gape * (1 - fold), witness * swing) * climb;
  }
}

/** Flying eyes and masks use the same seat and both drop when its owner leaves. */
export class AudienceFaces {
  readonly view = new Container<Sprite>();
  private readonly owners: Sprite[] = [];
  private iris?: Texture;
  private used = 0;

  /** Reuses the same pair even when the camera pans to a different fan. */
  begin() {
    this.used = 0;
  }

  /** Retracts the eyes of fans who ducked or went flying. */
  end() {
    for (let i = this.used; i < this.view.children.length; i++) {
      const eye = this.view.children[i];
      if (eye?.visible) eye.visible = false;
    }
  }

  /** A backstage mask must not retain the previous venue's texture. */
  clear() {
    this.used = 0;
    for (const part of this.view.children) {
      part.visible = false;
      part.texture = Texture.EMPTY;
    }
  }

  /** A hit after posing mustn't leave a pair of eyes hovering over an empty seat. */
  drop(body: Sprite) {
    for (let i = 0; i < this.used; i++) {
      const eye = this.view.children[i];
      if (this.owners[i] === body && eye) eye.visible = false;
    }
  }

  private take(body: Sprite, texture: Texture) {
    this.owners[this.used] = body;
    let feature = this.view.children[this.used++];
    if (!feature) {
      feature = this.view.addChild(new Sprite());
      feature.anchor.set(0.5);
    }
    feature.visible = true;
    feature.texture = texture;
    return feature;
  }

  private pop(
    body: Sprite,
    art: FuryArt,
    x: number,
    y: number,
    size: number,
    look: number,
    down: number,
  ) {
    const eye = this.take(body, (this.iris ??= art.common('sprites/eye')));
    eye.label = 'crowd eye';
    eye.anchor.y = 0.5;
    eye.tint = 0xffffff;
    eye.position.set(x, y);
    eye.scale.set((look * size) / eye.texture.width, size / eye.texture.height);
    eye.rotation = look * (1.33 * down - 0.18);
  }

  /** Socket positions rotate with the head. Each pupil tracks the latest impact. */
  watch(
    art: FuryArt,
    fan: Spectator,
    body: Sprite,
    edge: number,
    down: number,
  ) {
    if (fan.mask)
      fan.mask.hold(
        this.take(body, fan.mask.texture),
        body,
        fan.shield,
        fan.stare,
      );
    if (!fan.sockets || fan.stare < 0.18) return;
    const [cx, cy, gap, rise] = fan.sockets;
    const scale = fan.stare * ease.outQuad((fan.stare - 0.18) * 5);
    const side = Math.sign(body.scale.x);
    const span = gap * body.width * 0.01;
    // Eyes grow from the painted sockets before stretching toward the action.
    const shift = scale * scale * (gap ? Math.min(3.5, span * 0.24) : 5);
    const look = fan.gaze || 1;
    const dx = (cx - 50) * 0.01 * body.width * side;
    const dy = (cy - 100) * 0.01 * body.height;
    const sin = Math.sin(body.rotation);
    const cos = Math.cos(body.rotation);
    const y = body.y + dy * cos + dx * sin + (down * 2 - 0.8) * shift;
    // Keep both pupils readable even on a tiny face like the judge’s.
    const pair = Math.min(body.height * 0.29, span + body.height * 0.15);
    const size = scale * (gap ? pair : body.height * 0.36);
    const radius = gap ? Math.max(span * 0.5 + shift * 0.6, size * 0.43) : 0;
    const slope = rise * 0.005 * body.height;
    const across = side * radius * cos - slope * sin;
    const along = side * radius * sin + slope * cos;
    // Leave eight clear pixels at the aisle even after rounding the full flinch.
    const room = 55.5 - Math.abs(across);
    const glance = dx * cos - dy * sin + look * shift;
    const x = body.x + Math.max(-room, Math.min(room, glance));
    if (Math.abs(x) > edge + Math.abs(across) + size) return;
    if (gap) {
      const lag = ease.outQuad((fan.stare - 0.18) * 3);
      this.pop(body, art, x + across, y + along, size * 0.92 * lag, look, down);
    }
    this.pop(body, art, x - across, y - along, size, look, down);
  }
}
