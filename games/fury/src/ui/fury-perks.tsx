import { useLayoutEffect, useRef } from 'react';
import type { perkDef } from '../sim/gear/perks';
import { isGadget } from '../sim/types/perk-ids';
import type { Rank } from '../sim/types/types';
import { PrizePicture } from './fury-demo';
import { FuryNews } from './fury-feats';
import './paper/wallet.css';
import './paper/prizes.css';
import './paper/tickets.css';

interface PerksProps {
  offer: ReturnType<typeof perkDef>[];
  /** Copies of each offered perk the run already holds. */
  held: number[];
  onPick: (index: number) => void;
  /** What the judges made of the level, if they saw it. */
  rank: { level: number; grade: Rank; verdict: string } | null;
  /** Lines the level added to the rap sheet. */
  news: readonly string[];
  /** Coins the run holds, and what another draw costs. */
  coins: number;
  cost: number;
  rerolls: number;
  onReroll: () => void;
}

function tagFor(perk: PerksProps['offer'][number], held: number) {
  if (held > 0) return 'Level ' + (held + 1);
  return isGadget(perk.id) ? 'Machine' : '';
}

function Rosette({ rank }: Pick<PerksProps, 'rank'>) {
  if (!rank) return null;
  return (
    <p className="fury-rank" data-grade={rank.grade}>
      <b>
        <svg viewBox="0 0 104 118" aria-hidden="true">
          <g stroke="var(--ink)" strokeWidth="5" strokeLinejoin="round">
            <path
              d="M29 71L13 112L36 103L46 116L56 75L65 115L79 102L95 108L82 63Z"
              fill="#e5324f"
            />
            <path
              d="M52 3L63 12L77 8L82 22L96 27L93 41L101 52L92 63L96 76L81 81L76 95L63 92L52 100L41 92L27 95L22 81L8 76L12 63L3 52L12 41L8 27L22 22L27 8L41 12Z"
              fill="currentColor"
            />
            <circle cx="52" cy="51" r="34" fill="#ffedab" />
          </g>
          <path
            d="M25 51A27 27 0 0 1 52 24"
            stroke="#fff9eb"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        <span className="fury-sr">Rank</span>
        {rank.grade}
      </b>
      <span>
        Level {rank.level} clear<small>{rank.verdict}</small>
      </span>
    </p>
  );
}

function Bribe({
  cost,
  coins,
  rerolls,
  onReroll,
}: Pick<PerksProps, 'coins' | 'cost' | 'rerolls' | 'onReroll'>) {
  const broke = coins < cost;
  return (
    <div className="fury-bribe">
      <button
        type="button"
        className="fury-reroll"
        onClick={onReroll}
        disabled={broke}
        aria-describedby="fury-wallet"
      >
        <i key={rerolls} aria-hidden="true" data-paid={rerolls > 0} />
        <span>
          Bribe the corpse
          <small>
            {broke ? 'Need ' + (cost - coins) + ' more' : 'Get fresh loot'}
          </small>
        </span>
        <b>
          {cost} <small>coins</small>
        </b>
      </button>
      <output id="fury-wallet">
        You have <b>{coins.toLocaleString('en-US')}</b>{' '}
        {coins === 1 ? 'coin' : 'coins'}
      </output>
    </div>
  );
}

/** The reward for a dead boss: take one perk or pay to see others. */
export function FuryPerks(props: PerksProps) {
  const { offer, held, onPick, rank, news } = props;
  const opening = rank?.level === 1 && props.rerolls === 0;
  const counter = useRef<HTMLElement>(null);
  useLayoutEffect(() => counter.current?.focus({ preventScroll: true }), []);
  return (
    <section
      ref={counter}
      tabIndex={-1}
      className="fury-veil fury-perks"
      aria-label="Choose a perk"
    >
      <div className="fury-prizes">
        <header>
          <Rosette rank={rank} />
          <h2>Loot the corpse</h2>
          <p>Pick one. Keep it for this run.</p>
        </header>
        <div
          className="fury-perk-row"
          key={props.rerolls}
          data-opening={opening}
        >
          {offer.map((perk, index) => {
            const tag = tagFor(perk, held[index] ?? 0);
            return (
              <button
                type="button"
                key={perk.id}
                className="fury-perk"
                onClick={() => onPick(index)}
              >
                <span className="fury-prize-art">
                  <PrizePicture perk={perk.id} opening={opening} />
                  {tag && <em>{tag}</em>}
                </span>
                <strong>{perk.name}</strong>
                <span>{perk.blurb}</span>
              </button>
            );
          })}
        </div>
        <Bribe
          coins={props.coins}
          cost={props.cost}
          rerolls={props.rerolls}
          onReroll={props.onReroll}
        />
        <FuryNews news={news} />
      </div>
    </section>
  );
}
