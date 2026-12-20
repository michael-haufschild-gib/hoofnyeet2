import { Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { Layout } from '../stage';
import type { Show } from '../show';
import type { Headliner } from './headliner';

/** A single inward crush, long hanging recoil and the pressure release before breakup. */
export function brokenPose(
  actor: Headliner,
  time: number,
  side: Side,
  k: number,
  layout: Layout,
) {
  const crunch =
    ease.outCubic(k / 0.12) * (1 - ease.smoothstep((k - 0.28) / 0.28));
  const rip = ease.smoothstep((k - 0.6) / 0.4);
  const view = actor.view;
  // Leave enough headroom for the recoil on wide stages and after rotation.
  const room = layout.ground / layout.zoom;
  const close = Math.min(1, Math.max(0, (458 - room) / 120));
  const fit = 1 - 0.23 * close * ease.outCubic(k * 4);
  view.scale.x *= fit * (1 - crunch * 0.19 + rip * 0.18);
  view.scale.y *= fit * (1 + crunch * 0.11 + rip * 0.05);
  view.rotation += side * (0.12 * crunch + 0.19 * rip);
  view.y -= (37 - 33 * close) * ease.outCubic(k * 1.3) - 13 * rip;
  // Let the face clear the ceiling only after the full recoil reads.
  if (layout.roof) view.y += (23 - view.y) * ease.smoothstep((k - 0.55) / 0.45);
  // The rig hits its pained face quickly, then stays loaded almost to the pop.
  actor.finish(time + 0.09 * ease.outCubic(k / 0.17) + 0.13 * k);
}

function shard(
  g: Graphics,
  angle: number,
  length: number,
  thick: number,
  color: number,
) {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  g.moveTo(26 * x, 26 * y)
    .lineTo(88 * x - y * thick, 88 * y + x * thick)
    .lineTo(length * x, length * y)
    .lineTo(99 * x + y * thick, 99 * y - x * thick)
    .closePath()
    .fill(color);
}

/** A local splash of ink follows the actual actor, behind both the hoof and the face. */
export function lastBurst(show: Show, x: number, y: number, side: Side) {
  const streaks = new Graphics({ label: 'last straw' });
  for (let i = 0; i < 15; i++) {
    const angle = ((i + 0.2) * 2 * Math.PI) / 15;
    const reach = 112 + ((i * 37) % 84);
    shard(streaks, angle, reach, 11, 0x4a1023);
    shard(streaks, angle, reach - 9, 8, i % 3 ? 0xffc01b : 0xff4e2a);
    shard(streaks, angle, reach - 29, 3.5, 0xfff4c5);
  }
  const size = Math.min(1, show.stage.layout.span / 360);
  show.machinery.play(0.67, streaks, (k) => {
    const out = ease.outCubic(k / 0.29);
    const rip = ease.smoothstep((k - 0.68) / 0.32);
    streaks.position.set(x + side * out * 13, y - 24 * out);
    streaks.rotation = side * (out * 0.17 + rip * 0.13);
    streaks.scale.set(size * (0.32 + 0.69 * out + rip * 0.38));
    streaks.alpha = 1 - rip;
  });
}
