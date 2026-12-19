import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { POSE_STRIDE } from '../../../../../packages/rig/src/index';
import { landedRecently } from '../../sim/combat/slay';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { PonyView } from '../pony-view';
import { stuntProp } from '../gear/acts';

function joint(pony: PonyView, name: string) {
  const index = pony.rig.boneIndex.get(name);
  if (index === undefined) throw new RangeError('Missing joint ' + name);
  return index * POSE_STRIDE;
}

function angle(pony: PonyView, at: number) {
  const w = pony.pose.world;
  return Math.atan2(w[at + 1] ?? 0, w[at] ?? 1);
}

/** One bone is hoisted out of each heel of the shadow as the spine rears. */
class Shank {
  private readonly leg: Sprite;
  private readonly at: number;
  private readonly body: number;
  private readonly step: number;
  private readonly back: boolean;
  private readonly scale: number;
  constructor(
    layer: Container,
    art: FuryArt,
    pony: PonyView,
    name: string,
    phase: number,
    hind: boolean,
    far: boolean,
  ) {
    const leg = stuntProp(art, 'bonebroth', layer, 5, 68, name);
    leg.anchor.set(0.625, 0.102);
    if (far) leg.tint = 0xb98099;
    this.leg = leg;
    this.at = joint(pony, name);
    this.body = joint(pony, 'body');
    this.scale = leg.scale.y;
    this.step = phase;
    this.back = hind;
  }

  pose(pony: PonyView, rise: number, gallop: number, age: number) {
    const { leg, at, body, step, scale } = this;
    const w = pony.pose.world;
    const foot = age * 23 + step;
    const x = (w[at + 4] ?? 0) - (w[body + 4] ?? 0);
    const y = (w[at + 5] ?? 0) - (w[body + 5] ?? 0);
    const pitch = angle(pony, at) - Math.PI / 2;
    const tilt = (this.back ? -1 : 1) * (1 - rise) * 1.6;
    leg.position.set(
      x,
      y +
        (1 - rise) * (this.back ? 89 : 69) -
        gallop * Math.max(0, Math.sin(foot)) * 13,
    );
    leg.rotation = tilt + pitch * (1 - gallop) + gallop * 0.83 * Math.sin(foot);
    leg.scale.set(
      -scale,
      scale * (1 + 0.09 * Math.max(0, -Math.cos(foot)) * gallop),
    );
    leg.alpha = 0.4 + 0.6 * rise;
  }
}

/** The second mare follows the live solved skeleton, even on a double kick or change of direction. */
export class XrayMare {
  readonly view = new Container({ label: 'marrow mare' });
  private readonly face = new Container({ label: 'rattling jaw' });
  private readonly ribs: Sprite;
  private readonly neck: Sprite;
  private readonly jaw: Sprite;
  private readonly tail: Sprite;
  private readonly legs: Shank[];
  private readonly head: number;
  private readonly body: number;
  private readonly dock: number;
  private kickAt = -5;
  private crowd = 0;
  private doze = 0;
  private direction = 1;
  private prior = 0;

  constructor(art: FuryArt, pony: PonyView) {
    const view = this.view;
    this.head = joint(pony, 'head');
    this.body = joint(pony, 'body');
    this.dock = joint(pony, 'tail');
    const fore = new Shank(view, art, pony, 'frontLeg1', Math.PI, false, true);
    const hind = new Shank(view, art, pony, 'backLeg1', 1.5, true, true);
    this.tail = stuntProp(art, 'bonebroth', view, 6, 83, 'tail whip');
    this.tail.anchor.set(0.113, 0.76);
    this.tail.scale.x *= -1;
    this.neck = stuntProp(art, 'bonebroth', view, 3, 35, 'atlas');
    this.neck.anchor.set(0.11, 0.51);
    this.neck.scale.y *= 0.73;
    this.ribs = stuntProp(art, 'bonebroth', view, 4, 127, 'second spine');
    this.ribs.scale.x *= -1;
    this.legs = [
      fore,
      hind,
      new Shank(view, art, pony, 'frontLeg2', 0, false, false),
      new Shank(view, art, pony, 'backLeg2', 4.65, true, false),
    ];
    view.addChild(this.face);
    this.jaw = stuntProp(art, 'bonebroth', this.face, 1, 54, 'mandible');
    this.jaw.anchor.set(0.85, 0.26);
    this.jaw.position.set(6, 2);
    const skull = stuntProp(
      art,
      'bonebroth',
      this.face,
      0,
      87,
      'still screaming',
    );
    skull.anchor.set(0.44, 0.5);
  }

  /** The jaw trails the planted leg by a few frames. */
  kick(time: number) {
    this.kickAt = time;
  }

  private nod(
    pony: PonyView,
    age: number,
    rise: number,
    snap: number,
    away: number,
  ) {
    const { neck, face, head, body } = this;
    const w = pony.pose.world;
    const x = (w[head + 4] ?? 0) - (w[body + 4] ?? 0) + 14;
    const y = (w[head + 5] ?? 0) - (w[body + 5] ?? 0) - 8;
    face.position.set(
      x + 33 * (1 - rise),
      y + 75 * (1 - rise) - 6 * snap - 103 * away + 21 * this.doze,
    );
    face.rotation =
      angle(pony, head) -
      snap * 0.24 +
      (rise - 1) * 1.7 +
      away * 3 +
      0.36 * this.doze;
    face.scale.set(-1, 1);
    face.alpha = 1 - away;
    this.jaw.rotation =
      -(0.26 + 0.08 * Math.sin(age * 17)) * (1 - this.doze) - 0.42 * snap;
    const ax = 36 * rise;
    const ay = -11 * rise;
    neck.position.set(ax, ay);
    const dx = face.x - ax,
      dy = face.y - ay + 4;
    neck.rotation = Math.atan2(dy, dx);
    neck.scale.x = Math.sqrt(dx * dx + dy * dy) / 106;
    neck.alpha = face.alpha;
  }

  private gallop(pony: PonyView, age: number, rise: number, away: number) {
    const { ribs, tail } = this;
    for (const leg of this.legs) leg.pose(pony, rise, away, age);
    ribs.rotation =
      angle(pony, this.body) * (1 - away) + 0.08 * Math.sin(age * 23) * away;
    ribs.y = (1 - rise) * 77;
    tail.position.set(-45, ribs.y - 8 - 44 * ribs.rotation);
    tail.rotation =
      angle(pony, this.dock) + 0.17 * Math.sin(13 * age) + (1 - rise) * 2.11;
  }

  /** Set down the ribs facing the exit they chose on the last kick. */
  pose(
    pony: PonyView,
    time: number,
    start: number,
    leaving: number,
    state: FuryState,
    span: number,
  ) {
    const age = Math.max(0, time - start);
    const away = ease.outCubic(leaving / 0.23);
    const rise = ease.outBack(age / 0.38);
    const snap = Math.sin(Math.PI * ease.linear((time - this.kickAt) / 0.21));
    if (leaving === 0) this.direction = pony.view.scale.x < 0 ? -1 : 1;
    const elapsed = Math.max(0, time - this.prior);
    this.prior = time;
    const settle = 1 - Math.exp(-14 * elapsed);
    const smaller =
      state.meter.detonationTick !== undefined ||
      state.meter.special !== undefined;
    this.crowd += ((smaller ? 1 : 0) - this.crowd) * settle;
    const doze = leaving === 0 && !landedRecently(state) ? 1 : 0;
    this.doze += (doze - this.doze) * settle;
    const scale =
      (1.62 + 0.06 * snap - this.crowd * 0.38) *
      (0.65 + 0.35 * rise) *
      (1 - 0.44 * away);
    const x =
      pony.bodyX * (1 - away) +
      this.direction * (span + 180) * ease.inQuad(leaving / 0.83);
    const torso = Math.max(-131, pony.bodyY - 38);
    const y =
      torso * rise * (1 - away) -
      52 * away -
      7 * snap +
      6 * away * Math.sin(age * 46);
    this.view.position.set(x, y);
    this.view.scale.set(this.direction * scale, scale);
    this.view.alpha = ease.linear(age / 0.16) * (1 - 0.52 * this.crowd);
    this.gallop(pony, age, rise, away);
    this.nod(pony, age, ease.outBack((age - 0.063) / 0.36), snap, away);
  }
}
