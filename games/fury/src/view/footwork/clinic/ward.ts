import { Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ScoredSet } from '../scored';
import {
  boot,
  fence,
  lane,
  lowerGum,
  rostrum,
  strap,
  winner,
} from './fixtures';

function smashed() {
  return new Graphics({ label: 'crack' })
    .poly([-93, -24, -47, -19, 2, 0, -28, -46, 18, -26, 61, -58], false)
    .stroke({ width: 5, color: 0x8fe7fe })
    .poly([53, 57, 22, 32, 28, 11, 2, 0, -46, 23, -75, 48], false)
    .stroke({ width: 5, color: 0x8fe7fe })
    .poly([76, -12, 23, -7, 0, 1, -14, 57], false)
    .stroke({ width: 3, color: 0xffffff });
}

/** Shared performers take the depth of their physical part, not the order of contact. */
export class Clinic extends ScoredSet {
  readonly lane;
  readonly pins;
  readonly rails;
  readonly socket;
  readonly skeleton;
  readonly root;
  readonly gum;
  readonly tooth;
  readonly kidneys;
  readonly scanner;
  readonly line;
  readonly crack;
  readonly cow;
  readonly surgeon;
  readonly heart;
  readonly patients;
  readonly gavel;
  readonly calves;
  readonly pliers;
  readonly rostrum;
  readonly hat;
  readonly boots;
  readonly bedpan;
  readonly gold;
  readonly rein;
  readonly sparks;

  constructor(art: FuryArt) {
    super(art, 'LLRLR', 'private practice');
    const layer = this.stage;
    this.lane = layer.addChild(lane());
    this.pins = Array.from({ length: 10 }, (_, i) =>
      this.prop(9, 'pin ' + (i + 1)),
    );
    this.rails = [
      layer.addChild(fence(true)),
      layer.addChild(fence(false)),
    ] as const;
    this.socket = layer.addChild(
      new Graphics({ label: 'socket' })
        .ellipse(0, 0, 154, 52)
        .fill(0x370f28)
        .ellipse(0, -5, 144, 44)
        .fill(0x9e214a)
        .ellipse(0, -3, 93, 25)
        .fill(0x360e22),
    );
    this.skeleton = this.prop(2, 'skeleton');
    this.root = layer.addChild(strap('root'));
    this.tooth = this.prop(1, 'tooth');
    this.gum = layer.addChild(lowerGum());
    this.cow = this.prop(7, 'cow');
    this.scanner = this.prop(6, 'scanner');
    this.line = layer.addChild(
      new Graphics({ label: 'ray' })
        .roundRect(-83, -5, 166, 11, 5)
        .fill(0x145397)
        .roundRect(-80, -2, 160, 5, 2)
        .fill(0x8ffaff)
        .circle(80, 0, 5)
        .circle(-80, 0, 5)
        .fill(0xfdfdf9),
    );
    this.crack = layer.addChild(smashed());
    this.surgeon = this.prop(4, 'surgeon');
    this.rein = layer.addChild(
      new Graphics({ label: 'rein', context: this.root.context }),
    );
    this.heart = this.prop(10, 'heart');
    const left = layer.addChild(boot('left boot'));
    this.boots = [
      left,
      layer.addChild(
        new Graphics({ label: 'right boot', context: left.context }),
      ),
    ] as const;
    for (const shoe of this.boots) shoe.pivot.set(8, 42);
    this.hat = this.prop(11, 'hat');
    this.rostrum = layer.addChild(rostrum());
    this.kidneys = Array.from({ length: 6 }, (_, i) =>
      this.prop(3, 'kidney ' + (i + 1)),
    );
    this.bedpan = this.prop(8, 'bedpan');
    this.gavel = this.prop(5, 'gavel');
    this.pliers = this.prop(0, 'pliers');
    // The hammer head, the space between the jaws and the calf's forehead.
    this.gavel.anchor.set(0.78, 0.23);
    this.pliers.anchor.set(0.77, 0.47);
    this.calves = [
      this.prop(7, 'calf'),
      this.prop(7, 'twins'),
      this.prop(7, 'triplets'),
    ] as const;
    for (const calf of this.calves) calf.anchor.set(0.59, 0.21);
    this.patients = [
      this.guest(),
      this.guest(),
      this.guest(),
      this.guest(),
      this.guest(),
    ] as const;
    this.gold = layer.addChild(winner());
    this.sparks = this.copies(
      new Graphics()
        .poly([-8, -15, 12, -6, 7, 19, -12, 9])
        .fill(0xffffff)
        .stroke({ width: 3, color: 0x562c39 }),
      'chip',
      8,
    );
  }
}

/** Drive into the mark, hold under compression, then recoil from the same point. */
export function plunge(age: number, wind: number, recoil: number) {
  return age < 0
    ? ease.inOutQuad(1 + age / wind)
    : 1 - ease.inOutQuad((age - 3) / recoil);
}

/** A short, directed spray of enamel, ticket paper, ice glass or rail splinters. */
export function scatter(
  set: Clinic,
  age: number,
  x: number,
  y: number,
  tint: number,
) {
  for (let i = 0; i < set.sparks.length; i++) {
    const flake = set.sparks[i];
    if (!flake) continue;
    const u = (age - (i % 3) * 1.5) / 76;
    flake.visible = u >= 0 && u < 1;
    if (!flake.visible) continue;
    const sign = i % 2 === 0 ? 1 : -1;
    const travel = 134 + (i % 4) * 83;
    flake.position.set(
      x + sign * travel * u,
      y + u * (437 * u - 152 - ((i * 83) % 281)),
    );
    flake.rotation = i + sign * u * 9;
    flake.tint = tint;
    const scale = (1.2 - u) * ((i % 3) * 0.24 + 0.42);
    flake.scale.set(scale * Math.cos(i + u * 7), scale);
  }
}
