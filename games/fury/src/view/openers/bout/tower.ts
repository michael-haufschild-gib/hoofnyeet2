import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { PERCH } from '../../../sim/combat/blast';
import type { BossActor } from '../../../sim/content/bosses';
import type { BossBout } from '../../../sim/types/fight';
import type { Enemy, FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';

type Tower = Extract<BossBout, { kind: 'tower' }>;
type Point = { x: number; y: number };
const INK = 0x2c1125;

class Manager {
  readonly body = new Container();
  private readonly tie;
  private readonly head;
  private readonly smirk;
  private readonly shout;

  constructor(art: FuryArt, layer: Container, gold: boolean) {
    layer.addChild(this.body);
    const suit = gold ? 8 : 0;
    this.tie = stuntProp(art, 'tribunal', this.body, suit, 64, 'trousers');
    this.tie.anchor.set(0.5, 0.81);
    this.head = stuntProp(
      art,
      'tribunal',
      this.body,
      suit + 1,
      66,
      'bald spot',
    );
    this.shout = this.head.texture;
    this.smirk = art.cutout('tribunal', suit + 2);
  }

  // Independently kicking feet stay on their own floor, even as the other
  // manager lets go. The chin and bald spot take the load in between.
  step(side: Side, stride: number, tilt: number, flat: number, tip: number) {
    const low = Math.max(0, tilt * side);
    const knee = Math.max(0, stride);
    this.body.position.set(side * (46 + 19 * flat), side * tip - knee * 5);
    this.body.scale.y = (1 - 0.31 * low) * (1 - 0.79 * flat);
    this.tie.x = 5 * stride;
    this.tie.rotation = stride * 0.38 - side * 0.42 * low;
    this.head.position.set(
      6 * tilt + 10 * side * flat,
      -47 + 5 * knee + 18 * flat,
    );
    this.head.scale.x = side * Math.abs(this.head.scale.x);
    this.head.rotation = -0.47 * tilt - 1.45 * side * flat;
    this.head.texture = low > 0.1 || flat > 0 ? this.shout : this.smirk;
  }

  // The compressed suit springs back to its proper size in mid-somersault.
  rebound(age: number) {
    const fly = ease.linear((age - 0.23) / 0.5);
    const stretch = ease.outQuad(fly * 4);
    const arc = 4 * fly * (1 - fly);
    this.body.pivot.y = -32 * stretch;
    this.body.position.set(65 + 42 * stretch, -184 * arc);
    this.body.rotation = -6.6 * fly;
    this.body.scale.y = 0.21 + 0.79 * stretch;
    this.head.y -= 18 * stretch;
    this.head.rotation += stretch;
    this.tie.rotation = -0.8 * arc;
  }
}

class Tier {
  private readonly view;
  private readonly near;
  private readonly far;
  private down?: number;

  constructor(art: FuryArt, layer: Container, upper: boolean) {
    this.view = layer.addChild(
      new Container({ label: upper ? 'directors' : 'interns' }),
    );
    this.near = new Manager(art, this.view, upper);
    this.far = new Manager(art, this.view, !upper);
  }

  // A tier only falls once. The second shove can arrive before the first
  // squash has settled, so a move change must never restart the fall.
  carry(time: number, since: number, up: boolean, y: number, tilt: number) {
    if (!up) this.down ??= since;
    const age = this.down === undefined ? 0 : time - this.down;
    const flat = ease.inQuad(age / 0.18);
    this.view.visible = age < 0.73;
    if (this.view.visible) {
      this.view.y = y;
      this.view.alpha = 1 - ease.smoothstep((age - 0.57) / 0.16);
      const tip = -y * tilt * 0.18;
      const stride = Math.sin(time * 13 + y * 0.055) * (1 - flat);
      this.near.step(1, stride, tilt, flat, tip);
      this.far.step(-1, -stride, tilt, flat, tip);
      if (age > 0.23) this.near.rebound(age);
    }
    return 68 * (1 - flat) * (1 - Math.abs(tilt) * 0.155);
  }
}

function upholstery() {
  return new Graphics({ label: 'leather seat' })
    .roundRect(-80, -13, 160, 20, 8)
    .fill(0x911433)
    .stroke({ color: INK, width: 4 })
    .roundRect(-76, -11, 152, 6, 2)
    .fill(0xffc452)
    .circle(-60, 1, 3)
    .circle(-20, 1, 3)
    .circle(20, 1, 3)
    .circle(60, 1, 3)
    .fill(0xffc452);
}

function brace() {
  return new Graphics({ label: 'pinstripe' })
    .roundRect(-4, -11, 72, 22, 9)
    .fill(0x30478a)
    .stroke({ color: INK, width: 4 })
    .rect(3, -8, 59, 4)
    .fill(0x7a94ca)
    .roundRect(52, -12, 8, 24, 3)
    .fill(0xffcc4d);
}

function caster() {
  return new Graphics({ label: 'last promotion' })
    .circle(0, 0, 32)
    .fill(INK)
    .circle(0, 0, 28)
    .fill(0x52506b)
    .circle(0, 0, 24)
    .fill(0xef8d27)
    .stroke({ color: INK, width: 3 })
    .circle(0, 0, 17)
    .fill(0xffdf64)
    .circle(0, 0, 8)
    .circle(-19, 0, 3)
    .circle(19, 0, 3)
    .fill(INK);
}

/** The executive keeps the chair. Middle management takes the fall. */
export class CareerLadder {
  private readonly platform = new Container({
    label: 'corporate ladder',
    visible: false,
  });
  private readonly interns;
  private readonly directors;
  private readonly seat;
  private readonly sleeve;
  private readonly fist;
  private readonly wheel;
  private previous = 0;
  private fallen?: number;
  private dropped = -1;
  private y = 0;
  private roll = 0;
  private readonly rig;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    const group = root.addChild(this.platform);
    this.sleeve = group.addChild(brace());
    this.interns = new Tier(art, group, false);
    this.directors = new Tier(art, group, true);
    this.seat = group.addChild(upholstery());
    this.seat.scale.x = actor === 'officeGoose' ? 0.95 : 1.04;
    this.wheel = group.addChild(new Container({ label: 'emergency caster' }));
    this.wheel.addChild(caster());
    stuntProp(art, 'tribunal', this.wheel, 9, 41, 'hubcap');
    this.fist = stuntProp(art, 'objection', group, 7, 65, 'bracing fist');
    this.fist.anchor.set(0.4, 0.175);
  }

  // The pneumatic column folds into the seat as the managers hoist
  // the chair. Keep the wig within its standing height on short phones.
  private throne(hold: number) {
    this.rig.y = this.y * hold;
    this.rig.rotation = this.roll * hold;
    this.rig.scale.y = 1 + Math.min(0, this.rig.y) / 280;
  }

  private lift(b: Tower, time: number, lean: number, start: number) {
    const bottom = this.interns.carry(time, b.changed, b.tier === 2, 0, lean);
    const top = this.directors.carry(
      time,
      b.changed,
      b.tier > 0,
      -bottom,
      lean,
    );
    const rise = top + bottom;
    const seat = this.seat;
    seat.y = -rise - 10;
    seat.rotation = lean * (0.255 + bottom * 0.003);
    const slam =
      b.move === 'drop'
        ? Math.sin(Math.PI * ease.linear((time - b.changed - 0.15) / 0.16))
        : 0;
    this.y = start * (-rise * 0.67 + slam * 13);
    this.roll = this.platform.scale.x * start * lean * 0.24;
    this.throne(1);
  }

  private caster(b: Tower, length: number, time: number) {
    const wheel = this.wheel;
    wheel.visible = b.tier === 0;
    if (!wheel.visible) return;
    if (this.dropped < 0) this.dropped = b.changed;
    const unfold = ease.outBack((time - this.dropped - 0.14) / 0.26);
    const travel = b.move === 'chair' ? Math.max(0, length - 79) : 0;
    wheel.scale.set(unfold);
    wheel.position.set(53 + travel, -32 * unfold);
    wheel.rotation = travel / 32 - 1.8 * (1 - unfold);
  }

  private reach(b: Tower, length: number, lean: number, time: number) {
    const sleeve = this.sleeve;
    const palm = this.fist;
    const fold =
      b.move === 'chair' ? ease.smoothstep((time - b.changed) / 0.14) : 0;
    palm.visible = fold < 1;
    let dx = this.wheel.x;
    let dy = this.wheel.y;
    if (palm.visible) {
      const stretch = ease.smoothstep(length / 114);
      // Plant under the sinking end of the seat before sweeping round to
      // attack. The last brace folds into the emergency swivel.
      const panic = Math.abs(lean);
      const rest = 105 - 11 * lean + 170 * Math.min(0, lean);
      const angle = -0.12 + 3.2 * panic;
      const x = rest + (length - rest) * stretch;
      const y =
        -50 +
        (70 * panic - 41) * (1 - stretch) -
        15 * Math.sin(Math.PI * stretch);
      palm.x = x + (dx - x) * fold;
      palm.y = y + (dy - y) * fold;
      palm.scale.set((65 / palm.texture.height) * (1 - fold));
      palm.rotation = angle + (1.95 - angle) * stretch;
      const sin = Math.sin(palm.rotation),
        cos = Math.cos(palm.rotation);
      dx = palm.x + (14 * cos - 35 * sin) * (1 - fold);
      dy = palm.y + (14 * sin + 35 * cos) * (1 - fold);
    }
    sleeve.position.set(36 * lean - 8, this.seat.y + 9);
    sleeve.rotation = Math.atan2(dy - sleeve.y, dx - sleeve.x);
    sleeve.scale.x = Math.hypot(dx - sleeve.x, dy - sleeve.y) / 64;
  }

  private lean(b: Tower, time: number) {
    if (b.lean) {
      this.fallen = undefined;
      this.previous = b.lean * ease.smoothstep((time - b.hit) / 0.16);
      return this.previous;
    }
    this.fallen ??= b.hit;
    return this.previous * (1 - ease.smoothstep((time - this.fallen) / 0.14));
  }

  /** A lost support changes the slant immediately, including during the swing. @hot */
  pose(s: FuryState, e: Enemy, time: number, d: number, contact: Point) {
    const b = e.bout;
    const group = this.platform;
    if (b?.kind !== 'tower' || e.path.type === 'arc' || e.ammo) {
      group.visible = false;
      this.y = 0;
      this.roll = 0;
      this.throne(0);
      return;
    }
    const start = ease.smoothstep((time - e.born - 3 * s.grid.beat) / 0.16);
    group.visible = start > 0;
    group.scale.set(-e.side, start);
    const lean = -e.side * this.lean(b, time);
    this.lift(b, time, lean, start);
    const length = PERCH - d;
    this.caster(b, length, time);
    this.reach(b, length, lean, time);
    if (length >= 79) {
      contact.x = -e.side * (this.fist.visible ? this.fist.x : length);
      contact.y = this.fist.visible ? this.fist.y : -50;
    }
  }

  /** Let the kick land before dropping the staff under the real knockout. */
  finish(_time: number, age: number) {
    const left = 1 - ease.smoothstep(age / 0.18);
    this.platform.scale.y = left;
    this.platform.visible = this.platform.visible && left > 0;
    this.throne(left);
  }
}
