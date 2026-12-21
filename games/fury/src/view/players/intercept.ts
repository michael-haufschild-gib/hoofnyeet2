import { bankedAttack } from '../specials/bank';
import { Container, Graphics, Point, type PointData } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { SPECIAL_TICKS, specialReach } from '../../sim/combat/special';
import { actorDef } from '../../sim/content/roster';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import { Headliner } from '../headliners/headliner';
import type { Show } from '../show';
import { cuttingBlade } from '../specials/rotor';

type Kill = Extract<FuryEvent, { type: 'kill' }>;
const INK = 0x47132a;
const CREAM = 0xfff8ce;
const JAM = 0xe42255;
const BURST = 0.23;
const DRIP = 0.56;

class Interception extends Container {
  override destroy() {
    super.destroy({ children: true, context: true });
  }
}

function origin(show: Show, s: FuryState, ev: Kill, shot: PointData) {
  const move = bankedAttack(s);
  if (ev.cause === 'special' && move?.id === 'copter') {
    const t = (s.step - move.startTick) / SPECIAL_TICKS.copter;
    const tip = cuttingBlade(t, specialReach('copter', t), ev.side);
    return { x: show.pony.bodyX + tip.x, y: show.pony.bodyY + 14 + tip.y };
  }
  const blast = ev.cause === 'blast';
  return {
    x: shot.x - ev.side * (blast ? 20 : 66),
    y: shot.y + (blast ? 56 : 24),
  };
}

function streak(layer: Container, start: PointData, end: PointData) {
  const slash = layer.addChild(new Graphics({ label: 'cut' }));
  slash
    .poly([0, 0, 0.46, -11, 0.41, -5, 1, -11, 0.85, 0, 1, 7, 0.36, 9])
    .fill(INK)
    .poly([0.09, 0, 0.43, -6, 0.35, -2, 0.93, -7, 0.78, 0, 0.9, 5, 0.37, 6])
    .fill(0xf84922)
    .poly([0.23, 1, 0.84, -3, 0.64, 3])
    .fill(0xffef86)
    .poly([0.04, 8, 0.44, 12, 0.39, 16])
    .fill(CREAM);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  slash.rotation = Math.atan2(dy, dx);
  return (age: number) => {
    const cut = ease.outCubic(age / 0.047);
    const tail = ease.smoothstep((age - 0.042) / 0.085);
    slash.visible = tail < 1;
    slash.position.set(start.x + dx * tail, start.y + dy * tail);
    slash.scale.set(length * (0.58 + 0.53 * cut - tail), 1 - tail);
  };
}

const SPLASH: readonly [number, number][] = [
  [-48, -24],
  [-66, 5],
  [-36, 36],
  [-6, 51],
  [29, 34],
  [35, -16],
];

function crumbs(layer: Container, side: Side, color: number) {
  const spray = layer.addChild(new Graphics({ label: 'crumbs' }));
  for (const [x, y] of SPLASH) {
    const radius = Math.hypot(x, y);
    const dx = (x / radius) * 6;
    const dy = (y / radius) * 6;
    spray
      .poly([x * 0.26 - dy, y * 0.26 + dx, x, y, x * 0.28 + dy, y * 0.28 - dx])
      .fill(CREAM)
      .stroke({ color: INK, width: 2.5, join: 'round' })
      .circle(x + dx * 2, y + dy * 2, 5)
      .fill(color)
      .stroke({ color: INK, width: 2 });
  }
  return (age: number) => {
    const t = ease.linear((age - 0.032) / (BURST - 0.032));
    const spread = 0.2 + ease.outCubic(t * 1.6);
    spray.visible = t > 0 && t < 1;
    spray.scale.set(side * spread, spread);
    spray.y = 23 * t * t;
    spray.alpha = 1 - ease.smoothstep((t - 0.4) / 0.6);
  };
}

function frosting(layer: Container, owner: Headliner, side: Side) {
  const icing = layer.addChild(new Container({ label: 'icing' }));
  const thread = icing.addChild(
    new Graphics().roundRect(-4, 0, 8, 1, 0.5).fill(CREAM),
  );
  const drop = icing.addChild(
    new Graphics({ label: 'drip' })
      .ellipse(0, 0, 7, 10)
      .fill(CREAM)
      .stroke({ color: INK, width: 2 })
      .circle(-2, -2, 2.5)
      .fill(0xffffff),
  );
  icing.addChild(
    new Graphics()
      .moveTo(-38, -5)
      .quadraticCurveTo(-41, -19, -24, -16)
      .quadraticCurveTo(-14, -28, -4, -18)
      .quadraticCurveTo(15, -22, 16, -14)
      .quadraticCurveTo(35, -14, 30, -1)
      .quadraticCurveTo(24, 4, 20, 1)
      .quadraticCurveTo(18, 22, 10, 9)
      .quadraticCurveTo(10, 1, 3, 4)
      .quadraticCurveTo(-4, 10, -12, 1)
      .quadraticCurveTo(-18, -3, -20, 7)
      .quadraticCurveTo(-24, 17, -30, 7)
      .quadraticCurveTo(-29, 1, -38, -5)
      .fill(CREAM)
      .stroke({ color: INK, width: 3, join: 'round' })
      .ellipse(-16, -12, 14, 4)
      .fill(0xffffff)
      .circle(-27, -8, 4)
      .circle(5, -13, 4)
      .fill(JAM)
      .roundRect(-8, -6, 8, 4, 2)
      .roundRect(14, -7, 6, 4, 2)
      .fill(0xffa843),
  );
  const socket = new Point();
  const hit = new Point();
  return (age: number) => {
    icing.visible = age > 0.052 && !owner.view.destroyed && !!owner.view.parent;
    if (!icing.visible) return;
    owner.aim(socket);
    layer.toLocal(socket, owner.view, hit);
    const stick = ease.outCubic((age - 0.052) / 0.075);
    const melt = ease.smoothstep((age - 0.3) / (DRIP - 0.3));
    const scale = owner.view.scale.y * stick;
    icing.position.set(hit.x * stick, hit.y * stick);
    icing.scale.set(side * scale, scale * (1 - melt));
    const fall = ease.linear((age - 0.1) / 0.28);
    drop.y = 6 + 48 * fall * fall;
    drop.alpha = 1 - ease.smoothstep((fall - 0.78) / 0.22);
    thread.scale.set(1 - ease.smoothstep((fall - 0.45) / 0.28), drop.y);
  };
}

function compress(shot: Container, side: Side) {
  const { x, y, rotation } = shot;
  const sx = shot.scale.x;
  const sy = shot.scale.y;
  return (age: number) => {
    const crush = ease.smoothstep((age - 0.018) / 0.075);
    shot.visible = crush < 1;
    shot.scale.set(sx * (1 - crush), sy * (1 + 0.13 * crush));
    shot.rotation = rotation - side * 0.15 * crush;
    shot.position.set(x + side * 18 * crush, y + 5 * crush);
  };
}

/** Only an unclaimed round crossing the release line can burst at the muzzle. */
export function burstPitch(show: Show, ev: Kill, s: FuryState) {
  if (
    ev.kind !== 'shot' ||
    ev.cause === 'super' ||
    show.cast.blows.carried.has(ev.uid) ||
    !show.cast.atMuzzle(ev.uid, s.step)
  )
    return false;
  const hand = show.cast.intercept(ev.uid);
  if (!hand) return false;
  const { shot, owner } = hand;
  const layer = new Interception({ label: 'interception' });
  const crush = compress(layer.addChild(shot), ev.side);
  const sweep = streak(layer, origin(show, s, ev, shot), shot);
  const flecks = layer.addChild(new Container());
  flecks.position.copyFrom(shot.position);
  const burst = crumbs(flecks, ev.side, actorDef(ev.actor).blood);
  const cream =
    owner instanceof Headliner && owner.actor === 'jaws'
      ? frosting(flecks, owner, ev.side)
      : null;
  show.stage.shake(0.1);
  const span = cream ? DRIP : BURST;
  show.extras.play(span, layer, (k) => {
    const age = k * span;
    crush(age);
    sweep(age);
    burst(age);
    cream?.(age);
  });
  return true;
}
