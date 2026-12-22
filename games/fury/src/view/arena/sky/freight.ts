import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  ease,
  nextRandom,
  stream,
} from '../../../../../../packages/core/src/index';
import { CLIMATE } from '../../../content/climate';
import type { RealmId } from '../../../sim/content/realms';
import { CIRCUIT } from '../../../sim/content/worlds';
import type { FuryArt } from '../../art';
import { TRACKSIDE, type PropArt } from '../supporters';

type Act = (
  body: Sprite,
  loose: Sprite,
  approach: number,
  exit: number,
  tug: number,
) => void;

function pose(sprite: Sprite, x: number, y: number, angle: number) {
  sprite.position.set(x, y);
  sprite.rotation = angle;
}

// The cone dents the drum's left rim and somersaults over the other side.
const bounce: Act = (body, loose, draw, leave, tug) => {
  const arc = 4 * leave * (1 - leave);
  pose(body, 10 - 18 * leave, 3 + 2 * tug, 0.34 * tug - 0.46 * leave);
  pose(
    loose,
    -28 + 19 * draw + 36 * leave,
    3 - 14 * (1 - draw) - 14 * arc,
    -0.65 * (1 - draw) + leave * 7.4,
  );
};

// Let the wedge swing behind the rim. The face it makes in the visor stays there.
const catchInRim: Act = (body, loose, draw, leave, tug) => {
  const x = 15 - 20 * leave;
  const angle = 0.32 * (1 - draw) - 0.7 * tug - Math.PI * leave;
  pose(body, x, 0, angle);
  pose(
    loose,
    x - 43 * (1 - draw),
    -8 + 8 * draw + 26 * draw * (1 - draw),
    angle - 0.66 * draw,
  );
};

// The copier takes two bites and keeps the cabinet sticking out of its mouth.
const bite: Act = (body, loose, draw, leave, tug) => {
  const chew = Math.sin(3 * Math.PI * leave) * (1 - leave);
  pose(body, -19 + 14 * draw, 1 + 3 * chew, -0.44 * (1 - draw) + 0.42 * chew);
  pose(
    loose,
    28 - 18 * draw + 6 * chew,
    7 - 6 * draw - 7 * tug,
    0.5 - draw + 0.87 * chew,
  );
};

// Slip the seal after the line goes taut. The plunger flies back at the pilot.
const recoil: Act = (body, loose, draw, leave, tug) => {
  const snap = ease.outCubic(leave);
  pose(
    body,
    21 - 21 * draw + 19 * snap,
    -3 + 6 * tug,
    -1.3 + 0.32 * tug + snap * 4.5,
  );
  pose(
    loose,
    -26 + 15 * draw - 16 * leave,
    9 - 6 * draw - 13 * leave,
    0.3 * draw - leave * 5.3,
  );
};

// A lid trying to hide a pudding ends the journey upside down beside it.
const uncover: Act = (body, loose, draw, leave, tug) => {
  const rattle = Math.sin(draw * 13) * draw;
  pose(
    body,
    -5 + 25 * leave,
    -3 - 2 * rattle + 6 * leave,
    0.19 * rattle + Math.PI * leave,
  );
  pose(loose, -5 - 21 * leave, 9 - 18 * tug, -rattle * 0.52 - 4 * leave);
};

// The escapement sticks, unwinds a third of a turn and locks its passenger underneath.
const jam: Act = (body, loose, draw, leave, tug) => {
  const angle = (2 * draw - 0.66 * leave) * Math.PI;
  pose(body, -4 + 8 * tug, 0, -angle);
  pose(loose, 27 * Math.cos(angle), -11 * Math.sin(angle), angle + tug);
};

// Three trackside slots in tow order. On each return a different pair takes the line.
type Slot = 0 | 1 | 2;
type Pair = readonly [Slot, Slot, Act];
function turns(
  a: Slot,
  b: Slot,
  c: Slot,
  ab: Act,
  bc: Act,
  ca: Act,
): readonly Pair[] {
  return [
    [a, b, ab],
    [b, c, bc],
    [c, a, ca],
  ];
}
const FREIGHT: Record<RealmId, readonly Pair[]> = {
  farm: turns(0, 1, 2, bounce, jam, bite),
  candy: turns(0, 1, 2, bite, bounce, uncover),
  carnival: turns(0, 1, 2, bounce, recoil, jam),
  office: turns(2, 0, 1, bite, uncover, bounce),
  moon: turns(1, 0, 2, catchInRim, jam, bounce),
  afterlife: turns(2, 1, 0, catchInRim, bounce, bite),
  reef: turns(2, 1, 0, recoil, bite, catchInRim),
  feast: turns(0, 1, 2, uncover, bounce, bite),
  jurassic: turns(0, 1, 2, bounce, bite, jam),
  opera: turns(0, 1, 2, jam, uncover, bounce),
  gut: turns(0, 1, 2, bite, recoil, jam),
  clock: turns(1, 2, 0, jam, bounce, uncover),
  hearse: turns(2, 0, 1, uncover, bite, bounce),
  chapel: turns(2, 1, 0, bounce, jam, bite),
  pier: turns(1, 2, 0, catchInRim, uncover, bounce),
  morgue: turns(0, 2, 1, recoil, bounce, bite),
  nebula: turns(1, 2, 0, catchInRim, bounce, jam),
  flume: turns(0, 1, 2, catchInRim, jam, recoil),
  cistern: turns(0, 1, 2, recoil, jam, bounce),
  diner: turns(2, 1, 0, uncover, bounce, bite),
  ashes: turns(2, 0, 1, bounce, jam, bite),
  aviary: turns(1, 0, 2, jam, recoil, bounce),
  crypt: turns(0, 2, 1, bite, recoil, bounce),
  noon: turns(0, 1, 2, jam, bite, recoil),
};

function picture(art: FuryArt, prop: PropArt | undefined) {
  if (!prop) return Texture.EMPTY;
  return 'file' in prop ? art.get(prop.file) : art.actor(prop.actor);
}

// Constrain the diagonal so even a full roll, rise and the bird's bob fit the 64-unit air lane.
function hang(part: Sprite, texture: Texture, diagonal: number) {
  part.texture = texture;
  part.scale.set(diagonal / Math.hypot(texture.width, texture.height));
}

// A unit stroke would also multiply its cap padding by the full cable length in Pixi bounds.
function cable() {
  return new Graphics().rect(0, -1.3, 1, 2.6).fill(0x271027);
}

function tie(line: Graphics, x: number, y: number, to: Sprite) {
  line.position.set(x, y);
  line.rotation = Math.atan2(to.y - y, to.x - x);
  line.scale.x = Math.hypot(to.x - x, to.y - y);
}

/** Two borrowed pictures on a short bridle. No new art survives a change of venue. */
export class AirFreight {
  readonly view = new Container({ label: 'sky cargo', visible: false });
  readonly width = 88;
  private readonly body = new Sprite({ label: 'tow load', anchor: 0.5 });
  private readonly loose = new Sprite({ label: 'captive parcel', anchor: 0.5 });
  private realm: RealmId | null = null;
  private turn = 0;
  private readonly line = cable();
  private readonly stay = cable();
  private act: Act = bounce;

  constructor() {
    this.view.addChild(this.line, this.stay, this.loose, this.body);
  }

  /** Two windmills need paper. The remaining venues cycle through different pairings on return. */
  book(id: RealmId, level: number, seed: number, stop: number) {
    this.realm = level <= 1 || level === CLIMATE.level ? null : id;
    const opening = Math.floor(nextRandom(stream(seed, 'air-mail:' + id)) * 3);
    this.turn = (opening + Math.floor(stop / (2 * CIRCUIT))) % 3;
  }

  /** Borrow only pictures already on the fence. Early interruptions can still fly a paper ad. */
  load(art: FuryArt) {
    if (!this.realm) return false;
    const pair = FREIGHT[this.realm][this.turn];
    if (!pair) return false;
    const props = TRACKSIDE[this.realm].props;
    const body = picture(art, props[pair[0]]);
    const loose = picture(art, props[pair[1]]);
    if (body.width <= 1 || loose.width <= 1) return false;
    hang(this.body, body, 43);
    hang(this.loose, loose, 31);
    this.act = pair[2];
    this.turn = (this.turn + 1) % 3;
    this.view.visible = true;
    this.play(-2);
    return true;
  }

  /** One impact near the middle of the screen. The same tension checks the pilot's flight. */
  play(age: number, hold = false) {
    if (!this.view.visible) return 0;
    const seconds = hold ? 2 : age;
    const approach = ease.inQuad(1 + seconds / 1.55);
    const exit = ease.outQuad((seconds - 0.19) / 1.4);
    const tug =
      ease.outCubic(seconds / 0.2) *
      (1 - ease.smoothstep((seconds - 0.24) / 0.8));
    this.act(this.body, this.loose, approach, exit, tug);
    tie(this.line, this.width / 2, 0, this.body);
    tie(this.stay, this.body.x, this.body.y, this.loose);
    return tug;
  }

  /** The arena owns the textures and will retire them on travel. */
  clear() {
    this.view.visible = false;
    this.body.texture = Texture.EMPTY;
    this.loose.texture = Texture.EMPTY;
  }
}
