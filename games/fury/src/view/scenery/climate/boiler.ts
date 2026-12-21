import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { paintCycle } from '../paint-grid';
import { ventImpulse } from '../vents/marks';

/** The wool of the sheep trapped in the smog doubles as the curls on the factory exhaust. */
export function soot(
  art: FuryArt,
  layer: Container,
  size: number,
  ink: number,
) {
  const curl = stuntProp(art, 'paddock', layer, 0, size, 'soot');
  curl.tint = ink;
  return curl;
}

// The cut keeps TornSky's cream edge and dark ink. The lower flap folds in
// front of the crank so the mechanism grows out of the paper.
function socket() {
  return new Graphics()
    .poly([
      -59, 6, -33, -6, -41, -18, -9, -10, 16, -24, 31, -11, 72, -21, 69, -10,
      111, -7, 94, 10, 57, 15, 14, 11, -13, 18,
    ])
    .fill(0x35132f)
    .poly([
      -51, 5, -26, -4, -32, -13, 0, -5, 14, -18, 30, -6, 65, -16, 61, -5, 103,
      -5, 88, 8, 12, 9, -15, 14,
    ])
    .fill(0xfffbd9)
    .poly([-42, 4, -12, -4, 24, -7, 52, -2, 96, -3, 84, 9, 12, 11])
    .fill(0x361731);
}

function lip() {
  const flap = new Graphics()
    .poly([
      -50, -5, -12, -1, 3, -7, 33, 2, 62, -5, 106, -9, 81, 9, 72, 4, 48, 13, 12,
      4, -8, 12,
    ])
    .fill(0x391532)
    .poly([
      -38, -2, -10, 2, 3, -3, 31, 5, 98, -6, 78, 5, 72, 0, 47, 9, 9, 1, -7, 8,
    ])
    .fill(0xfffbd9)
    .poly([32, 5, 71, 0, 47, 9])
    .fill(0xf19848);
  flap.y = 10;
  return flap;
}

class Operator {
  readonly view = new Container({ label: 'night shift' });
  private readonly calm: Sprite;
  private readonly gasp: Sprite;
  private readonly laugh: Sprite;
  private readonly fist: Sprite;
  private readonly thumb: Sprite;
  private readonly alarm: Sprite;
  private readonly bust = new Container();

  constructor(art: FuryArt) {
    const role = this.bust;
    this.view.addChild(role);
    stuntProp(art, 'orbital', role, 4, 54, 'overalls').y = -14;
    this.calm = stuntProp(art, 'orbital', role, 0, 58, 'supervisor');
    this.gasp = stuntProp(art, 'orbital', role, 1, 59, 'gasp');
    this.laugh = stuntProp(art, 'orbital', role, 2, 58, 'relief');
    for (const head of [this.calm, this.gasp, this.laugh]) {
      head.scale.x *= -1;
      head.position.set(5, -51);
    }
    this.alarm = stuntProp(art, 'orbital', this.view, 7, 43, 'pressure switch');
    this.alarm.x = 35;
    this.fist = stuntProp(art, 'orbital', role, 5, 26, 'hammer');
    this.fist.scale.x *= -1;
    this.thumb = stuntProp(art, 'orbital', role, 6, 31, 'thumbs up');
    this.thumb.position.set(30, -34);
  }

  /** The emergency stop is always one hit behind. @hot */
  frame(time: number, jump: number, squeeze: number, done: boolean) {
    const duck = ventImpulse(jump, 0.14, 0.26, 0.5);
    const yelp = ventImpulse(jump, 0, 0.106, 0.255);
    const glance = Math.sin(3.2 * time);
    this.bust.y = 2.6 * glance + 7 * duck - 24 * yelp - 8 * squeeze;
    this.bust.rotation = 0.12 * duck - 0.35 * yelp - 0.08 * glance;
    this.gasp.visible = !done && (jump < 0.39 || squeeze > 0.54);
    this.calm.visible = !done && !this.gasp.visible;
    this.laugh.visible = done;
    this.fist.visible = !done;
    this.thumb.visible = done;
    this.thumb.rotation = 0.15 * glance;
    this.fist.position.set(30 - 8 * yelp, -29 - 9 * yelp + 10 * duck);
    this.fist.rotation = -0.53 + duck - 0.37 * yelp;
    this.alarm.y = 5 * duck;
  }
}

/** One steam piston, a riveted bell and a crew member working the emergency stop. */
export class Chimney {
  readonly view = new Container({ label: 'boiler' });
  readonly mouth = new Container({ label: 'exhaust' });
  private readonly socket = new Container({
    label: 'paper socket',
    visible: false,
  });
  private readonly platform = new Container({ label: 'spring platform' });
  private readonly crank;
  private readonly flap = lip();
  private readonly worker;
  private readonly piston;
  private readonly pipe = new Container({ label: 'pressure' });
  private readonly plumes;
  private readonly jaw = new Container({ label: 'safety valve' });
  private readonly upper;
  private readonly lower;
  private readonly tongue;
  private readonly lid;
  private readonly side: Side;
  private struck = -10;
  private reach = 0;
  private rise = 0;
  private load = 0;
  private drive = 0;
  private chomp = 0;
  private launchTurn?: number;
  private launchX = 0;
  private launchY = 0;

  constructor(art: FuryArt, side: Side) {
    this.side = side;
    this.view.scale.x = -side;
    this.view.addChild(this.pipe);
    this.piston = stuntProp(art, 'workshop', this.pipe, 2, 81, 'piston');
    this.piston.anchor.y = 1;
    this.piston.y = -12;
    this.pipe.addChild(this.mouth);
    const bell = stuntProp(art, 'orbital', this.mouth, 9, 76, 'stack rim');
    bell.rotation = Math.PI;
    bell.y = 31;
    this.plumes = [0x695575, 0x998893, 0x514568, 0xa19895, 0x62576f].map(
      (ink) => soot(art, this.mouth, 50, ink),
    );
    this.mouth.addChild(this.jaw);
    this.lower = stuntProp(art, 'workshop', this.jaw, 1, 32, 'lower dentures');
    this.lower.width = 78;
    this.upper = stuntProp(art, 'workshop', this.jaw, 0, 39, 'upper dentures');
    this.upper.width = 87;
    this.tongue = stuntProp(art, 'workshop', this.jaw, 3, 50, 'boiler tongue');
    this.tongue.anchor.set(0.8, 0.26);
    this.tongue.scale.x *= -1;
    this.upper.visible = this.lower.visible = this.tongue.visible = false;
    this.lid = stuntProp(art, 'workshop', this.mouth, 4, 57, 'grate');
    this.lid.setSize(64, 31);
    this.view.addChild(this.socket, this.platform);
    this.socket.addChild(socket());
    this.crank = stuntProp(art, 'workshop', this.socket, 2, 43, 'catch spring');
    this.crank.anchor.set(0.3, 1);
    this.crank.position.set(25, 12);
    this.crank.width = 116;
    this.socket.addChild(this.flap);
    this.worker = new Operator(art);
    this.worker.view.position.set(63, -13);
    this.platform.addChild(this.worker.view);
    const tank = stuntProp(art, 'orbital', this.platform, 8, 74, 'tank');
    tank.position.set(7, -17);
    const foot = stuntProp(art, 'workshop', this.platform, 4, 72, 'drain');
    foot.position.set(42, 1);
    foot.setSize(104, 41);
  }

  /** Let the grate take the weight without moving the rim that receives the globe. @hot */
  punch(slit: number, rise: number, crush: number) {
    this.socket.visible = slit > 0;
    this.platform.y = -rise * slit;
    this.socket.scale.y = slit;
    this.crank.height = rise + 8;
    this.flap.scale.y = 0.85 + 0.38 * crush;
  }

  /** Compress only the side that took an impact. @hot */
  kick(time: number) {
    this.struck = time;
  }

  /** Aim over the actors on a tall phone and into the gap between their heads on a wide one. */
  fit(wing: number, rise: number) {
    this.reach = wing - 102;
    this.rise = rise;
  }

  /** Only a real rush opens the grate. Follow the retreat from its own timestamp. @hot */
  brace(lead: number | undefined, retreat: number) {
    if (lead === undefined) {
      this.load = Math.min(this.load, 1 - ease.outQuad(retreat / 0.09));
      return;
    }
    this.load = ease.smoothstep((0.45 - lead) / 0.21);
    this.drive = ease.smoothstep((0.12 - lead) / 0.47);
    this.chomp =
      ventImpulse(lead, -0.34, -0.23, -0.07) +
      ventImpulse(lead, -0.78, -0.68, -0.45);
  }

  /** Keep the teeth bolted to the moving exhaust while the tongue gets caught in the bite. @hot */
  private snap(kick: number) {
    const { load, drive, chomp } = this;
    this.upper.visible = this.lower.visible = this.tongue.visible = load > 0;
    if (load === 0) return;
    // The open slot runs inside the fatality sign on phones and between both faces on wide stages.
    const inward = this.reach + 21 * drive;
    const rise = this.rise + 5 * drive - 8 * kick;
    const angle = Math.atan2(inward, rise);
    this.pipe.rotation += (angle - this.pipe.rotation) * load;
    this.mouth.y -= (Math.hypot(inward, rise) + this.mouth.y) * load;
    // Compress the spring through the turn so the grate swings under the scoreboard.
    this.mouth.y += 60 * load * (1 - load);
    this.jaw.rotation = -0.8 * angle * load;
    this.jaw.scale.y = load;
    this.upper.y = -39 - 7 * drive + 18 * chomp;
    this.upper.rotation = -0.09 + 0.21 * chomp;
    this.tongue.position.set(7 + 9 * drive, -22 + 6 * chomp);
    this.tongue.rotation = -0.13 - 0.37 * drive + 0.69 * chomp;
    // The lid rides on top but stays rigid and owns its separate ejection arc.
    const seat = this.upper.y - 15;
    this.lid.x = -Math.sin(this.jaw.rotation) * seat * load;
    this.lid.y += (Math.cos(this.jaw.rotation) * seat - this.lid.y) * load;
    this.lid.rotation +=
      (this.jaw.rotation + this.upper.rotation - this.lid.rotation) * load;
  }

  /** The other boss can keep driving the valve after the lid has left it. */
  eject() {
    if (this.load === 0) return;
    const c = Math.cos(this.pipe.rotation);
    const s = Math.sin(this.pipe.rotation);
    const y = this.mouth.y + this.lid.y;
    this.launchX = c * this.lid.x - s * y - this.reach;
    this.launchY = s * this.lid.x + c * y + this.rise;
    this.launchTurn = this.pipe.rotation + this.lid.rotation;
  }

  /** Cancel the live pipe transform so another kick cannot drag an airborne grate. @hot */
  private fling(flight: number) {
    if (this.launchTurn === undefined) {
      this.lid.x -= 42 * flight;
      this.lid.y -= 460 * flight * (1 - flight);
      this.lid.rotation += 10 * flight;
      return;
    }
    const x = (this.launchX + this.reach) * (1 - flight) - 42 * flight;
    const y =
      (this.launchY - this.rise - 420 * flight) * (1 - flight) - 55 * flight;
    const c = Math.cos(this.pipe.rotation);
    const s = Math.sin(this.pipe.rotation);
    this.lid.x = c * x + s * y;
    this.lid.y = c * y - s * x - this.mouth.y;
    this.lid.rotation = this.launchTurn + 10 * flight - this.pipe.rotation;
  }

  /** Each curl rolls up from the rim, then disperses before it resets. @hot */
  private steam(time: number, pressure: number, blast: number, tier: number) {
    // Steam still rises when the whole flue is pointing across the stage.
    const angle = this.pipe.rotation * this.load;
    const c = angle ? Math.cos(angle) : 1;
    const s = angle ? Math.sin(angle) : 0;
    for (let i = 0; i < this.plumes.length; i++) {
      const cloud = this.plumes[i];
      if (!cloud) continue;
      const u = paintCycle(0.7 * time + this.side * 0.14 + 0.4 * i);
      cloud.visible = blast < 0 && (tier < 2 || i < 3);
      if (!cloud.visible) continue;
      const sweep = Math.sin(2.7 * time + 0.9 * i);
      const x = 9 * sweep + u * (16 + i * 4);
      const y = -3 - u * (79 + 39 * pressure);
      cloud.position.set(c * x + s * y, c * y - s * x);
      cloud.rotation = sweep * 0.26 + (i % 2) * 2.8;
      cloud.setSize(32 + u * 51, 26 + u * 49);
      cloud.alpha = 0.91 * (1 - ease.smoothstep((u - 0.48) / 0.52));
    }
  }

  /** The valves draw in together before a rush. The attacking side cocks further. @hot */
  frame(time: number, load: number, blast: number, tier: number) {
    const age = time - this.struck;
    const kick = ventImpulse(age, 0, 0.11, 0.43);
    const recoil = ventImpulse(age, 0.11, 0.23, 0.56);
    const pressure = load * (load * this.side > 0 ? 1 : 0.44);
    const press = Math.max(Math.abs(pressure), this.load);
    const chug = Math.sin(time * 4.2 + this.side * 1.7);
    const buckle = ease.smoothstep((blast - 0.03) / 0.29);
    this.pipe.rotation =
      0.033 * chug - 0.19 * press + 0.15 * kick - 0.41 * buckle;
    this.mouth.y =
      -120 + chug * 6 + 24 * press + 17 * kick - 13 * recoil + 65 * buckle;
    this.lid.visible = blast < 0.66;
    const flight = ease.linear(blast / 0.68);
    this.lid.x = 0;
    this.lid.y = 1 - 6 * kick - 4 * chug;
    this.lid.rotation = 0.09 * chug - 0.15 * kick;
    this.snap(kick);
    if (flight > 0 && this.lid.visible) this.fling(flight);
    this.piston.height = -this.mouth.y - 31;
    this.steam(time, press + kick, blast, tier);
    this.worker.frame(
      time + this.side * 0.29,
      blast < 0 ? age : blast,
      press,
      blast > 0.51 && this.load === 0,
    );
  }
}
