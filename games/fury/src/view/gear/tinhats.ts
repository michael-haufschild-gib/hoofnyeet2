import { Graphics, Sprite, type Container, type Texture } from 'pixi.js';
import type { ActorId } from '../../sim/content/roster';
import { braceHits, tinGuard, type KickPreview } from '../../sim/combat/carry';
import { specialRunning } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import { PONY_LANE } from '../pony/strike';

/** Where a helmet sits and how it is drawn, in world units. */
export class HatSpot {
  x = 0;
  y = 0;
  /** Height of whoever is wearing it. */
  tall = 0;
  /** Side of the lane so the visor always points inward. */
  side: Side = 1;
  /** Lean of the wearer, including any sway of its head. */
  lean = 0;
  alpha = 1;
  lane = 0;
}

/** A helmet whose wearer has just stopped needing it. */
interface Loose {
  hat: Sprite;
  vx: number;
  vy: number;
  spin: number;
  age: number;
}

/** World units a helmet is never smaller than, however tiny its wearer. */
const SMALLEST = 44;
/** Seconds a knocked-off helmet tumbles before it is gone. */
const TUMBLE = 0.9;
/** World units per second squared that bring it back down. */
const GRAVITY = 2200;

function hatSize(spot: HatSpot, load: number) {
  return Math.max(SMALLEST * load, spot.tall * 0.48);
}

/** Seat the rim on the painted head, clear of eyes and the trailing flame or bubbles. */
export function seatRound(spot: HatSpot, actor: ActorId, load: number) {
  const high = actor === 'marbleEgg' || actor === 'dawnEgg';
  const teeth = actor === 'grannyTeeth';
  const lead = (high ? 0 : teeth ? -0.16 : 0.12) * spot.tall * spot.side;
  const crown =
    actor === 'veiledEgg' ? 0.29 : high ? 0.25 : teeth ? 0.15 : 0.18;
  const up = crown * spot.tall + hatSize(spot, load) * 0.3;
  const c = Math.cos(spot.lean),
    s = Math.sin(spot.lean);
  spot.x += s * up - c * lead;
  spot.y -= c * up + s * lead;
}

/** A repeatable number in 0..1 for an attacker, so no two helmets fly alike. */
function scatter(uid: number, salt: number) {
  return ((Math.abs(uid) * 9301 + salt * 49297) % 233280) / 233280;
}

/**
 * A stagger rattles the helmet on its wearer. A piledriver knocks it off
 * even if the wearer survives the impact.
 */
export class TinHats {
  private readonly press: KickPreview = {
    at: 0,
    special: false,
    rank: 0,
    targetD: 0,
    side: 1,
    d: 0,
    x: 0,
    y: 0,
  };
  private readonly rivets = new HatPrint('tin rivets');
  private readonly stud = new HatPrint('tin stud');
  private readonly splits = new HatPrint('tin split');
  private readonly horns = new HatPrint('tin horns');
  private readonly worn = new Map<number, Sprite>();
  private readonly loose: Loose[] = [];
  private readonly layer: Container;
  private readonly texture: Texture;

  constructor(layer: Container, texture: Texture) {
    this.layer = layer;
    this.texture = texture;
  }

  private issue(uid: number) {
    const hat = new Sprite(this.texture);
    hat.label = 'tin helmet';
    hat.anchor.set(0.5, 0.62);
    this.layer.addChild(hat);
    this.worn.set(uid, hat);
    return hat;
  }

  /** A boss can wear its own plate too. Reserve the negative ID for its loaded shot. */
  load(owner: number, spot: HatSpot, growth: number) {
    this.hold(-owner, spot, 1, growth);
    return -owner;
  }

  /** Transfer the exact helmet to the live round before checking for loose helmets. */
  launch(owner: number, uid: number) {
    const hat = this.worn.get(-owner);
    if (!hat) return;
    this.worn.delete(-owner);
    this.worn.set(uid, hat);
  }

  /** Puts a helmet on an attacker, or moves the one it already wears. */
  hold(uid: number, spot: HatSpot, slide: number, load = 1) {
    const hat = this.worn.get(uid) ?? this.issue(uid);
    hat.position.copyFrom(spot);
    hat.rotation = spot.lean;
    const size = hatSize(spot, load);
    if (slide < 1) {
      const hop = 4 * slide * (1 - slide);
      hat.y -= size * 0.35 * hop;
      hat.rotation -= spot.side * Math.sin(slide * 8) * hop * 0.58;
    }
    const scale = size / Math.max(1, this.texture.height);
    hat.scale.set(spot.side * scale, scale);
    hat.alpha = spot.alpha;
    hat.zIndex = spot.lane + 0.5;
  }

  // Each stud costs a deflection. Like the pad, count from the tick a tap can land.
  private fastening(s: FuryState, e: Enemy) {
    if (s.meter.armed) return;
    this.press.at = (Math.round(s.time / STEP) + 1) * STEP;
    this.press.special = specialRunning(s.meter.special, s.step + 1);
    if (tinGuard(s, e, this.press) !== 'braced') return;
    return braceHits(s, e) === 3 ? this.rivets : this.stud;
  }

  /** A machine can clang harmlessly. Only a real brace receipt leaves a crack. */
  mark(s: FuryState, e: Enemy, crush: boolean) {
    const hat = this.worn.get(e.uid);
    if (!hat) return;
    if (crush) this.horns.pin(this.layer, hat);
    if (e.kind === 'boss' || e.kind === 'shot') return;
    const open =
      e.rung !== undefined && e.rung === s.pony.scuffedUntil?.[e.side];
    if (e.dent || open) this.splits.pin(this.layer, hat, open);
    this.fastening(s, e)?.pin(this.layer, hat);
  }

  private tumble(dt: number) {
    let kept = 0;
    for (const piece of this.loose) {
      piece.age += dt;
      piece.vy += GRAVITY * dt;
      piece.hat.x += piece.vx * dt;
      piece.hat.y += piece.vy * dt;
      piece.hat.rotation += piece.spin * dt;
      piece.hat.alpha = Math.min(1, (TUMBLE - piece.age) * 4);
      if (piece.age >= TUMBLE) piece.hat.destroy();
      else this.loose[kept++] = piece;
    }
    this.loose.length = kept;
  }

  /** Knocks the helmet off everyone who is not in `alive`. */
  update(alive: ReadonlySet<number>, dt: number) {
    for (const [uid, hat] of this.worn) {
      if (alive.has(uid)) continue;
      this.worn.delete(uid);
      // A live visor covers its owner. Spent tin can cross Buttercup's eyes on the way down.
      hat.zIndex = Math.min(hat.zIndex, PONY_LANE - 0.25);
      const way = scatter(uid, 1) < 0.5 ? -1 : 1;
      this.loose.push({
        hat,
        vx: way * (120 + scatter(uid, 2) * 260),
        vy: -(620 + scatter(uid, 3) * 320),
        spin: way * (7 + scatter(uid, 4) * 9),
        age: 0,
      });
    }
    this.rivets.finish();
    this.stud.finish();
    this.splits.finish();
    this.horns.finish();
    this.tumble(dt);
  }

  /** A departing helmet keeps its arc behind the closing pistons. */
  sinkLoose(depth: number) {
    for (const { hat } of this.loose) hat.zIndex = Math.min(hat.zIndex, depth);
  }

  /** Only helmets already knocked free can join a passing black hole. */
  falling() {
    return this.loose.splice(0).map((piece) => piece.hat);
  }

  /** Takes every helmet away at once, worn or flying. */
  clear() {
    for (const hat of this.worn.values()) hat.destroy();
    for (const piece of this.loose) piece.hat.destroy();
    this.rivets.clear();
    this.stud.clear();
    this.splits.clear();
    this.horns.clear();
    this.worn.clear();
    this.loose.length = 0;
  }
}

type Stamp = 'tin rivets' | 'tin stud' | 'tin split' | 'tin horns';

// Repeat the pair of hot teeth above a crowded floor. Keep the centre of
// the crown clear for the brass or its split, even at full width.
function horns(g: Graphics) {
  for (const side of [-1, 1]) {
    g.poly([
      60 * side,
      -51,
      68 * side,
      -109,
      92 * side,
      -102,
      135 * side,
      -165,
      134 * side,
      -105,
      116 * side,
      -65,
      89 * side,
      -46,
    ])
      .fill(0xff372a)
      .stroke({ color: 0x270e22, width: 14, join: 'round' })
      .poly([
        71 * side,
        -64,
        78 * side,
        -93,
        97 * side,
        -85,
        123 * side,
        -126,
        111 * side,
        -84,
        90 * side,
        -65,
      ])
      .fill(0xfff6a3);
  }
  return g;
}

/** A brass brace spans the metal between the ears. Its split reaches through the bill. */
function capInk(stamp: Stamp) {
  const g = new Graphics();
  g.context.batchMode = 'batch';
  const ink = 0x210e21;
  if (stamp === 'tin horns') return horns(g);
  if (stamp === 'tin split') {
    const split = [1, -92, -23, -62, 16, -71, -15, -38, 11, -14];
    return g
      .poly(split, false)
      .stroke({ color: ink, width: 30, join: 'round' })
      .poly(split, false)
      .stroke({ color: 0xfffbd4, width: 17, join: 'round' });
  }
  if (stamp === 'tin stud')
    g.poly([-36, -82, -12, -101, 15, -101, 36, -82, 36, -49, 0, -30, -36, -49]);
  else g.poly([-49, -72, -22, -97, 22, -97, 49, -72, 43, -36, -43, -36]);
  g.fill(0xffb919).stroke({ color: ink, width: 10, join: 'round' });
  if (stamp === 'tin stud') g.circle(0, -68, 23);
  else g.circle(-24, -68, 19).circle(24, -68, 19);
  return g.fill(0xfffbd4).stroke({ color: ink, width: 8 });
}

// One plate per simultaneous wearer, all stamped from the same drawing.
// The next draw borrows the stamps in cast order, even after a lane swap.
class HatPrint {
  private readonly copies: Graphics[] = [];
  private count = 0;
  private readonly stamp: Stamp;

  constructor(stamp: Stamp) {
    this.stamp = stamp;
  }

  private add(layer: Container) {
    const source = this.copies[0];
    const mark = source
      ? new Graphics({ context: source.context })
      : capInk(this.stamp);
    mark.label = this.stamp;
    this.copies.push(mark);
    return layer.addChild(mark);
  }

  pin(layer: Container, hat: Sprite, open = false) {
    const mark = this.copies[this.count++] ?? this.add(layer);
    mark.visible = true;
    mark.position.copyFrom(hat);
    mark.rotation = hat.rotation;
    const scale = (hat.scale.y * hat.texture.height) / 220;
    mark.scale.set(Math.sign(hat.scale.x) * scale * (open ? 1.35 : 1), scale);
    mark.alpha = hat.alpha;
    // The last bolt covers the fracture whichever helmet borrows the stamp.
    mark.zIndex = hat.zIndex + (this.stamp === 'tin stud' ? 0.02 : 0.01);
  }

  finish() {
    for (let i = this.count; i < this.copies.length; i++) {
      const mark = this.copies[i];
      if (mark) mark.visible = false;
    }
    this.count = 0;
  }

  clear() {
    for (const g of this.copies) g.destroy();
    this.copies.length = this.count = 0;
  }
}
