import type { perkDef } from '../sim/gear/perks';
import { isGadget } from '../sim/types/perk-ids';
import type { Rank } from '../sim/types/types';
import { FuryNews } from './fury-feats';

interface PerksProps {
  offer: ReturnType<typeof perkDef>[];
  /** Copies of each offered perk the run already holds. */
  held: number[];
  onPick: (index: number) => void;
  /** What the judges made of the level, if they saw it. */
  rank: Rank | null;
  /** Lines the level added to the rap sheet. */
  news: readonly string[];
  /** Coins the run holds, and what another draw costs. */
  coins: number;
  cost: number;
  onReroll: () => void;
}

function tagFor(perk: PerksProps['offer'][number], held: number) {
  if (held > 0) return 'Level ' + (held + 1);
  return isGadget(perk.id) ? 'Machine' : '';
}

const VERDICTS: Record<Rank, string> = {
  S: 'Flawless. Disgusting.',
  A: 'Stylish violence.',
  B: 'Messy, but it worked.',
  C: 'You survived. Barely.',
};

/** The reward for a dead boss: a few perks, take one, or pay to see others. */
export function FuryPerks(props: PerksProps) {
  const { offer, held, onPick, rank, news, coins, cost, onReroll } = props;
  return (
    <section className="fury-veil fury-perks" aria-label="Choose a perk">
      {rank && (
        <p className={'fury-rank fury-rank-' + rank}>
          <b>{rank}</b>
          <span>
            Rank {rank}
            <small>{VERDICTS[rank]}</small>
          </span>
        </p>
      )}
      <FuryNews news={news} />
      <h2>Loot the corpse</h2>
      <p>Pick one. It is yours for the rest of the run.</p>
      <div className="fury-perk-row">
        {offer.map((perk, index) => {
          const tag = tagFor(perk, held[index] ?? 0);
          return (
            <button
              type="button"
              key={perk.id}
              className="fury-perk"
              onClick={() => onPick(index)}
            >
              {tag && <em className="fury-perk-tag">{tag}</em>}
              <img
                src={'/arcade/gear/' + perk.id + '.webp'}
                alt=""
                width={96}
                height={96}
              />
              <strong>{perk.name}</strong>
              <span>{perk.blurb}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="fury-button fury-reroll"
        onClick={onReroll}
        disabled={coins < cost}
      >
        Bribe the corpse: {cost} coins
        <small>
          {coins < cost ? 'you only have ' + coins : 'different loot'}
        </small>
      </button>
    </section>
  );
}
