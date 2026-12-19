import { Container, type PointData, type Sprite } from 'pixi.js';
import type { Pose, Rig } from '../../../../../packages/rig/src/index';
import type { PerkId } from '../../sim/types/perk-ids';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { Farrier } from './boots';
import { Bridle } from './bridle';
import { Ordnance } from './ordnance';
import { onFoot, type Fitting } from './packing';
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

function mount(drawn: Container, name: 'tail' | 'torso') {
  const parent = drawn.getChildByLabel(name);
  if (!parent) throw new RangeError('Missing pony joint ' + name);
  return parent;
}

function clear(layer: Container) {
  for (const child of layer.removeChildren()) child.destroy({ children: true });
}

/** Every worn piece lives in the same slot as the part of the horse supporting its weight. */
export class PonyOutfit {
  private readonly art: FuryArt;
  private readonly rig: Rig;
  private readonly drawn: Container;
  private readonly head = new Container({ label: 'headstall' });
  private readonly tail = new Container({ label: 'breeching' });
  private readonly torso = new Container({ label: 'harness' });
  private held: readonly PerkId[] | null = null;
  private count = 0;
  private readonly gear: Pin[] = [];
  private worn: Dressed = {};
  private farrier?: Farrier;
  private straps?: Pannier;
  private eyes?: Bridle;
  private guns?: Ordnance;

  constructor(rig: Rig, drawn: Container, art: FuryArt) {
    this.rig = rig;
    this.drawn = drawn;
    this.art = art;
  }

  /** New coat drawings go on the same joints. Pull the old fastenings back through. */
  button(fringe: Container) {
    fringe.addChild(this.head);
    mount(this.drawn, 'tail').addChild(this.tail);
    mount(this.drawn, 'torso').addChild(this.torso);
  }

  private dress(held: readonly PerkId[]) {
    this.held = held;
    this.count = held.length;
    if (!this.count && !this.gear.length && !this.farrier) return;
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
    this.guns = new Ordnance(worn, this.art, this.torso);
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

  /** A cue happens on the tick it was earned, even when the art draws at half rate. */
  cue(s: FuryState, ev: FuryEvent) {
    if (!this.gear.length) return;
    const time = s.time;
    switch (ev.type) {
      case 'proc':
        if (!onFoot(ev.perk)) this.worn[ev.perk]?.fire(time);
        return;
      case 'gadget':
        this.worn[ev.id]?.fire(time);
        if (ev.frogs?.length) this.worn.frog?.fire(time);
        return;
      case 'beans':
      case 'bees':
      case 'piano':
        this.worn[ev.type]?.fire(time);
        return;
      case 'hurt':
        this.worn.tailwind?.fire(time);
        this.worn.udder?.fire(time);
        return;
      default:
        this.notice(time, ev);
    }
  }

  private notice(time: number, ev: FuryEvent) {
    let focus: Fitting;
    switch (ev.type) {
      case 'revive':
        focus = 'defib';
        break;
      case 'heal':
        focus = 'cupid';
        break;
      case 'trick':
        focus = 'confetti';
        break;
      case 'block':
        focus = 'helmet';
        break;
      case 'coins':
        focus = 'magnet';
        break;
      case 'armed':
        focus = 'pepper';
        break;
      case 'rampage':
        focus = 'disco';
        break;
      case 'rank':
        focus = 'jury';
        break;
      default:
        return;
    }
    this.worn[focus]?.fire(time);
  }

  /** Carry the last level's kit across the cut, then fit the purchase as the new coat goes on. */
  pose(s: FuryState, p: Pose, time: number, kick: number) {
    if (
      s.phase !== 'travel' &&
      (this.held !== s.perks || this.count !== s.perks.length)
    )
      this.dress(s.perks);
    this.farrier?.update(s, p, time);
    for (let i = 0; i < this.gear.length; i++) this.gear[i]?.sample(time);
    this.eyes?.pose(s, time, kick);
    this.straps?.pose(s, time, kick);
    this.guns?.pose(time, kick);
  }
}
