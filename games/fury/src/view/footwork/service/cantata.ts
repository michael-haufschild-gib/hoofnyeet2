import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

const BARS = commandShow('LRLRL.LL').strikes;
// Mouths of four different pipes, relative to the centre of the painted cell.
const PIPE = [
  [-79, -84],
  [79, -84],
  [-110, -56],
  [-41, -111],
] as const;
const NOTES = commandShow('LRLRL.RR').strikes;

function chorus(d: Chapel, t: number, x: number, y: number, scale: number) {
  for (let i = 0; i < d.notes.length; i++) {
    const note = d.notes[i];
    if (!note) continue;
    const p = ease.linear((t - 12 - i * 19) / 76);
    const sign = i % 2 === 0 ? 1 : -1;
    const arc = 4 * p * (1 - p);
    note.visible = p > 0 && p < 1;
    note.position.set(
      x + scale * (p * 184 + sign * 58 * arc),
      y - 117 * arc - 81 * p + sign * p * 53,
    );
    note.scale.set((0.6 + arc) * scale);
    note.rotation = sign * (p * 2 - 0.6);
  }
}

function solo(d: Chapel, t: number, i: number) {
  const strike = Math.min(i, 2);
  const bar = BARS[strike];
  const pipe = PIPE[i];
  const heart = d.hearts[i];
  const who = d.pews[i];
  if (!bar || !pipe || !heart || !who) return;
  const age = t - bar.tick;
  const target = d.seatAim(i);
  const launch = ease.linear(1 + age / 32);
  const recoil = ease.outQuad(age / 4) - ease.outBack((age - 4) / 15);
  const lift = ease.outQuad((age - 6) / 68);
  const flee = ease.inQuad((age - 38) / 42);
  const dir = bar.side;
  const left = d.organ.x + d.organ.scale.x * pipe[0];
  const top = d.organ.y + d.organ.scale.y * pipe[1];
  const x = target?.x ?? dir * (i === 3 ? 237 : 133);
  const y = target?.y ?? d.floor - 46;
  const size = Math.min(160, Math.max(111, (target?.tall ?? 83) * 1.45));
  const tall =
    size * ease.outQuad(launch * 2.4) * (1 - 0.38 * recoil) * (1 - flee);
  const sway = dir * Math.sin(lift * Math.PI) * 17;
  const a = left + (x - left) * launch + sway + dir * 188 * flee;
  const b =
    top +
    (y - top) * launch -
    316 * launch * (1 - launch) -
    (177 + 0.36 * d.drop) * lift -
    96 * flee;
  stuntPicture(
    heart,
    a,
    b,
    tall,
    dir * (0.9 * (1 - launch) + 0.3 * lift),
    1 + 0.55 * recoil,
  );
  who.carry(a, b + tall * 0.47, 70 * (1 - flee), -sway * 0.024, 14, 0, 1, 0);
}

/** Four pulmonary projectiles arc from the tops of the pipes and return with their donors. */
export function organDonor(d: Chapel, t: number) {
  const enter = ease.outQuad(t / 12);
  const left = ease.inOutQuad((t - 34) / 36);
  const right = ease.inOutQuad((t - 96) / 43);
  const exit = ease.inCubic((t - 219) / 58);
  const x = 151 + d.edge * (1 - enter + exit) + 302 * (right - left);
  let air = 0;
  for (let i = 0; i < BARS.length; i++) {
    const beat = BARS[i];
    if (!beat) continue;
    const age = t - beat.tick + 32;
    air += ease.outQuad((age + 7) / 7) - ease.outBack(age / 17);
  }
  const tall = 242 - 43 * air;
  const y = d.floor - (136 * tall) / 288;
  stuntPicture(d.organ, x, y, tall, 0, 1.02 + air * 0.28);
  for (let i = 0; i < d.keys.length; i++) {
    const cap = d.keys[i];
    if (!cap) continue;
    const depressed =
      Math.max(0, Math.cos(t * 0.21 + i * 2.33)) * Math.max(0, air);
    cap.visible = depressed > 0.21;
    cap.scale.set(d.organ.scale.x * 0.93, d.organ.scale.y * depressed);
    cap.position.set(
      x + (i - 4) * 21 * d.organ.scale.x,
      y + (55 + 4 * depressed) * d.organ.scale.y,
    );
  }
  for (let i = 0; i < d.hearts.length; i++) solo(d, t, i);
  chorus(d, t, x - 36, y - 51, 0.76);
}

// At the front incisors each plate is 128 across and 40 off the hinge.
const INCISOR = Math.hypot(128, 40);
const CLOSED = Math.atan2(40, 128);

function bite(d: Chapel, t: number, i: number, lip: number, throat: number) {
  const strike = Math.min(i, 2);
  const beat = NOTES[strike];
  const mouth = d.mouths[i];
  const who = d.pews[i];
  if (!beat || !mouth || !who) return;
  const age = t - beat.tick;
  const target = d.seatAim(i);
  const dir = beat.side;
  const span = i === 3 ? 22 : 28;
  const launch = ease.linear(1 + age / span);
  const clamp = ease.inCubic((age + 10) / 10) - ease.inOutQuad((age - 17) / 10);
  const lift = ease.inOutQuad(age / 20);
  const fling = ease.outQuad((age - 17) / 34);
  const fade = ease.inQuad((age - 32) / 24);
  const scale = Math.min(0.78, Math.max(0.54, (target?.tall ?? 93) / 150));
  const size = scale * ease.inQuad(launch) * (1 - fade);
  const lane = Math.max(
    80 + 80 * scale,
    Math.abs(target?.x ?? (i === 3 ? 232 : 156)),
  );
  const floor = target?.y ?? d.floor - 61;
  const x =
    lip +
    (dir * lane - lip) * ease.outQuad(launch) +
    dir * (12 * lift + 165 * fling);
  const descend = 1 - (1 - launch) * ease.outQuad(4 * (1 - launch));
  const arc = dir === 1 ? 194 : 93;
  const y =
    throat +
    (floor - throat) * descend -
    arc * 4 * descend * (1 - descend) -
    (i === 3 ? 165 : 119) * lift -
    55 * fling;
  const angle =
    dir *
    ((0.078 - 0.14 * Math.sin(age * 0.49) * fling) * (1 - clamp) -
      CLOSED * clamp);
  const { top, bottom } = mouth;
  top.visible = bottom.visible = size > 0;
  top.scale.set(dir * size, size);
  bottom.scale.copyFrom(top.scale);
  top.position.set(x + dir * INCISOR * size, y);
  bottom.position.copyFrom(top.position);
  top.rotation = angle;
  bottom.rotation = -angle;

  const spit = ease.linear((age - 17) / 54);
  const escape = 4 * spit * (1 - spit);
  who.carry(
    x - dir * 142 * spit,
    y - 133 * escape + 265 * spit * spit,
    (71 - 36 * clamp) * (1 - spit),
    dir * 8 * spit,
    6,
    0,
    1 + 0.86 * clamp,
    0,
  );
}

/** A floor-bound soprano spits out three solos and a spare set for the final chord. */
export function choirPractice(d: Chapel, t: number) {
  const entrance = ease.outCubic(t / 12);
  const exit = ease.inQuad((t - 221) / 62);
  const x = -183 - d.edge * (1 - entrance + exit);
  let puff = 0;
  for (let i = 0; i < NOTES.length; i++) {
    const age = t - (NOTES[i]?.tick ?? 0) + 28;
    puff += ease.inOutQuad((age + 13) / 13) - ease.outBack(age / 21);
  }
  const tall = 179 + 24 * puff;
  const y = d.floor - 0.48 * tall;
  stuntPicture(d.choir, x, y, tall, 0, 1.05 - 0.23 * puff);
  const lip = x + 0.106 * tall;
  const throat = y - 0.09 * tall;
  for (let i = 0; i < d.mouths.length; i++) bite(d, t, i, lip, throat);
  const donor = d.pews[2]?.occupied ? d.pews[2] : d.pews[3];
  if (donor?.occupied) d.spray.burst(t - 190, donor.x, donor.y, 0.61, -38);
  else d.spray.view.visible = false;
  chorus(d, t, lip, throat, 0.85);
}
