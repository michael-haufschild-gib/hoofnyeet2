import type { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  LOCAL_OFFSET,
  POSE_STRIDE,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';
import type { BossActor } from '../../sim/content/bosses';
import type { FuryArt } from '../art';
import { stagePin } from '../openers/first/cameo';
import { ClawMail, PostalRecoil } from '../openers/third/postage';
import { DebtCollector, HeartWinch } from './collector';

const { smoothstep, outCubic } = ease;

type MountedClaim = {
  pose(time: number, demonstration: number, finishAge?: number): void;
  counter(time: number, wax?: Container): void;
};

/** A return belongs to the principal on this bill, even when a guest shares the stage. */
export function mountedClaim(
  art: FuryArt,
  rig: Container,
  actor: BossActor,
  stop: number,
): MountedClaim | undefined {
  if (stop === 36 && actor === 'organCart') return new DebtCollector(art, rig);
  if (stop === 156 && actor === 'organCart') return new HeartWinch(rig);
  if ((stop === 98 || stop === 194) && actor === 'claw')
    return new ClawMail(art, rig, stop);
  if (stop === 195 && actor === 'postmaster') return new PostalRecoil(art, rig);
  return undefined;
}

function pivot(rig: Rig, name: 'fan' | 'deed') {
  const i = rig.boneIndex.get(name);
  if (i === undefined) throw new Error('Missing wing joint ' + name);
  return i * POSE_STRIDE;
}

/** Brenda's far wing protects the signed farm. Her throwing wing keeps its release and contact tracks. */
export class FarmClaim {
  private readonly wing: number;
  private readonly paper: number;
  private returned?: number;
  private heart?: Container;
  private mark?: Container;
  private breast?: Container;
  private deed?: Container;
  private readonly bow = { x: -55, y: 4 };
  private readonly landing = { x: 0, y: 0 };

  constructor(rig: Rig) {
    this.wing = pivot(rig, 'fan');
    this.paper = pivot(rig, 'deed');
  }

  /** Even when two eggs land together, only the first can knock the seal off. */
  counter(time: number) {
    this.returned ??= time;
  }

  /** Continue the arm's opening swing over her chest before the first lob. @hot */
  tuck(pose: Pose, entrance: number, time: number) {
    const pull = smoothstep((entrance - 0.77) / 0.23);
    if (!pull) return;
    const t = time - (this.returned ?? time);
    const slap = outCubic(t / 0.08) * (1 - smoothstep((t - 0.08) / 0.22));
    const recoil =
      smoothstep((t - 0.07) / 0.088) * (1 - smoothstep((t - 0.158) / 0.23));
    const { wing, paper } = this;
    const p = pose.local;
    const wx = wing + LOCAL_OFFSET.x;
    const angle = wing + LOCAL_OFFSET.rotate;
    const wrist = paper + LOCAL_OFFSET.rotate;
    const down = paper + LOCAL_OFFSET.y;
    const fan = p[angle] ?? 0;
    const deed = p[wrist] ?? 0;
    const held = -3.56 + fan * 0.14 + 0.31 * slap - 0.24 * recoil;
    p[wx] = (p[wx] ?? 0) * (1 - pull) + (87 - 23 * slap + 18 * recoil) * pull;
    p[angle] = fan + (held - fan) * pull;
    const swing = p[down] ?? 4;
    p[down] = swing + (4 - swing) * 0.79 * pull;
    const twist = -0.1 + deed * 0.14 - 0.46 * slap + 0.29 * recoil;
    p[wrist] = deed + (held + twist - deed) * pull;
  }

  /** The living heart springs off the actual scroll, revealing the hoof already printed underneath. @hot */
  pin(rig: Container, time: number) {
    if (this.returned === undefined || time < this.returned) return;
    const t = time - this.returned;
    const heart = (this.heart ??= stagePin(rig, 'wax seal'));
    const mark = (this.mark ??= stagePin(rig, 'signed in blood'));
    const deed = (this.deed ??= stagePin(rig, 'deed'));
    const breast = (this.breast ??= stagePin(rig, 'brood'));
    const lift = smoothstep((t - 0.04) / 0.286);
    const arc = 4 * lift * (1 - lift);
    const target = deed.toLocal(this.bow, breast, this.landing);
    mark.visible = t < 0.087;
    heart.position.set(
      -2 + (target.x + 2) * lift,
      23 + (target.y - 23) * lift - 51 * arc,
    );
    heart.rotation = lift * Math.PI * 2;
  }
}
