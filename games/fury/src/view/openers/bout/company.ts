import { GraphicsContext, type Texture } from 'pixi.js';
import { plusOneAt } from '../../../sim/content/realms';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { Headliner } from '../../headliners/headliner';
import { fallen } from '../../players/fall';
import { CastMember } from '../../players/member';
import type { Player } from '../../players/player';

/** The undertaker borrows a likeness, never the original body, gear or physics. */
export class CastingOffice {
  readonly shade = new GraphicsContext();
  private left: Texture | undefined;
  private right: Texture | undefined;

  /** Dress the headliner once per real ticket, before the first pose is sampled. */
  cast(art: FuryArt, s: FuryState, e: Enemy, held?: Player) {
    const guest =
      e.kind === 'boss' && e.actor === plusOneAt(s.route, s.stop)?.actor;
    const m = new CastMember(art, s, e, guest, held, this.shade);
    if (m.player instanceof Headliner && e.bout)
      m.player.fight(art, e.bout, this.left, this.right);
    return m;
  }

  /** Only a fighter that really fell on stage can join the suit. */
  take(member: CastMember, art: FuryArt, held: boolean, tumble: boolean) {
    const remains = fallen(member, art, held, tumble);
    if (member.recipient) remains.recipient = member.recipient;
    if (member.kind === 'grunt' || member.kind === 'runner') {
      this.left = this.right;
      this.right = remains.texture;
    }
    return remains;
  }

  /** Never retain a costume across stops. The atlas belongs to FuryArt. */
  clear() {
    this.left = undefined;
    this.right = undefined;
  }
}
