import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { TIN_HAT } from '../../cast';
import type { Layout } from '../../stage';
import { pictureOf } from '../../gear/acts';
import { fenceRecoil, RailJoint } from './seating';
import { RailCatch } from './souvenir';

const TOSS = 0.29;

/** A piece of the local fence, complete with a springy bone stanchion and one wedged passenger. */
export class Picket {
  readonly view = new Container({ label: 'picket' });
  readonly load: RailCatch;
  readonly joint = new RailJoint();
  readonly release: { x: number; y: number; side: Side; at: number } = {
    x: 0,
    y: 0,
    side: 1,
    at: -1,
  };
  readonly hook = { x: 0, y: 0 };
  private readonly last = new RailJoint();
  private readonly plank = new Sprite();
  private readonly stain: Sprite;
  private readonly porter = new Sprite();
  private readonly arm: Sprite;
  private readonly melon: Sprite;
  private readonly drip: Sprite;
  side: Side = 1;
  private rank = 0;
  private previous = 0;
  private hit = -9;
  private hat = -9;
  private mounted = 0;
  private pull = -9;
  private whipped = -9;

  constructor(art: FuryArt) {
    this.arm = pictureOf(art.common('sprites/bone'), 19);
    this.load = new RailCatch(art);
    this.stain = pictureOf(art.common('carnage/splat'), 22);
    this.melon = pictureOf(art.get(TIN_HAT), 32);
    this.drip = pictureOf(art.common('carnage/droplet'), 14);
    this.porter.anchor.set(0.5);
    this.plank.anchor.set(0.5, 0.52);
    this.view.addChild(
      this.arm,
      this.porter,
      this.stain,
      this.load.view,
      this.plank,
      this.drip,
      this.melon,
    );
    this.view.visible = false;
  }

  /** A long-lived slot is only dressed in this stop's art while occupied. */
  seat(side: Side, rail: Texture, time: number) {
    this.side = side;
    this.view.visible = true;
    this.view.alpha = 1;
    this.view.scale.set(1);
    this.view.rotation = 0;
    this.rank = 0;
    this.previous = 0;
    this.mounted = time;
    this.pull = -9;
    this.whipped = -9;
    this.hit = -9;
    this.hat = -9;
    this.release.at = -1;
    this.plank.visible = true;
    this.plank.texture = rail;
    this.stain.visible = true;
    this.arm.visible = true;
    this.porter.visible = false;
    this.melon.visible = false;
    this.drip.visible = false;
  }

  /** Two files of stretcher bearers trot in from the edges. */
  carry(texture: Texture, rank: number) {
    this.load.carry();
    this.porter.texture = texture;
    this.porter.visible = true;
    this.rank = rank;
    this.mounted += rank * 0.096;
  }

  /** Reclaim the rung, including any borrowed player rig. */
  clear() {
    this.load.clear();
    this.view.visible = false;
    this.plank.texture = Texture.EMPTY;
    this.porter.texture = Texture.EMPTY;
  }

  /** The front passenger feels the shock first. The next one keeps its hat for another two frames. */
  jolt(time: number, advance: boolean) {
    this.hit = time + this.rank * 0.026;
    this.previous = this.rank;
    if (advance) this.rank++;
    if (this.hit - this.hat > 1.5 && this.rank % 2 === 1) this.hat = this.hit;
  }

  /** The whip takes the hat clean off, even without a paying hit. */
  whip(time: number) {
    this.whipped = time + this.rank * 0.018;
    this.hat = this.whipped;
  }

  /** A dry cast gives the occupied board back to the crowd, behind any fresh hits. */
  retrieve(time: number, rank: number) {
    this.rank = rank;
    this.previous = rank;
    this.pull = time;
    this.hit = -9;
  }

  private trek(time: number, span: number) {
    const k = ease.linear((time - this.mounted) / 0.49);
    const retreat = ease.smoothstep((time - this.mounted - 0.52) / 0.36);
    const hop = Math.sin(k * 32);
    this.joint.x +=
      this.side * (span + 72 - Math.abs(this.joint.x)) * (1 - ease.outBack(k));
    this.joint.y -= hop * 7;
    this.porter.position.set(
      this.side * (10 - retreat * 65),
      43 + hop * 3 + retreat * 67,
    );
    this.porter.setSize(60, 62);
    this.porter.rotation = 0.2 * hop;
    this.porter.visible = retreat < 1;
  }

  private props(time: number, toss: number) {
    const spot = this.joint;
    const load = spot.size;
    this.plank.setSize(spot.width, load * 0.48);
    this.plank.position.set(0, load * 0.33);
    this.plank.rotation = spot.angle;
    this.stain.setSize(load * 1.04, load * 0.39);
    this.stain.y = load * 0.34;
    const deep = Math.min(load * 0.88, -spot.y - load * 0.35 - 24);
    this.arm.position.set(-this.side * 5, load * 0.35 + deep * 0.5);
    this.arm.setSize(Math.max(21, deep), 18);
    this.arm.rotation = 1.25 + spot.angle * 1.4;
    this.arm.visible = deep > 16;
    this.drip.visible = true;
    const drip = (time * 0.83 + this.rank * 0.43) % 1;
    this.drip.position.set(
      -this.side * load * 0.2,
      load * 0.46 + drip * drip * 25,
    );
    this.drip.alpha = 1 - ease.inQuad(drip);
    const age = time - this.hat;
    this.melon.visible = age >= 0 && age < 0.45;
    if (this.melon.visible) {
      const k = age / 0.45;
      this.melon.position.set(
        this.side * (8 + k * 59),
        -load * 0.27 - 228 * k * (1 - k) + 89 * k * k - 16 * toss,
      );
      this.melon.rotation = this.side * (Math.PI * 2 * k + 0.18);
      this.melon.alpha = 1 - ease.inQuad(k);
    }
  }

  /** Keep already earned loads aside while the guard can still spend them. */
  pose(
    layout: Layout,
    time: number,
    bow: number,
    reserved: number,
    scroll: number,
  ) {
    const age = time - this.hit;
    const { joint, side } = this;
    joint.place(layout, side, this.rank, bow);
    if (age < 0.48) {
      this.last.place(layout, side, this.previous, bow);
      joint.buck(this.last, side, age);
    }
    if (this.porter.visible) this.trek(time, layout.span);
    const bounce = ease.linear(age / TOSS);
    const slap = fenceRecoil(time - this.whipped);
    const toss = 4 * bounce * (1 - bounce) + slap;
    const out = 1 - ease.outBack((time - this.pull) / 0.38);
    const raised = reserved + out;
    joint.y -= 39 * raised + Math.abs(slap) * 27;
    joint.x += side * slap * 23 - scroll;
    joint.angle += side * slap * 0.88;
    joint.size *= 1 - 0.25 * raised;
    this.view.position.set(joint.x, joint.y);
    const incoming = (time - this.mounted) / 0.18;
    if (incoming < 1 && this.porter.texture === Texture.EMPTY) {
      const fold = ease.outBack(incoming);
      joint.width *= fold;
      joint.y += 24 * (1 - fold);
      this.view.y = joint.y;
    }
    this.props(time, toss);
    return this.load.lodge(joint, time, side, toss, layout.span);
  }

  /** Remove the stanchion. The load and plank can now part company. */
  tear(rail: boolean) {
    this.load.unhook();
    if (rail)
      this.plank.setSize(
        Math.max(this.joint.width, this.joint.size),
        this.joint.size * 0.48,
      );
    this.porter.visible = false;
    this.melon.visible = false;
    this.stain.visible = rail;
    this.arm.visible = false;
    this.drip.visible = rail;
    this.plank.visible = rail;
    this.view.scale.set(1);
  }

  /** Let go from the exact winding or impact point shown to the player. */
  letGo(time: number, side: Side) {
    this.release.x = this.view.x;
    this.release.y = this.view.y;
    this.release.at = time;
    this.release.side = side;
  }
}
