import { Container, Point, type Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { RidgeFrame } from './ridge';

const SPIN = 0.84;
const SLIP = 0.154;

/** The bailiff's wheel grabs the paperwork, the seat swivels, the wig carries straight on. */
export class SwivelChair {
  readonly bearing = new Point();
  private readonly release = new Point();
  private readonly stage;
  private readonly hat: Sprite;
  private judge: Container | null = null;
  private seat: Container | null = null;
  private wig: Container | null = null;
  private began: number | null = null;
  private face = 1;
  private size = 1;
  ready: number | null = null;
  kept: Texture | null = null;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    const page = art.headliner('officeGoose');
    const crown = page[3];
    if (!crown) throw new Error('Missing wig');
    this.hat = stage.flight.addChild(pictureOf(crown, 134));
    this.hat.label = 'purloined wig';
    this.hat.visible = false;
  }

  /** Hold the same three slots right through a bullet-time recoil and lift into the exit layer. */
  track(seconds: number, body: Container) {
    if (this.ready !== null) return;
    this.judge = body.getChildByLabel('judge');
    this.wig = body.getChildByLabel('wig', true);
    this.seat = body.getChildByLabel('seat', true);
    this.ready = seconds;
  }

  /** Synchronise with the leading edge of a sheet, even when several arrive together. */
  catch(at: number) {
    this.began ??= at;
  }

  /** The seat and its wheels come around together, covering the rider for the back half of a turn. @hot */
  private spin(t: number, judge: Container, seat: Container) {
    const u = ease.linear(t / SPIN);
    const arc = midwayArc(u, 1);
    const theta = ease.inOutQuad(u) * Math.PI * 4;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    judge.scale.x = (c < 0 ? -1 : 1) * (0.29 + 0.71 * Math.abs(c));
    judge.rotation = arc * 0.17 * s;
    judge.x = -21 * arc * s;
    seat.zIndex = c < 0 ? 7 : 0;
  }

  /** Catch the launched wig on the copied rump. The rider stays bald for the rest of the bout. @hot */
  private theft(t: number, rump: Container) {
    const wig = this.wig;
    if (!this.kept && wig && !wig.destroyed) {
      this.stage.locate(this.release, wig, 0, 0);
      this.stage.release(this.release);
      this.face = this.release.x > 0 ? -1 : 1;
      this.size = this.stage.front * (this.judge?.parent?.scale.y ?? 1);
      wig.renderable = false;
      this.kept = this.hat.texture;
    }
    if (!this.kept) return;
    this.release.copyFrom(this.stage.contact);
    this.hat.visible = true;
    const u = ease.linear(t / 0.69);
    const height = Math.max(
      14,
      Math.min(this.release.y - this.stage.roof - 92, 105),
    );
    const { x, y } = this.release;
    const scale =
      (134 * this.size * (1 - u) + 87 * u) / this.hat.texture.height;
    this.hat.position.set(
      x + (rump.x - x) * u,
      y + (rump.y - y - 14) * u - height * midwayArc(u, 1),
    );
    this.hat.rotation = this.face * (u * 2 * Math.PI) + u * rump.rotation;
    this.hat.scale.set(scale);
    if (u > 0.82 && this.hat.parent !== this.stage.view)
      this.stage.view.addChild(this.hat);
  }

  /** @hot */
  frame(seconds: number, rump: Container) {
    const judge = this.judge;
    const seat = this.seat;
    const t = this.began === null ? -1 : seconds - this.began;
    if (judge && !judge.destroyed && seat && !seat.destroyed) {
      if (t >= 0 && (t <= SPIN || judge.scale.x !== 1))
        this.spin(t, judge, seat);
      this.stage.locate(this.bearing, seat, 0, 45);
    }
    if (t >= SLIP) this.theft(t - SLIP, rump);
  }
}
