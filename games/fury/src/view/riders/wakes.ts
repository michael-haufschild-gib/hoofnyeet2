import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { chargedDrive, drivePosition } from '../../sim/combat/missiles';
import { DRIVE_SPEED, STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Missile } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { laneDepth, laneRise } from '../players/runway';
import { CONTACT_TIME } from '../pony/strike';

const INK = 0x32102a;
const RIVETS = [-13, 13] as const;
const CONTACT_TICKS = Math.round(CONTACT_TIME / STEP);

function lastBowl(events: readonly FuryEvent[], m: Missile) {
  for (const ev of events)
    if (
      ev.type === 'bowled' &&
      ev.source === m.uid &&
      ev.side === m.side &&
      ev.chain === m.chain
    )
      return ev;
  return undefined;
}

// The first missile leaves with the body. Only Rubber Bones sends the same ticket back.
class Rebound {
  shot?: Missile;
  from = 0;
  at = 0;
  hit?: Extract<FuryEvent, { type: 'bowled' }>;
  until = 0;

  start(m: Missile) {
    this.shot = m;
    this.from = 0;
    this.hit = undefined;
  }

  read(s: FuryState, events: readonly FuryEvent[]) {
    const m = this.shot;
    if (!m || s.missiles.includes(m)) return;
    if (this.hit) {
      if (s.step > this.until) this.shot = undefined;
      return;
    }
    if (!m.bounced) {
      this.shot = this.cross(s, m);
    } else {
      this.hit = lastBowl(events, m);
      if (this.hit) this.until = s.step + CONTACT_TICKS;
      else this.shot = undefined;
    }
  }

  private cross(s: FuryState, spent: Missile) {
    for (const m of s.missiles) {
      if (!m.bounced || m.uid !== spent.uid || m.side === spent.side) continue;
      this.from = drivePosition(spent);
      this.at = s.time;
      return m;
    }
    return undefined;
  }
}

/** The open end trails the heat of the shoe. Six nail holes keep the silhouette legible in flight. */
export function horseshoe() {
  const iron = new Graphics()
    .moveTo(-16, -17)
    .bezierCurveTo(16, -29, 23, -11, 23, 0)
    .bezierCurveTo(23, 11, 16, 29, -16, 17)
    .lineTo(-13, 7)
    .bezierCurveTo(6, 15, 11, 7, 11, 0)
    .bezierCurveTo(11, -7, 6, -15, -13, -7)
    .closePath()
    .fill(0xffdc6b)
    .stroke({ color: INK, width: 3.8, join: 'round' })
    .moveTo(-14, -16)
    .bezierCurveTo(9, -24, 19, -16, 21, 0)
    .stroke({ color: 0xfffbdc, width: 3.5, cap: 'round' });
  for (const y of RIVETS) {
    iron
      .circle(-8, y, 2.2)
      .circle(2, y * 1.12, 2.2)
      .circle(12, y * 0.82, 2.2)
      .fill(INK);
  }
  return iron;
}

class Wake {
  readonly view = new Container();
  private readonly plume = new Graphics()
    .poly([
      -10, -22, -93, -15, -52, -9, -139, -3, -62, 5, -101, 19, -45, 14, -6, 23,
      18, 10, 24, -8,
    ])
    .fill(0xffffff)
    .stroke({ color: INK, width: 2.4, join: 'round' });
  private readonly core = new Graphics()
    .poly([-5, -14, -62, -13, -32, -5, -110, 0, -43, 6, -73, 11, -2, 13, 12, 4])
    .fill(0xffffff)
    .poly([-42, -16, -103, -23, -79, -16])
    .fill(0xffffff)
    .poly([-10, 20, -72, 25, -39, 17])
    .fill(0xffffff);
  private readonly shoe = horseshoe();
  private readonly bone: Sprite;
  private readonly spring = new Graphics()
    .moveTo(-10, 5)
    .quadraticCurveTo(-156, 90, -300, 0)
    .quadraticCurveTo(-314, -10, -286, -21)
    .quadraticCurveTo(-306, -9, -296, -5)
    .quadraticCurveTo(-156, 78, -10, 0)
    .closePath()
    .fill(0xffc744)
    .stroke({ color: INK, width: 2.4, join: 'round' });

  constructor(layer: Container, bone: Texture) {
    this.bone = new Sprite(bone);
    this.bone.label = 'Rubber Bones';
    this.bone.anchor.set(0.5);
    this.spring.label = 'Rubber snap';
    this.view.addChild(
      this.plume,
      this.core,
      this.shoe,
      this.bone,
      this.spring,
    );
    layer.addChild(this.view);
  }

  /** A single low skid back from the spent drive. Reproject both ends on a turn. @hot */
  private whip(span: number, x: number, time: number, back?: Rebound) {
    const band = this.spring;
    if (!back?.from || time - back.at >= 0.1) {
      band.visible = false;
      return;
    }
    const t = (time - back.at) / 0.1;
    const depth = laneDepth(span, back.from);
    const dx = x + back.from - depth;
    const dy = this.view.y + 46 + laneRise(depth);
    band.visible = true;
    band.rotation = Math.atan2(dy, dx);
    band.scale.set(Math.sqrt(dx * dx + dy * dy) / 300, 1);
    band.alpha = 1 - t * t;
  }

  /** Shorten the tail at the heel. A returned round runs cold, a direct drive red hot. @hot */
  put(m: Missile, travel: number, span: number, time: number, back?: Rebound) {
    const d = back?.hit ? Math.abs(back.hit.x) : drivePosition(m, travel);
    const depth = laneDepth(span, d);
    const x = d - depth;
    this.view.visible = x < span + 165;
    this.view.position.set(
      m.side * x,
      -46 - laneRise(depth) - (back?.hit?.y ?? 0),
    );
    this.view.scale.set(m.side, 1);
    this.whip(span, x, time, back);
    const through = Math.max(0, x - 74);
    const emerged = back ? 1 : Math.min(1, through / 74);
    const fading = Math.min(1, (m.end - travel) / 63);
    this.view.alpha = m.turn ? 0.55 + 0.45 * fading : fading;
    if (back?.hit) this.view.alpha = 1;
    this.bone.visible = !m.big;
    this.plume.visible = this.core.visible = this.shoe.visible = m.big;
    if (!m.big) {
      this.bone.rotation = travel * 0.024;
      this.bone.scale.set(
        (46 * emerged) / Math.max(1, this.bone.texture.width),
      );
      return;
    }
    this.flame(m, d, depth, span, through, emerged);
  }

  private flame(
    m: Missile,
    d: number,
    depth: number,
    span: number,
    through: number,
    emerged: number,
  ) {
    let length = Math.min(1, through / 139);
    let pitch = 0;
    if (m.turn && depth) {
      const tail = d - 139;
      const level = laneDepth(span, tail);
      const dx = d - depth - tail + level;
      const lift = laneRise(depth - level);
      pitch = -Math.atan2(lift, dx);
      length *= Math.sqrt(dx * dx + lift * lift) / 139;
    }
    this.plume.rotation = pitch;
    this.core.rotation = pitch;
    const curl = Math.sin(d * 0.052);
    const cold = m.cause === 'return';
    this.plume.tint = cold ? 0x31d5ff : 0xff3758;
    this.core.tint = cold ? 0xcffffb : 0xffdf4a;
    this.plume.scale.set(length * (0.88 + 0.12 * curl), emerged);
    this.core.scale.set(length, emerged * (1 - 0.19 * curl));
    this.shoe.scale.set(emerged);
    this.shoe.rotation = pitch + 0.35 * curl;
  }
}

function showsWake(m: Missile, charged: boolean) {
  return charged ? chargedDrive(m) : !m.big && m.turn && m.bounced;
}

function carriesRubber(m: Missile) {
  return (
    m.kind === 'drive' &&
    !m.cause &&
    m.specialAtHit === undefined &&
    (m.big || m.turn)
  );
}

/** Up to two legible wakes in each lane. Keep the latest shot closest to the kicking foot. */
export class DriveWakes {
  private readonly pool: Wake[] = [];
  private readonly returns: Rebound[] = [];
  private readonly counts = { [-1]: 0, 1: 0 };
  private readonly layer: Container;
  private readonly bone: Texture;

  constructor(layer: Container, art: FuryArt) {
    this.layer = layer;
    this.bone = art.common('sprites/bone');
  }

  private ticket(m?: Missile) {
    for (const r of this.returns) if (r.shot === m) return r;
    return undefined;
  }

  /** Read the turn and the last actual hit even when the whole return falls between draws. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    if (!s.mods.rubber) return;
    for (const r of this.returns) r.read(s, events);
    for (const m of s.missiles) {
      if (!carriesRubber(m) || this.ticket(m)) continue;
      let slot = this.ticket();
      if (!slot) {
        slot = new Rebound();
        this.returns.push(slot);
      }
      slot.start(m);
    }
  }

  private show(
    slot: number,
    m: Missile,
    d: number,
    span: number,
    time: number,
  ) {
    const wake = (this.pool[slot] ??= new Wake(this.layer, this.bone));
    wake.put(m, d, span, time, m.bounced ? this.ticket(m) : undefined);
    this.counts[m.side]++;
  }

  private draw(
    s: FuryState,
    dt: number,
    span: number,
    charged: boolean,
    slot: number,
  ) {
    for (let i = s.missiles.length - 1; i >= 0; i--) {
      const m = s.missiles[i];
      if (!m || !showsWake(m, charged)) continue;
      if (this.counts[m.side] >= 2) continue;
      const d = Math.min(m.end, m.d + dt * DRIVE_SPEED);
      this.show(slot++, m, d, span, s.time + dt);
    }
    for (const r of this.returns) {
      const m = r.shot;
      if (!m || !r.hit || m.big !== charged || this.counts[m.side] >= 2)
        continue;
      this.show(slot++, m, m.d, span, s.time + dt);
    }
    return slot;
  }

  /** Follow the physical drive through a bounce. Frozen missiles at death leave no marks. */
  update(s: FuryState, time: number, span: number) {
    const dt = Math.min(STEP, Math.max(0, time - s.time));
    this.counts[-1] = this.counts[1] = 0;
    let used = 0;
    if (s.phase !== 'dead') {
      used = this.draw(s, dt, span, true, used);
      // A bare return must never hide the shoe that can break a helmet.
      if (s.stop >= 40 && used < 4) used = this.draw(s, dt, span, false, used);
    }
    for (let i = used; i < this.pool.length; i++) {
      const wake = this.pool[i];
      if (wake) wake.view.visible = false;
    }
  }

  /** Retire every pooled piece with its world. */
  clear() {
    for (const wake of this.pool)
      wake.view.destroy({ children: true, context: true });
    this.pool.length = 0;
    this.returns.length = 0;
  }
}
