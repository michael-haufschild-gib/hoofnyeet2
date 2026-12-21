import { Container, Graphics, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { STEP } from '../../sim/tuning';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { ContactGrid } from './contact';
import { GUNNER_SCORE, SlingPose } from './bandolier/blocking';
import { AmmoSling } from './bandolier/belt';
import { BeltRider } from './bandolier/rider';
import { GunnerRound } from './bandolier/volley';

const EXIT = 254;

function skid() {
  return new Graphics({ label: 'boot skid' })
    .poly([
      -14, -4, 174, -1, -6, 5, 59, 7, -59, 6, -93, -19, -69, -13, -101, -34,
      -58, -21, -53, -33,
    ])
    .fill(0x621734)
    .poly([
      -17, -2, 119, -1, -59, 2, -82, -14, -65, -9, -86, -25, -56, -15, -52, -26,
    ])
    .fill(0xf57534)
    .poly([-24, -4, 66, -2, -54, -2, -72, -16, -46, -9, -50, -18])
    .fill(0xffed87);
}

function arcTrail() {
  return new Graphics({ label: 'sling wake' })
    .moveTo(-198, 14)
    .quadraticCurveTo(-91, -28, 52, -10)
    .lineTo(17, 4)
    .quadraticCurveTo(-73, -16, -198, 14)
    .fill(0x651538)
    .moveTo(-183, 11)
    .quadraticCurveTo(-85, -23, 47, -8)
    .lineTo(19, 0)
    .quadraticCurveTo(-75, -20, -183, 11)
    .fill(0xff4991)
    .moveTo(-147, 25)
    .quadraticCurveTo(-74, -7, 34, 16)
    .lineTo(11, 20)
    .quadraticCurveTo(-74, 4, -147, 25)
    .fill(0xffe744)
    .moveTo(-114, -28)
    .quadraticCurveTo(-49, -39, 51, -27)
    .lineTo(9, -23)
    .quadraticCurveTo(-64, -36, -114, -28)
    .fill(0x49eef0);
}

/** Six rounds, one backward skid, then Buttercup hooks the belt and turns the gun upside down. */
export class GunnerShow {
  readonly view = new Container({ label: 'gunner', visible: false });
  private readonly scene = new Container();
  private readonly clip = new Graphics().rect(0, 0, 1, 1).fill(0xffffff);
  private readonly shade = new Graphics()
    .ellipse(0, 0, 109, 12)
    .fill({ color: 0x2b1527, alpha: 0.29 })
    .ellipse(0, 1, 86, 9)
    .fill({ color: 0x231024, alpha: 0.34 });
  private readonly dust = skid();
  private readonly wake = arcTrail();
  private readonly pose = new SlingPose();
  private readonly sample = new SlingPose();
  private readonly rider: BeltRider;
  private readonly belt: AmmoSling;
  private readonly rounds;
  private side: Side = 1;

  constructor(art: FuryArt) {
    const cast = new Container();
    const fx = new Container();
    this.view.addChild(this.scene, this.clip);
    this.scene.mask = this.clip;
    this.scene.addChild(this.shade, this.dust, this.wake, cast);
    this.belt = new AmmoSling(art, this.scene);
    this.rider = new BeltRider(art, this.scene);
    this.scene.addChild(fx);
    this.rounds = GUNNER_SCORE.map(
      (note, i) => new GunnerRound(art, cast, fx, note, i),
    );
  }

  /** Both the mirror and the drill use the live command's six strike slots. */
  start(side: Side, practice = false) {
    this.side = side;
    for (const shot of this.rounds) shot.reset(practice);
    this.view.visible = true;
    this.scene.visible = false;
  }

  /** A miss leaves a hole in the score. Never reassign a later hit to that slot. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    return (
      this.view.visible &&
      this.rounds[strike]?.hit(x, y, tall, texture) === true
    );
  }

  private skidAndSwing(p: SlingPose) {
    this.shade.position.set(p.x, p.ground + 4 * p.unit);
    this.shade.scale.set(p.unit);
    this.shade.alpha = 1 - 0.86 * p.swing;
    this.dust.visible = p.tick >= 54 && p.tick < 109;
    this.dust.position.set(p.x, p.ground);
    this.dust.scale.set(p.side * p.unit, p.unit);
    this.dust.alpha =
      (0.31 + 0.68 * p.kick) * (1 - ease.smoothstep((p.tick - 96) / 13));
    this.wake.visible = p.flight > 0 || p.release > 0;
    this.wake.position.set(p.x, p.y);
    this.wake.scale.set(p.side * p.unit, p.unit);
    this.wake.rotation =
      p.release > 0 ? -0.36 + 1.27 * p.release : -0.92 + 1.23 * p.swing;
    this.wake.alpha = Math.max(p.flight, ease.outCubic(p.release * 4));
  }

  private animate(
    width: number,
    height: number,
    resized: boolean,
    grid?: ContactGrid,
  ) {
    const p = this.pose;
    for (const shot of this.rounds) {
      if (!shot.prepare(p, width, height, resized, grid)) continue;
      this.sample.set(shot.fire, this.side, width, height);
      this.rider.pose(this.sample, shot.target.x, shot.target.y);
      shot.port.copyFrom(this.rider.eject);
    }
    const aim = this.rounds[p.round]?.target;
    if (!aim) return;
    const previous = this.rounds[p.round - 1]?.target ?? aim;
    this.rider.pose(
      p,
      previous.x + (aim.x - previous.x) * p.look,
      previous.y + (aim.y - previous.y) * p.look,
    );
    this.belt.draw(p, this.rider.belt);
    this.skidAndSwing(p);
    for (const shot of this.rounds) shot.draw(p, this.rider.muzzle);
  }

  /** Age arrives in seconds. A late first frame and a held pose produce the same trajectory. */
  draw(
    age: number,
    width: number,
    height: number,
    grid?: ContactGrid,
  ): boolean {
    if (!this.view.visible) return false;
    const tick = age / STEP + 1e-7;
    if (tick >= EXIT) {
      this.stop();
      return false;
    }
    this.scene.visible = width > 0 && height > 0;
    if (!this.scene.visible) return true;
    const resized = width !== this.clip.scale.x || height !== this.clip.scale.y;
    this.clip.scale.set(width, height);
    this.pose.set(tick, this.side, width, height);
    this.animate(width, height, resized, grid);
    return true;
  }

  /** A new film or crossing releases any unplayed hits as well as the current one. */
  stop() {
    this.view.visible = false;
    this.scene.visible = false;
    for (const shot of this.rounds) shot.reset(false);
  }

  /** The theatre keeps its own sheets, including practice sheep. */
  dispose() {
    if (!this.view.destroyed)
      this.view.destroy({ children: true, context: true });
  }
}
