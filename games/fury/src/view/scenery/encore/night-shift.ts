import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Enemy } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import type { RidgeFrame } from '../showground/ridge';
import { ventImpulse } from '../vents/marks';
import { Escapement } from './escapement';

const FIRST = 0.48;
const SECOND = 0.82;
const NOVA = 0.257;

/** Bacon and eye. The axle under the tiny dish is the same pin that throws the Sun's live ammo. */
export class NightShift {
  readonly actor = 'sun';
  readonly ridge = new Container({ label: 'clock queue' });
  private readonly tray = new Container({ label: 'hot plate' });
  private readonly belt;
  private readonly stage;
  private readonly egg;
  private readonly rasher;
  private readonly shadow;
  private readonly tip = new Point();
  private readonly axle = new Point();
  private readonly blaze = new Point();
  private frying: Container | null = null;
  private orb: Container | null = null;
  private shift: number | null = null;
  private flip: number | null = null;
  private flash: number | null = null;
  private health = 0;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    this.belt = new Escapement(stage, this.ridge, art);
    stage.flight.addChild(this.tray);
    this.shadow = stuntProp(art, 'lastbell', this.tray, 10, 57, 'extra crispy');
    this.egg = stuntProp(art, 'lastbell', this.tray, 9, 85, 'eye over easy');
    this.rasher = stuntProp(
      art,
      'lastbell',
      this.tray,
      10,
      62,
      'second helping',
    );
    this.tray.visible = false;
  }

  private findPan(seconds: number, body: Container) {
    if (this.shift !== null) return;
    const pan = body.getChildByLabel('pan', true);
    const sun = body.getChildByLabel('solar-disc', true);
    if (!pan || !sun) return;
    this.frying = pan;
    this.orb = sun;
    this.shift = seconds;
  }

  /** Damage tosses the meal. It has to land before another flip can start. */
  track(seconds: number, body: Container, e: Enemy) {
    this.findPan(seconds, body);
    const last = this.flip ?? -1;
    if (e.hp < this.health && seconds - last > 0.36) this.flip = seconds;
    this.health = e.hp;
  }

  /** Keep the skillet alive until the hole opens, even for an early return. */
  finish(seconds: number, body: Container) {
    this.findPan(seconds - SECOND, body);
    this.flash = seconds;
    return NOVA + 0.037;
  }

  /** Sample both ends. A mirrored arm can turn through the whole charge away from the camera. @hot */
  private aim() {
    const pan = this.frying;
    const sphere = this.orb;
    if (!pan || !sphere || pan.destroyed || sphere.destroyed) return;
    this.stage.locate(this.axle, pan, 87, -14);
    this.stage.locate(this.tip, pan, 135, -14);
    this.stage.locate(this.blaze, sphere, 0, 0);
  }

  /** @hot */
  private skillet(launch: number) {
    const dx = this.tip.x - this.axle.x;
    const dy = this.tip.y - this.axle.y;
    const angle = Math.atan2(dy * (dx < 0 ? -1 : 1), Math.abs(dx));
    const size = Math.hypot(dx, dy) / 48;
    const lift = midwayArc(launch, 1);
    const width = Math.max(0.29, size) * (1 + 1.2 * lift);
    this.tray.position.set(
      this.axle.x + (this.blaze.x - this.axle.x) * launch,
      this.axle.y + (this.blaze.y - this.axle.y) * launch - lift * 78,
    );
    this.tray.scale.set(width);
    this.tray.rotation = angle * (1 - launch);
  }

  /** @hot */
  private fry(
    age: number,
    seconds: number,
    launch: number,
    w: MidwayWreck | null,
  ) {
    const pitch = this.flip === null ? -1 : seconds - this.flip;
    const across = ease.linear(pitch / 0.36);
    const high = midwayArc(across, 1);
    const first = age - FIRST;
    const second = age - SECOND;
    const beat = (w?.lift ?? 0) * 6;
    const slap =
      ventImpulse(first, -0.01, 0.048, 0.19) +
      ventImpulse(second, -0.01, 0.056, 0.23);
    const thrown = high * 66 + beat + 9 * Math.sin(launch * Math.PI);
    const turns = Math.PI * 2 * (across + launch);
    this.egg.visible = first >= 0 && launch < 1;
    this.shadow.visible = this.rasher.visible = second >= 0 && launch < 1;
    const yaw = Math.sin(7 * seconds);
    this.egg.position.set(-8, -11 - thrown + 10 * slap);
    this.egg.scale.set(0.59 + 0.12 * slap, 0.59 - 0.35 * slap);
    this.egg.rotation = turns + 0.057 * yaw;
    this.rasher.position.set(26 + launch * 16, -19 - 0.8 * thrown + 13 * slap);
    this.rasher.rotation = 0.97 + 0.26 * yaw - turns;
    this.shadow.position.set(17, -29 - thrown + 18 * slap);
    this.shadow.rotation = 0.53 - 0.22 * yaw + turns;
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const elapsed = this.shift === null ? -1 : seconds - this.shift;
    const lift = this.flash === null ? -1 : seconds - this.flash;
    const launch = ease.linear(lift / NOVA);
    const first = ease.linear(elapsed / FIRST);
    const second = ease.linear((elapsed - SECOND + FIRST) / FIRST);
    this.tray.visible = elapsed >= 0 && launch < 1;
    if (this.tray.visible) {
      this.aim();
      this.skillet(launch);
    }
    this.fry(elapsed, seconds, launch, w);
    this.belt.drive(t, w, this.tray, first, second);
  }
}
