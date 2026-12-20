import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import type { HeadlinerPerformance } from '../../headliners/performance';
import { ventImpulse } from '../vents/marks';
import { soot, type Chimney } from './boiler';

type Flues = { readonly left: Chimney; readonly right: Chimney };

/** Both ends of a flight move during a camera kick. Use the current nozzle transform even on a resize. */
class Emission extends Container {
  private readonly port = new Point();
  private readonly from = new Point();
  private turn = 0;

  // The highest safe parabola is tangent to the top of the crop. Reserve a full
  // glove above its pivot, including the turn as the cuff goes over the top.
  private lift(layer: Container, source: Container, y: number, rise: number) {
    this.port.set(0, 0);
    layer.toLocal(this.port, undefined, this.port);
    const roof = this.port.y + 118;
    this.port.set(0, 0);
    layer.toLocal(this.port, source, this.port);
    const from = Math.max(0, y - roof);
    const to = Math.max(0, this.port.y - roof);
    return Math.min(rise, (from + to + 2 * Math.sqrt(from * to)) / 4);
  }

  /** A single arc from real pressure vessel to attached limb. @hot */
  curl(layer: Container, source: Container, progress: number, rise: number) {
    if (progress >= 1 || !this.visible) return;
    const height = this.lift(layer, source, this.y, rise);
    const u = ease.smoothstep(progress);
    this.x += (this.port.x - this.x) * (1 - u);
    this.y += (this.port.y - this.y) * (1 - u) - 4 * u * (1 - u) * height;
  }

  /** Start at the final posed knuckle, then corkscrew into the flue. @hot */
  sink(
    layer: Container,
    target: Container,
    t: number,
    spin: number,
    rise: number,
  ) {
    if (t === 0) {
      this.from.copyFrom(this.position);
      this.turn = this.rotation;
    }
    const height = this.lift(layer, target, this.from.y, rise);
    const u = ease.smoothstep(t);
    this.x = this.from.x + (this.port.x - this.from.x) * u;
    this.y =
      this.from.y + (this.port.y - this.from.y) * u - 4 * u * (1 - u) * height;
    this.rotation = this.turn + spin * u * 5;
    // Keep both halves legible until they hit the rim, then suck them through.
    this.scale.set(1 - ease.smoothstep((t - 0.74) / 0.26));
  }
}

class Glove extends Emission {
  private readonly mitt;
  private readonly sleeve;
  private readonly lead: boolean;

  constructor(art: FuryArt, lead: boolean) {
    super({ label: lead ? 'lead knuckles' : 'rear knuckles' });
    this.lead = lead;
    this.sleeve = soot(art, this, lead ? 107 : 93, 0x6c637c);
    this.mitt = stuntProp(art, 'orbital', this, 5, lead ? 131 : 103, 'glove');
    this.mitt.anchor.set(lead ? 0.17 : 0.54, 0.47);
    this.mitt.tint = lead ? 0xd6e8ed : 0xb4bdde;
  }

  /** The heel meets the leading edge of the glove. @hot */
  pose(side: Side, progress: number, time: number, y: number) {
    this.visible = progress > 0;
    this.scale.set(ease.outCubic(progress));
    this.mitt.scale.x = side * Math.abs(this.mitt.scale.x);
    this.mitt.anchor.y = this.lead
      ? 0.53 + 0.36 * ease.smoothstep((y + 65) / 51)
      : 0.52;
    this.sleeve.position.set(
      (this.lead ? 84 : 25) * side,
      this.lead ? -31 : 17,
    );
    this.sleeve.rotation = 0.4 * side + 0.12 * Math.sin(5.4 * time);
  }
}

/** The factory's emissions wear the Baron's actual sockets and keep his captive, fuse and live round. */
export class Polluter extends Container {
  private readonly lead;
  private readonly rear;
  private readonly eye = new Emission({ label: 'storm eye' });
  private readonly left = new Emission({ label: 'western hemisphere' });
  private readonly right = new Emission({ label: 'eastern hemisphere' });
  private readonly jaw;
  private readonly west;
  private readonly east;
  private readonly target = new Point();
  private struck = -10;
  private fired = -10;
  private arrival = 0;
  private side: Side = 1;
  private readonly rig: Container;

  constructor(art: FuryArt, rig: Container) {
    super({ label: 'climate change' });
    this.rig = rig;
    // Keep the solved slots for the overture but retire every painted piece before the captive boards.
    for (const pin of rig.children)
      for (const paint of pin.children) paint.renderable = false;
    this.addChild(this.eye);
    this.west = soot(art, this.eye, 113, 0x57485f);
    this.east = soot(art, this.eye, 123, 0x7a7886);
    soot(art, this.eye, 144, 0x635671).y = 56;
    stuntProp(art, 'orbital', this.eye, 12, 183, 'angry planet');
    this.jaw = stuntProp(art, 'workshop', this.eye, 1, 91, 'boiler jaw');
    const teeth = stuntProp(art, 'workshop', this.eye, 0, 95, 'grill');
    teeth.setSize(96, 55);
    teeth.y = 37;
    this.rear = this.addChild(new Glove(art, false));
    this.lead = this.addChild(new Glove(art, true));
    this.addChild(this.left, this.right);
    this.left.visible = false;
    this.right.visible = false;
    stuntProp(art, 'orbital', this.left, 13, 183, 'west').anchor.x = 0.615;
    stuntProp(art, 'orbital', this.right, 14, 183, 'east').anchor.x = 0.385;
  }

  /** A clean return knocks the brass teeth loose before the next swing. @hot */
  hit(time: number) {
    this.struck = time;
  }

  /** Follow through from the real release, including the second half of a volley. */
  fire(time: number) {
    this.fired = time;
  }

  /** The lower fist stays planted for hoof contact as the other cradles and pitches the lamb. @hot */
  private pitch(
    puppet: HeadlinerPerformance,
    time: number,
    sway: number,
    hit: number,
  ) {
    const age = time - this.fired;
    const carry = Math.max(
      ease.smoothstep(puppet.loaded / 0.72),
      1 - ease.smoothstep(age / 0.18),
    );
    const push = ventImpulse(age, 0, 0.043, 0.143);
    const { side, rear } = this;
    const x = side * (36 + 4 * sway);
    const y = -78 - 14 * sway - 31 * hit;
    rear.position.set(
      x + (puppet.muzzle.x + side * (38 - 22 * push) - x) * carry,
      y + (puppet.muzzle.y + 21 - 17 * push - y) * carry,
    );
    rear.rotation = side * (0.47 + 0.14 * sway - 0.91 * carry + 0.7 * push);
  }

  /** Carry the fists through the real character's charge, shove and turn. @hot */
  pose(puppet: HeadlinerPerformance, time: number) {
    const { contact, entrance } = puppet;
    const side = contact.x < 0 ? 1 : -1;
    const hit = ventImpulse(time - this.struck, 0, 0.087, 0.4);
    const sway = Math.sin(time * 4.4);
    this.side = side;
    this.arrival = entrance;
    this.rig.visible = entrance >= 0.24;
    puppet.aim(this.target);
    this.eye.visible = entrance > 0.115;
    this.eye.scale.set(ease.outCubic((entrance - 0.115) / 0.24));
    this.eye.position.set(this.target.x, this.target.y - 15);
    this.eye.rotation = side * (0.07 * sway + 0.38 * hit);
    this.west.position.set(-59, 21 + 9 * sway);
    this.east.position.set(57, 14 - 7 * sway);
    this.west.rotation = 0.38 + 0.21 * sway;
    this.east.rotation = 2.64 + 0.19 * sway;
    this.jaw.y = 61 + 6 * sway + 23 * hit + 9 * puppet.loaded;
    this.jaw.rotation = 0.32 * side * hit;
    this.lead.pose(side, (entrance - 0.042) / 0.24, time, contact.y);
    this.lead.position.copyFrom(contact);
    this.lead.rotation = side * (0.08 * sway - 0.07 - 0.23 * hit);
    this.rear.pose(side, (entrance - 0.325) / 0.24, time, -94);
    this.pitch(puppet, time, sway, hit);
  }

  /** Cast placement runs after posing, so project the two pipes only once its transform is final. @hot */
  emerge(works: Flues) {
    const p = this.arrival;
    if (p > 0.76) return;
    const near = this.side < 0 ? works.left.mouth : works.right.mouth;
    const far = this.side < 0 ? works.right.mouth : works.left.mouth;
    this.lead.curl(this, near, (p - 0.042) / 0.397, 77);
    this.eye.curl(this, near, (p - 0.115) / 0.226, 99);
    this.rear.curl(this, far, (p - 0.325) / 0.416, 179);
  }

  /** Return each fist to its own flue. The loaded projectile has already left the rig. @hot */
  reclaim(works: Flues, k: number) {
    this.rig.visible = false;
    const near = this.side < 0 ? works.left.mouth : works.right.mouth;
    const far = this.side < 0 ? works.right.mouth : works.left.mouth;
    this.lead.sink(this, near, k / 0.8, this.side, 109);
    this.rear.sink(this, far, k / 0.925, -this.side, 199);
    if (k === 0) {
      this.left.position.copyFrom(this.eye.position);
      this.right.position.copyFrom(this.eye.position);
    }
    this.eye.visible = k < 0.11;
    this.left.visible = this.right.visible = !this.eye.visible;
    const t = ease.linear((k - 0.11) / 0.89);
    this.left.sink(this, works.left.mouth, t, -1, 152);
    this.right.sink(this, works.right.mouth, t, 1, 114);
  }
}
