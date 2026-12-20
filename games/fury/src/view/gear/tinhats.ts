import { Sprite, type Container, type Texture } from 'pixi.js';
import type { ActorId } from '../../sim/content/roster';
import type { Side } from '../../sim/types/types';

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
  const up =
    (high ? 0.25 : teeth ? 0.15 : 0.18) * spot.tall + hatSize(spot, load) * 0.3;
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
      const way = scatter(uid, 1) < 0.5 ? -1 : 1;
      this.loose.push({
        hat,
        vx: way * (120 + scatter(uid, 2) * 260),
        vy: -(620 + scatter(uid, 3) * 320),
        spin: way * (7 + scatter(uid, 4) * 9),
        age: 0,
      });
    }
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
    this.worn.clear();
    this.loose.length = 0;
  }
}
