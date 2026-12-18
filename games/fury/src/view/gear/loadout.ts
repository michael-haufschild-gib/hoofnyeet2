import { Container, Sprite, Texture } from 'pixi.js';
import { gadgetPeriod } from '../../sim/gear/gadgets';
import type { PerkId } from '../../sim/types/perk-ids';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { PERKS_PER_ROW, uiScale } from '../hud';
import type { Layout } from '../stage';

function iconPath(id: PerkId) {
  return '/arcade/gear/' + id + '.webp';
}

/**
 * The run's perks as a strip of icons under the rage meter. A machine's icon
 * dims while it winds up again and jumps when it fires.
 */
export class Loadout {
  readonly view = new Container();
  private readonly icons = new Map<PerkId, Sprite>();
  private readonly pops = new Map<PerkId, number>();
  private readonly art: FuryArt;

  constructor(art: FuryArt) {
    this.art = art;
  }

  /** Makes one perk's icon jump. */
  pop(id: PerkId) {
    this.pops.set(id, 1);
  }

  /** True while a perk's icon is still mid-jump. */
  popping(id: PerkId) {
    return (this.pops.get(id) ?? 0) > 0.2;
  }

  private icon(id: PerkId) {
    const known = this.icons.get(id);
    if (known) {
      if (known.texture === Texture.EMPTY)
        known.texture = this.art.get(iconPath(id));
      return known;
    }
    void this.art.load(iconPath(id));
    const sprite = new Sprite(this.art.get(iconPath(id)));
    sprite.anchor.set(0.5);
    this.icons.set(id, sprite);
    this.view.addChild(sprite);
    return sprite;
  }

  /** 0.4 just after a machine fires, rising to 1 as it comes due again. */
  private charge(s: FuryState, id: PerkId) {
    const gadget = s.gadgets.find((entry) => entry.id === id);
    if (!gadget) return 1;
    const span = gadgetPeriod(gadget) * s.grid.beat;
    const left = Math.max(0, gadget.next - s.time);
    return 1 - 0.6 * Math.min(1, left / Math.max(0.01, span));
  }

  /** Lays the strip out for this frame. */
  update(s: FuryState, layout: Layout, dt: number) {
    const ui = uiScale(layout);
    const held = [...new Set(s.perks)];
    for (const [id, sprite] of this.icons) sprite.visible = held.includes(id);
    held.forEach((id, index) => {
      const sprite = this.icon(id);
      const pop = this.pops.get(id) ?? 0;
      this.pops.set(id, Math.max(0, pop - dt * 4));
      sprite.setSize(26 * ui * (1 + pop * 0.7));
      sprite.alpha = this.charge(s, id);
      sprite.position.set(
        (27 + (index % PERKS_PER_ROW) * 29) * ui,
        (66 + Math.floor(index / PERKS_PER_ROW) * 29) * ui,
      );
    });
  }
}
