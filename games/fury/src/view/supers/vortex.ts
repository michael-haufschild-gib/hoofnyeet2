import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import { SWEEP_TIME } from '../../sim/combat/supers';
import { Inquest } from './inquest';
import { Singularity } from '../fx/singularity';
import { unitAt, Weapon, type Theatre, type Victim } from './weapon';

// A latecomer can still enter on the very last tick of the sweep.
const CRUSH = SWEEP_TIME + 0.1;
const AFTER = 0.32;

/** The black hole pulls the front rank into orbit and spits the whole queue back as jam. */
export class Vortex extends Weapon {
  private readonly hole = new Singularity();
  private readonly claims;
  private readonly boss;
  private readonly eaten: number[] = [];
  private burped = false;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.claims = new Inquest(on);
    this.boss = on.cast.fillsWing(side);
    this.view.addChild(this.claims.view, this.hole.view);
    on.arena.flyby.swallow(this.hole.view, side);
    this.hole.view.visible = false;
    on.cues.play('vortex-open');
    on.stage.shake(0.36);
  }

  private get centre() {
    // A low ceiling puts the usual orbit right behind the boss's eyes.
    if (this.boss && !this.on.stage.layout.portrait) return this.side * 60;
    return this.side * Math.min(316, this.span * 0.55);
  }

  private get high() {
    return -Math.min(241, this.sky * 0.57);
  }

  /** The side whose winnings come back with the bodies. */
  get swallowed() {
    return this.burped ? 0 : this.side;
  }

  reach(_x: number, index: number) {
    return Math.min(CRUSH, Math.max(this.age + 0.36, 0.58 + index * 0.083));
  }

  /** Turn the body along its falling radius. Faster differential pull at the feet draws out the joints. */
  override doom(victim: Victim, k: number) {
    const cx = this.centre,
      cy = this.high;
    const dx = victim.x - cx,
      dy = victim.y - cy;
    const depth = k * k;
    const twist = (3.26 + (victim.index % 4) * 0.35) * k * depth;
    const angle = this.side * twist * (dx * this.side > 54 ? 1 : -1);
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const radius = (1 - depth) * (1 - depth * 0.52);
    victim.sprite.position.set(
      cx + (dx * cos - dy * sin) * radius,
      cy + (dy * cos + dx * sin) * radius,
    );
    const align = ease.smoothstep(k * 2);
    victim.sprite.rotation =
      angle + Math.atan2(-dx, dy) * align + victim.startAngle * (1 - align);
    const stretch = ease.smoothstep((k - 0.13) * 1.5);
    const swallow = 1 - ease.smoothstep((k - 0.71) / 0.29);
    this.claims.pry(this.on, victim, k, this.age);
    victim.sprite.scale.set(
      victim.sx * (1 - stretch * 0.88) * swallow,
      victim.sy * (1 + 1.1 * stretch) * swallow,
    );
  }

  override finish(victim: Victim) {
    this.claims.file(victim);
    this.eaten.push(victim.blood);
    if (this.eaten.length % 3 === 1) this.on.cues.play('vortex-suck');
  }

  /** The pivot stays in world space until the returning splash reaches the lens. */
  private burp() {
    this.burped = true;
    const { gore, ink, stage, cues, arena } = this.on;
    const cx = this.centre;
    const y = this.high;
    arena.flyby.release(stage.layout);
    const back = -this.side;
    for (let i = 0; i < Math.min(12, this.eaten.length); i++) {
      const blood = this.eaten[i] ?? 0xc81e2e;
      gore.spray(cx, y, blood, 28, back, 1.6);
      gore.giblets(cx, y, blood, 3, back);
      arena.crowd.splash(cx + back * 200, blood, 0.5);
    }
    if (this.eaten.length)
      gore.onSmack(cx * 0.4, -160, this.eaten[0] ?? 0xc81e2e);
    const at = unitAt(this.on, cx, y);
    ink.shock(at.x, at.y, 1.8);
    ink.flash(0.45);
    ink.impact(0.07);
    stage.shake(0.9);
    cues.play('vortex-belch');
  }

  step() {
    const { age, hole } = this;
    const opening = ease.smoothstep(age / 0.21);
    const crush = ease.smoothstep((age - CRUSH + 0.22) / 0.22);
    const radius =
      Math.min(73, this.sky * 0.18, this.span * 0.169) *
      opening *
      (1 - 0.87 * crush);
    hole.view.position.set(this.centre, this.high);
    hole.view.rotation = this.side * (-0.28 + 0.16 * opening + 0.15 * crush);
    hole.view.visible = age < CRUSH;
    hole.spin(age, radius, crush, this.on.stage.layout.zoom);
    this.claims.collect(this.on, age);
    if (!hole.view.visible && !this.burped) this.burp();
    const active = this.claims.frame(
      age,
      age - CRUSH,
      this.centre,
      this.high,
      this.on.stage.layout,
      this.side,
    );
    return active || age < CRUSH + AFTER;
  }

  override dispose() {
    this.on.arena.flyby.sever(this.hole.view);
    super.dispose();
  }
}
