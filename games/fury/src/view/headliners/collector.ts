import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { bossAt } from '../../sim/content/realms';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { remnant, stagePin } from '../openers/first/cameo';

const { smoothstep, outCubic } = ease;

/** The first pitch and the receiving parasol both wear black bows. */
export class StampedHeart extends Container {
  private readonly wax = new Container({ label: 'debt' });
  private readonly round: Sprite;

  constructor(art: FuryArt, round: Sprite) {
    super();
    const { wax } = this;
    this.round = round;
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
    flight.addChild(this.round, this.wax);
    flight.position.copyFrom(this.position);
    flight.scale.copyFrom(this.scale);
    flight.rotation = this.rotation;
    return { flight, wax: this.wax };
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
  if (
    s.stop === 36 &&
    e.actor === 'beatingHeart' &&
    e.kind === 'shot' &&
    e.hard &&
    round instanceof Sprite &&
    bossAt(s.route, s.stop).actor === 'organCart'
  )
    return new StampedHeart(art, round);
  return round;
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

  /** The turning mechanism lets go before the next pitch. A settled seal rides the blindfold. @hot */
  pose(time: number) {
    this.now = time;
    const wax = this.wax;
    if (!wax || wax.destroyed || time < this.at) return;
    if (wax.parent !== this.blinds) this.blinds.addChild(wax);
    const t = time - this.at;
    const slip = smoothstep((t - 0.415) / 0.122);
    const drop = Math.max(0, this.grin.y - 73 - this.blinds.y);
    this.blinds.y += drop * smoothstep(t / 0.078) * (1 - slip);
    this.stick(wax, t, slip);
    this.wind(wax, t);
    if (t >= 0.537) this.wax = undefined;
  }
}
