import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

const BARS = [39, 103, 180, 180];
const PIPE = [-66, 57, -99, -22];
const NOTES = [29, 75, 190, 190];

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

function solo(
  d: Chapel,
  t: number,
  i: number,
  x: number,
  y: number,
  scale: number,
) {
  const launch = BARS[i] ?? 0;
  const heart = d.hearts[i];
  if (!heart) return;
  const dir = i === 1 ? 1 : -1;
  const lift = ease.outQuad((t - launch + 36) / 36);
  const scatter = ease.inQuad((t - launch) / 96);
  const follow = ease.linear((t - launch) / 30);
  const echo = Math.sin((t - launch) * 0.22) * follow;
  const lane = dir * (i === 3 ? 213 : 115);
  const open = x + scale * (PIPE[i] ?? 0);
  const elbow = y - scale * (i === 0 || i === 1 ? 93 : 71);
  const dx = lane - open;
  const u = 4 * lift * (1 - lift);
  const a = open + dx * lift + dir * 128 * scatter;
  const b =
    elbow +
    (126 + d.drop - elbow) * lift -
    124 * u -
    110 * follow -
    81 * scatter +
    echo * 8;
  const beat = 1 + 0.08 * Math.sin(0.25 * t);
  const size = (45 + 83 * lift) * beat * (1 - scatter);
  stuntPicture(
    heart,
    a,
    b,
    t >= launch - 36 ? size : 0,
    dir * (0.25 * lift + 0.15 * echo + 5 * scatter),
    beat,
  );
  d.pews[i]?.carry(a, b + 43, 68 * (1 - scatter), echo * 0.12, 24, 67);
}

/** Four pulmonary projectiles arc from the tops of the pipes and return with their donors. */
export function organDonor(d: Chapel, t: number) {
  const enter = ease.outCubic(t / 24);
  const rise = ease.inOutSine((t - 82) / 63);
  const shut = ease.inCubic((t - 220) / 58);
  const x = -14 + 67 * rise;
  const y = 5 + 94 * (1 - enter) + 17 * Math.sin(t * 0.077) + 420 * shut;
  const tall = 263 * enter * (1 - 0.048 * Math.sin(t * 0.19));
  const scale = tall / 288;
  stuntPicture(d.organ, x, y, tall, 0, 1.07);
  for (let i = 0; i < d.keys.length; i++) {
    const cap = d.keys[i];
    if (!cap) continue;
    const depressed = Math.max(0, Math.cos(t * 0.21 + i * 2.33));
    cap.visible = depressed > 0.21;
    cap.scale.set(scale * 0.93, scale * depressed);
    cap.position.set(
      x + (i - 4) * 21 * scale,
      y + (55 + 4 * depressed) * scale,
    );
  }
  for (let i = 0; i < 4; i++) solo(d, t, i, x, y, scale);
  chorus(d, t, x - 36, y - 51, 0.9);
}

function jaw(d: Chapel, t: number, x: number, y: number) {
  const size = 0.32 + 0.62 * ease.outBack((t - 76) / 81);
  const bite = ease.inCubic((t - 178) / 12) - ease.inOutQuad((t - 196) / 22);
  const chomp = ease.linear((t - 198) / 18) * Math.sin(t * 0.25);
  const angle = 0.073 * Math.sin(t * 0.055) + 0.19 * chomp;
  const gap = 0.39 * bite + 0.16 * chomp;
  const up = d.upper;
  const down = d.lower;
  up.visible = down.visible = t > 17;
  up.scale.set(size);
  down.scale.copyFrom(up.scale);
  up.position.set(x + size * 58, y + size * 3);
  down.position.copyFrom(up.position);
  up.rotation = angle - gap;
  down.rotation = angle + gap * 0.86;
}

/** The singer loses her teeth on the high note. They keep singing all by themselves. */
export function choirPractice(d: Chapel, t: number) {
  const entrance = ease.outCubic(t / 24);
  const puff = Math.abs(Math.sin(t * 0.105));
  const reach = ease.outCubic((t - 23) / 40);
  const rebound = ease.inOutQuad((t - 57) / 38);
  const dive = ease.inCubic((t - 142) / 48);
  const exit = ease.inQuad((t - 241) / 51);
  const soloX = -158 - d.edge * (1 - entrance);
  const soloY = -19 + 6 * Math.sin(t * 0.16) - 180 * exit;
  stuntPicture(
    d.choir,
    soloX,
    soloY,
    176 + 31 * puff,
    -0.11 + 0.21 * puff,
    1.05 - 0.14 * puff,
  );
  const x =
    soloX + 46 + (243 * reach - 214 * rebound + 196 * dive) + exit * d.edge;
  const y =
    soloY -
    19 -
    69 * Math.sin(reach * Math.PI) +
    65 * rebound +
    (78 + d.drop) * dive -
    114 * exit;
  jaw(d, t, x, y);
  const crunch = ease.outQuad((t - 190) / 8);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const blow = NOTES[i] ?? 0;
    const float = ease.outCubic((t - blow) / 27);
    const pop = ease.inQuad((t - 204 - i * 4) / 53);
    d.pews[i]?.carry(
      x + side * (44 + pop * 212),
      y + 58 * (1 - float) + 13 * Math.floor(i / 2) - 187 * pop,
      (63 - 37 * crunch) * (1 - pop),
      0.27 * side + pop * 6.3,
      28,
      86,
      1 + 1.25 * crunch,
    );
  }
  d.spray.burst(t - 190, x, y, 0.73, -38);
  chorus(d, t, soloX + 65, soloY - 20, 1.16);
}
