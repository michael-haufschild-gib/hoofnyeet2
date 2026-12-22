import { Container, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import type { Acts } from '../gear/acts';
import type { Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { Weapon, type Theatre, type Victim } from './weapon';

const LIFE = 1.7;
/** Seconds a piano takes to arrive once it is over its target. */
const FALL = 0.42;
/** Seconds between the pianos nobody asked for. */
const STRAY = 0.16;
const WIDE = 150;
const TALL = 174;

// Pixel seams on the 387 × 449 upright. Anchor each section to the one underneath it.
function cabinet(
  art: FuryArt,
  box: Container,
  label: string,
  top: number,
  bottom: number,
) {
  const wood = art.actor('piano');
  const panel = box.addChild(
    new Sprite(art.frame(wood, 0, top, 387, bottom - top)),
  );
  panel.label = label;
  panel.anchor.set(0.5, 1);
  return panel;
}

function flyingKeys(art: FuryArt, box: Container) {
  const ivory = art.frame(art.actor('piano'), 193, 216, 9, 11);
  const keys: Sprite[] = [];
  for (let i = 0; i < 5; i++) {
    const key = box.addChild(new Sprite(ivory));
    key.label = 'flying ivory';
    key.anchor.set(0.5);
    keys.push(key);
  }
  return keys;
}

function rattle(keys: Sprite[], t: number, side: number) {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!key) continue;
    const age = (t - 0.044 - i * 0.012) / 0.47;
    key.visible = age >= 0 && age < 1;
    if (!key.visible) continue;
    const arc = 4 * age * (1 - age);
    key.x = side * ((i - 2) * 31 + (i - 1.3) * 69 * age);
    key.y = -160 * (1 - age) - arc * (263 + 49 * (i % 3));
    key.rotation = side * age * (7 + i * 2);
    const size = Math.min(1, (1 - age) * 6);
    key.scale.set(2.3 * size, 4.1 * size);
  }
}

class Upright extends Container {
  override destroy() {
    super.destroy({ children: true });
  }
}

/** Collapse the cabinet on the recorded downstroke and release its keys from the impact. */
export function pianoLesson(
  extras: Acts,
  art: FuryArt,
  x: number,
  floor: number,
  roll: number,
) {
  const box = new Upright({ label: 'Piano Lessons' });
  const side = Math.sign(x);
  const foot = cabinet(art, box, 'pedals', 269, 449);
  const top = cabinet(art, box, 'soundboard', 0, 191);
  const keys = cabinet(art, box, 'keyboard', 191, 269);
  const chips = flyingKeys(art, box);
  box.position.set(x, floor);
  const size = WIDE / 387;
  extras.play(0.64, box, (k) => {
    const t = k * 0.64;
    const crush = Math.min(1, t / 0.057);
    const spring = Math.max(0, 1 - Math.abs(t - 0.125) / 0.068);
    const jump = Math.min(1, Math.max(0, (t - 0.054) / 0.38));
    const up = 4 * jump * (1 - jump);
    const falling = Math.min(1, Math.max(0, (t - 0.38) / 0.22));
    const sink = falling * falling;
    box.scale.set(size, size * (1 - sink * 0.87));
    box.alpha = Math.min(1, (1 - k) * 7);
    foot.scale.y = 1 - 0.53 * crush + 0.27 * spring;
    foot.scale.x = 1 + 0.08 * crush;
    keys.y = -180 * foot.scale.y;
    keys.rotation = side * (0.23 * (crush - spring) - 0.35 * jump);
    top.y = keys.y - 78 - 146 * up;
    top.x = side * (43 * jump + 12 * spring);
    top.rotation = side * ((0.45 + roll * 0.18) * up + 0.17 * jump);
    rattle(chips, t, side);
  });
}

interface Stray {
  sprite: Sprite;
  x: number;
  age: number;
}

/** Piano rain: one upright per victim, and a few extra for the neighbours. */
export class PianoRain extends Weapon {
  private readonly held = new Map<number, Sprite>();
  private readonly strays: Stray[] = [];
  private due = 0.1;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    on.cues.play('rain-wind');
    on.cues.play('rain-diva');
  }

  private piano(x: number) {
    const sprite = new Sprite(this.on.art.actor('piano'));
    sprite.anchor.set(0.5, 1);
    sprite.setSize(WIDE, TALL);
    sprite.x = x;
    this.view.addChild(sprite);
    return sprite;
  }

  reach(_x: number, index: number) {
    return 0.4 + index * 0.1;
  }

  override doom(victim: Victim, k: number) {
    const piano =
      this.held.get(victim.index) ?? this.piano(victim.x + this.side * 8);
    this.held.set(victim.index, piano);
    piano.y = victim.y + victim.h / 2 - 1000 * (1 - k * k);
    piano.rotation = (1 - k) * (victim.index % 2 === 0 ? 0.9 : -0.9);
    victim.sprite.x = victim.x + Math.sin(this.age * 70 + victim.index) * 3;
  }

  private wreck(x: number, blood: number) {
    const { arena, art, cues, stage, gore, roll } = this.on;
    const wreck = arena.leave(art.actor('piano'), x, WIDE, TALL * 0.8);
    wreck.rotation = (roll() - 0.5) * 0.5;
    wreck.tint = stained(blood, 0.35);
    gore.spray(x, -30, 0x3a2a22, 10, 0, 0.9);
    cues.play('rain-piano', roll());
    cues.play('rain-wood', roll());
    stage.shake(0.5);
  }

  override finish(victim: Victim) {
    const { gore, arena, roll } = this.on;
    this.held.get(victim.index)?.destroy();
    this.held.delete(victim.index);
    gore.spray(victim.x, -14, victim.blood, 30, 0, 1.3);
    gore.giblets(victim.x, -20, victim.blood, 3, this.side);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.6);
    arena.crowd.splash(victim.x, victim.blood, 0.5);
    this.wreck(victim.x, victim.blood);
  }

  private land(stray: Stray) {
    const { arena, gore } = this.on;
    stray.sprite.destroy();
    this.wreck(stray.x, 0xffffff);
    arena.crowd.knock(stray.x, this.side);
    for (const hit of arena.props.smash(stray.x, 120, this.side))
      gore.spray(hit, -50, 0xc9a26a, 8, this.side);
  }

  step(dt: number) {
    if (this.age >= this.due && this.age < LIFE - FALL) {
      this.due += STRAY;
      const x = this.side * (170 + this.on.roll() * this.span * 1.2);
      this.strays.push({ sprite: this.piano(x), x, age: 0 });
    }
    for (let i = this.strays.length - 1; i >= 0; i -= 1) {
      const stray = this.strays[i];
      if (!stray) continue;
      stray.age += dt;
      const k = Math.min(1, stray.age / FALL);
      stray.sprite.y = 8 - 1000 * (1 - k * k);
      stray.sprite.rotation = (1 - k) * (i % 2 === 0 ? -0.8 : 0.8);
      if (k < 1) continue;
      this.land(stray);
      this.strays.splice(i, 1);
    }
    return this.age < LIFE || this.strays.length > 0;
  }
}
