import { Container, Point, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import { ventImpulse } from '../vents/marks';
import { Conveyor } from './conveyor';
import type { RidgeFrame } from './ridge';

const TURN = Math.PI * 2;
const DEPART = 0.157;
const FLIGHT = 0.324;

class Dentures {
  private readonly teeth: Sprite[] = [];
  private readonly stage;
  private readonly back = new Point();
  private hit = 0;
  private spent = false;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    for (let i = 0; i < 11; i++) {
      const tooth =
        i % 2
          ? stage.flight.addChild(pictureOf(art.common('carnage/tooth'), 19))
          : stuntProp(art, 'wrecks', stage.flight, 2, 29, 'icing molar');
      this.teeth.push(tooth);
      tooth.visible = false;
    }
  }

  /** Hit the same fans even when a hitch skips an entire landing. @hot */
  private land(i: number, x: number, y: number) {
    const mask = 1 << i;
    const world = this.stage.flight.parent;
    if ((this.hit & mask) !== 0 || !world) return;
    this.hit |= mask;
    this.back.set(x, y);
    world.toLocal(this.back, this.stage.view, this.back);
    const at = this.back.x;
    if (i % 4 === 0) this.stage.crowd?.knock(at, at < 0 ? -1 : 1);
    else this.stage.crowd?.cheer(at);
  }

  /** The first row catches the short teeth. The large ones clear the pony on a higher arc. @hot */
  frame(age: number, source: Point) {
    if (this.spent) return;
    for (let i = 0; i < this.teeth.length; i++) {
      const tooth = this.teeth[i];
      if (tooth) this.arc(tooth, i, age, source);
    }
    this.spent = age >= 0.85;
  }

  /** @hot */
  private arc(tooth: Sprite, i: number, age: number, source: Point) {
    const { left, right, roof, floor, front, view } = this.stage;
    const y = floor - 70 * front;
    const u = (age - i * 0.006) / (0.51 + 0.063 * (i % 5));
    const x = left + (right - left) * (0.09 + 0.082 * ((i * 7) % 11));
    if (u >= 1) this.land(i, x, y);
    tooth.visible = u >= 0 && u < 1;
    if (!tooth.visible) return;
    if (u > 0.71 && tooth.parent !== view) view.addChild(tooth);
    const high = Math.max(
      48,
      Math.min(source.y - roof - 33, 128 + (i % 4) * 36),
    );
    tooth.position.set(
      source.x + (x - source.x) * u,
      source.y + (y - source.y) * u * u - high * midwayArc(u, 1),
    );
    tooth.rotation = u * (i % 2 ? -10 : 13);
  }
}

/** The ball follows both gums through the lunge. The snap throws the wheels and the teeth apart. */
export class StickyWheel {
  readonly actor = 'jaws';
  private readonly stage;
  private readonly belt;
  private readonly teeth;
  private readonly high = new Point();
  private readonly low = new Point();
  private readonly bite = new Point();
  private top: Container | null = null;
  private jaw: Container | null = null;
  private fling: number | null = null;
  private snap: number | null = null;
  private released = false;
  private reach = 1;
  private spin = 1;
  private loadedAngle = 0;
  private glance = 0;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    this.belt = new Conveyor(stage.view, art);
    this.teeth = new Dentures(stage, art);
  }

  /** Only the first arc carries the strongman. A perch swap cannot replay his bite. */
  watch(s: FuryState) {
    this.glance = 0;
    if (s.phase !== 'boss' || this.fling !== null) return;
    for (const e of s.enemies) {
      if (e.actor !== this.actor || e.kind !== 'boss') continue;
      const arc = e.path;
      if (e.count === 0 && arc.type === 'arc')
        this.glance = e.side * ease.linear((s.time - arc.at) / arc.span);
      return;
    }
  }

  private aim(seconds: number, body: Container) {
    this.top = body.getChildByLabel('upper', true);
    this.jaw = body.getChildByLabel('lower', true);
    this.fling = seconds;
    this.spin = body.x < 0 ? -1 : 1;
    this.loadedAngle = Math.round(this.belt.wheel.rotation / TURN) * TURN;
  }

  /** A premature kick can stop the bite. Use the next charge if it never reached the loaded ring. */
  track(seconds: number, body: Container, e: Enemy) {
    if (this.fling === null) this.aim(seconds, body);
    if (this.snap !== null || this.fling === null) return;
    if (seconds - this.fling < DEPART + FLIGHT) return;
    if (e.path.type === 'lunge' && e.d < 180) this.snap = seconds;
  }

  /** A lethal return can arrive before the first charge. Give it the same bite. */
  finish(seconds: number, body: Container) {
    if (this.fling === null) this.aim(seconds, body);
    if (this.snap !== null) return 0.155;
    this.snap = Math.max(
      seconds,
      (this.fling ?? seconds) + DEPART + FLIGHT + 0.07,
    );
    return this.snap - seconds + 0.158;
  }

  /** Fangs overlap at the tip. Use a point a third of the way back from the cutting edge. @hot */
  private clamp() {
    const top = this.top;
    const jaw = this.jaw;
    if (!top || !jaw || top.destroyed || jaw.destroyed) return;
    this.stage.locate(this.high, top, -101, 10);
    this.stage.locate(this.low, jaw, -101, -9);
    this.bite.set(
      (this.high.x + this.low.x) * 0.5,
      (this.high.y + this.low.y) * 0.5,
    );
    this.reach = this.stage.front * (top.parent?.parent?.scale.y ?? 1);
  }

  /** A second arc returns the occupied ring to the belt. Teeth keep their own release point. @hot */
  private catapult(age: number, crunch: number) {
    const wheel = this.belt.wheel;
    if (this.released) this.bite.copyFrom(this.stage.contact);
    else this.clamp();
    const squeeze = ventImpulse(crunch, 0, 0.055, 0.188);
    const launch = ease.linear((age - DEPART) / FLIGHT);
    const away = ease.linear((crunch - 0.055) / 0.612);
    const perched = launch * (1 - away);
    const flight = midwayArc(launch, 1) + midwayArc(away, 1);
    if (crunch >= 0 && !this.released) {
      this.stage.release(this.bite);
      this.released = true;
    }
    const x = wheel.x + (this.bite.x - wheel.x) * perched;
    const y = wheel.y + (this.bite.y - wheel.y) * perched;
    const clearance = Math.max(32, Math.min(y - this.stage.roof - 42, 99));
    const h = 1 + (0.57 * this.reach - 1) * perched;
    wheel.position.set(x, y - flight * clearance);
    wheel.rotation +=
      (this.loadedAngle - wheel.rotation) * perched +
      this.spin * TURN * (launch + away);
    wheel.scale.set(h * (1 + 0.36 * squeeze), h * (1 - 0.55 * squeeze));
    const layer = perched > 0.27 ? this.stage.flight : this.stage.view;
    if (wheel.parent !== layer) layer.addChild(wheel);
    if (crunch >= 0) this.teeth.frame(crunch, this.bite);
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const age = this.fling === null ? -1 : seconds - this.fling;
    const crunch = this.snap === null ? -1 : seconds - this.snap;
    this.belt.roll(t, this.stage.left, w, this.glance);
    if (age >= 0) this.catapult(age, crunch);
    this.belt.coat(w, ease.smoothstep(age / DEPART));
  }
}
