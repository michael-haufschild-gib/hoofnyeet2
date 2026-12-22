import type { Container, Texture } from 'pixi.js';
import type { BossActor } from '../../../sim/content/bosses';
import type { BossBout } from '../../../sim/types/fight';
import type { FuryArt } from '../../art';
import { Prizefighter } from './boxer';
import { UnionHatch } from './hatch';
import { CheeseRun } from './wheel';
import { CareerLadder } from './tower';
import { BorrowedSuit } from './suit';
import { KitchenSink } from './pan';
import { StolenWheel } from './cart';
import { SecondHand } from './second';

/** Attach only the live bill. Held shots, previews and the specialist pitchers keep their original rigs. */
export function mountBout(
  kind: BossBout['kind'],
  art: FuryArt,
  root: Container,
  rig: Container,
  actor: BossActor,
  left?: Texture,
  right?: Texture,
) {
  switch (kind) {
    case 'box':
      return new Prizefighter(art, root, rig, actor);
    case 'hatch':
      return new UnionHatch(art, root, rig, actor);
    case 'wheel':
      return new CheeseRun(root, rig, actor);
    case 'tower':
      return new CareerLadder(art, root, rig, actor);
    case 'suit': {
      const suit = new BorrowedSuit(art, root, rig, actor);
      suit.borrow(left, right);
      return suit;
    }
    case 'cart':
      return new StolenWheel(art, root, rig, actor);
    case 'pan':
      return new KitchenSink(art, root, rig, actor);
    case 'second':
      return new SecondHand(rig);
  }
}
