import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { bossAt, plusOneAt } from '../../sim/content/realms';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { remnant, stagePin } from '../openers/first/cameo';

const { smoothstep, outCubic } = ease;

/** The first pitch and the receiving parasol both wear black bows. */
export class StampedHeart extends Container {
  private readonly wax = new Container({ label: 'debt' });
  private readonly round: Sprite;
  private readonly rematch: boolean;

  constructor(art: FuryArt, round: Sprite, rematch: boolean) {
    super();
    const { wax } = this;
    this.round = round;
    this.rematch = rematch;
    this.addChild(round, wax);
    const blood = remnant(
      wax,
      'signed in blood',
      art.common('carnage/splat'),
      78,
      0,
      0,
    );
    const seal = remnant(
      wax,
      'wax seal',
      art.common('carnage/heart'),
      51,
      0,
      0,
    );
    blood.setSize(78, 25);
    seal.setSize(34, 51);
    blood.visible = seal.visible = true;
    const h = round.texture.height;
    wax.position.set(h * 0.074, h * 0.34);
    wax.scale.set(h / 170);
  }

  /** Hand both paintings to the returning layer before the old ticket is destroyed. */
  deliver() {
    const flight = new Container();
    // The second bill keeps the screaming passenger on the receipt.
    const rider = this.rematch
      ? flight.addChild(new Container({ label: 'hitchhiker' }))
      : undefined;
    (rider ?? flight).addChild(this.round, this.wax);
    flight.position.copyFrom(this.position);
    flight.scale.copyFrom(this.scale);
    flight.rotation = this.rotation;
    return { flight, wax: rider ?? this.wax };
  }

  override destroy() {
    super.destroy({ children: true });
  }
}

/** The Organ Cart's opening tin hat stays with just one heart even if the next charge has begun. */
export function sealHeart(
  art: FuryArt,
  s: FuryState,
  e: Enemy,
  round: Container,
) {
  if (e.actor !== 'beatingHeart' || e.kind !== 'shot' || !e.hard) return round;
  const rematch =
    s.stop === 156 && plusOneAt(s.route, s.stop)?.actor === 'cuckoo';
  if (!(round instanceof Sprite) || (s.stop !== 36 && !rematch)) return round;
  return bossAt(s.route, s.stop).actor === 'organCart'
    ? new StampedHeart(art, round, rematch)
    : round;
}

// One turn of the linked crank and canopy, even if the underlying fight
// switches from a spared load into its next windup underneath the belt.
function axis(link: Container) {
  return link.rotation + link.skew.y + (link.scale.x < 0 ? Math.PI : 0);
}

const LET_GO = 0.59;

function shortest(turn: number) {
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

function ratchet(link: Container, angle: number, grip: number) {
  const offset = shortest(angle - axis(link));
  link.rotation += offset * grip;
  return offset;
}

/** Brenda collects when the hoof returns the signed heart. The feed and the contact sockets keep their live poses. */
export class DebtCollector {
  private readonly blinds;
  private readonly crank;
  private readonly grip;
  private readonly grin;
  private readonly belt;
  private readonly mouth = { x: 0, y: 0 };
  private readonly origin = { x: 0, y: 0 };
  private readonly pin = { x: 0, y: 0 };
  private wax?: Container;
  private wrist = 0;
  private offset = 0;
  private canopy = 0;
  private at = 0;
  private now = 0;

  constructor(art: FuryArt, rig: Container) {
    this.blinds = stagePin(rig, 'blinders');
    this.grin = stagePin(rig, 'grin');
    this.crank = stagePin(rig, 'crank');
    this.grip = stagePin(this.crank, 'last link');
    this.belt = remnant(
      this.crank,
      'sausage belt',
      art.common('carnage/sausage'),
      45,
      0,
      0,
    );
    this.belt.anchor.x = 0;
  }

  /** The receipt can reach the effects layer before the next full simulation pose. */
  counter(time: number, wax?: Container) {
    if (!wax || this.wax) return;
    this.at = time;
    this.wax = wax;
    this.wrist = axis(this.crank);
    this.canopy = axis(this.blinds);
    this.grin.toLocal(this.origin, wax, this.mouth);
    this.pose(this.now);
  }

  /** The seal breaks free of the crushed round at the real jaw and snaps up onto the bow. @hot */
  private stick(wax: Container, t: number, slip: number) {
    const lift = outCubic(t / 0.132);
    const slap =
      smoothstep((t - 0.077) / 0.053) * (1 - smoothstep((t - 0.13) / 0.112));
    const size = 0.52 + 0.42 * lift - 0.13 * slip;
    wax.scale.set(size + 0.41 * slap, size - 0.24 * slap);
    wax.rotation = 1.32 * (1 - lift);
    if (lift === 1) {
      // The blindfold snaps back, leaving a much angrier clapper in its centre bell.
      wax.position.set(0, -20 + 75 * slip);
      return;
    }
    const from = this.blinds.toLocal(this.mouth, this.grin, this.pin);
    const arc = 4 * lift * (1 - lift);
    wax.position.set(
      from.x * (1 - lift) + 43 * arc,
      from.y * (1 - lift) - 20 * lift,
    );
  }

  /** The last sausage catches the seal and reels the canopy round once. @hot */
  private wind(wax: Container, t: number) {
    const { blinds, crank, belt, grip } = this;
    const stretch =
      smoothstep((t - 0.074) / 0.082) * (1 - smoothstep((t - 0.451) / 0.086));
    belt.visible = stretch > 0;
    if (!belt.visible) return;
    crank.updateLocalTransform();
    const m = crank.localTransform;
    const side = Math.sign(m.a * m.d - m.b * m.c);
    const twist = smoothstep((t - 0.146) / 0.353) * Math.PI * 2;
    crank.rotation -= side * (twist + 0.86 * stretch);
    blinds.rotation += side * (twist - 0.43 * stretch);
    const p = crank.toLocal(this.origin, wax, this.pin);
    const dx = p.x - grip.x;
    const dy = p.y - grip.y;
    belt.position.copyFrom(grip.position);
    belt.rotation = Math.atan2(dy, dx);
    belt.setSize(Math.hypot(dx, dy) * stretch, 20 * stretch);
  }

  // Catch the moving axle at the release instant, even between two draws.
  // Once the charge is driving it forward, let the ratchet unwind that way.
  // Choosing the nearest turn every frame flips the handle at half a turn.
  private unwind(previous: number, t: number, grip: number) {
    const { crank } = this;
    if (t <= LET_GO) {
      this.offset = ratchet(crank, this.wrist, grip);
      return;
    }
    if (previous <= LET_GO) {
      const travel = shortest(this.wrist - axis(crank) - this.offset);
      const latch = (LET_GO - previous) / (t - previous);
      this.offset = shortest(this.offset + travel * latch);
      const side = Math.sign(crank.scale.x);
      if (travel * side < 0 && this.offset * side < 0)
        this.offset += side * 2 * Math.PI;
    }
    crank.rotation += this.offset * grip;
  }

  /** The turning mechanism lets go before the next pitch. A settled seal rides the blindfold. @hot */
  pose(time: number) {
    const previous = this.now - this.at;
    this.now = time;
    const wax = this.wax;
    if (!wax || wax.destroyed || time < this.at) return;
    if (wax.parent !== this.blinds) this.blinds.addChild(wax);
    const t = time - this.at;
    const grip = smoothstep(t / 0.072) * (1 - smoothstep((t - LET_GO) / 0.17));
    this.unwind(previous, t, grip);
    ratchet(this.blinds, this.canopy, grip);
    const slip = smoothstep((t - 0.415) / 0.122);
    const drop = Math.max(0, this.grin.y - 73 - this.blinds.y);
    this.blinds.y += drop * smoothstep(t / 0.078) * (1 - slip);
    this.stick(wax, t, slip);
    this.wind(wax, t);
    if (t >= 0.76) this.wax = undefined;
  }
}

/** In the rematch the organ drives the grinder backwards. The grinder eats it on the way out. */
export class HeartWinch {
  private readonly rig;
  private readonly crank;
  private readonly grip;
  private readonly grin;
  private readonly blinds;
  private readonly teeth;
  private readonly from = { x: 0, y: 0 };
  private readonly pin = { x: 0, y: 0 };
  private rider?: Container;
  private at = 0;
  private now = 0;
  private size = 1;
  private incoming = 1;
  private turn = 0;
  private flip = 1;

  constructor(rig: Container) {
    this.rig = rig;
    this.crank = stagePin(rig, 'crank');
    this.grip = stagePin(this.crank, 'last link');
    this.grin = stagePin(rig, 'grin');
    this.blinds = stagePin(rig, 'blinders');
    this.teeth = stagePin(this.grin, 'bottom teeth');
  }

  /** Capture the flight in the Cart's axes before its squash starts. The next pitch carries no receipt. */
  counter(time: number, rider?: Container) {
    if (!rider || this.rider) return;
    this.at = time;
    this.rider = rider;
    const m = this.rig
      .getGlobalTransform()
      .invert()
      .append(rider.getGlobalTransform());
    this.size = Math.max(1, rider.height);
    this.incoming = this.size * Math.hypot(m.c, m.d);
    this.turn = Math.atan2(-m.c, m.d);
    this.flip = Math.sign(m.a * m.d - m.b * m.c);
    this.grin.toLocal(this.pin, rider, this.from);
    this.pose(this.now);
  }

  /** Weighted between the axle and the striped handle, with the eyes fighting to stay level. @hot */
  private catch(rider: Container, age: number) {
    const { crank, grip } = this;
    if (rider.parent !== crank) crank.addChild(rider);
    const side = Math.sign(crank.scale.x);
    const lift = smoothstep(age / 0.15);
    const stop =
      smoothstep((age - 0.07) / 0.071) * (1 - smoothstep((age - 0.15) / 0.102));
    const reverse = smoothstep((age - 0.14) / 0.4);
    if (reverse < 1) crank.rotation += side * reverse * Math.PI * 2;
    const p =
      lift < 1 ? crank.toLocal(this.from, this.grin, this.pin) : this.pin;
    rider.position.set(
      p.x * (1 - lift) + grip.x * 0.3 * lift,
      p.y * (1 - lift) + grip.y * 0.3 * lift,
    );
    const tilt = (1 - lift) * this.turn - crank.rotation;
    rider.rotation = side * (tilt + 0.19 * lift * Math.sin(crank.rotation));
    const h = this.incoming + (107 - this.incoming) * lift;
    rider.scale.set(
      (side * this.flip * (h + 28 * stop)) / this.size,
      (h - 32 * stop) / this.size,
    );
  }

  /** The original bottom teeth bite down in front. Lift the blindfold out of the frozen rail pose. @hot */
  private swallow(rider: Container, age: number) {
    const { crank, grip, grin, teeth, blinds, pin } = this;
    if (rider.parent !== grin) {
      grin.addChild(rider, teeth);
      teeth.visible = true;
    }
    const gulp = smoothstep(age / 0.17);
    const arc = 4 * gulp * (1 - gulp);
    const bite =
      smoothstep((age - 0.12) / 0.06) * (1 - smoothstep((age - 0.18) / 0.14));
    blinds.y -= Math.max(0, blinds.y - grin.y + 146) * gulp;
    if (gulp < 1) {
      pin.x = grip.x * 0.3;
      pin.y = grip.y * 0.3;
      grin.toLocal(pin, crank, pin);
    }
    rider.position.set(
      pin.x * (1 - gulp) + 38 * arc,
      pin.y * (1 - gulp) - 42 * gulp,
    );
    const side = Math.sign(grin.scale.x);
    // A mirrored grin can cross zero through a full turn during the gulp.
    const tilt =
      gulp === 1
        ? 0
        : Math.atan2(Math.sin(grin.rotation), Math.cos(grin.rotation));
    rider.rotation = -side * tilt * (1 - gulp) - 0.58 * arc;
    rider.scale.set(
      (side * this.flip * (107 + 13 * gulp + 24 * bite)) / this.size,
      (107 - 14 * gulp - 27 * bite) / this.size,
    );
  }

  /** A Cuckoo knockout leaves the winch alone. Only this Cart's own impact advances the bite. @hot */
  pose(time: number, _demonstration?: number, finishAge = 0) {
    this.now = time;
    const rider = this.rider;
    if (!rider || rider.destroyed || time + 1e-7 < this.at) return;
    if (finishAge > 0) this.swallow(rider, finishAge);
    else this.catch(rider, time - this.at);
  }
}
