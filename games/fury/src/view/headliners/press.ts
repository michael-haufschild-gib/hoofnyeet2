import { Graphics, type Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { exitReaction } from './finish';
import { PistonBite, PressLock } from './scissors';
import { pressTicket } from './epitaph';
import { STEP } from '../../sim/tuning';
import type { Enemy, FuryEvent, FuryState, Side } from '../../sim/types/types';
import { CONTACT_TIME, winningDelay } from '../pony/strike';
import { COUNTER_FLIGHT } from './counter';
import type { FuryCues } from '../../audio/player';
import type { Banner } from '../banner';
import type { FuryStage, Layout } from '../stage';
import type { CastView } from '../cast';
import type { Headliner } from './headliner';

type PressStage = {
  stage: FuryStage;
  cast: CastView;
  cues: FuryCues;
  banner: Banner;
};
type Knockout = Extract<FuryEvent, { type: 'kill' }>;
type Point = { x: number; y: number };

const BREAK = Math.round(KNOCKOUT_CUES.breakup / STEP);
// Leave a full 12 Hz frame between the jaws meeting and the burst.
const CONTACT = BREAK - 10;
const RELEASE = 17;
const JAW_DEPTH = 2.7;
/** The two painted flanks meet here, above the folded legs and below the winged shoe. */
export const PRESS_Y = -148;

/** The finishing hoof may be across the ring from a Boot still peeling off the floor. */
export function pressLane(s: FuryState) {
  return s.meter.special?.footwork?.side ?? s.meter.guard?.footwork?.side ?? -1;
}

function platen(side: Side, layer: Container) {
  const ink = 0x2c101e;
  const accent = side === -1 ? 0xec2947 : 0x08b8a9;
  const g = new Graphics({
    label: 'meat press',
    zIndex: JAW_DEPTH,
    visible: false,
  });
  g.roundRect(15, -24, 1080, 48, 9)
    .fill(ink)
    .rect(19, -18, 1070, 31)
    .fill(0x776476)
    .rect(23, -14, 1067, 8)
    .fill(0xe8e5c1)
    .rect(22, 4, 1066, 6)
    .fill(0x433e5c)
    .roundRect(8, -40, 66, 80, 11)
    .fill(ink)
    .roundRect(11, -34, 57, 67, 8)
    .fill(0xed942b)
    .rect(14, -29, 52, 10)
    .fill(0xffdb67);
  for (let y = -69; y <= 69; y += 23)
    g.poly([-11, y, -1, y - 11, 12, y - 12, 12, y + 12, -1, y + 10])
      .fill(ink)
      .poly([-4, y, 5, y - 7, 11, y + 5])
      .fill(0xffedcc);
  g.roundRect(3, -101, 38, 202, 11)
    .fill(ink)
    .roundRect(8, -95, 27, 189, 8)
    .fill(accent)
    .rect(10, -86, 5, 169)
    .fill(0xffecce)
    .roundRect(17, -69, 22, 138, 5)
    .fill(ink);
  for (let y = -66; y < 61; y += 22)
    g.poly([21, y + 8, 35, y, 35, y + 10, 21, y + 18]).fill(0xffce3d);
  for (const y of [-81, 81])
    g.circle(23, y, 10)
      .fill(ink)
      .circle(23, y, 6)
      .fill(0xffcf71)
      .circle(21, y - 2, 2)
      .fill(0xffffdd);
  g.scale.x = side;
  return layer.addChild(g);
}

interface Catch {
  ev: Knockout;
  tick: number;
  actor?: Headliner | null;
  origin: Point;
  at: Point;
  impact?: () => void;
}

// The contact joint is mirrored by the rig. The outer pivot and turn are still live.
function project(actor: Headliner, out: Point, contact = actor.contact) {
  const { view } = actor;
  const dx = (contact.x - view.pivot.x) * view.scale.x;
  const dy = (contact.y - view.pivot.y) * view.scale.y;
  const c = Math.cos(view.rotation);
  const sn = Math.sin(view.rotation);
  out.x = view.x + c * dx - sn * dy;
  out.y = view.y + sn * dx + c * dy;
}

// Hinge around the struck limb. The admiral rises a full head taller after the flush.
const CORNER: Partial<Record<Headliner['actor'], number>> = {
  claw: 0.62,
  postmaster: 0.65,
  ray: 0.72,
  shitbeard: 0.89,
  maitre: 0.62,
};

// Keep the beak clear of the parasol on phones and the top crop on wide stages.
function brace(actor: Headliner, span: number, closing: number, lift: number) {
  if (actor.actor !== 'cuckoo') {
    if (span < 360) return 0;
    return (CORNER[actor.actor] ?? 0) * lift;
  }
  if (span < 360) return 0.29 * lift;
  // Tip through the first half of contact. An early tilt carries the beak off the edge.
  const settle = (CONTACT + BREAK) / 2;
  return 1.28 * ease.smoothstep((closing - 8) / (settle - 8));
}

// The hoof or returning round has to arrive before the first shoulder buckles.
function cinch(
  body: Catch | undefined,
  tick: number,
  close: number | undefined,
) {
  if (!body?.actor || body.ev.duel?.stage !== 'rail') return 0;
  const flight = body.ev.cause === 'return' ? COUNTER_FLIGHT : 0;
  const land = body.tick + (CONTACT_TIME + flight) / STEP;
  const age = (close ?? tick) - land;
  const thrust = 1.1 * ease.outQuad((age - 2) / 10);
  const settle = 0.1 * ease.smoothstep((age - 12) / 10);
  const letGo = close === undefined ? 0 : ease.smoothstep((tick - close) / 14);
  return (thrust - settle) * (1 - letGo);
}

// The chef recoils behind his spoon, the cuckoo can climb behind the scoreboard.
function seat(actor: Headliner, at: Point, layout: Layout, grip: number) {
  actor.aim(at);
  project(actor, at, at);
  const top = (layout.board.bottom - layout.ground) / layout.zoom + 14;
  const face = Math.min(-163, Math.max(top, at.y));
  actor.view.y += (face - at.y) * Math.min(1, grip);
}

function recoil(
  body: Catch,
  tick: number,
  close: number | undefined,
  layout: Layout,
  delay = 0,
) {
  const { actor, ev, origin, at } = body;
  const { span } = layout;
  if (!actor) return;
  const flight = ev.cause === 'return' ? COUNTER_FLIGHT : 0;
  const age = Math.max(
    0,
    (tick - body.tick) * STEP - CONTACT_TIME - delay - flight,
  );
  const load = ease.outCubic(age / (15 * STEP));
  const closing = close === undefined ? 0 : tick - close;
  const u = ease.linear((closing - 26) / (CONTACT - 26));
  const crush = ease.outQuad((closing - CONTACT) / (BREAK - CONTACT));
  const lift = ease.smoothstep(u);
  const rail = ev.side * Math.min(170, span * 0.46);
  const x = (origin.x + (rail - origin.x) * load) * (1 - u * u);
  const base = origin.y + (-104 - origin.y) * load;
  const grip = cinch(body, tick, close);
  const y = base + (PRESS_Y - base) * lift - 48 * u * (1 - u);
  const snap =
    ev.duel?.stage === 'rail' && close !== body.tick ? age * 1.75 : age;
  // Catch the spoon under his beak until the press lets the spring go.
  const pose =
    actor.actor === 'chef' ? Math.min(snap, 0.22 - 0.08 * grip) : snap;
  actor.finish(body.tick * STEP + exitReaction(actor, pose, lift), age);
  actor.view.zIndex = actor.actor === 'cuckoo' && span < 360 ? 3.1 : 3;
  const tip = brace(actor, span, closing, lift);
  actor.view.rotation =
    ev.side * (0.09 * load - 0.27 * lift - 0.04 * crush + tip - 0.4 * grip);
  project(actor, at);
  actor.view.x += x - at.x;
  actor.view.y += y - at.y;
  if (grip > 0) seat(actor, at, layout, grip);
}

function transfer(show: PressStage, body: Catch) {
  if (body.actor !== undefined) return;
  const { ev } = body;
  const actor = show.cast.depart(ev.uid);
  body.actor = actor;
  body.impact?.();
  if (!actor) return;
  project(actor, body.origin);
  actor.hit(body.tick * STEP, ev.cause === 'return' ? 'return' : 'hoof');
  show.stage.actors.addChild(actor.view);
}

// Wind back with the actual shoulder. The press never launches on a beat by itself.
function drawback(e: Enemy | undefined, time: number) {
  if (e?.path.type !== 'lunge') return 0;
  const eta = e.at - e.path.span - time;
  return ease.smoothstep(1 - eta / 0.22) * (1 - ease.outCubic(-eta / 0.12));
}

// A planted fighter drives the weapon into the ring without moving its root.
function pressDrive(live: Enemy | undefined) {
  if (!live?.bout || live.ammo) return 0;
  return ease.smoothstep((218 - live.d) / 126);
}

function ride(
  jaw: Graphics,
  side: Side,
  span: number,
  view: Container,
  open: number,
  pull: number,
  grip = 0,
) {
  jaw.visible = true;
  const pad = Math.min(span - 44, Math.abs(view.x) + 77 * view.scale.x);
  const x = pad + 18 * pull;
  const y = Math.min(-106, view.y + 23 * view.scale.y + 43 * grip);
  jaw.position.set(
    side * (x + (span + 45 - x) * open),
    y + 22 * open - 11 * pull,
  );
}

/** Two pistons follow the real attackers. Removed bodies stay behind the pony until breakup. */
export class MeatPress {
  private opened?: number;
  private opener?: Side;
  private close?: number;
  private broken?: Record<Side, Point>;
  private readonly caught: Catch[] = [];
  private jaws?: Record<Side, Graphics>;
  private readonly bites: Partial<Record<Side, PistonBite>> = {};
  private lock?: PressLock;

  /** The paid opening volley owns its full entrance, including either early backfire. */
  open(show: PressStage, s: FuryState) {
    if (this.opened !== undefined || s.phase !== 'boss' || !pressTicket(s))
      return;
    this.opened = s.step;
    this.opener = PistonBite.openingSide(s, CONTACT_TIME + COUNTER_FLIGHT);
    const layer = show.stage.actors;
    this.jaws = { [-1]: platen(-1, layer), 1: platen(1, layer) };
    show.cues.play('proc-spikes');
    show.banner.show({
      title: 'MEAT PRESS!',
      sub: 'KICK BOTH SIDES',
      color: 0xffce3d,
      span: 1.45,
      move: 'warning',
    });
  }

  /** A perfect return can arrive after the piston has already rearmed. */
  bite(owner: Headliner, side: Side, impact: number) {
    const layer = this.jaws?.[side].parent;
    if (!layer || this.close !== undefined) return;
    if (side !== this.opener && !PistonBite.kitchen(owner.actor)) return;
    if (this.caught.some((body) => body.ev.side === side)) return;
    const bite = (this.bites[side] ??= layer.addChild(new PistonBite()));
    bite.catch(owner.view, impact);
  }

  private unlatch(side: Side) {
    this.bites[side]?.destroy({ children: true, context: true });
    delete this.bites[side];
  }

  /** Reserve both tickets before either toe releases, even when both kills share a tick. */
  catch(show: PressStage, ev: Knockout, impact?: () => void) {
    if (!ev.duel) return;
    this.unlatch(ev.side);
    const { tick, stage } = ev.duel;
    if (stage === 'clash') this.close = tick;
    const body: Catch = {
      ev,
      tick,
      impact,
      origin: { x: 0, y: 0 },
      at: { x: 0, y: 0 },
    };
    this.caught.push(body);
    show.cast.blows.after(ev.uid, () => transfer(show, body));
  }

  private release(jaw: Graphics, side: Side, span: number, tick: number) {
    const from = this.broken?.[side];
    if (!from || this.close === undefined) return false;
    const out = ease.outQuad((tick - this.close - BREAK) / RELEASE);
    jaw.position.set(
      from.x + (side * (span + 45) - from.x) * out,
      from.y + 21 * out,
    );
    return true;
  }

  private follow(show: PressStage, s: FuryState, side: Side, tick: number) {
    if (!this.jaws || this.opened === undefined) return;
    const jaw = this.jaws[side];
    const { span } = show.stage.layout;
    if (this.release(jaw, side, span, tick)) return;
    const held = this.caught.find((body) => body.ev.side === side);
    const live = s.enemies.find((e) => e.kind === 'boss' && e.side === side);
    const uid = held?.ev.uid ?? live?.uid;
    if (uid === undefined) return;
    const view = held?.actor?.view ?? show.cast.headliner(uid);
    if (!view) return;
    const open = 1 - ease.outCubic((tick - this.opened) / 20);
    const grip = cinch(held, tick, this.close);
    ride(jaw, side, span, view, open, drawback(live, tick * STEP), grip);
    jaw.x += (side * 176 - jaw.x) * pressDrive(live);
    const reduced = show.cast.motion === 'reduced';
    this.bites[side]?.pose(jaw, view, live, tick * STEP, reduced);
    if (held?.ev.duel?.stage !== 'rail') return;
    if (grip > 0) this.lock ??= show.stage.actors.addChild(new PressLock());
    this.lock?.close(jaw, side, span, grip);
  }

  /** The host can batch many ticks before either leg gets its first drawn contact. */
  update(show: PressStage, s: FuryState, time: number) {
    if (this.opened === undefined) return;
    if (s.phase === 'dead' || !s.duel) return this.clear();
    if (s.duel === 'charging' || this.caught.length) this.opener = undefined;
    const tick = time / STEP;
    if (
      this.broken &&
      this.close !== undefined &&
      tick >= this.close + BREAK + RELEASE
    )
      return this.clear();
    if (this.close !== undefined) show.cast.tins.sinkLoose(JAW_DEPTH - 0.1);
    const end =
      this.close === undefined ? tick : Math.min(this.close + BREAK, tick);
    for (const body of this.caught)
      recoil(body, end, this.close, show.stage.layout, winningDelay(s));
    this.follow(show, s, -1, tick);
    this.follow(show, s, 1, tick);
  }

  /** Sample the collision itself before dismemberment even when a draw stepped past the cue. */
  crush(show: PressStage) {
    const jaws = this.jaws;
    if (this.close === undefined || this.broken || !jaws) return;
    const { span } = show.stage.layout;
    const hit = this.close + BREAK;
    for (const body of this.caught) {
      transfer(show, body);
      recoil(body, hit, this.close, show.stage.layout);
      const { actor, ev } = body;
      if (actor) ride(jaws[ev.side], ev.side, span, actor.view, 0, 0);
    }
    if (this.lock) this.lock.visible = false;
    this.broken = {
      [-1]: jaws[-1].position.clone(),
      1: jaws[1].position.clone(),
    };
    return this.caught.splice(0);
  }

  /** Disarm on death, Again and travel. No timed callback can revive the first body. */
  clear() {
    for (const body of this.caught) {
      if (body.actor && !body.actor.view.destroyed) body.actor.dispose();
      body.actor = null;
    }
    this.caught.length = 0;
    this.lock?.destroy({ children: true, context: true });
    this.lock = undefined;
    this.unlatch(-1);
    this.unlatch(1);
    if (this.jaws)
      for (const jaw of Object.values(this.jaws))
        if (!jaw.destroyed) jaw.destroy({ context: true });
    this.jaws = undefined;
    this.opened = undefined;
    this.opener = undefined;
    this.close = undefined;
    this.broken = undefined;
  }
}
