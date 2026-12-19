import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCues } from '../../audio/player';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import type { FuryStage } from '../stage';
import { stuntProp } from '../gear/acts';
import type { HatSpot } from '../gear/tinhats';
import { flungActor, type Remains } from '../players/fall';
import { laneDepth, laneRise } from '../players/runway';

const SCALE = ['moo-verse', 'moo-third', 'moo-fifth', 'moo-octave'] as const;
const RUN = SPECIAL_TICKS.bovine * STEP;
const SEAL = RUN - 0.143;
const RIM = -225;

type Hit = Extract<FuryEvent, { type: 'hit' }>;

class Carton {
  readonly view = new Container({ label: 'choir carton' });
  private readonly cap: Sprite;
  private readonly spray: Sprite[] = [];

  constructor(art: FuryArt) {
    stuntProp(art, 'overstuffed', this.view, 6, 112, 'udder carton');
    this.cap = stuntProp(art, 'overstuffed', this.view, 7, 102, 'hinged lid');
    this.cap.anchor.set(0.87, 0.62);
    this.cap.position.set(31, -30);
    for (let i = 0; i < 6; i++) {
      const drop = stuntProp(
        art,
        'bovine',
        this.view,
        9,
        18 + 2 * i,
        'sour milk',
      );
      this.spray.push(drop);
    }
    this.view.visible = false;
  }

  pose(age: number, quantity: number, x: number) {
    const enter = ease.outBack((age - 0.59) / 0.26);
    this.view.visible = enter > 0;
    if (!this.view.visible) return;
    const fill = ease.smoothstep((age - 0.92) / 0.19);
    const close = ease.inQuad((age - SEAL + 0.12) / 0.12);
    const pop = ease.linear((age - SEAL) / 0.143);
    const squish = Math.sin(Math.PI * Math.min(1, pop * 2.7));
    const fullness = Math.min(0.2, 0.06 * quantity) * fill;
    const size = enter * (1 - 0.77 * pop * pop);
    this.view.position.set(
      x - 12 * (1 - enter),
      RIM + 33 - (1 - enter) * 84 - 139 * pop * pop,
    );
    this.view.scale.set(
      size * (1 + fullness + 0.39 * squish),
      size * (1 - 0.31 * squish),
    );
    this.view.rotation =
      0.46 * (1 - enter) + 0.06 * Math.sin(62 * age) * fill + 2.8 * pop * pop;
    this.view.alpha = 1 - ease.inQuad((pop - 0.61) / 0.39);
    this.cap.rotation = 1.57 * (1 - close) + 0.14 * squish;
    this.cap.y = -30 - 3 * (1 - close);
    for (let i = 0; i < this.spray.length; i++) {
      const drop = this.spray[i];
      if (!drop) continue;
      const q = ease.linear((age - SEAL + 0.04 - 0.006 * i) / 0.135);
      drop.visible = q > 0 && q < 1;
      drop.position.set(
        (i % 2 === 0 ? -1 : 1) * (18 + (77 + 9 * i) * q),
        -36 - (21 + i * 7) * 4 * q * (1 - q),
      );
      drop.rotation = i + q * 7;
      drop.alpha = 1 - q * q;
    }
  }
}

class Singer {
  readonly uid: number;
  killed = false;
  private readonly side: Side;
  readonly at: number;
  private readonly line: number;
  private readonly layer: Container;
  private readonly head = new Container({ label: 'moo virus' });
  private readonly quiet: Sprite;
  private readonly loud: Sprite;
  private readonly crown: HatSpot;
  private readonly edge: number;
  private readonly neck: { x: number; y: number };
  private breath = -2;
  private body: {
    skin: Remains;
    view: Container;
    sx: number;
    sy: number;
  } | null = null;

  constructor(
    art: FuryArt,
    layer: Container,
    hit: Hit,
    at: number,
    line: number,
  ) {
    this.uid = hit.uid;
    this.side = hit.side;
    this.at = at;
    this.line = line;
    this.layer = layer;
    this.crown = {
      x: 0,
      y: 0,
      side: hit.side,
      lean: 0,
      tall: 100,
      alpha: 1,
      lane: 0,
    };
    this.edge = Math.abs(hit.x);
    this.neck = { x: hit.x, y: -hit.y - 52 };
    layer.addChild(this.head);
    this.quiet = stuntProp(
      art,
      'overstuffed',
      this.head,
      4,
      103,
      'vacant stare',
    );
    this.loud = stuntProp(art, 'overstuffed', this.head, 5, 108, 'higher moo');
    this.loud.scale.x *= hit.side;
    this.loud.y = 5;
  }

  /** A surviving tank or boss keeps its rig. Only the disguise gets bottled. */
  catch(skin: Remains) {
    if (!this.killed || this.body) return false;
    const view = this.layer.addChildAt(flungActor(skin), 0);
    this.body = { skin, view, sx: view.scale.x, sy: view.scale.y };
    return true;
  }

  moo(age: number) {
    this.breath = age;
  }

  private float(age: number, span: number) {
    const body = this.body;
    if (!body) return;
    const { view, skin, sx, sy } = body;
    const since = age - this.at;
    const k = ease.outCubic((since - 0.035) / 0.19);
    const place = 144 + 97 * (this.line % 2);
    const slot = Math.min(span - 61, place);
    const hop = Math.sin(since * 23);
    const y =
      -44 -
      9 * hop -
      37 * (this.line % 2) -
      laneRise(laneDepth(span, this.edge));
    view.position.set(
      skin.x + (this.side * slot - skin.x) * k,
      skin.y + (y - skin.y) * k,
    );
    view.scale.set(sx * (1 - 0.18 * k), sy * (1 - (0.24 + 0.11 * hop) * k));
    view.rotation =
      (skin.rotation ?? 0) * (1 - k) +
      k * this.side * Math.sin(16 * since) * 0.21;
    skin.player?.flail(3.9 * since + this.line);
    const spot = this.crown;
    spot.lean = 0;
    if (skin.player?.seatHelmet(this.layer, spot)) {
      this.neck.x = spot.x;
      this.neck.y = spot.y + 12;
    } else {
      this.neck.x = view.x;
      this.neck.y = view.y - 0.22 * skin.height;
    }
  }

  pose(
    age: number,
    span: number,
    cast: Pick<CastView, 'target'>,
    packX: number,
  ) {
    if (this.body) this.float(age, span);
    else if (cast.target(this.uid, this.side, this.layer, this.neck))
      this.neck.y -= 15;
    const since = age - this.at;
    const pitch = age - this.breath;
    const belt = Math.sin(Math.PI * ease.linear(pitch / 0.145));
    const start = Math.max(this.at + 0.038, 0.83 + 0.038 * (this.line % 3));
    const draw = ease.smoothstep(
      (age - start) / Math.max(0.04, SEAL - start - 0.023),
    );
    const flatten = ease.inQuad((draw - 0.62) / 0.38);
    const x = this.neck.x + (packX - this.neck.x) * draw;
    const y =
      this.neck.y + (RIM - this.neck.y) * draw - 62 * Math.sin(draw * Math.PI);
    const pull = 0.38 * Math.sin(draw * Math.PI);
    const size = ease.outBack(since / 0.11) * (1 - flatten);
    this.head.position.set(x, y - 5 * belt);
    this.head.rotation =
      this.side * (0.09 * Math.cos(25 * since) + pull - 0.18 * belt);
    this.head.scale.set(size * (1 - pull), size * (1 + pull + 0.11 * belt));
    this.quiet.visible = belt < 0.19;
    this.loud.visible = !this.quiet.visible;
    if (!this.body) return;
    const view = this.body.view;
    view.x += x - this.neck.x;
    view.y += y - this.neck.y;
    view.scale.x *= (1 - pull) * (1 - flatten);
    view.scale.y *= (1 + pull) * (1 - flatten);
  }
}

/** One sweep, four ascending notes and a single aggressively overfilled carton. */
export class MilkChoir {
  private readonly cast: Pick<CastView, 'target'>;
  private readonly art: FuryArt;
  private readonly cues: Pick<FuryCues, 'play'>;
  private readonly line = new Container({ label: 'dairy aisle' });
  private readonly masks = new Container({ label: 'live masks' });
  private readonly singers: Singer[] = [];
  private packX = 0;
  private box: Carton | null = null;
  private at = -1;
  private next = 0;
  private sealed = false;

  constructor(
    stage: Pick<FuryStage, 'fx' | 'decor'>,
    art: FuryArt,
    cues: Pick<FuryCues, 'play'>,
    cast: Pick<CastView, 'target'>,
  ) {
    this.art = art;
    this.cues = cues;
    this.cast = cast;
    stage.decor.addChild(this.line);
    stage.fx.addChild(this.masks);
  }

  /** Melt both detached masks and retained rigs at the end of a sweep or a retry. */
  clear() {
    for (const child of this.line.removeChildren())
      child.destroy({ children: true });
    for (const child of this.masks.removeChildren())
      child.destroy({ children: true });
    this.singers.length = 0;
    this.box = null;
    this.at = -1;
    this.next = 0;
    this.sealed = false;
  }

  /** A dry sweep gets neither a carton nor a choir. */
  read(events: readonly FuryEvent[], s: FuryState, fresh: boolean) {
    if (fresh) {
      this.clear();
      this.at = s.time;
      this.packX = 43 * s.pony.aim;
    }
    const age = s.time - this.at;
    if (age >= SEAL - 0.08) return;
    for (const ev of events) {
      if (ev.type !== 'hit' || ev.source !== 'special') continue;
      this.join(events, ev, age);
    }
  }

  private join(events: readonly FuryEvent[], ev: Hit, age: number) {
    if (!this.box) {
      this.box = new Carton(this.art);
      this.line.parent?.addChild(this.line);
    }
    const order = this.singers.length;
    const killed = events.some(
      (e) => e.type === 'kill' && e.cause === 'special' && e.uid === ev.uid,
    );
    const layer = killed ? this.line : this.masks;
    const singer = new Singer(this.art, layer, ev, age, order);
    singer.killed = killed;
    this.singers.push(singer);
    this.line.addChild(this.box.view);
  }

  /** Only a special victim can surrender its rig to the jet. */
  take(uid: number, skin: Remains) {
    for (const singer of this.singers)
      if (singer.uid === uid) return singer.catch(skin);
    return false;
  }

  private note(age: number) {
    const first = this.singers[0];
    if (!first || age > SEAL - 0.08) return;
    const verse = Math.min(
      SCALE.length - 1,
      Math.floor((age - first.at - 0.055) / 0.123),
    );
    const cue = SCALE[verse];
    if (verse < this.next || !cue) return;
    this.cues.play(cue);
    const size = this.singers.length;
    for (let i = verse % size; i < size; i += SCALE.length)
      this.singers[i]?.moo(age);
    this.next = verse + 1;
  }

  /** Play only the note now on camera if a held frame crossed several syllables. */
  pose(time: number, span: number) {
    if (this.at < 0) return;
    const age = time - this.at;
    if (age >= RUN) return this.clear();
    if (!this.box) return;
    this.note(age);
    for (const singer of this.singers)
      singer.pose(age, span, this.cast, this.packX);
    this.box.pose(age, this.singers.length, this.packX);
    if (this.sealed || age < SEAL) return;
    this.cues.play('crimp');
    this.sealed = true;
  }
}
