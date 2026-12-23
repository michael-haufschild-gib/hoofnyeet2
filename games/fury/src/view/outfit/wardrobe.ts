import { Container, type PointData, type Sprite } from 'pixi.js';
import type { Pose, Rig } from '../../../../../packages/rig/src/index';
import type { PerkId } from '../../sim/types/perk-ids';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { Farrier } from './boots';
import { Bridle } from './bridle';
import { Ordnance } from './ordnance';
import { onFoot, sameOutfit } from '../../content/outfit';
import { Pannier } from './pannier';
import { Pin, type Dressed } from './pins';

// UV landmarks in each 144-pixel cell, before a pin's anchor, mirror or recoil.
const TERMINALS = {
  coil: [
    [73.5, 19.5],
    [72.5, 18.5],
    [73.5, 17.5],
  ],
  beans: [[18, 71]],
  sheepish: [
    [24, 56],
    [27, 57],
    [35, 66],
  ],
  cod: [[132, 58]],
  honk: [
    [121, 36],
    [121, 54],
    [120, 68],
  ],
} as const;

function terminal(id: keyof typeof TERMINALS, pin: Pin) {
  const ports = TERMINALS[id];
  return ports[pin.level - 1] ?? ports[0];
}

function mount(drawn: Container, name: 'head' | 'tail' | 'torso') {
  const parent = drawn.getChildByLabel(name);
  if (!parent) throw new RangeError('Missing pony joint ' + name);
  return parent;
}

function clear(layer: Container) {
  for (const child of layer.removeChildren()) child.destroy({ children: true });
}

/** Loose tack peaks after the body has moved, then swings back past the buckle. @hot */
function swing(age: number) {
  if (age < 0 || age >= 0.43) return 0;
  const decay = 1 - age / 0.43;
  return Math.sin(29 * age) * decay * decay;
}

/** Every worn piece lives in the same slot as the part of the horse supporting its weight. */
export class PonyOutfit {
  private readonly art: FuryArt;
  private readonly rig: Rig;
  private readonly drawn: Container;
  private readonly head = new Container({ label: 'headstall' });
  private readonly tail = new Container({ label: 'breeching' });
  private readonly torso = new Container({ label: 'harness' });
  private held: readonly PerkId[] = [];
  private readonly gear: Pin[] = [];
  private worn: Dressed = {};
  private farrier?: Farrier;
  private straps?: Pannier;
  private eyes?: Bridle;
  private guns?: Ordnance;
  private joltAt = -1;
  private side: Side = 1;

  constructor(rig: Rig, drawn: Container, art: FuryArt) {
    this.rig = rig;
    this.drawn = drawn;
    this.art = art;
  }

  /** New coat drawings go on the same joints. Pull the old fastenings back through. */
  button(fringe: Container, drawn = this.drawn) {
    fringe.addChild(this.head);
    mount(drawn, 'tail').addChild(this.tail);
    mount(drawn, 'torso').addChild(this.torso);
  }

  /** The skull has no forelock, so the bridle fastens straight to its head slot. */
  handOver(drawn: Container) {
    this.turn(0);
    if (this.gear.length) this.button(mount(drawn, 'head'), drawn);
    this.farrier?.handOver(drawn);
  }

  private turn(amount: number) {
    if (amount === 0 && this.torso.x === 0) return;
    this.torso.scale.x = 1 - 0.6 * amount;
    this.torso.x = 24 * amount;
    // The side straps recede faster than the rack across the spine.
    const rack = this.guns?.rack;
    if (!rack) return;
    rack.x = (10 * amount - this.torso.x) / this.torso.scale.x;
    rack.scale.x = (1 - 0.24 * amount) / this.torso.scale.x;
  }

  private dress(held: readonly PerkId[]) {
    this.held = held.slice();
    this.gear.length = 0;
    this.worn = {};
    clear(this.head);
    clear(this.tail);
    clear(this.torso);
    for (const id of held) {
      if (onFoot(id)) {
        this.farrier ??= new Farrier(this.rig, this.drawn, this.art);
        continue;
      }
      if (this.worn[id]) continue;
      const pin = new Pin(id, this.art, held);
      this.gear.push(pin);
      this.worn[id] = pin;
    }
    this.farrier?.dress(held);
    const worn = this.worn;
    this.eyes = new Bridle(worn, this.head, this.tail);
    this.straps = new Pannier(worn, this.gear, this.art, this.torso, this.tail);
    this.guns = new Ordnance(worn, this.art, this.torso, TERMINALS.beans[0]);
  }

  /** The steel adds height to the brim, even after it has taken a dent. */
  get hatLift() {
    const cap = this.worn.helmet;
    return cap ? 19 - 30 * cap.view.scale.y : 0;
  }

  /** The discharge point on the live piece after this frame's turn and recoil. @hot */
  muzzle(id: keyof typeof TERMINALS, layer: Container, out: PointData) {
    const pin = this.worn[id];
    if (!pin) return false;
    const plate = id === 'beans' ? this.guns?.nozzle : pin.part;
    if (!plate) return false;
    const { width, height } = plate.texture.orig;
    const point = terminal(id, pin);
    out.x = (point[0] / 144 - plate.anchor.x) * width;
    out.y = (point[1] / 144 - plate.anchor.y) * height;
    layer.toLocal(out, plate, out);
    return true;
  }

  /** A long arm borrows the fitted head, even on a turn away from the target. */
  extend(id: 'honk' | 'cod', tip: Sprite) {
    const pin = this.worn[id];
    if (!pin) return;
    const [x, y] = terminal(id, pin);
    tip.texture = pin.part.texture;
    tip.anchor.set(x / 144, y / 144);
    return pin.part;
  }

  private jolt(
    time: number,
    ev: Extract<FuryEvent, { type: 'block' | 'hurt' }>,
  ) {
    this.joltAt = time;
    this.side = ev.side;
    if (ev.type === 'block') this.worn.helmet?.fire(time);
    else {
      this.worn.tailwind?.fire(time);
      this.worn.udder?.fire(time);
    }
  }

  /** A cue happens on the tick it was earned, even when the art draws at half rate. */
  cue(s: FuryState, ev: FuryEvent) {
    if (!this.gear.length) return;
    const time = s.time;
    switch (ev.type) {
      case 'gadget':
        this.worn[ev.id]?.fire(time);
        if (ev.frogs?.length) this.worn.frog?.fire(time);
        return;
      case 'beans':
      case 'bees':
        this.worn[ev.type]?.fire(time);
        return;
      case 'vip':
        if (ev.outcome === 'spared') this.worn.cupid?.fire(time);
        return;
      case 'block':
      case 'hurt':
        this.jolt(time, ev);
        break;
      case 'rampage':
        this.worn.disco?.fire(time);
        break;
    }
    this.straps?.cue(s, ev);
  }

  /** Carry the last level's kit across the cut, then fit the purchase as the new coat goes on. */
  pose(s: FuryState, p: Pose, time: number, kick: number, turn: number) {
    if (s.phase !== 'travel' && !sameOutfit(this.held, s.perks))
      this.dress(s.perks);
    this.farrier?.update(s, p, time);
    if (!this.gear.length) return;
    for (let i = 0; i < this.gear.length; i++) this.gear[i]?.sample(time);
    const face = this.drawn.parent?.scale.x ?? 1;
    const jolt = this.side * face * swing(time - this.joltAt);
    const load = swing(time - s.pony.lastKick.at) - 0.8 * jolt;
    this.turn(turn);
    this.eyes?.pose(s, time, kick, load);
    this.straps?.pose(s, time, kick, load);
    this.guns?.pose(time, kick, load);
  }
}
