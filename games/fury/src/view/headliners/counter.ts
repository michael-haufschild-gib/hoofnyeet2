import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCues } from '../../audio/player';
import type { Side } from '../../sim/types/types';
import { flungActor, type Remains } from '../players/fall';
import type { Acts } from '../gear/acts';
import type { Headliner } from './headliner';

/** Travel from the end of shoe compression to the barrel's recoil. */
export const COUNTER_FLIGHT = 0.15;
const DUST = 0.17;

type Ring = {
  extras: Acts;
  cues: Pick<FuryCues, 'play'>;
  press?: { bite(owner: Headliner, side: Side, impact: number): void };
};

class Counter extends Container {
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

/** Follow the struck joint through a moving lunge, a side change or a final bow. */
export function sendItBack(
  show: Ring,
  body: Remains,
  owner: Headliner,
  side: Side,
) {
  const layer = new Counter({ label: 'counter round' });
  const stripe = layer.addChild(streak());
  const { receipt } = body;
  const impact = owner.costume.impact;
  const shot = layer.addChild(receipt?.flight ?? flungActor(body));
  shot.label = 'riposte';
  const star = layer.addChild(crumbs(body.blood));
  const { x, y, rotation } = shot;
  const sx = shot.scale.x;
  const sy = shot.scale.y;
  const aim = new Point();
  const hit = new Point(x, y);
  show.extras.play(COUNTER_FLIGHT + DUST, layer, (k) => {
    const age = k * (COUNTER_FLIGHT + DUST);
    const t = ease.linear(age / COUNTER_FLIGHT);
    const out = ease.linear((age - COUNTER_FLIGHT) / DUST);
    if (!owner.view.destroyed) {
      owner.aim(aim);
      layer.toLocal(aim, owner.view, hit);
    }
    const dx = hit.x - x;
    const dy = hit.y - y;
    const lift = Math.min(172, Math.abs(dx) * 0.9 + 112);
    const rise = lift * t * (1 - t);
    shot.position.set(x + dx * t, y + dy * t - rise);
    shot.rotation = rotation + side * t * Math.PI * 2;
    const crush = ease.outCubic(out * 2);
    shot.scale.set(sx * (1 - crush), sy * (1 + 0.29 * crush));
    shot.alpha = 1 - crush;
    stripe.visible = out === 0;
    stripe.position.copyFrom(shot.position);
    stripe.rotation = Math.atan2(dy - lift * (1 - 2 * t), dx);
    stripe.scale.x = Math.min(98, Math.hypot(dx, dy) * t) * 0.92;
    star.position.copyFrom(hit);
    star.visible = out > 0;
    star.scale.set(0.42 + 0.9 * crush);
    star.rotation = side * (0.2 + 0.51 * out);
    star.alpha = 1 - ease.smoothstep(out);
  });
  show.extras.after(COUNTER_FLIGHT, () => {
    if (!owner.view.destroyed) {
      owner.mounted?.counter(impact, receipt?.wax);
      show.press?.bite(owner, side, impact);
    }
    show.cues.play('smack', 0.82);
  });
}
