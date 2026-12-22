import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCues } from '../../audio/player';
import type { FuryEvent, Side } from '../../sim/types/types';
import { flungActor, type Remains } from '../players/fall';
import type { CastMember } from '../players/member';
import { CONTACT_TIME } from '../pony/strike';
import type { Acts } from '../gear/acts';
import type { Headliner } from './headliner';

/** Travel from the end of shoe compression to the barrel's recoil. */
export const COUNTER_FLIGHT = 0.15;
const DUST = 0.17;
const SPAN = COUNTER_FLIGHT + DUST;

type Knockout = Extract<FuryEvent, { type: 'kill' }>;
type Catch = { shot: number; view: Container; land(): void; payout?(): void };

function precedingRound(events: readonly FuryEvent[], target: Knockout) {
  // Coins or dismounted riders may split the two kills. A wake can also
  // kill by 'return', but only the original round has this thrower's ticket.
  for (let i = events.indexOf(target) - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev?.type === 'kill')
      return ev.kind === 'shot' && ev.grade === 'perfect' ? ev.uid : undefined;
  }
  return undefined;
}

/** Keep the owner on its mark between a perfect counter and visible impact. */
export class CounterTargets {
  readonly waiting = new Map<number, Catch>();
  private readonly members: ReadonlyMap<number, CastMember>;

  constructor(members: ReadonlyMap<number, CastMember>) {
    this.members = members;
  }

  /** The headliner's hit event already names its round and scores its wound. */
  recoil(actor: Headliner, time: number, uid?: number) {
    if (uid === undefined) return actor.hit(time, 'hoof');
    const round = this.members.get(uid);
    if (round) round.recipient = actor;
    const wait = round ? CONTACT_TIME + COUNTER_FLIGHT : 0;
    actor.hit(time + wait, 'return');
  }

  /** The stacked accident sign leaves grades directly across this return lane. */
  get crossingLeft() {
    if (!this.waiting.size) return false;
    for (const target of this.waiting.values())
      if (target.view.x < 0) return true;
    return false;
  }

  /** Match ordinary throwers by ownership, never by actor or side. */
  reserve(
    events: readonly FuryEvent[],
    ev: Knockout,
    blows: { held(uid: number): boolean },
    land: () => void,
  ) {
    const shot = precedingRound(events, ev);
    if (shot === undefined || !blows.held(shot)) return false;
    const member = this.members.get(ev.uid);
    if (!member || this.members.get(shot)?.lob?.owner !== ev.uid) return false;
    this.waiting.set(ev.uid, { shot, view: member.sprite, land });
    return true;
  }

  /** Release only the paired projectile, even with two rounds from one hand. */
  target(shot: number) {
    if (!this.waiting.size) return;
    const owner = this.members.get(shot)?.lob?.owner;
    if (owner === undefined) return;
    const target = this.waiting.get(owner);
    return target?.shot === shot ? target : undefined;
  }
}

type Receiver = {
  readonly flightAge: number | undefined;
  holding(): boolean;
  after: (() => void) | null;
};

type Ring = {
  extras: Acts;
  cast: { blows: { receiving(actor: Headliner): Receiver | undefined } };
  cues: Pick<FuryCues, 'play'>;
  press?: { bite(owner: Headliner, side: Side, impact: number): void };
};

class Counter extends Container {
  private readonly receiver;
  private contact?: number;

  constructor(show: Ring, owner: Headliner | Catch, land: () => void) {
    super({ label: 'counter round' });
    // Ordinary bodies keep their lane depth. A fallen headliner joins the
    // effects layer at zero, after its round, and would cover the impact.
    if ('land' in owner) this.zIndex = owner.view.zIndex + 0.01;
    const receiver =
      'land' in owner ? undefined : show.cast.blows.receiving(owner);
    if (!receiver?.after) {
      show.extras.after(COUNTER_FLIGHT, land);
      return;
    }
    this.receiver = receiver;
    this.zIndex = 0.01;
    // The round has to hit before the jaw recoils or a piston claims its owner.
    const release = receiver.after;
    receiver.after = () => {
      land();
      release();
    };
  }

  // Extras can advance a whole draw on the frame the heel releases the
  // projectile. Borrow the receiver's exact compression and flight clock,
  // then spend the remaining lifetime on the dust.
  flight(age: number) {
    if (!this.receiver) return age;
    if (this.receiver.holding())
      return Math.min(age, this.receiver.flightAge ?? age);
    this.contact ??= age;
    return (
      COUNTER_FLIGHT + DUST * ((age - this.contact) / (SPAN - this.contact))
    );
  }

  get landed() {
    return this.contact !== undefined;
  }

  override destroy() {
    super.destroy({ children: true, context: true });
  }
}

function streak() {
  const stripe = new Graphics({ label: 'backspin' });
  return stripe
    .poly([0, -11, -1, -2, -0.49, 1, -0.83, 8, 0, 11])
    .fill(0x511736)
    .poly([0, -8, -0.83, -2, -0.25, 0, -0.57, 6, 0, 8])
    .fill(0xff9418)
    .poly([0, -6, -0.56, -2, 0, 4])
    .fill(0xfff4a6);
}

function crumbs(color: number) {
  const hit = new Graphics({ label: 'counter impact' });
  for (let i = 0; i < 9; i++) {
    const angle = ((i + 0.3) * Math.PI * 2) / 9;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    const far = i % 2 ? 57 : 40;
    hit
      .poly([
        15 * x - y * 6,
        15 * y + x * 6,
        x * far,
        y * far,
        17 * x + y * 5,
        17 * y - x * 5,
      ])
      .fill(i % 2 ? 0xffc332 : 0xffffe0)
      .stroke({ width: 2, color: 0x47172c, join: 'round' });
    hit.circle(x * (far + 9), y * (far + 9), (i % 3) + 2).fill(color);
  }
  return hit;
}

function aimReturn(
  layer: Container,
  owner: Headliner | Catch,
  aim: Point,
  hit: Point,
  out: number,
) {
  if (owner.view.destroyed) return;
  if ('land' in owner) {
    // The ordinary victim becomes debris at contact. Leave the burst where the two met.
    if (out > 0) return;
    aim.copyFrom(owner.view.pivot);
  } else owner.aim(aim);
  layer.toLocal(aim, owner.view, hit);
}

/** Follow the struck joint through a moving lunge, a side change or a final bow. */
export function sendItBack(
  show: Ring,
  body: Remains,
  owner: Headliner | Catch,
  side: Side,
) {
  const { receipt } = body;
  const layer = new Counter(show, owner, () => {
    if ('land' in owner) {
      owner.land();
      return owner.payout?.();
    }
    if (!owner.view.destroyed) {
      const impact = owner.costume.impact;
      owner.mounted?.counter(impact, receipt?.wax);
      show.press?.bite(owner, side, impact);
    }
    show.cues.play('smack', 0.82);
  });
  const stripe = layer.addChild(streak());
  const shot = layer.addChild(receipt?.flight ?? flungActor(body));
  shot.label = 'riposte';
  const star = layer.addChild(crumbs(body.blood));
  const { x, y, rotation } = shot;
  const sx = shot.scale.x;
  const sy = shot.scale.y;
  const aim = new Point();
  const hit = new Point(x, y);
  show.extras.play(SPAN, layer, (k) => {
    const age = layer.flight(k * SPAN);
    const t = ease.linear(age / COUNTER_FLIGHT);
    const out = ease.linear((age - COUNTER_FLIGHT) / DUST);
    aimReturn(layer, owner, aim, hit, out);
    const dx = hit.x - x;
    const dy = hit.y - y;
    const lift = Math.min(172, Math.abs(dx) * 0.9 + 112);
    const rise = lift * t * (1 - t);
    shot.position.set(x + dx * t, y + dy * t - rise);
    shot.rotation = rotation + side * t * Math.PI * 2;
    const crush = ease.outCubic(out * 2);
    shot.scale.set(sx * (1 - crush), sy * (1 + 0.29 * crush));
    shot.alpha = 1 - crush;
    stripe.visible = !layer.landed && out === 0;
    stripe.position.copyFrom(shot.position);
    stripe.rotation = Math.atan2(dy - lift * (1 - 2 * t), dx);
    stripe.scale.x = Math.min(98, Math.hypot(dx, dy) * t) * 0.92;
    star.position.copyFrom(hit);
    star.visible = !stripe.visible;
    star.scale.set(0.42 + 0.9 * crush);
    star.rotation = side * (0.2 + 0.51 * out);
    star.alpha = 1 - ease.smoothstep(out);
  });
}
