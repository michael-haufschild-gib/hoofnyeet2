import { Container, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { Debris } from '../../openers/debris';
import { Player } from '../../players/player';
import { costumePath, headlinerPath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import { ventImpulse } from '../vents/marks';
import { StitchedPanel } from '../venues/rigging';
import type { RidgeFrame } from './ridge';

const RIP = 0.09;
const CONTACT = 0.375;

function trestle(layer: Container, art: FuryArt, side: Side) {
  const strut = new Sprite(art.frame(costumePath('wrecks'), 349, 193, 22, 86));
  strut.anchor.set(0.5, 0);
  strut.position.set(15 * side, 24);
  strut.rotation = -side * 0.56;
  layer.addChild(strut);
  const shoe = stuntProp(art, 'big-top', layer, 3, 52, 'drum foot');
  shoe.position.set(59 * side, 88);
  shoe.scale.x *= -side;
  return { shoe, strut };
}

function splinters(layer: Container, art: FuryArt) {
  const burst = new Debris(layer);
  const keys = art.frame(headlinerPath('piano'), 600, 115, 54, 58);
  for (let i = 0; i < 9; i++) {
    const sign = i % 2 ? 1 : -1;
    const texture = i % 3 ? keys : art.common('carnage/droplet');
    burst.toss(
      texture,
      'lost keys',
      i * 0.005,
      0.43 + i * 0.02,
      24 + i,
      sign * (62 + i * 20),
      -242 - (i % 3) * 38,
      334,
      sign * (6 + i),
    );
  }
  return burst;
}

/** The two soft hammers push through from the back, each stretching its own cheek. */
class Mallet {
  private readonly stick: Sprite;
  private readonly side: Side;

  constructor(layer: Container, art: FuryArt, side: Side) {
    this.side = side;
    this.stick = stuntProp(art, 'wrecks', layer, 6, 103, 'inside mallet');
    this.stick.anchor.set(0.5, 0.92);
    this.stick.position.set(side * 55, 49);
  }

  /** Rock back after bottoming out. A simultaneous kick drives both cheeks. @hot */
  beat(flight: number, squash: number) {
    const blow = ventImpulse(flight, 0, 0.21, 0.8);
    const bounce = ventImpulse(flight, 0.63, 0.83, 1);
    this.stick.rotation = this.side * (0.56 - 1.04 * blow + 0.21 * bounce);
    this.stick.scale.y = (103 - 33 * blow - 9 * squash) / 144;
    return blow;
  }
}

class Membrane {
  readonly view = new Container({ label: 'snare' });
  private readonly skin: Sprite;
  private readonly hole: Sprite;
  private readonly face: StitchedPanel;
  private readonly left;
  private readonly right;

  constructor(art: FuryArt) {
    this.skin = stuntProp(art, 'wrecks', this.view, 4, 154, 'drum skin');
    this.hole = stuntProp(art, 'wrecks', this.view, 7, 154, 'burst skin');
    const page = {
      picture: art.get(costumePath('wrecks')),
      width: 576,
      height: 432,
    };
    this.face = new StitchedPanel(
      this.view,
      page,
      'passenger',
      [144, 144, 288, 288],
      13,
      13,
      [
        [184, 215, 42, 66, 0.18],
        [248, 215, 42, 66, 0.18],
        [216, 243, 39, 45, 0.23],
        [216, 208, 34, 36, 0.15],
      ],
    );
    this.face.mesh.label = 'pressed clown';
    this.face.mesh.pivot.set(216, 216);
    this.left = new Mallet(this.view, art, -1);
    this.right = new Mallet(this.view, art, 1);
  }

  /** The nose trails both punches. The mouth stays open until the lower lip snaps back. @hot */
  pose(t: number, w: MidwayWreck | null, finale: number) {
    const age = w?.elapsed ?? -1;
    const tear = finale >= RIP;
    const strain = ventImpulse(finale, 0, RIP, 0.22);
    const crash = ventImpulse(age, 0.35, 0.428, 0.71);
    const stretch = ease.outQuad((age - 0.35) / 0.115);
    const left = this.left.beat(w?.left.flight ?? 1, crash);
    const right = this.right.beat(w?.right.flight ?? 1, crash);
    const hit = Math.max(left, right, crash);
    this.view.rotation =
      0.028 * Math.sin(t * 3.2) + 0.14 * (left - right) + crash * 0.12;
    this.view.y = 10 - 12 * hit + 10 * strain;
    this.view.scale.set(1 + 0.085 * hit, 1 - 0.085 * hit);
    this.skin.visible = !tear;
    this.hole.visible = tear;
    this.face.mesh.visible = !tear && stretch > 0;
    if (!this.face.mesh.visible) return;
    const lag = (w?.swing ?? 0) * 5;
    this.face.mesh.scale.set(
      stretch * (0.76 + 0.19 * hit + 0.21 * strain),
      stretch * (0.81 + 0.16 * crash - 0.1 * hit + 0.23 * strain),
    );
    this.face.reset();
    this.face.pose(0, -13 * left, -8 * left, -0.21 * left, 1 + 0.39 * left);
    this.face.pose(1, 13 * right, -8 * right, 0.21 * right, 1 + 0.39 * right);
    this.face.pose(2, lag, 4 * Math.sin(t * 8) + 7 * hit);
    this.face.pose(3, -lag, 3 * hit, 0, 1 + 0.24 * hit, 1 + 0.26 * hit);
  }
}

/** A ringmaster's boot punches the clown through the drum. The lid gives way on the last note. */
export class BassDrum {
  readonly actor = 'piano';
  private readonly stage: RidgeFrame;
  private readonly clown;
  private readonly boot;
  private readonly drum;
  private readonly debris;
  private readonly pin = new Point();
  private lid: Container | null = null;
  private fired: number | null = null;
  private edge = 1;
  private landed = false;
  private spent = false;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    const { view } = stage;
    this.boot = trestle(view, art, -1);
    trestle(view, art, 1);
    this.clown = new Player('pieClown', art);
    this.clown.view.label = 'cannon clown';
    this.boot.shoe.label = 'kicking boot';
    view.addChild(this.clown.view);
    this.drum = new Membrane(art);
    view.addChild(this.drum.view);
    this.debris = splinters(stage.flight, art);
  }

  /** The pivot is animated by the pianist's own last recoil. */
  finish(seconds: number, body: Container) {
    this.fired = seconds;
    this.lid = body.getChildByLabel('lid', true);
    this.edge = body.x < 0 ? -1 : 1;
    return CONTACT + 0.06;
  }

  /** Keep the conductor peeking out from behind the rim until an outsized shoe finds him. @hot */
  private wind(t: number, age: number) {
    const flip = ease.smoothstep((age - 0.116) / 0.28);
    const strike = ventImpulse(age, 0.006, 0.153, 0.36);
    const bob = 0.5 + 0.5 * Math.sin(3.6 * t);
    const { shoe, strut } = this.boot;
    const angle = 0.56 + 1.49 * strike;
    const length = 77 + 33 * strike;
    shoe.position.set(
      strut.x - Math.sin(angle) * length,
      strut.y + Math.cos(angle) * length,
    );
    shoe.rotation = angle - 0.56 + strike * 0.9;
    shoe.scale.set(0.36 + 0.39 * strike);
    strut.rotation = angle;
    strut.scale.y = length / 86;
    const actor = this.clown.view;
    actor.visible = flip < 1;
    if (!actor.visible) return;
    this.clown.flail(t * 1.4 + flip);
    actor.position.set(
      (-88 + 12 * bob) * (1 - flip),
      (-18 - 10 * bob) * (1 - flip) - 51 * midwayArc(flip, 1),
    );
    actor.rotation = -0.48 - 0.11 * bob + 2.18 * flip;
    actor.scale.set(-0.98, 0.98);
  }

  /** Behind the case on the way in, in front of its shower of loose keys on the way out. @hot */
  private through(elapsed: number) {
    if (this.landed) {
      this.pin.copyFrom(this.stage.contact);
      return;
    }
    const lid = this.lid;
    if (lid && !lid.destroyed) this.stage.locate(this.pin, lid, 91, 0);
    if (elapsed < 0) return;
    this.landed = true;
    this.stage.release(this.pin);
    const layer = this.stage.flight;
    const world = layer.parent;
    if (world) world.setChildIndex(layer, world.children.length - 1);
  }

  /** The clown dives just out of sight behind the case, then comes up through the live lid. @hot */
  private fire(seconds: number) {
    const actor = this.clown.view;
    if (actor.parent !== this.stage.flight) this.stage.flight.addChild(actor);
    const elapsed = seconds - CONTACT;
    this.through(elapsed);
    const u = ease.linear((seconds - RIP) / (CONTACT - RIP));
    const gone = ease.linear(elapsed / 0.725);
    const arch = midwayArc(u, 1);
    const spin = this.edge;
    this.clown.flail(seconds * 3.2);
    actor.visible = gone < 1;
    const after = midwayArc(gone, 1);
    const back = spin === 1 ? this.stage.left : this.stage.right;
    const height = Math.max(
      23,
      Math.min(135, this.pin.y + 19, (this.pin.y - this.stage.roof) * 0.51),
    );
    actor.position.set(
      this.pin.x * u + (back - spin * 72 - this.pin.x) * gone,
      this.pin.y * u +
        arch * 76 -
        after * height +
        (this.stage.floor - this.pin.y) * gone * gone * gone,
    );
    const force = ventImpulse(elapsed, -0.05, 0.03, 0.19);
    actor.scale.set(
      -spin * (0.96 + 0.64 * after),
      0.97 + 0.76 * after + 0.49 * force,
    );
    actor.rotation = spin * (1.25 * (1 - u) - 8.9 * gone + arch);
    this.debris.update(elapsed, this.pin.x, this.pin.y);
    this.spent = gone >= 1;
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const age = this.fired === null ? -1 : seconds - this.fired;
    this.drum.pose(t, w, age);
    if (age < RIP) this.wind(t, w?.elapsed ?? -1);
    else if (!this.spent) this.fire(age);
  }
}
