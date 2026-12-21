import { OPENING_MARKS as MARK } from '../../rigs/headliners/marks';
import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import type { Enemy, FuryState } from '../../sim/types/types';
import { Player } from '../players/player';
import { headlinerPath } from '../players/program';
import { CombineApron, type MillPose } from './conveyor';
import { Debris } from './debris';

/** Two pairs of opposing teeth, cut from the same blade as the upper jaw. */
export class Rollers {
  private readonly strips: Sprite[] = [];
  private readonly stain: Sprite;

  constructor(mill: Container, art: FuryArt) {
    const steel = art.frame(headlinerPath('baler'), 41, 84, 116, 31);
    for (let i = 0; i < 4; i++) {
      const strip = new Sprite(steel);
      strip.label = 'grinder';
      strip.anchor.set(0.5);
      this.strips.push(strip);
      mill.addChild(strip);
    }
    this.stain = new Sprite(art.common('carnage/splat'));
    this.stain.anchor.set(0.5);
    this.stain.setSize(94, 47);
    this.stain.position.set(-72, 14);
    mill.addChild(this.stain);
  }

  /** Rotate the teeth through the nip in opposite directions. @hot */
  turn(turns: number, wet: number) {
    for (let i = 0; i < this.strips.length; i++) {
      const strip = this.strips[i];
      if (!strip) continue;
      tooth(strip, turns + (i % 2) * 0.5, i < 2);
    }
    this.stain.alpha = 0.64 * wet;
  }
}

function tooth(strip: Sprite, turns: number, top: boolean) {
  const p = turns + (top ? 0 : 0.24);
  const theta = (p - Math.floor(p)) * Math.PI;
  const dy = Math.cos(theta) * 11;
  strip.position.set((top ? -65 : -72) + dy * 0.27, top ? -7 - dy : 19 + dy);
  strip.scale.set(0.67, (top ? 0.46 : -0.42) * Math.sin(theta));
}

function supper(layer: Container, art: FuryArt, name: string) {
  const sheep = new Player('sheep', art);
  layer.addChild(sheep.view);
  sheep.view.label = name;
  return sheep;
}

function gulp(sheep: Player, p: number, size: number, atop: number) {
  const body = sheep.view;
  body.visible = p < 1;
  if (!body.visible) return;
  const feed = ease.smoothstep(p);
  const squeeze = ease.smoothstep((p - 0.45) / 0.55);
  const up = 1 - ease.smoothstep((p + 0.19) / 0.74);
  const shudder = Math.sin(p * 22);
  sheep.flail(p * 1.6);
  body.position.set(
    -149 + 80 * feed + atop * up * 0.11,
    -16 + 20 * feed - atop * up + 4 * shudder,
  );
  body.rotation = 0.12 + up * (atop ? -0.38 : 0.34) + shudder * 0.12;
  body.scale.set(-size * (1 - squeeze * 0.81), size * (1 - squeeze * 0.86));
}

function mince(spray: Debris, art: FuryArt, bite: number, dir: number) {
  const wool = art.cutout('paddock', 0);
  const drop = art.common('carnage/droplet');
  spray.toss(wool, 'flying wool', bite, 0.27, 41, -96, -262, 222, -6);
  spray.toss(wool, 'flying wool', bite + 0.028, 0.22, 26, 53, -222, 164, 4);
  spray.toss(
    art.common('sprites/eye'),
    'eyeball',
    bite,
    0.3,
    32,
    -103,
    -453,
    375,
    9 * dir,
  );
  spray.toss(
    art.common('carnage/sausage'),
    'link',
    bite + 0.02,
    0.245,
    56,
    -29,
    -389,
    279,
    8,
  );
  for (let i = 0; i < 6; i++) {
    const drift = (i % 2 === 1 ? -22 : 8) * i;
    spray.toss(
      drop,
      'drip',
      bite + 0.009 * i,
      0.21,
      19 + i * 2,
      drift,
      -201 - 46 * i,
      180 + i * 15,
      dir * 4 + i,
    );
  }
}

/** The mill catches a second sheep clinging to the first. Both feed the same live barrel. */
export class Grinder {
  readonly mill: Container;
  belt?: CombineApron;
  private turns = 0;
  private readonly rollers: Rollers;
  private readonly lunch = new Container({ label: 'lunch' });
  private readonly first: Player;
  private readonly second: Player;
  private readonly spray = new Debris(this.lunch);

  constructor(rig: Container, art: FuryArt) {
    const mill = rig.getChildByLabel('mill');
    if (!mill) throw new Error('Combine needs its rollers');
    this.mill = mill;
    this.rollers = new Rollers(mill, art);
    mill.addChild(this.lunch);
    this.second = supper(this.lunch, art, 'seconds');
    this.first = supper(this.lunch, art, 'mutton');
    mince(this.spray, art, MARK.baler.firstBite, 1);
    mince(this.spray, art, MARK.baler.secondBite, -1);
    this.spray.toss(
      art.common('carnage/heart'),
      'flying heart',
      MARK.baler.secondBite + 0.006,
      0.33,
      50,
      -190,
      -310,
      210,
      -6.6,
    );
  }

  /** The guest leaves the foreground to the principal. */
  engage(art: FuryArt, principal: boolean) {
    if (principal) this.belt = new CombineApron(this.mill, art);
  }

  private snack(p: number) {
    this.lunch.visible = p >= 0 && p < 1;
    if (!this.lunch.visible) return;
    this.first.view.visible = false;
    const sheep = this.second;
    const flight = ease.smoothstep(p / 0.68);
    const spring = Math.sin(Math.PI * flight);
    sheep.flail(1.4 * p);
    const body = sheep.view;
    body.visible = p < 0.69;
    const scale =
      0.87 * ease.outBack(p / 0.18) * (1 - ease.smoothstep((p - 0.46) / 0.22));
    body.position.set(5 - 77 * flight - 41 * spring, 5 - 102 * spring);
    body.rotation = 0.18 + 6.3 * flight;
    body.scale.set(-scale, scale);
    this.spray.update(0.45 + (p - 0.54) * 1.24, -72, 5);
  }

  /** A contact hold pins the body while the motor still reacts to the hit. */
  haul(floor: Container, s: FuryState, boss: MillPose, e: Enemy, span: number) {
    if (!this.belt) return;
    this.belt.place(floor, s, boss, e, span);
    if (boss.entrance < 1) return;
    this.turns = (s.time - e.born) * 4.4 + this.belt.slip;
    this.rollers.turn(this.turns, 1);
    this.snack(this.belt.gulp);
  }

  /** The rollers keep turning through the fight. @hot */
  update(p: number, seconds: number) {
    if (p >= 1 && this.belt?.mounted) return;
    this.turns = seconds * 4.4;
    this.rollers.turn(this.turns, ease.smoothstep((p - 0.44) / 0.04));
    this.lunch.visible = p < 1;
    if (!this.lunch.visible) return;
    gulp(this.first, (p - 0.285) / 0.213, 0.9, 0);
    gulp(this.second, (p - 0.411) / 0.294, 0.83, 57);
    this.spray.update(p, -74, 0);
  }

  /** Reverse out of the exact last tooth pose, even on a kill before the first egg. @hot */
  reverse(age: number) {
    this.belt?.fold(age);
    this.lunch.visible = false;
    this.rollers.turn(this.turns - age * (2.5 + 9 * age), 1);
  }
}
