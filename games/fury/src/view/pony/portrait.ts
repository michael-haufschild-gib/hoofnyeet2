import { Container, Sprite } from 'pixi.js';
import { type CapsPort, ease } from '../../../../../packages/core/src/index';
import {
  channelAt,
  type Pose,
  POSE_STRIDE,
  type Rig,
} from '../../../../../packages/rig/src/index';
import type { PonyCoat } from '../../rigs/pony';
import { PONY_KICKS } from '../../rigs/pony-kicks';
import { beatsPerNod } from '../../sim/chart/music';
import { bystander } from '../../sim/combat/slay';
import type { FuryState, Side } from '../../sim/types/types';
import type { PonyArt } from './coats';
import type { PonyMoves } from './moves';
import { DoubleTake } from './takes';

const EYE = { x: 7.7, y: -4.6 };

function piece(layer: Container, label: string, x = 0.5, y = 0.5) {
  const part = new Sprite({ label });
  part.anchor.set(x, y);
  layer.addChild(part);
  return part;
}

function closeAt(t: number) {
  if (t < 0 || t >= 0.154) return 0;
  return ease.smoothstep(t / 0.055) * ease.smoothstep((0.154 - t) / 0.075);
}

function blink(time: number) {
  const t = time % 5.76;
  return Math.max(
    closeAt(t - 0.845),
    closeAt(t - 2.72),
    closeAt(t - 4.39),
    closeAt(t - 4.63),
  );
}

/** The iris tracks the nearest threat, including a lob overhead. */
class Glance {
  private readonly view = new Container({ label: 'look' });
  private readonly eye = piece(this.view, 'eye', 0.57);
  private readonly iris = piece(this.view, 'pupil');
  private readonly lid = piece(this.view, 'lid', 0.56, 0.13);
  private readonly far = piece(this.view, 'far lid', 0.56, 0.13);
  private x = 0;
  private y = 0;

  constructor(over: Container) {
    over.addChild(this.view);
    this.eye.position.copyFrom(EYE);
    this.lid.position.set(7.7, -11.7);
    this.far.position.set(22.1, -10);
  }

  dress(art: PonyArt, coat: PonyCoat) {
    this.eye.texture = art.detail(coat, 5);
    this.eye.setSize(22, 16);
    this.lid.texture = this.far.texture = art.detail(coat, 4);
    this.iris.texture = art.detail(coat, 6);
    this.iris.setSize(13.8, 11.4);
  }

  private aim(s: FuryState, time: number, facing: Side) {
    let closest = 340;
    this.x = 1.15 + Math.sin(time * 4.8) * 0.63;
    this.y = Math.cos(time * 3.3) * 0.45;
    for (const e of s.enemies) {
      if (e.d >= closest || bystander(e)) continue;
      closest = e.d;
      this.x = e.side === facing ? 2.1 : -2.1;
      this.y = Math.max(-1.32, Math.min(1.1, (32 - e.y) * 0.024));
    }
  }

  draw(s: FuryState, time: number, facing: Side, resting: boolean) {
    this.view.visible = resting;
    if (!resting) return;
    this.aim(s, time, facing);
    const t = blink(time);
    this.iris.position.set(EYE.x + this.x, EYE.y + this.y);
    this.lid.visible = this.far.visible = t > 0;
    if (t > 0) {
      // The oval is widest halfway down. A full-width lash at the brow looks like a scratch.
      const arc = Math.min(1, 2 * t);
      const span = Math.sqrt(arc * (2 - arc));
      const depth = 0.14 + 0.86 * t;
      this.lid.alpha = this.far.alpha = ease.smoothstep(t / 0.1);
      this.lid.setSize(18.7 * span, 23.7 * depth);
      this.far.setSize(7.2 * span, 12.7 * depth);
    }
    this.eye.visible = this.iris.visible = t < 0.975;
  }
}

function shoulder(w: Float64Array, b: number, axis: 0 | 1) {
  return (
    (w[b + 4 + axis] ?? 0) +
    39 * (w[b + axis] ?? 1 - axis) +
    9 * (w[b + 2 + axis] ?? axis)
  );
}

/**
 * Behind the bridle a short neck reaches down to the shoulders. Recompute
 * the joint from the final head matrix: the near hoof can move the skull
 * out of harm's way even after the last bone has been solved.
 */
function attach(neck: Sprite, p: Pose, h: number, b: number) {
  const w = p.world;
  const a = w[h] ?? 1,
    u = w[h + 1] ?? 0,
    c = w[h + 2] ?? 0,
    d = w[h + 3] ?? 1;
  const x = shoulder(w, b, 0) - (w[h + 4] ?? 0);
  const y = shoulder(w, b, 1) - (w[h + 5] ?? 0);
  const det = a * d - u * c;
  const dx = (d * x - c * y) / det - neck.x;
  const dy = (a * y - u * x) / det - neck.y;
  neck.rotation = Math.atan2(-dx, dy);
  neck.height = Math.sqrt(dx * dx + dy * dy) + 8;
}

function flick(time: number) {
  const t = time % 2.16;
  return t < 0.34 ? Math.sin(t * 39) * Math.sin((t * Math.PI) / 0.34) : 0;
}

/** A damped spring. Its first peak lags the kick, even on a held frame. */
function flutter(age: number, phase = 0) {
  if (age < 0 || age >= 0.41) return 0;
  const k = 1 - age / 0.41;
  return Math.sin(age * 28 + phase) * k * k;
}

/** The face, neck and hair belong to the featured act until it lets go. @hot */
function listening(s: FuryState, moves: PonyMoves) {
  if (s.phase !== 'wave' && s.phase !== 'lull' && s.phase !== 'boss')
    return false;
  return (
    moves.stance === 'breathe' &&
    !moves.act &&
    !moves.attacks.command.active &&
    !s.meter.special &&
    s.meter.detonationTick === undefined
  );
}

/** Posed inside the head slot so the extra pieces inherit turns, coat and the same collision dodge. */
export class PonyPortrait {
  readonly take: DoubleTake;
  /** The moving eye in arena coordinates, after the contact dodge. */
  readonly eye = { x: 0, y: 0 };
  private readonly slot: Container;
  private readonly under = new Container({ label: 'nape' });
  /** The moving forelock carries the bridle over the face on every change of coat. */
  readonly fringe = new Container({ label: 'fringe' });
  private readonly neck = piece(this.under, 'neck', 0.5, 0.09);
  private readonly mane = piece(this.under, 'mane', 0.67, 0.22);
  private readonly ear = piece(this.fringe, 'ear', 0.5, 0.66);
  private readonly lock = piece(this.fringe, 'lock', 0.16, 0.56);
  private readonly glance = new Glance(this.fringe);
  private readonly tongue = piece(this.fringe, 'tongue', 0.13, 0.52);
  private readonly bubble = piece(this.fringe, 'gum', 0.12);
  private readonly splash = piece(this.fringe, 'pop');
  private readonly shades = piece(this.fringe, 'spectacles', 0.08, 0.55);
  private readonly whiskers = piece(this.fringe, 'moustache');
  private readonly pictures: PonyArt;
  private readonly head: number;
  private readonly body: number;
  private readonly drop: number;
  private readonly nod: number;
  private readonly rest: number;
  private follow = 0;
  private held = 0;
  private kickedAt = -1;
  private swing = 0;

  constructor(rig: Rig, drawn: Container, pictures: PonyArt) {
    const slot = drawn.getChildByLabel('head');
    if (!slot) throw new RangeError('Buttercup needs a head');
    this.slot = slot;
    this.take = new DoubleTake(rig);
    this.drop = channelAt(rig, 'head', 'y');
    this.nod = channelAt(rig, 'head', 'rotate');
    this.rest = rig.setup[this.drop] ?? 0;
    this.pictures = pictures;
    this.head = (rig.boneIndex.get('head') ?? 0) * POSE_STRIDE;
    this.body = (rig.boneIndex.get('body') ?? 0) * POSE_STRIDE;
    this.neck.position.set(-8, -3);
    this.mane.position.set(-18, -4);
    this.ear.position.set(-8.5, -22.7);
    this.shades.position.set(-5, -4.9);
    this.lock.position.set(12, -22.2);
  }

  /** Restore the two layers around the newly dressed head. No new display at a change of face. */
  dress(coat: PonyCoat) {
    const art = this.pictures;
    this.slot.addChildAt(this.under, 0);
    this.slot.addChild(this.fringe);
    this.neck.texture = art.detail(coat, 0);
    this.neck.width = 51;
    this.mane.texture = art.detail(coat, 1);
    this.mane.setSize(43, 47);
    this.ear.texture = art.detail(coat, 2);
    this.ear.setSize(29, 28);
    this.lock.texture = art.detail(coat, 3);
    this.lock.setSize(21, 18);
    this.glance.dress(art, coat);
    this.tongue.texture = art.detail(coat, 7);
    this.bubble.texture = art.detail(coat, 8);
    this.splash.texture = art.detail(coat, 9);
    this.shades.texture = art.detail(coat, 10);
    this.whiskers.texture = art.detail(coat, 11);
    this.shades.setSize(42, 39.5);
    this.whiskers.setSize(46, 41);
  }

  /** Plant the chin on the heard beat. The ear, forelock and mane follow a tenth of a cycle late. @hot */
  keepTime(
    s: FuryState,
    p: Pose,
    moves: PonyMoves,
    motion: CapsPort['motion'],
    flourish: boolean,
  ) {
    this.follow = 0;
    // The rehearsal rig uses a blank grid with no heard downbeat.
    if (motion !== 'full' || flourish || s.grid.zero === 0) return;
    if (this.take.bit || this.take.face === 'spiral' || !listening(s, moves)) {
      this.held = s.time;
      return;
    }
    const { beat, zero } = s.grid;
    // A release eases the weight back in without restarting the phrase.
    const go = s.phase === 'wave' && s.wave === 0 ? s.since : zero;
    const weight = ease.smoothstep(
      (s.time - Math.max(go, zero, this.held)) / 0.12,
    );
    const turn = ((s.time - zero) * (2 * Math.PI)) / (beat * beatsPerNod(beat));
    const dip = Math.cos(turn);
    const swing = Math.sin(turn);
    this.follow = (0.8 * dip + 0.6 * swing) * weight;
    // Let the mane carry time on its own through a run of kicks.
    const kick = Math.max(s.pony.lastKick.at, s.pony.aimedAt);
    const rest = s.time - kick - PONY_KICKS.flyingHoof.duration;
    const neck = weight * ease.smoothstep(rest / 0.12);
    // The idle scrape has a dip of its own. Blend the two instead of
    // adding them, or the chin can rise on a downbeat.
    const y = p.local[this.drop] ?? this.rest;
    const angle = p.local[this.nod] ?? 0;
    p.local[this.drop] = y + (4.6 * dip - 0.86 * (y - this.rest)) * neck;
    p.local[this.nod] =
      angle + (0.055 * dip + 0.016 * swing - 0.84 * angle) * neck;
  }

  /** Take up the previous swing at the kick tick, even between two draws. */
  buck(time: number) {
    if (this.kickedAt === time) return;
    const carry = flutter(time - this.kickedAt, this.swing);
    // Start on the rising arc at the same angle, without stacking impulses.
    this.swing = Math.asin(carry);
    this.kickedAt = time;
  }

  private hair(time: number, kick: number, lift: number) {
    const face = this.take.face;
    const phase = kick === this.kickedAt ? this.swing : 0;
    const flow = flutter(time - kick, phase);
    const slip = lift * 0.42;
    const singed = face === 'singed';
    this.mane.visible = !singed;
    this.mane.rotation =
      0.16 +
      slip +
      0.13 * Math.sin(time * 5) +
      flow * 0.86 -
      0.11 * this.follow;
    this.ear.visible = face === 'head' || face === 'smirk';
    this.ear.rotation =
      (face === 'head' ? 0.14 : -0.08) +
      0.11 * flick(time) -
      flow * 0.06 -
      0.23 * this.follow;
    this.lock.visible = face === 'head' || face === 'smirk';
    this.lock.rotation =
      0.27 + Math.sin(time * 5.7) * 0.1 - flow * 0.62 + 0.14 * this.follow;
  }

  private mouth(time: number) {
    const { face, progress, bit, elapsed } = this.take;
    this.tongue.visible = face === 'roar';
    if (this.tongue.visible) {
      const tuck =
        bit === 'diva' ? ease.smoothstep((progress - 0.88) / 0.12) : 0;
      const reach = ease.smoothstep(elapsed / 0.14) * (1 - tuck);
      this.tongue.position.set(7 + 2 * tuck, 14 - 5 * tuck);
      this.tongue.rotation = 0.29 + 0.36 * Math.sin(26 * time);
      this.tongue.setSize(12 + 28 * reach, 23 - 9 * tuck);
    }
    this.bubble.visible = bit === 'gum' && progress < 0.66;
    this.splash.visible = bit === 'gum' && progress >= 0.66;
    if (this.bubble.visible) {
      const size = 5 + 54 * ease.smoothstep(progress / 0.64);
      this.bubble.setSize(size);
      this.bubble.position.set(35, 1);
    }
    if (this.splash.visible) {
      const p = (progress - 0.66) / 0.34;
      this.splash.setSize(55 + 28 * p);
      this.splash.position.set(57 - 56 * ease.smoothstep(p), 3 - 20 * p);
      this.splash.rotation = p * 2;
      this.splash.alpha = 1 - ease.smoothstep((p - 0.52) / 0.48);
    }
  }

  private accessories(time: number) {
    const { bit, progress, face, elapsed } = this.take;
    this.shades.visible = face === 'shades';
    // Rock the lenses from the temple without revealing the painted frame beneath.
    if (this.shades.visible)
      this.shades.rotation = -0.02 - 0.056 * flutter(elapsed);
    this.whiskers.visible = bit === 'bowler' && progress >= 0.23;
    if (!this.whiskers.visible) return;
    const settle = ease.smoothstep((progress - 0.23) / 0.17);
    const whisk = this.whiskers;
    // Spin below the chin so the tips are level before they reach the smile.
    const rise = 1 - settle;
    whisk.position.set(24 - rise * 26, 6 + rise * 49 + Math.sin(26 * time));
    whisk.rotation =
      Math.PI * 2 * rise * rise - 0.09 + 0.11 * Math.sin(21 * time);
    whisk.alpha = Math.min(1, settle * 3, (1 - progress) * 8);
  }

  /** Sample the secondary motion with the same time and final pose as the feet. */
  draw(s: FuryState, p: Pose, time: number, facing: Side, lift: number) {
    this.slot.updateLocalTransform();
    this.slot.localTransform.apply(EYE, this.eye);
    this.eye.x *= facing;
    attach(this.neck, p, this.head, this.body);
    this.glance.draw(s, time, facing, this.take.face === 'head');
    this.hair(time, s.pony.lastKick.at, lift);
    this.mouth(time);
    this.accessories(time);
  }
}
