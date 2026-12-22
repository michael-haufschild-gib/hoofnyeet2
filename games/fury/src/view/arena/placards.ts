import { Container, Graphics, type Sprite } from 'pixi.js';
import { REALMS, type RealmId } from '../../sim/content/realms';
import { stained } from './litter';
import { boardLine } from './sign';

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

/** True for the one fan in four or so who brought a sign. */
export function bringsSign(cell: number) {
  return hash(cell) < 0.24;
}

interface Placard {
  view: Container;
  board: Graphics;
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
    const board = new Graphics();
    const words = boardLine(20, INK, 0);
    words.style.lineHeight = 20;
    view.addChild(board, words);
    this.view.addChild(view);
    return {
      view,
      board,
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
    words.y = -34 - tall / 2;
    placard.board
      .clear()
      .moveTo(0, 6)
      .lineTo(words.x, -35)
      .stroke({ color: 0x6b4a34, width: 6 })
      .roundRect(words.x - wide / 2, -34 - tall, wide, tall, 5)
      .fill(CREAM)
      .stroke({ color: INK, width: 3 });
  }

  private take(cell: number, fan: Sprite) {
    const placard = this.spare.pop() ?? this.make();
    // Wing seats cant the pole inwards. Their boards stay in the shot
    // through a zoom punch without pulling the grip away from the fan.
    placard.words.x = Math.abs(fan.x) > 300 ? -Math.sign(fan.x) * 21 : 0;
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
  hold(cell: number, fan: Sprite, shield: number, dt: number, hanging = false) {
    const placard = this.held.get(cell) ?? this.take(cell, fan);
    const { view } = placard;
    placard.words.scale.y = hanging ? -1 : 1;
    placard.fresh = true;
    view.visible = true;
    if (fan.tint !== 0xffffff && placard.turn < 1) this.flip(placard, cell, dt);
    const side = fan.x < 0 ? 1 : -1;
    const hand = side * 34 + Math.sin(fan.rotation) * fan.height * 0.7;
    const up = Math.max(-129 + placard.tall, fan.y - fan.height + 17);
    const hide = fan.y - fan.height * 0.69 + 34 + placard.tall * 0.5;
    const pull = Math.max(0, 2 * shield - 1);
    view.position.set(
      fan.x + hand * (1 - pull) - placard.words.x * pull,
      up + (hide - up) * shield,
    );
    const target = placard.slant + fan.rotation * 0.52 + side * 0.16;
    const step = Math.min(0.04, dt);
    placard.velocity +=
      ((target - view.rotation) * 190 - placard.velocity * 17) * step;
    view.rotation += placard.velocity * step;
    view.scale.x = 0.07 + Math.abs(placard.turn * 2 - 1) * 0.93;
    if (placard.tint !== fan.tint) {
      placard.tint = fan.tint;
      placard.board.tint = stained(fan.tint, 0.68);
    }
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
