import { Container, Graphics, Matrix } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Enemy } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { Debris } from '../../openers/debris';
import { midwayArc } from '../midway/mechanism';
import { ventImpulse } from '../vents/marks';

const FIRST = 0.36;
const SECOND = 0.677;
const EXIT = 1.21;

function piece(
  rig: Container,
  name: 'porcelain' | 'ermine' | 'pincer' | 'moustache' | 'crown' | 'plunger',
) {
  const slot = rig.getChildByLabel(name);
  if (!slot) throw new Error('Missing Bidet slot ' + name);
  return slot;
}

function split(bowl: Container) {
  const crack = new Graphics({ label: 'hairline fracture' });
  for (const stroke of [
    { width: 7, color: 0xffedba },
    { width: 4, color: 0x491e3c },
  ]) {
    crack
      .moveTo(12, 16)
      .lineTo(26, 29)
      .lineTo(14, 33)
      .lineTo(25, 42)
      .lineTo(7, 49)
      .lineTo(21, 69)
      .moveTo(24, 42)
      .lineTo(35, 37)
      .lineTo(52, 40)
      .moveTo(14, 33)
      .lineTo(4, 37)
      .lineTo(-13, 28)
      .stroke(stroke);
  }
  const context = crack.context;
  crack.once('destroyed', () => context.destroy());
  bowl.addChild(crack);
  return crack;
}

// Rig slots are siblings. Work in the live bowl's axes so the pincers
// meet the rim after a reflected shot or a turn to the other perch.
class BellyFlop {
  private readonly king;
  private readonly left;
  private readonly right;
  private readonly crown;
  private readonly face;
  private readonly tail;
  private readonly bowl;
  private readonly pose = new Matrix();

  constructor(art: FuryArt, rig: Container, porcelain: Container) {
    this.bowl = porcelain;
    this.king = piece(rig, 'ermine');
    this.left = piece(rig, 'pincer');
    this.right = piece(rig, 'plunger');
    this.face = piece(rig, 'moustache');
    this.crown = piece(rig, 'crown');
    this.tail = stuntProp(art, 'lads', porcelain, 4, 113, 'curled tail');
    this.tail.anchor.set(0.14, 0.63);
    this.tail.tint = 0xff6956;
    this.tail.visible = false;
  }

  /** Let the recoil track finish its own motion before giving back all six slots. @hot */
  private fold(
    slot: Container,
    x: number,
    y: number,
    angle: number,
    amount: number,
  ) {
    const b = this.bowl.localTransform;
    slot.updateLocalTransform();
    const m = slot.localTransform;
    const side = slot === this.left ? -1 : 1;
    const facing = side * Math.sign(b.a * b.d - b.b * b.c);
    const start = Math.atan2(
      facing * (b.a * m.b - b.b * m.a),
      facing * (b.d * m.a - b.c * m.b),
    );
    const bend = angle - start;
    const turn = start + amount * Math.atan2(Math.sin(bend), Math.cos(bend));
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    this.pose.set(
      side * (b.a * c + b.c * s),
      side * (b.b * c + b.d * s),
      b.c * c - b.a * s,
      b.d * c - b.b * s,
      m.tx + amount * (b.tx + b.a * x + b.c * y - m.tx),
      m.ty + amount * (b.ty + b.b * x + b.d * y - m.ty),
    );
    slot.setFromMatrix(this.pose);
  }

  /** Two arcs, then the seat fires back. The crown is always a fraction late. @hot */
  land(t: number) {
    const flat = ease.smoothstep(t / 0.26) - ease.smoothstep((t - 0.98) / 0.21);
    this.tail.visible = flat > 0;
    if (!this.tail.visible) return;
    const curl = midwayArc(t, FIRST);
    const bounce = midwayArc(t - FIRST, SECOND - FIRST);
    const jet = midwayArc(t - SECOND, 0.54);
    const up = -35 - 85 * curl - 66 * bounce - 98 * jet;
    const flick = 0.44 * (curl + bounce - jet);
    const crown = midwayArc(t - 0.09, 0.45) + midwayArc(t - SECOND, 0.49);
    this.bowl.updateLocalTransform();
    this.fold(this.king, -6, up, 1.35 - flick, flat);
    this.fold(this.left, -43, up - 13, 0.73 + flick, flat);
    this.fold(this.right, 15, up - 18, -1.26 - flick, flat);
    this.fold(this.face, 57, up - 6, 0.89 - flick, flat);
    this.fold(this.crown, 118, up - 14 - 90 * crown, 1.13 + crown, flat);
    this.tail.position.set(-36, up + 6);
    this.tail.scale.set(-0.88 * flat, 0.88 * flat);
    this.tail.rotation = 0.44 - 0.65 * flick;
  }
}

function evacuation(front: Debris, spray: Debris, art: FuryArt) {
  const seal = art.cutout('ringpull', 6);
  const plank = art.cutout('ringpull', 7);
  front.toss(seal, 'evacuated seal', 0, 0.52, 119, 319, -708, 628, 5.8);
  front.toss(plank, 'flushed seat', 0.068, 0.44, 112, 356, -427, 412, -7);
  spray.toss(art.actor('siren'), 'siren', 0.02, 0.49, 85, 118, -783, 696, 6);
  spray.toss(art.actor('pearl'), 'clam', 0.04, 0.47, 82, -177, -503, 460, -8);
  spray.toss(
    art.actor('plunger'),
    'last pump',
    0.09,
    0.41,
    94,
    151,
    -429,
    461,
    7,
  );
  for (let i = -3; i <= 3; i++) {
    const jet = art.cutout('ringpull', 5);
    spray.toss(
      jet,
      'sea water',
      0.012 * (i + 3),
      0.44,
      58,
      90 * i,
      -758 + 75 * Math.abs(i),
      693,
      i * 2.1,
    );
  }
}

/** A return pops one spectator from the live toilet. The fatal bounce empties the tank. */
export class RoyalSplash {
  readonly owner: Container;
  private readonly water;
  private readonly crack;
  private readonly dive;
  private readonly spray;
  private readonly out;
  private readonly foam;
  private readonly rear;
  private readonly loose;
  private readonly bowl;
  private hp = -1;
  private last = -2;
  private end = -1;

  constructor(art: FuryArt, boss: Container, rig: Container) {
    this.owner = boss;
    const bowl = piece(rig, 'porcelain');
    this.crack = split(bowl);
    this.crack.visible = false;
    this.dive = new BellyFlop(art, rig, bowl);
    this.water = stuntProp(art, 'ringpull', bowl, 5, 166, 'royal geyser');
    this.water.anchor.set(0.49, 0.96);
    this.water.position.set(19, 5);
    this.water.visible = false;
    this.spray = new Debris(bowl);
    this.spray.toss(
      art.cutout('ringpull', 6),
      'sea lion',
      0,
      0.54,
      88,
      280,
      -588,
      494,
      -4,
    );
    this.spray.toss(
      art.cutout('ringpull', 7),
      'broken stand',
      0.039,
      0.42,
      78,
      235,
      -463,
      397,
      7,
    );
    this.loose = rig.addChild(
      new Container({ label: 'empty the reef', visible: false, zIndex: 7 }),
    );
    this.bowl = bowl;
    this.out = new Debris(this.loose);
    this.rear = bowl.addChild(
      new Container({ label: 'foaming cistern', visible: false }),
    );
    this.foam = new Debris(this.rear);
    evacuation(this.out, this.foam, art);
  }

  /** A parked pose must not relaunch the seal during a held hit. @hot */
  wound(time: number, e: Enemy) {
    if (e.hp < (this.hp < 0 ? e.maxHp : this.hp)) this.last = time;
    this.hp = e.hp;
  }

  /** Hand the rig back to the normal breakup after the spray clears. */
  flop(time: number) {
    if (this.end < 0) this.end = time;
    return EXIT;
  }

  /** The host has applied the king's pose for this frame, including the detached exit. @hot */
  frame(time: number) {
    const age = time - this.last;
    const exit = this.end < 0 ? -1 : time - this.end;
    const small = ventImpulse(age, 0, 0.11, 0.49);
    const spray = ventImpulse(exit, SECOND, SECOND + 0.09, EXIT);
    const pressure = 0.78 * small + 1.79 * spray;
    this.water.visible = pressure > 0;
    this.water.rotation = 0.88 * small + 0.12 * Math.sin(time * 18) * spray;
    this.water.scale.set(0.83 * pressure, pressure);
    if (this.last >= 0) this.spray.update(age, 19, 5);
    if (this.end < 0) return;
    this.dive.land(exit);
    this.crack.visible = time >= this.end + FIRST;
    this.rear.visible = this.loose.visible =
      time >= this.end + SECOND && exit < EXIT;
    if (!this.loose.visible) return;
    this.bowl.updateLocalTransform();
    this.loose.setFromMatrix(this.bowl.localTransform);
    this.out.update(exit - SECOND, 19, 5);
    this.foam.update(exit - SECOND, 19, 5);
  }
}
