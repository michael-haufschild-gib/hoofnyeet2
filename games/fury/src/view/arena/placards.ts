import { ease } from '../../../../../packages/core/src/index';
import { Container, Graphics, type Sprite } from 'pixi.js';
import type { ActorId } from '../../sim/content/roster';
import { REALMS, type RealmId } from '../../sim/content/realms';
import { stained } from './litter';
import { boardLine } from './sign';
import type { FanId, Supporter } from './supporters';

// The best seat on a narrow screen gets the local heckler.
const LOCALS: Record<RealmId, readonly [string, string]> = {
  farm: ['WHY', 'OH\nFUCK'],
  candy: ['BITE ME', 'NOT\nTHERE'],
  carnival: ['SAW ME\nIN HALF', 'OTHER\nWAY!'],
  office: ['SICK\nDAY?', 'PAID!'],
  moon: ['SEND\nOXYGEN', 'SEND\nPANTS'],
  afterlife: ['DEAD', 'DEADER'],
  reef: ["DON'T\nPEE", 'TOO LATE'],
  feast: ['GRAVY?', "IT'S ME"],
  jurassic: ['SAVE\nUS', 'METEOR\nPLEASE'],
  opera: ['HIGH C', 'LOW\nBLOW'],
  gut: ['LET\nME OUT', 'WRONG\nEND!'],
  clock: ['STOP\nTIME', 'UNDO!'],
  hearse: ['PULL MY\nFINGER', 'WRONG\nURN'],
  chapel: ['I DO', "I DIDN'T"],
  pier: ['FREE\nRIDES', 'I PAID\nA LEG'],
  morgue: ['WASH ME', '4 HOOVES'],
  nebula: ['FRESH\nEGGS', 'FREE\nRANGE'],
  flume: ['NO\nDIVING', 'NO\nPULSE'],
  cistern: ['ABANDON\nSHIP', 'I SHAT\nMY SHIP'],
  diner: ['MY\nUSUAL', "THAT'S\nMY LIVER"],
  ashes: ['PIG\nROAST', "I'M PIG"],
  aviary: ['ENCORE', 'INDOORS\nVOICE'],
  crypt: ['FAMILY\nPLOT', 'ROOM\nFOR ONE'],
  noon: ['NOON', 'TOO\nSOON'],
};

// Front and back. The first time the crowd gets soaked, the reviews come in.
const SLOGANS = [
  ['HI MOM', 'HI GOD'],
  ['KICK ME', 'HARDER'],
  ['OW', 'STILL\nOW'],
  ['MORE', 'LESS'],
  ['BLOOD\nDRIVE', 'ENOUGH'],
  ['10/10', '9 TEETH\nLEFT'],
  ['GLUE!', 'I STICK'],
  ['BOO', 'BLEURGH'],
  ['YEET', 'YEET\nME NEXT'],
  ['NEIGH', 'NEIGH\nME TOO'],
  ['HELP', 'I LIED'],
  ['FREE\nHUGS', 'FREE\nGUTS'],
  ['NOT ME', 'ME'],
  ['I PAID\nFOR THIS', 'WORTH IT'],
  ['I AM\nBRENDA', 'I WAS\nBRENDA'],
  ['SEAT\nTAKEN', 'SPLEEN\nTAKEN'],
  ['IS THIS\nGOLF?', 'HOLE\nIN ME'],
  ['REFUND', 'ENCORE'],
] as const;
const CREAM = 0xfff3d6;
const INK = 0x1c0a14;

function hash(n: number) {
  const x = Math.sin(n * 91.7 + 47.3) * 24634.6345;
  return x - Math.floor(x);
}

// Percentages on the untrimmed print. For front-facing guests the second
// pair marks the other hand when the pole leans left.
type Grip =
  | readonly [number, number]
  | readonly [number, number, number, number];
const DEFAULT_GRIP: Grip = [50, 46];
const GRIPS: Partial<Record<FanId | ActorId, Grip>> = {
  cowFan: [80, 34],
  goose: [20, 19],
  sheep: [90, 33],
  gummyFan: [72, 54],
  donut: [87, 41, 14, 39],
  sealFan: [77, 65],
  clerkFan: [78, 32],
  officeGoose: [72, 39],
  mouseFan: [78, 43],
  ufo: [11, 57],
  guardFan: [88, 25],
  ghost: [88, 43],
  skeleton: [92, 36],
  siren: [17, 42],
  gravy: [82, 39],
  hamlet: [17, 44],
  vibrato: [17, 31],
  friar: [16, 49],
  snooze: [85, 53, 16, 59],
  ballerina: [21, 43],
  aquaPenguin: [76, 34, 24, 33],
  pieClown: [16, 46],
  stamp: [64, 25, 36, 25],
  screaming: [83, 43, 18, 46],
  pilot: [16, 42],
  toast: [79, 38, 20, 38],
  captain: [82, 39, 23, 70],
  bones: [76, 46],
  plucked: [70, 20],
  alarm: [78, 24, 22, 24],
};

/** The raised hand, wing or beak on the one fan in four or so who brought a sign. */
export function signGrip(cell: number, who: Supporter) {
  if (hash(cell) >= 0.24) return;
  return GRIPS['fan' in who ? who.fan : who.actor] ?? DEFAULT_GRIP;
}

interface Placard {
  view: Container;
  pole: Graphics;
  board: Graphics;
  lean: number;
  words: ReturnType<typeof boardLine>;
  tall: number;
  slant: number;
  velocity: number;
  turn: number;
  tint: number;
  /** True once its fan has held it up this frame. */
  fresh: boolean;
}

/** Fans raise signs to cheer, hide behind them and change their minds mid-fight. */
export class Placards {
  readonly view = new Container();
  private readonly held = new Map<number, Placard>();
  private readonly spare: Placard[] = [];
  private realm: RealmId = 'farm';
  private offset = 0;

  /** Each stop has a local heckler and a different set of travelling fans. */
  setRealm(id: RealmId, reviews = 0) {
    this.begin();
    this.end();
    this.realm = id;
    this.offset = REALMS.findIndex((realm) => realm.id === id) + reviews;
  }

  private make(): Placard {
    const view = new Container();
    const pole = new Graphics().rect(-3, -1, 6, 1).fill(0x6b4a34);
    const board = new Graphics();
    const words = boardLine(20, INK, 0);
    words.style.lineHeight = 20;
    view.addChild(pole, board, words);
    this.view.addChild(view);
    return {
      view,
      board,
      pole,
      lean: 0,
      words,
      tall: 0,
      slant: 0,
      velocity: 0,
      turn: 0,
      tint: 0xffffff,
      fresh: false,
    };
  }

  private letter(placard: Placard, cell: number) {
    const words = placard.words;
    const at = Math.floor(hash(cell + 0.5) * SLOGANS.length) + this.offset;
    const pair =
      cell === -2 ? LOCALS[this.realm] : SLOGANS[at % SLOGANS.length];
    words.text = pair?.[placard.turn < 0.5 ? 0 : 1] ?? 'OW';
    const wide = words.width + 18;
    const tall = words.height + 12;
    placard.tall = tall;
    placard.board
      .clear()
      .roundRect(-wide / 2, -tall, wide, tall, 5)
      .fill(CREAM)
      .stroke({ color: INK, width: 3 });
  }

  private take(cell: number, fan: Sprite) {
    const placard = this.spare.pop() ?? this.make();
    // Wing seats cant the pole inwards. Their boards stay in the shot
    // through a zoom punch without pulling the grip away from the fan.
    placard.lean = Math.abs(fan.x) > 300 ? -Math.sign(fan.x) * 21 : 0;
    placard.slant = (hash(cell + 3) - 0.5) * 0.16;
    placard.view.rotation = placard.slant + (fan.x < 0 ? 0.24 : -0.24);
    placard.velocity = 0;
    placard.turn = fan.tint === 0xffffff ? 0 : 1;
    this.letter(placard, cell);
    this.held.set(cell, placard);
    return placard;
  }

  private flip(placard: Placard, cell: number, dt: number) {
    const before = placard.turn;
    placard.turn = Math.min(1, before + dt * 3.4);
    if (before < 0.5 && placard.turn >= 0.5) this.letter(placard, cell);
  }

  /** Starts a frame, with every sign down until its fan holds it up again. */
  begin() {
    for (const placard of this.held.values()) placard.fresh = false;
  }

  /** A heavy board lags behind the wrist and tips past the target on a sudden stop. */
  hold(
    cell: number,
    fan: Sprite,
    shield: number,
    dt: number,
    hanging = false,
    grip: Grip = DEFAULT_GRIP,
  ) {
    const placard = this.held.get(cell) ?? this.take(cell, fan);
    const { view } = placard;
    placard.words.scale.y = hanging ? -1 : 1;
    placard.fresh = true;
    view.visible = true;
    if (fan.tint !== 0xffffff && placard.turn < 1) this.flip(placard, cell, dt);
    const side = fan.x < 0 ? 1 : -1;
    const target = placard.slant + fan.rotation * 0.52 + side * 0.16;
    const step = Math.min(0.04, dt);
    placard.velocity +=
      ((target - view.rotation) * 190 - placard.velocity * 17) * step;
    view.rotation += placard.velocity * step;
    view.scale.x = 0.07 + Math.abs(placard.turn * 2 - 1) * 0.93;
    this.raise(placard, fan, grip, shield);
    if (placard.tint !== fan.tint) {
      placard.tint = fan.tint;
      placard.board.tint = stained(fan.tint, 0.68);
      placard.pole.tint = placard.board.tint;
    }
  }

  /** Follow the painted grip through the fan’s turn and the board’s flip. @hot */
  private raise(sign: Placard, fan: Sprite, grip: Grip, shield: number) {
    const { view, board, words, pole, tall } = sign;
    const other = fan.x > 0 && grip.length === 4;
    const dx =
      ((other ? grip[2] : grip[0]) - 50) *
      fan.width *
      Math.sign(fan.scale.x) *
      0.01;
    const dy = ((other ? grip[3] : grip[1]) - 100) * fan.height * 0.01;
    const sin = Math.sin(fan.rotation);
    const cos = Math.cos(fan.rotation);
    const hand = dx * cos - dy * sin;
    view.position.set(fan.x + hand, fan.y + dx * sin + dy * cos);

    // Leave room for the neighbour’s board when the arm swings into the aisle.
    const up = Math.max(-163 + tall, fan.y - fan.height - 17);
    const hide = fan.y - fan.height * 0.69 + tall * 0.5;
    const pull = Math.max(0, 2 * shield - 1);
    // As the turning fan changes hands, carry the board over the
    // centre of the seat. Two seats either side give it room to swing.
    const cross = ease.smoothstep(1 - Math.abs(fan.x) / 256);
    const sweep = hand * cross;
    const tip = Math.max(-49, Math.min(49, hand - sweep + sign.lean));
    let x = tip * (1 - pull) - hand;
    let h = view.y - up - (hide - up) * shield;
    if (cross > 0) {
      // Move only the board's pivot. Undo the rotation and the flip
      // to keep the lower end of the pole fixed to the painted grip.
      const drop = (view.y - fan.y + fan.height * 0.5) * cross;
      const c = Math.cos(view.rotation),
        s = Math.sin(view.rotation);
      x += sweep - (sweep * c + drop * s) / view.scale.x;
      h += drop * (c - 1) - sweep * s;
    }
    board.position.set(x, -h);
    words.position.set(x, -h - tall / 2);
    pole.rotation = Math.atan2(x, h);
    pole.scale.y = Math.sqrt(x * x + h * h);
  }

  /** A flying fan drops the sign immediately, even if the hit came after posing. */
  drop(cell: number) {
    const placard = this.held.get(cell);
    if (!placard) return;
    placard.view.visible = false;
    this.held.delete(cell);
    this.spare.push(placard);
  }

  /** Ends a frame, returning the signs of missing fans to the pool. */
  end() {
    for (const [cell, placard] of this.held) {
      if (!placard.fresh) this.drop(cell);
    }
  }
}
