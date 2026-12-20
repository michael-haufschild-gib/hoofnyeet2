import { type Container, Graphics } from 'pixi.js';
import { RidgeFrame } from './ridge';
import { ease } from '../../../../../../packages/core/src/index';
import type { ActorId } from '../../../sim/content/roster';
import type { FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { MidwayWreck } from '../midway/wreck';
import { BoneQuake } from '../encore/bone-quake';
import { CurtainBell } from '../encore/bell';
import { NightShift } from '../encore/night-shift';
import { StickyWheel } from './wheel';
import { BassDrum } from './drum';
import { PaperJam } from './copier';

const LAST = { offset: 0.36, foot: 112, room: 238, shadow: 0 };
const MARKS = {
  jurassic: LAST,
  opera: LAST,
  clock: LAST,
  candy: { offset: 0.414, foot: 112, room: 238, shadow: 162 },
  carnival: { offset: 0.33, foot: 106, room: 266, shadow: 92 },
  office: { offset: 0.36, foot: 106, room: 266, shadow: 129 },
} as const;

type World = keyof typeof MARKS;

function book(scene: World, stage: RidgeFrame, art: FuryArt) {
  switch (scene) {
    case 'candy':
      return new StickyWheel(stage, art);
    case 'carnival':
      return new BassDrum(stage, art);
    case 'office':
      return new PaperJam(stage, art);
    case 'jurassic':
      return new BoneQuake(stage, art);
    case 'opera':
      return new CurtainBell(stage, art);
    case 'clock':
      return new NightShift(stage, art);
  }
}

/** A single contraption on the near ridge, between the mirrored paintings and the stands. */
export class Showground extends RidgeFrame {
  private readonly machine;
  private readonly ridge: Container | null;
  private readonly damage = new MidwayWreck();
  private centre = 0;
  private leaving = 0;
  private clock = 0;
  private ready: number | null = null;
  private readonly scene: World;
  constructor(scene: World, art: FuryArt) {
    super();
    this.scene = scene;
    const span = MARKS[scene].shadow;
    if (span > 0)
      this.view.addChild(
        new Graphics()
          .ellipse(0, 98, span, 7)
          .fill({ color: 0x311325, alpha: 0.38 }),
      );
    this.machine = book(scene, this, art);
    this.ridge = 'ridge' in this.machine ? this.machine.ridge : null;
    if (this.ridge) this.view.addChild(this.ridge);
    this.view.once('destroyed', () => {
      if (this.ridge && !this.ridge.destroyed)
        this.ridge.destroy({ children: true, context: true });
      if (!this.flight.destroyed)
        this.flight.destroy({ children: true, context: true });
    });
  }

  /** Leave the middle of a wide stage to the announcer and the sign's corner free on phones. */
  fit(width: number, ground: number, lane: number) {
    const zoom = (ground - lane) / 170;
    const tall = lane > width * 0.46;
    const { room, offset, foot } = MARKS[this.scene];
    const scale = Math.min(width / 540, lane / room, zoom * 1.14);
    this.centre = width * (tall ? 0.59 : offset);
    const rest = lane - scale * foot;
    this.view.position.set(this.centre, rest);
    this.view.scale.set(scale);
    this.left = -this.centre / scale;
    this.right = (width - this.centre) / scale;
    this.floor = (ground - rest) / scale;
    this.roof = -rest / scale;
  }

  /** The first paid special and a boss wound in the same frame share one collision. */
  wreck(seconds: number) {
    this.ready ??=
      seconds + ('windup' in this.machine ? this.machine.windup : 0.52);
    this.damage.begin(seconds);
  }

  /** Every paid hoof turns the drum or earns a separate print, including simultaneous inputs. */
  kick(seconds: number, side: Side) {
    this.damage.kick(seconds, side);
    if (this.ready !== null && this.machine instanceof PaperJam)
      this.machine.print(seconds, side);
  }

  private runway(world: Container) {
    if (this.flight.parent) return;
    world.addChildAt(this.flight, Math.max(0, world.children.length - 1));
  }

  /** The last three ridges pass in front of the rising Sun. Carry them out of frame before the next sky dissolves in. */
  private rollPast(s: FuryState, world: Container) {
    if (!this.ridge) return;
    if (this.ridge.parent === this.view) world.addChildAt(this.ridge, 0);
    if (s.phase === 'travel')
      this.leaving = ease.smoothstep((s.time - s.since) / 1.57);
  }

  /** A live rival owns its entrance. Wait for its opening round before sending in the scenery. */
  rivals(
    s: FuryState,
    find: (uid: number) => Container | null,
    world: Container,
    crowd: RidgeFrame['crowd'],
  ) {
    this.rollPast(s, world);
    if (this.machine instanceof StickyWheel) this.machine.watch(s);
    if (this.ready === null || this.clock < this.ready || s.phase !== 'boss')
      return;
    if (!('track' in this.machine)) return;
    for (const e of s.enemies) {
      if (e.actor !== this.machine.actor || e.count === 0 || e.kind !== 'boss')
        continue;
      const body = find(e.uid);
      if (!body) return;
      this.runway(world);
      this.crowd = crowd;
      this.machine.track(this.clock, body, e);
      return;
    }
  }

  /** Keep the real moving lid in play until impact. Ordinary exits retain their own timing. */
  finish(actor: ActorId, body: Container, world: Container) {
    if (actor !== this.machine.actor) return;
    this.runway(world);
    this.wreck(this.clock);
    const wait = Math.max(0, (this.ready ?? this.clock) - this.clock);
    return this.machine.finish(this.clock + wait, body) + wait;
  }

  /** A stolen wig must not fly out of the judge a second time with the other loose parts. */
  get kept() {
    return this.machine instanceof PaperJam ? this.machine.chair.kept : null;
  }

  /** Only one physical machine rides past a join, so a mirrored sky never doubles the launch. @hot */
  frame(shift: number, seconds: number, fade: number) {
    this.clock = seconds;
    const t = seconds - fade;
    this.flight.visible = this.view.visible = t >= 0 && this.leaving < 1;
    if (this.ridge) this.ridge.visible = this.view.visible;
    if (!this.view.visible) return;
    this.view.alpha = fade > 0 ? ease.smoothstep(t / 0.26) : 1;
    this.flight.alpha = this.view.alpha;
    const roll =
      this.leaving * (this.right - this.left + 110) * this.view.scale.x;
    this.view.x = this.centre + shift - roll;
    const parent = this.flight.parent ?? this.ridge?.parent;
    if (parent && parent !== this.view) {
      this.align(parent, this.ridge);
      if (this.ridge) this.ridge.alpha = this.view.alpha;
    }
    this.machine.frame(t, this.damage.sample(seconds), seconds);
  }
}
