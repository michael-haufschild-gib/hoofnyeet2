import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import type { Show } from '../show';
import type { Windmill } from '../scenery/windmill';
import { millPart } from '../scenery/sails';

const ORIGIN = new Point();
const GLIDE = 0.52;
const SHOT = 0.19;

/** Fly the mill's actual chicken onto the back socket, then straight through the speed camera. */
export class SpeedTrap {
  readonly view = new Container({ label: 'chicken cannon', visible: false });
  private readonly target = new Point();
  private readonly from = new Point();
  private readonly mill: Windmill;
  private readonly feathers;
  private born: number | null = null;
  private arrive: number | null = null;
  private kick: number | null = null;
  private smashed = false;

  constructor(art: FuryArt, mill: Windmill) {
    this.mill = mill;
    this.feathers = Array.from({ length: 7 }, (_, i) => {
      const feather = millPart(art, 11);
      feather.visible = false;
      feather.scale.set(0.08 + (i % 4) * 0.033);
      this.view.addChild(feather);
      return feather;
    });
  }

  loose(time: number) {
    if (this.born !== null) return;
    this.born = time;
    this.view.visible = true;
    const { bird, view } = this.mill.hen;
    this.view.toLocal(ORIGIN, bird, this.from);
    view.visible = false;
    this.view.addChild(bird);
  }

  land(time: number) {
    if (this.born === null) return;
    this.arrive ??= Math.max(this.born + 1.01, time + 0.4);
  }

  fire(time: number) {
    if (this.arrive === null) return;
    this.kick ??= Math.max(this.arrive + 0.108, time);
  }

  private fall(show: Show, time: number, age: number) {
    const t = this.arrive === null ? -1 : time - this.arrive;
    const glide = ease.smoothstep(1 + t / GLIDE);
    const soar = ease.outQuad(age / 0.54);
    const { lane, ground, zoom } = show.stage.layout;
    const roof = (lane - ground) / zoom - 79;
    const sweep = 59 * Math.sin(4 * age);
    const x = this.from.x + (sweep - this.from.x) * soar;
    const y =
      this.from.y + (roof + Math.sin(7 * age) * 11 - this.from.y) * soar;
    const bird = this.mill.hen.bird;
    const sit = 1 - ease.outQuad(Math.abs(t) / 0.16);
    const size = 0.19 + 0.088 * soar;
    bird.position.set(
      x + (show.pony.bodyX - x) * glide,
      y + (show.pony.bodyY - 44 - y) * glide,
    );
    bird.rotation =
      0.12 * Math.sin(age * 13) + Math.PI * 2 * (1 - soar) - 0.32 * sit;
    bird.scale.set(size * (1 + 0.26 * sit), size * (1 - sit * 0.33));
  }

  private ricochet(t: number) {
    for (let i = 0; i < this.feathers.length; i++) {
      const feather = this.feathers[i];
      if (!feather) continue;
      const a = i * 2.39;
      const r = (57 + 14 * i) * ease.outQuad(t / 0.56);
      feather.visible = true;
      feather.position.set(
        this.target.x + Math.cos(a) * r,
        this.target.y + Math.sin(a) * r + t * t * 300,
      );
      feather.rotation = a + t * 9;
      feather.alpha = 1 - ease.smoothstep((t - 0.23) / 0.25);
    }
  }

  private shoot(show: Show, t: number) {
    const bird = this.mill.hen.bird;
    const radar = show.arena.radar;
    if (!this.smashed) this.view.toLocal(ORIGIN, radar.head, this.target);
    const k = ease.inQuad(Math.min(1, t / SHOT));
    const rebound = Math.max(0, t - SHOT);
    if (!this.smashed && t >= SHOT) {
      this.smashed = true;
      radar.pluck();
      show.arena.flyby.reel(this.mill.axle);
      show.cues.play('scold-glass');
    }
    const x = show.pony.bodyX;
    const y = show.pony.bodyY - 44;
    const belly = 1 - ease.outQuad(Math.abs(t - SHOT) / 0.12);
    bird.position.set(
      x + (this.target.x - x) * k + rebound * 714,
      y +
        (this.target.y - y) * k -
        26 * Math.sin(k * Math.PI) -
        294 * rebound +
        rebound * rebound * 700,
    );
    bird.rotation = -0.47 * k + 13 * rebound;
    bird.scale.set(0.28 + 0.095 * belly, 0.28 - 0.088 * belly);
    if (this.smashed) this.ricochet(rebound);
    if (rebound > 0.61) this.view.visible = false;
  }

  frame(show: Show, time: number) {
    if (this.born === null || !this.view.visible) return;
    this.mill.hen.flap(time);
    if (this.kick === null || time < this.kick)
      this.fall(show, time, time - this.born);
    else this.shoot(show, time - this.kick);
  }
}
