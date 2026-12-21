import { Container, Sprite } from 'pixi.js';
import { gadgetPeriod } from '../../sim/gear/gadgets';
import type { PerkId } from '../../sim/types/perk-ids';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { fitWord, inkLabel } from '../controls/keycap';
import { outfitCell, sameOutfit } from '../../content/outfit';
import type { Layout } from '../stage';

import { gearIcon, newestGear } from '../pictures';
export { openingIcons } from '../pictures';

/**
 * The run's perks as a strip of icons under the rage meter. A machine's icon
 * dims while it winds up again and jumps when it fires.
 */
export class Loadout {
  readonly view = new Container();
  private readonly icons = new Map<PerkId, Sprite>();
  private readonly waiting = new Map<PerkId, string>();
  private readonly pops = new Map<PerkId, number>();
  private readonly art: FuryArt;
  private readonly extra = inkLabel('', 21);
  private readonly shown: PerkId[] = [];
  private held: readonly PerkId[] = [];
  private limit = 0;

  constructor(art: FuryArt) {
    this.art = art;
    this.view.addChild(this.extra);
  }

  /** Makes one perk's icon jump. */
  pop(id: PerkId) {
    this.pops.set(id, 1);
    const at = this.shown.indexOf(id);
    if (at < this.limit || this.limit === 0) return;
    this.shown.splice(at, 1);
    this.shown.unshift(id);
  }

  /** True while a perk's icon is still mid-jump. */
  popping(id: PerkId) {
    return (this.pops.get(id) ?? 0) > 0.2;
  }

  private icon(id: PerkId) {
    const known = this.icons.get(id);
    if (known) {
      const path = this.waiting.get(id);
      if (path && this.art.ready(path)) {
        known.texture = this.art.get(path);
        this.waiting.delete(id);
      }
      return known;
    }
    const path = gearIcon(id);
    const ready = this.art.ready(path);
    if (!ready) this.waiting.set(id, path);
    const sprite = new Sprite(
      ready ? this.art.get(path) : this.art.cutout(...outfitCell(id)),
    );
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
    const turn = id === 'honk' ? 0 : (s.crewAt ?? 0);
    const left = Math.max(0, Math.max(turn, gadget.next) - s.time);
    return 1 - 0.6 * Math.min(1, left / Math.max(0.01, span));
  }

  /** The cue queue can keep running under the boss plate while the kit changes. */
  private refresh(perks: readonly PerkId[]) {
    if (sameOutfit(this.held, perks)) return;
    this.held = perks.slice();
    this.shown.length = 0;
    const pieces = newestGear(perks);
    for (const id of this.pops.keys())
      if (!pieces.has(id)) this.pops.delete(id);
    this.shown.push(...pieces);
  }

  /** One row, newest additions first. A hidden perk jumps to the front on activation. */
  private arrange(layout: Layout) {
    const { board, ui } = layout;
    const slots = Math.max(2, Math.floor(board.flank / (26 * ui)));
    this.limit = this.shown.length > slots ? slots - 1 : slots;
    const hidden = this.shown.length - this.limit;
    this.extra.visible = hidden > 0;
    const pitch = 26 * ui;
    if (hidden <= 0) return pitch;
    this.extra.text = '+' + hidden;
    // Centre the count in the remaining space. A full-width punchline and
    // the last machine at maximum spring both need clear ink around it.
    const room = board.flank - this.limit * pitch;
    const inset = board.split ? Math.max(19 * ui, room / 2) : 13 * ui;
    const x = board.left + board.flank - inset;
    fitWord(this.extra, x, board.statusY, 28 * ui, 20 * ui, board.density);
    if (!board.split) return pitch;
    const last = board.flank - inset - 32 * ui;
    return Math.min(pitch, last / (this.limit - 0.5));
  }

  /** Boss gauges take the same space. A jump still runs out while its icon is hidden. */
  update(s: FuryState, layout: Layout, dt: number) {
    this.refresh(s.perks);
    this.view.visible = s.phase !== 'boss';
    for (const [id, amount] of this.pops) {
      if (amount <= dt * 4) this.pops.delete(id);
      else this.pops.set(id, amount - dt * 4);
    }
    if (!this.view.visible) return;
    const pitch = this.arrange(layout);
    const { ui, board } = layout;
    for (const sprite of this.icons.values()) sprite.visible = false;
    for (let index = 0; index < this.limit; index += 1) {
      const id = this.shown[index];
      if (!id) break;
      const sprite = this.icon(id);
      sprite.visible = true;
      const pop = this.pops.get(id) ?? 0;
      sprite.setSize(23 * ui * (1 + pop * 0.32));
      sprite.alpha = this.charge(s, id);
      sprite.position.set(
        board.left + (0.5 + index) * pitch,
        board.statusY - pop * 3 * ui,
      );
    }
  }
}
