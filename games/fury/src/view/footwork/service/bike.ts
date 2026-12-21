import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

const PEDALS = commandShow('LRLRL.LRL').strikes;
// The painted pedal is 82 across, 72 down from the hub. Land on the lower diagonal of each lane.
const TOE = Math.atan2(72, 82);
const DIAMETER = 162;
const RADIUS = (DIAMETER * Math.hypot(82, 72)) / 288;
const OFFSET = RADIUS * Math.SQRT1_2;
const GRIP = 11;

function nextPedal(t: number) {
  for (let i = 0; i < PEDALS.length; i++)
    if (t < (PEDALS[i]?.tick ?? 0)) return i;
  return PEDALS.length;
}

function stopAngle(i: number) {
  const turn = i % 2 === 0 ? 0.75 : 0.25;
  return Math.PI * (2 * i + turn + (i > 3 ? 2 : 0));
}

function spin(t: number, next: number) {
  // The foot bears the weight for the entire contact tick before rolling the captive over.
  const before = (PEDALS[next - 1]?.tick ?? -1) + 1;
  const after = PEDALS[next]?.tick;
  const from = next === 0 ? -0.89 : stopAngle(next - 1);
  if (!after) return from + Math.max(0, t - before) * 0.28;
  const u = ease.linear((t - before) / (after - before));
  return from + (stopAngle(next) - from) * u * (0.87 + 0.13 * u);
}

function expel(d: Chapel, i: number, t: number) {
  const who = d.pews[i];
  const kick = PEDALS[i];
  if (!kick || !who?.occupied) return;
  const age = t - kick.tick;
  const angle = spin(kick.tick + Math.min(age, GRIP), i + 1);
  const flight = ease.linear((age - GRIP) / 52);
  const arc = 4 * flight * (1 - flight);
  const press = ease.outQuad(age / 3) - ease.outQuad((age - 3) / 8);
  const x = who.x - kick.side * OFFSET + RADIUS * Math.cos(angle);
  const y = who.y - OFFSET + RADIUS * Math.sin(angle);
  who.carry(
    x - 125 * Math.sin(angle) * flight + kick.side * 173 * flight * flight,
    y + 135 * Math.cos(angle) * flight - 192 * arc + 98 * flight * flight,
    who.tall * (1 - 0.35 * press) * (1 - ease.inQuad((age - 23) / 40)),
    angle - stopAngle(i) + 6.5 * flight,
    1,
    0,
    1 + 0.41 * press,
    0,
  );
}

function chain(d: Chapel, t: number) {
  const slack = ease.inQuad((t - 198) / 21);
  const dx = d.wheel.x - d.hub.x;
  const dy = d.wheel.y - d.hub.y;
  const span = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  for (let i = 0; i < d.belts.length; i++) {
    const belt = d.belts[i];
    if (!belt) continue;
    const side = i === 0 ? 1 : -1;
    belt.visible = slack < 1 && span > 16;
    belt.position.set(
      d.hub.x - side * 26 * Math.sin(angle),
      d.hub.y + side * 26 * Math.cos(angle),
    );
    belt.rotation = angle + side * Math.atan2(31, span) - slack * 1.2;
    belt.scale.set((span * (1 - slack)) / 176, 1);
  }
}

function axleX(d: Chapel, i: number) {
  if (i < 0) return d.hub.x;
  const strike = PEDALS[i];
  if (!strike) return -d.edge;
  return (d.aim(i)?.x ?? strike.side * 158) - strike.side * OFFSET;
}

function axleY(d: Chapel, i: number) {
  if (i < 0) return d.hub.y;
  return (d.aim(i)?.y ?? d.floor - 39) - OFFSET;
}

function pedal(d: Chapel, t: number, next: number, rotation: number) {
  const last = PEDALS[next - 1];
  const strike = PEDALS[next];
  const start = last ? last.tick + GRIP : 0;
  const end = strike?.tick ?? 278;
  const turn = ease.smoothstep((t - start) / (end - start));
  const x = axleX(d, next - 1);
  const y = axleY(d, next - 1);
  const arc = 4 * turn * (1 - turn);
  stuntPicture(
    d.wheel,
    x + (axleX(d, next) - x) * turn,
    y + (axleY(d, next) - y) * turn - (strike ? 156 : 218) * arc,
    DIAMETER * ease.outQuad(t / 15),
    rotation - TOE,
  );
  chain(d, t);
}

/** The crank takes the chain with it. Each pedal strike winds the rider tighter until the belt lets go. */
export function exorcism(d: Chapel, t: number) {
  const next = nextPedal(t);
  const angle = spin(t, next);
  const wind = Math.sin(angle);
  const age = t - (PEDALS[next - 1]?.tick ?? 0);
  const brake = ease.outQuad(age / 4) - ease.outBack((age - 4) / 15);
  const launch = ease.outQuad((t - 198) / 47);
  const toss = ease.inQuad((t - 245) / 55);
  const x = 168 + d.edge * (1 - ease.outCubic(t / 23) + toss);
  const size = 208 - 24 * brake;
  const y = d.floor - (137 * size) / 288;
  stuntPicture(d.cycle, x, y, size, 0, 1 + 0.21 * brake);
  stuntPicture(d.hub, x + 5, y + 0.126 * size, 92, angle * 1.5);
  stuntPicture(
    d.demon,
    x - 0.29 * size + 10 * wind - 165 * launch,
    y - 0.5 * size + 8 * Math.cos(angle) - (197 + d.drop) * launch + 460 * toss,
    147 + 36 * launch,
    -0.13 + 0.11 * wind - 3.3 * launch + 6 * toss,
  );
  pedal(d, t, next, angle);
  for (let i = 0; i < PEDALS.length; i++) expel(d, i, t);
  const victim = d.aim(4);
  if (victim && d.held(4)) d.spray.burst(t - 198, victim.x, victim.y, 0.64);
  else d.spray.view.visible = false;
}
