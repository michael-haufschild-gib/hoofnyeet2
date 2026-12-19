import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { SPECIAL_TICKS } from '../../../sim/combat/special';
import type { SpecialId } from '../../../sim/types/special';
import { CONTACT, STEP } from '../../../sim/tuning';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { BlackBelt } from '../../specials/black-belt';
import type { Rotor } from '../../specials/rotor';
import type { Picket } from './picket';

/** The original five and the time on their receipt, shared through the guard. */
export interface FullHouse {
  row: Picket[];
  atHit: number;
  id: SpecialId;
  started: number;
}

function arc(k: number) {
  return 4 * k * (1 - k);
}

function showAt(layer: Container, part: Container) {
  if (part.parent !== layer) layer.addChild(part);
}

function throwAway(p: Picket, time: number, span: number) {
  const { side, x, y, at } = p.release;
  const k = ease.linear((time - at) / 0.37);
  p.view.alpha = 1 - ease.inQuad((k - 0.68) / 0.32);
  p.view.position.set(
    x + (side * (span + 36) - x) * k,
    y - 113 * arc(k) + 128 * k * k,
  );
  p.load.fly(42 + 11 * arc(k), side * k * 9, time, side, 1 - k);
}

function bury(p: Picket, t: number, i: number, side: Side) {
  const k = ease.linear((t - i * 0.022) / 0.22);
  const tumble = ease.linear((t - i * 0.022 - 0.22) / 0.36);
  const l = ease.inQuad(k);
  const x = p.joint.x * (1 - l) + side * (CONTACT + i * 4) * l;
  const y = p.joint.y * (1 - l) - 74 * arc(k) - l * 36;
  p.view.position.set(
    x + side * tumble * (90 + i * 28),
    y - arc(tumble) * 68 + tumble * 44,
  );
  p.view.rotation = side * (k * 5 + tumble * 4);
  p.view.alpha = 1 - ease.inQuad(tumble);
  p.load.fly(p.joint.size * (1 - 0.42 * tumble), 0.43 * k, t, side, arc(k));
}

function upheaval(
  p: Picket,
  age: number,
  i: number,
  span: number,
  split: boolean,
) {
  const k = ease.linear((age - i * 0.018) / 0.69);
  const { x, y, size } = p.joint;
  const kick = ease.outCubic(k / 0.34);
  const side = p.side;
  const goal = (span - 37 - i * 27) * side;
  const sweep = ease.inQuad(k);
  p.view.position.set(
    x * (1 - sweep) + goal * sweep - side * 24 * arc(k),
    y - arc(k) * (94 + 15 * i) + 232 * sweep,
  );
  p.view.rotation = side * (k * (split ? 5.4 : 8.8) - 0.34 * kick);
  p.view.alpha = 1 - ease.inQuad((k - 0.8) * 5);
  p.load.fly(size, side * Math.sin(k * 17) * 0.27, age, side, kick);
}

/** A pair of stripped-off legs tries to pedal the Meat Copter long after the body has gone. */
class Pedals {
  readonly view = new Container({ label: 'pedalling' });
  private readonly pair: Sprite[];

  constructor(art: FuryArt) {
    const leg = art.get('/art/sprites/skeletal-hind-leg.webp');
    this.pair = [pictureOf(leg, 44), pictureOf(leg, 44)];
    for (const foot of this.pair) {
      this.view.addChild(foot);
      foot.anchor.set(0.6, 0.05);
    }
    this.view.visible = false;
  }

  pose(rotor: Rotor, t: number) {
    this.view.visible = t > 0.42 && t < 1.22;
    if (!this.view.visible) return;
    rotor.hitch(4, this.view.position);
    this.view.y += 8 + 84 * ease.inQuad((t - 1) * 5);
    this.view.alpha =
      ease.outQuad((t - 0.42) * 8) * (1 - ease.inQuad((t - 1) * 5));
    for (let i = 0; i < this.pair.length; i++) {
      const foot = this.pair[i];
      if (!foot) continue;
      const turn = t * 43 + i * Math.PI;
      foot.position.set(i ? 7 : -7, -6 * Math.cos(turn));
      foot.rotation = (i ? -0.32 : 0.32) + Math.sin(turn) * 0.61;
    }
  }
}

/** Choreography begins on the first paid contact, never on a provisional button press. */
export class RailBreak {
  private show: FullHouse | null = null;
  private start = 0;
  private caught: Side | null = null;
  private counter: Side | null = null;
  private readonly shot = new Sprite({ label: 'five screaming faces' });
  private readonly near = new Container({ label: 'flying front row' });
  private readonly far: Container;
  private readonly pedals: Pedals;

  constructor(back: Container, fx: Container, art: FuryArt) {
    this.far = back;
    this.pedals = new Pedals(art);
    this.shot.visible = false;
    this.shot.anchor.set(0.5);
    fx.addChild(this.near, this.pedals.view, this.shot);
  }

  /** Give every rib and joint back to the stand, including the ones on a blade. */
  clear() {
    if (!this.show) return;
    for (const p of this.show.row) {
      showAt(this.far, p.view);
      p.clear();
    }
    this.show = null;
    this.pedals.view.visible = false;
    this.shot.visible = false;
    this.shot.texture = Texture.EMPTY;
  }

  /** A trailing save drives the pile into the oncoming side, whatever opened the ticket. */
  spend(show: FullHouse, time: number, block: Side | null) {
    this.clear();
    this.show = show;
    this.start = time;
    this.caught = block;
    this.counter = null;
    // Old occupants start behind the next threat. Bring only the airborne pass in front of the blade.
    this.near.parent?.addChild(this.pedals.view, this.near, this.shot);
    for (const p of show.row) {
      p.tear(show.id === 'quake' || block !== null);
      p.hook.x = p.side * 132;
      p.hook.y = -114;
      if (show.id !== 'quake' || block) showAt(this.near, p.view);
    }
  }

  /** Each actual kick can throw one rider while both arms are still spinning. */
  fling(time: number, side: Side) {
    if (this.show?.id !== 'copter' || this.caught) return;
    for (const p of this.show.row)
      if (p.release.at < 0) {
        p.letGo(time, side);
        return;
      }
  }

  /** A kicked-back round takes the whole choir out through the same jaw. */
  belch(side: Side, ammo: Texture) {
    if (this.show?.id !== 'dung' || this.counter) return;
    this.counter = side;
    this.shot.texture = ammo;
  }

  private rotor(
    p: Picket,
    i: number,
    t: number,
    now: number,
    span: number,
    rotor: Rotor,
  ) {
    if (p.release.at < 0 && t >= 0.68 + i * 0.057) p.letGo(now, p.side);
    if (p.release.at >= 0) {
      showAt(this.near, p.view);
      return throwAway(p, now, span);
    }
    const front = rotor.hitch(i, p.hook);
    showAt(front ? this.near : this.far, p.view);
    const saddle = i === 4;
    p.hook.y -= saddle ? 23 : 9;
    const k = ease.smoothstep((now - this.start - i * 0.018) / 0.235);
    const { x, y, size } = p.joint;
    p.view.position.set(
      x + (p.hook.x - x) * k,
      y + (p.hook.y - y) * k - 67 * arc(k),
    );
    p.load.fly(
      size + ((saddle ? 43 : 54) - size) * k,
      p.side *
        (saddle ? 0.47 * Math.sin(18 * t) : k * 2.4 + 1.06 * Math.sin(16 * t)),
      now,
      p.side,
      k,
    );
  }

  private swallow(
    p: Picket,
    i: number,
    t: number,
    now: number,
    span: number,
    duel: BlackBelt,
  ) {
    const since = now - this.start;
    const k = ease.inQuad(
      (Math.min(since, (t - 0.21) * 0.95) - i * 0.053) / 0.26,
    );
    const side = this.counter ?? p.side;
    if (k < 1) duel.swallow(p.side, p.hook);
    else if (this.counter) duel.swallow(side, p.hook);
    const { x, y, size } = p.joint;
    const mouth = p.hook;
    p.view.position.set(
      x + (mouth.x - x) * k,
      y + (mouth.y - y) * k - 49 * arc(k),
    );
    p.load.fly(size * (1 - k), p.side * k * 4.5, now, p.side, 1 - k);
    const out = Math.min(since - 0.48, (t - 0.87) * 0.95);
    if (out <= 0) return;
    if (p.release.at < 0) p.letGo(now, side);
    if (!this.counter) return throwAway(p, now, span);
    this.salvo(p, i, out, span, side);
  }

  /** All five travel as a single round. Their faces stretch as the last one clears the jaw. */
  private salvo(p: Picket, i: number, out: number, span: number, side: Side) {
    const u = ease.linear(out / 0.38);
    if (i === 0) {
      const from = p.release;
      const size = ease.outBack(u * 8);
      this.shot.position.set(
        from.x + (side * (span + 134) - from.x) * u,
        from.y - 39 * arc(u) + 52 * u * u,
      );
      this.shot.visible = u < 1;
      this.shot.setSize(size * 41, size * 37);
      this.shot.rotation = side * u * 8;
    }
    const grow = ease.outBack((u - 0.043 * i) * 7);
    p.view.position.set(
      this.shot.x - side * (21 + 26 * i) * grow,
      this.shot.y + 9 * Math.sin(i * 1.9 - 18 * u),
    );
    p.view.alpha = 1 - ease.inQuad((u - 0.81) / 0.19);
    p.load.fly(
      (29 + 4 * i) * grow,
      side * (0.17 + 0.25 * Math.sin(15 * u)),
      out,
      side,
      0.9 + i * 0.19,
    );
  }

  private finished(id: SpecialId, age: number, t: number) {
    if (this.caught) return age > 0.68;
    if (id === 'copter') return t > 1.25 && age > 0.38;
    if (id === 'dung') return t > 1.29 && age > 0.86;
    return age > 0.77;
  }

  /** Each leg keeps its own point on the real moving belt or jaw. */
  pose(time: number, span: number, rotor: Rotor, duel: BlackBelt) {
    const show = this.show;
    if (!show) return;
    const age = time - this.start;
    const t = (time - show.started) / (SPECIAL_TICKS[show.id] * STEP);
    if (this.finished(show.id, age, t)) return this.clear();
    if (show.id === 'copter' && !this.caught) this.pedals.pose(rotor, t);
    let i = 0;
    for (const p of show.row) {
      if (this.caught) bury(p, age, i, this.caught);
      else if (show.id === 'copter') this.rotor(p, i, t, time, span, rotor);
      else if (show.id === 'dung') this.swallow(p, i, t, time, span, duel);
      else upheaval(p, age, i, span, show.id === 'quake');
      i++;
    }
  }
}
