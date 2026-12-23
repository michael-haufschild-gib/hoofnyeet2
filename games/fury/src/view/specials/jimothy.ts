import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryCues } from '../../audio/player';
import { SPECIAL_TICKS, specialReach } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { flungActor, type Remains } from '../players/fall';
import { laneDepth, laneRise } from '../players/runway';

const RADIUS = 42;
const RUN = STEP * SPECIAL_TICKS.dung;

function stride(t: number) {
  return (specialReach('dung', t) - specialReach('dung', 0)) / RADIUS;
}

function floor(t: number) {
  return -RADIUS - 3 * Math.abs(Math.sin(44 * t));
}

/** Front feet gallop, back feet windmill. Only the belly rolls under its jockey. */
export class Jimothy {
  readonly view = new Container({ label: 'Jimothy' });
  private readonly tail: Sprite;
  private readonly belly: Sprite;
  private readonly face: Sprite;
  private readonly paws: Sprite[] = [];

  constructor(art: FuryArt) {
    const part = (i: number, h: number, label: string) =>
      stuntProp(art, 'overstuffed', this.view, i, h, label);
    this.tail = part(2, 75, 'bottlebrush');
    this.tail.anchor.set(0.28, 0.86);
    for (let i = 0; i < 4; i++) {
      const paw = part(3, 35, 'pedal');
      paw.anchor.set(0.8, 0.28);
      this.paws.push(paw);
      if (i < 2) paw.tint = 0xaf99aa;
    }
    this.belly = part(0, RADIUS * 2.2, 'fur wheel');
    this.face = part(1, 71, 'road rage');
  }

  /** A hard skid swings the nose round, then the brush follows. @hot */
  pose(t: number, x: number, snap: number) {
    const skidTime = (t - 0.44) / 0.11;
    const turn = ease.smoothstep(skidTime);
    const facing = 1 - 2 * turn;
    const skid = Math.sin(Math.PI * turn);
    const pace = 44 * t;
    const kick = Math.sin(pace);
    const drop = ease.inQuad((t - 0.89) / 0.11);
    const size = (0.55 + 0.45 * ease.outBack(t / 0.11)) * (1 - drop);
    this.view.position.set(x, floor(t) + RADIUS * (1 - size));
    this.view.scale.set(size * (1 + 0.13 * skid), size * (1 - 0.16 * skid));
    this.belly.rotation = stride(t);
    // The brush changes sides behind the rolling belly, just after the face.
    const lash = 1 - 2 * ease.smoothstep((t - 0.48) / 0.13);
    const behind = 1 - lash * lash;
    this.tail.position.set(-26 * lash, -3);
    this.tail.rotation = -lash * (0.9 + kick * 0.29);
    const curl = 0.52 - 0.26 * behind;
    this.tail.scale.set(lash > 0 ? -curl : curl, curl);
    this.face.position.set(facing * (27 + 5 * snap), -6 + 4 * kick - 13 * skid);
    this.face.rotation = facing * (0.11 * kick + 0.21 * snap);
    this.face.pivot.x = -16 * skid;
    this.face.scale.set(
      (facing > 0 ? -0.49 : 0.49) * (1 - 0.48 * skid),
      0.49 * (1 + 0.12 * snap - 0.15 * skid),
    );
    // Tuck one pair under the belly while the other pair braces the turn.
    const rear = 1 - 2 * ease.smoothstep(2 * skidTime);
    const front = 1 - 2 * ease.smoothstep(2 * skidTime - 1);
    for (let i = 0; i < 4; i++) {
      const paw = this.paws[i];
      if (!paw) continue;
      const step = pace + i * 1.57;
      const foot = i % 2 === 0 ? -1 : 1;
      const plant = foot < 0 ? rear : front;
      paw.position.set(
        foot * 16 + 11 * Math.sin(step),
        23 + 4 * Math.cos(step) - 21 * (1 - plant * plant),
      );
      paw.rotation = plant * (0.15 + 0.95 * Math.sin(step));
      paw.scale.x = -0.24 * plant;
    }
  }
}

interface Strip {
  readonly uid: number;
  readonly side: Side;
  readonly hit: number;
  readonly off: number;
  actor: {
    readonly skin: Remains;
    readonly view: Container;
    readonly sx: number;
    readonly sy: number;
  } | null;
}

function victims(ev: Extract<FuryEvent, { type: 'kill' }>) {
  return (
    ev.cause === 'special' &&
    ev.kind !== 'boss' &&
    ev.kind !== 'shot' &&
    ev.kind !== 'pinata'
  );
}

/** The bent lane shortens the road on phones, never the amount of tyre that unrolls. */
export class Tread {
  private readonly strip: Strip[] = [];
  private readonly track = new Container({ label: 'tread' });
  private readonly cues: Pick<FuryCues, 'play'>;
  private at = -1;
  private heard = false;

  constructor(decor: Container, cues: Pick<FuryCues, 'play'>) {
    this.cues = cues;
    decor.addChild(this.track);
  }

  /** Never transfer a missed booking into a later cast with the same uid. */
  clear() {
    for (const cell of this.strip) cell.actor?.view.destroy({ children: true });
    this.strip.length = 0;
    this.at = -1;
  }

  private order(side: Side) {
    let n = 0;
    for (const p of this.strip) if (p.side === side) n++;
    return n;
  }

  /** A later passenger peels off first. The backing post still takes its own victims. */
  read(events: readonly FuryEvent[], time: number, fresh: boolean) {
    if (fresh) {
      this.clear();
      this.at = time;
      this.heard = false;
      this.cues.play('skedaddle');
    }
    const hit = (time - this.at) / RUN;
    if (hit > 0.81) return;
    for (const ev of events) {
      if (ev.type !== 'kill' || !victims(ev)) continue;
      const place = this.order(ev.side);
      const off = Math.max(hit + 0.14, 0.74 - 0.1 * (place % 3));
      this.strip.push({ uid: ev.uid, side: ev.side, hit, off, actor: null });
    }
  }

  /** Leave the contact hold in the cast. Transfer the actual joints exactly once. */
  take(uid: number, skin: Remains) {
    for (const cell of this.strip) {
      if (cell.uid !== uid || cell.actor) continue;
      const view = this.track.addChild(flungActor(skin));
      cell.actor = { skin, view, sx: view.scale.x, sy: view.scale.y };
      return true;
    }
    return false;
  }

  /** Peel at the bottom tangent, anchoring one end while the carpet shoots out. */
  private wind(cell: Strip, span: number, t: number) {
    if (!cell.actor) return;
    const { sx, sy, skin, view } = cell.actor;
    const { side, off } = cell;
    const rolled = Math.min(t, off);
    const angle = stride(rolled) - stride(off);
    const reach = specialReach('dung', rolled);
    const depth = laneDepth(span, reach);
    const age = t - cell.hit;
    const catchUp = ease.outCubic((age - 0.044) / 0.11);
    const unfurl = ease.outBack((t - off) / 0.15);
    const press = Math.max(0, Math.cos(angle));
    const x = reach - depth - RADIUS * Math.sin(angle) + 50 * unfurl;
    const y = floor(rolled) - laneRise(depth) + RADIUS * Math.cos(angle);
    const flat = 1 - 0.4 * catchUp - 0.25 * press * catchUp;
    const width = 1 - 0.21 * catchUp + 0.92 * unfurl;
    const phase = age * 4.7;
    skin.player?.flail(phase);
    view.position.set(
      skin.x + (side * x - skin.x) * catchUp,
      skin.y + (y - skin.y) * catchUp,
    );
    view.rotation =
      (skin.rotation ?? 0) * (1 - catchUp) + side * angle * catchUp;
    view.scale.set(sx * width, sy * flat);
    view.skew.x = side * Math.sin(unfurl * Math.PI) * 0.57;
    view.alpha = 1 - ease.inQuad((t - Math.max(off + 0.1, 0.87)) / 0.13);
    if (this.heard || t < off) return;
    this.heard = true;
    this.cues.play('carpet');
  }

  /** Seek the same sweep as the two rolling bellies across hitches and held frames. */
  pose(time: number, span: number) {
    if (this.at < 0) return;
    const t = (time - this.at) / RUN;
    if (t >= 1) return this.clear();
    for (const cell of this.strip) this.wind(cell, span, t);
  }
}
