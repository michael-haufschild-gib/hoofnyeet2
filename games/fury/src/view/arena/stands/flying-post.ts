import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { DRIVE_SPEED, DRIVE_SPAN, STEP } from '../../../sim/tuning';
import type { FuryEvent, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { flungActor, type Remains } from '../../players/fall';
import { laneDepth, laneRise } from '../../players/runway';

type Killed = Extract<FuryEvent, { type: 'kill' }>;
type Bowled = Extract<FuryEvent, { type: 'bowled' }>;

interface Passenger {
  uid: number;
  at: number;
  carried: {
    skin: Remains;
    view: Container;
    width: number;
    height: number;
  } | null;
}

const RUN = DRIVE_SPAN / DRIVE_SPEED;

/** One broken post per side. The paint starts moving on the same tick as the drive,
 * then picks up each actual body as its contact pose lets go.
 */
export class FlyingPost {
  private readonly layer = new Container({ label: 'bowling party' });
  private readonly tip = new Container({ label: 'runaway plank' });
  private readonly bone: Sprite;
  private readonly snap: Sprite;
  private readonly timber = new Sprite();
  private readonly passengers: Passenger[] = [];
  private id = -1;
  private side: Side = 1;
  private at = 0;
  private from = 0;
  private hit = 0;
  private left = RUN;

  constructor(fx: Container, art: FuryArt) {
    this.bone = pictureOf(art.common('sprites/bone'), 18);
    this.snap = pictureOf(art.common('carnage/splat'), 27);
    this.bone.position.set(-13, 0);
    this.bone.rotation = 1.14;
    this.snap.x = -31;
    this.timber.anchor.set(0.98, 0.5);
    this.tip.addChild(this.timber, this.bone, this.snap);
    this.layer.addChild(this.tip);
    fx.addChild(this.layer);
    this.clear();
  }

  /** End the flight before its actors' textures can be unloaded. */
  clear() {
    for (const place of this.passengers)
      place.carried?.view.destroy({ children: true });
    this.passengers.length = 0;
    this.tip.visible = false;
    this.layer.visible = false;
    this.id = -1;
  }

  /** The victim is the leading edge of the missile. Its rail trails back toward the hoof. */
  launch(rail: Texture, ev: Killed, time: number) {
    this.clear();
    this.id = ev.uid;
    this.side = ev.side;
    this.from = Math.abs(ev.x) - 1;
    this.at = time - STEP;
    this.hit = time;
    this.left = RUN;
    this.passengers.push({ uid: ev.uid, at: time, carried: null });
    this.timber.texture = rail;
    this.timber.setSize(101, 24);
    this.layer.visible = true;
    this.tip.visible = true;
  }

  /** The post buckles even when the second body is a surviving tank. */
  fold(ev: Bowled, time: number, killed: boolean) {
    if (this.id !== ev.source) return;
    this.hit = time;
    if (ev.chain === 3) this.left = time - this.at;
    if (killed) this.passengers.push({ uid: ev.uid, at: time, carried: null });
  }

  /** Give the mill this drive's exact pin, leaving the real bodies on it. */
  wheel(uid: number) {
    if (this.id !== uid) return null;
    this.tip.visible = false;
    return this.tip;
  }

  /** Pin the struck rig to its own impact, including on frames spanning several collisions. */
  take(uid: number, skin: Remains) {
    for (const place of this.passengers) {
      if (place.uid !== uid || place.carried) continue;
      const view = flungActor(skin);
      this.layer.addChildAt(view, 0);
      place.carried = { skin, view, width: view.scale.x, height: view.scale.y };
      return true;
    }
    return false;
  }

  private bend(
    p: Passenger,
    i: number,
    time: number,
    lift: number,
    punch: number,
  ) {
    const body = p.carried;
    if (!body) return;
    const { skin, view, width, height } = body;
    const age = time - p.at;
    const k = ease.outQuad((age - 0.05) / 0.072);
    const x = this.tip.x - this.side * (56 - i * 21);
    const y = this.tip.y + 6 - i * 14;
    const roll = lift * (i % 2 === 0 ? 10 : -16);
    const squash = 0.31 * punch + 0.13 * k;
    skin.player?.flail(age * 4 + i * 0.33);
    view.position.set(skin.x + (x - skin.x) * k, skin.y + (y - skin.y) * k);
    view.scale.set(width * (1 - squash), height * (1 + squash * 0.51));
    view.rotation =
      (skin.rotation ?? 0) * (1 - k) +
      this.side * k * (roll + 0.65 - i * 0.58 + 0.46 * punch);
  }

  /** Follow the bent lane until the final contact, then cartwheel over the queue. */
  pose(time: number, span: number) {
    if (this.id < 0) return;
    const age = time - this.at;
    const lift = Math.max(0, age - this.left);
    const d = this.from + DRIVE_SPEED * Math.min(age, this.left);
    const depth = laneDepth(span, d);
    const x = d - depth + DRIVE_SPEED * lift;
    if (x > span + 210 || age > 0.95) return this.clear();
    const punch = 1 - ease.outCubic((time - this.hit) / 0.11);
    this.tip.position.set(
      this.side * x,
      -50 - laneRise(depth) - lift * (1000 - 700 * lift),
    );
    this.tip.scale.set(this.side * (1 - punch * 0.24), 1 + punch * 0.63);
    this.tip.rotation = this.side * (0.2 * punch - 0.08 - 8 * lift);
    this.snap.rotation = 0.32 + 0.65 * punch;
    for (let i = 0; i < this.passengers.length; i++) {
      const p = this.passengers[i];
      if (p) this.bend(p, i, time, lift, punch);
    }
  }
}
