import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCue } from '../../audio/cues';
import type { ActorId } from '../../sim/content/roster';
import type { Enemy, FuryState } from '../../sim/types/types';
import { boardLine } from '../arena/sign';
import type { CastMember } from './member';

type Script = readonly [line: string, answer: string];
type Guest = {
  sound?: FuryCue;
  first: Script;
  second: Script;
};

/** A second approach gives the heckler a different excuse. */
export const HECKLERS: Readonly<Partial<Record<ActorId, Guest>>> = {
  moderator: {
    sound: 'ban-hammer',
    first: ['AKSHUALLY…', 'THREAD LOCKED.'],
    second: ['M’LADY', 'M’TEETH!'],
  },
  podfather: {
    sound: 'dead-air',
    first: ['ALPHA MALE', 'MUM, PICK ME UP.'],
    second: ['WOKE HORSE!', 'AD BREAK!'],
  },
  downsizer: {
    sound: 'pink-slip',
    first: ['I DO YOUR JOB', 'POSITION VACANT'],
    second: ['YOU’RE FIRED', 'I FIRED ME?'],
  },
  hoax: {
    sound: 'thaw',
    first: ['STILL COLD!', 'GLUG.'],
    second: ['IT’S A HOAX!', 'FUCK. IT’S WET.'],
  },
  duty: {
    first: ['200% TARIFF', 'YOU PAID.'],
    second: ['CHEAP EGGS!', '$49 AN EGG'],
  },
  truther: {
    first: ['EARTH IS FLAT', 'SO AM I.'],
    second: ['TRUST ME!', 'SOURCE? MY ARSE.'],
  },
};

const INK = 0x351629;

/** One little newsprint balloon shared by both lanes. Keep the tail on the speaker. */
class Balloon {
  readonly view = new Container({ label: 'heckle' });
  private readonly caption = boardLine(26, INK, -2);
  private readonly paper = new Graphics()
    .moveTo(-50, 18)
    .lineTo(-72, 34)
    .lineTo(-68, 17)
    .quadraticCurveTo(-88, 14, -86, -5)
    .quadraticCurveTo(-87, -24, -56, -24)
    .lineTo(60, -24)
    .quadraticCurveTo(87, -24, 86, -4)
    .quadraticCurveTo(87, 19, 62, 19)
    .closePath()
    .fill(0xfff4ca)
    .stroke({ color: INK, width: 4, join: 'round' });

  constructor(layer: Container) {
    this.view.addChild(this.paper, this.caption);
    this.view.zIndex = 16;
    layer.addChild(this.view);
  }

  say(line: string) {
    this.caption.text = line;
    this.caption.scale.set(Math.min(1, 9.5 / line.length));
  }

  follow(member: CastMember, e: Enemy, span: number, age: number) {
    const side = member.x < 0 ? -1 : 1;
    const fit = Math.min(1, 0.73 + 87 / span);
    const scale = fit * (0.65 + 0.35 * ease.outQuad(age / 0.085));
    const hat = e.hard ? 23 : 0;
    const x = Math.min(span - 95 * fit, Math.abs(member.x) - 59 * scale);
    const headroom =
      e.actor === 'podfather' || e.actor === 'moderator' ? 0.86 : 0.53;
    const y = member.y - member.standingHeight * headroom - hat - 38 * scale;
    this.view.visible = true;
    this.view.position.set(side * x, y);
    this.view.rotation = side * 0.046;
    this.view.scale.set(scale);
    this.paper.scale.x = -side;
  }
}

/** Leave the arena's centre to the pony, and finish one exchange before the next. */
export class Soapbox {
  private balloon: Balloon | undefined;
  private started = -4;
  private speaker = -1;
  private answer = '';
  private heard: Partial<Record<ActorId, boolean>> = {};

  /** Tickets and the encounter count both restart on Again. */
  clear() {
    this.balloon?.view.destroy({ children: true });
    this.balloon = undefined;
    this.started = -4;
    this.speaker = -1;
    this.heard = {};
  }

  /** Silence the old mouth unless the same speaker steps onto this frame. */
  begin() {
    if (this.balloon) this.balloon.view.visible = false;
  }

  /** Only a visible taunt earns its punchline. */
  retort(uid: number) {
    if (this.speaker === uid && this.balloon?.view.visible) return this.answer;
    return undefined;
  }

  /** At most one line over an unobstructed approach. A boss or a SPECIAL gets the whole stage. */
  approach(
    layer: Container,
    s: FuryState,
    e: Enemy,
    member: CastMember,
    time: number,
    span: number,
  ) {
    const guest = HECKLERS[e.actor];
    if (!guest || s.phase !== 'wave' || s.meter.special) return;
    const x = Math.abs(member.x);
    if (x < 68 || x > span - 30 || member.sprite.alpha < 0.8) return;
    const age = time - this.started;
    if (e.uid === this.speaker) {
      if (age < 1.4) this.balloon?.follow(member, e, span, age);
      return;
    }
    if (age < 3.6 || !this.hasRoom(s, e, time)) return;
    this.speaker = e.uid;
    this.started = time;
    const [line, answer] = this.heard[e.actor] ? guest.second : guest.first;
    this.heard[e.actor] = !this.heard[e.actor];
    this.answer = answer;
    this.balloon ??= new Balloon(layer);
    this.balloon.say(line);
    this.balloon.follow(member, e, span, 0);
  }

  private hasRoom(s: FuryState, e: Enemy, time: number) {
    const lead = e.at - time;
    return lead >= 0.38 && lead < 1.28 && !e.riders && s.enemies.length <= 6;
  }
}
