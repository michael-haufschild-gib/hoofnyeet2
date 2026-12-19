import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { HAY_FLIGHT } from '../../sim/combat/supers';
import { actorDef } from '../../sim/content/roster';
import type {
  FuryEvent,
  FuryState,
  Missile,
  Side,
} from '../../sim/types/types';
import { stained } from '../arena/litter';
import { pictureOf } from '../gear/acts';
import { laneDepth, laneRise } from '../players/runway';
import type { Harvester } from './harvester';
import type { Theatre, Victim } from './weapon';
import type { Player } from '../players/player';

type Contact = Extract<FuryEvent, { type: 'bowled' }>;
const HAY = '/art/sprites/hay.webp';

/** A live bale keeps its own passenger, even if two landed on the same frame. */
class Bale {
  private readonly view = new Container({
    label: 'bloody bounce',
    visible: false,
  });
  private readonly straw: Sprite;
  private readonly rider = new Container({
    label: 'second thoughts',
    visible: false,
  });
  private readonly portrait: Sprite;
  private passenger: Player | undefined;
  private readonly side: Side;
  private readonly rollAt: number;
  private x = 0;
  private y = 0;
  private landed = -1;
  private angle = 0;
  private startY = 0;
  private sneezed = false;

  constructor(on: Theatre, layer: Container, m: Missile, rollAt: number) {
    this.rollAt = rollAt;
    this.side = m.side;
    this.portrait = pictureOf(on.art.actor(m.actor), 60);
    this.portrait.scale.x *= m.side;
    this.rider.addChild(this.portrait);
    this.straw = pictureOf(on.art.get(HAY), 53);
    this.straw.tint = stained(actorDef(m.actor).blood, 0.52);
    this.view.addChild(this.rider, this.straw);
    layer.addChild(this.view);
  }

  climb(player: Player) {
    this.portrait.visible = false;
    this.passenger = player;
    const { view, facing } = player;
    view.position.set(0, 0);
    view.rotation = 0;
    view.scale.set(facing === this.side ? -0.61 : 0.61, 0.61);
    this.rider.addChild(view);
  }

  /** Keep the impact stuck to its actual victim on a curved phone lane. */
  hit(ev: Contact, span: number, time: number) {
    const depth = laneDepth(span, Math.abs(ev.x));
    this.view.position.set(
      ev.x - ev.side * depth,
      -44 - laneRise(depth) - ev.y,
    );
    this.land(time);
  }

  private land(time: number) {
    this.landed = time;
    this.angle = Math.atan2(
      Math.sin(this.straw.rotation),
      Math.cos(this.straw.rotation),
    );
    this.startY = this.view.y;
    this.x = this.view.x;
    this.view.visible = true;
  }

  private soar(on: Theatre, mill: Harvester, k: number) {
    if (!this.view.visible) {
      this.view.visible = true;
      this.x = mill.spoutX;
      this.y = mill.spoutY;
      on.cues.play('tumbleweed', on.roll());
    }
    const rise = 4 * k * (1 - k);
    this.view.position.set(
      this.x * (1 - k),
      this.y * (1 - k) - k * 32 - rise * 123,
    );
    this.view.scale.set(0.72 + 0.28 * ease.outBack(k * 4), 1 + 0.19 * rise);
    this.straw.rotation = this.side * k * 2 * Math.PI;
  }

  private roll(m: Missile, span: number) {
    const depth = laneDepth(span, m.d);
    const spring = Math.abs(Math.sin(m.d * 0.018));
    this.view.position.set(
      (m.d - depth) * this.side,
      -24 - laneRise(depth) - spring * 47,
    );
    this.straw.rotation = (this.side * (m.d - depth)) / 39;
    this.view.scale.set(1.17 - spring * 0.19, 0.75 + 0.29 * spring);
  }

  private peek(on: Theatre, age: number) {
    const { view, straw, rider, side } = this;
    const settle = ease.outCubic(age / 0.18);
    const hop = Math.sin(Math.PI * settle);
    const goal = Math.min(
      on.stage.layout.span - 55,
      Math.max(154, Math.abs(this.x) + 41),
    );
    view.x = this.x + (side * goal - this.x) * settle;
    view.y = this.startY * (1 - settle) - settle * 22 - 21 * hop;
    const press = 1 - ease.outBack(age / 0.125);
    view.scale.set(1 + 0.37 * press, 1 - 0.4 * press);
    straw.rotation = this.angle * (1 - settle) + side * 0.22 * hop;
    const out = ease.outBack((age - 0.15) / 0.17);
    const look = ease.smoothstep((age - 0.35) / 0.125);
    const flee = ease.inQuad((age - 0.54) / 0.136);
    rider.visible = out > 0.05 && flee < 1;
    rider.y = -out * (1 - flee) * (40 + 12 * look);
    rider.x = side * (14 - 23 * look) * out;
    rider.rotation = side * (0.32 - 0.69 * look + 0.58 * flee);
    rider.scale.y = 0.63 + out * 0.33 + look * 0.19 - flee * 0.69;
    if (rider.visible) this.passenger?.flail(age * 3.6 + look * 0.45);
    if (look >= 0.66 && !this.sneezed) {
      on.cues.play('hay-sneeze', on.roll());
      this.sneezed = true;
    }
    if (age < 0.72) return true;
    on.arena.leave(straw.texture, view.x, 74, 53).tint = straw.tint;
    view.destroy({ children: true });
    return false;
  }

  /** The collision may already have retired the missile. */
  pose(on: Theatre, mill: Harvester, s: FuryState, m: Missile | undefined) {
    const t = s.time - this.rollAt;
    if (t < -HAY_FLIGHT - 0.000001) return true;
    if (this.landed < 0) {
      if (!m) this.land(s.time);
      else if (t < 0) this.soar(on, mill, ease.linear(1 + t / HAY_FLIGHT));
      else this.roll(m, on.stage.layout.span);
    }
    return this.landed < 0 || this.peek(on, s.time - this.landed);
  }
}

function findMeal(s: FuryState, uid: number) {
  for (const m of s.missiles) if (m.uid === uid) return m;
  return undefined;
}

/** Only an airborne bale needs a view. Grounded hay returns to the arena's existing litter pool. */
export class Straw {
  private readonly bales = new Map<number, Bale>();
  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  /** Claim only the body that flew. A stray tomato still stains the track. */
  board(victim: Victim) {
    const seat = this.bales.get(victim.uid);
    if (!seat) return false;
    if (victim.player) seat.climb(victim.player);
    return true;
  }

  /** A bale crosses the lane on exactly one enemy's time, never the next in the queue. */
  crush(time: number, ev: Contact, span: number) {
    const bale = this.bales.get(ev.source);
    if (!bale) return false;
    bale.hit(ev, span, time);
    return true;
  }

  /** Book the shot before it leaves the pipe. */
  step(on: Theatre, mill: Harvester, s: FuryState) {
    for (const m of s.missiles) {
      if (m.kind !== 'bale' || m.rollAt === undefined || this.bales.has(m.uid))
        continue;
      this.bales.set(m.uid, new Bale(on, this.layer, m, m.rollAt));
    }
    for (const [uid, bale] of this.bales) {
      if (!bale.pose(on, mill, s, findMeal(s, uid))) this.bales.delete(uid);
    }
    return this.bales.size > 0;
  }
}
