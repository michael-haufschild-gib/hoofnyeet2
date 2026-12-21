import type { PreparedHost, Run } from '../../../../packages/host/src/index';
import { useCommand } from '../../../../packages/react/src/index';
import { bindFuryMenuPad } from '../input';
import { FURY_DEBUG } from '../launch';
import type { FuryKit, FuryTypes, FuryUi } from '../game';
import { HeldFrames } from '../debug';
import { furyClock } from '../sim/clock';
import type { FuryClock } from '../sim/types/career';
import { FurySplits } from './fury-stats';
import { rankVerdict } from '../content/quips';
import { useTouchLabels } from './keyboard/context';
import {
  type PrizeActions,
  usePrizeKeys,
  useTrayChoice,
} from './keyboard/prizes';
import { MenuButton } from './paper/button';
import { type ReactNode, useCallback, useLayoutEffect, useRef } from 'react';
import { perkDef, perkName } from '../sim/gear/perks';
import { nextBribe } from '../sim/gear/loot';
import { gadgetPeriod } from '../sim/gear/gadgets';
import { hireCrew } from '../sim/gear/crew';
import {
  type GadgetId,
  isGadget,
  type PerkId,
  perkLevel,
} from '../sim/types/perk-ids';
import type { Rank } from '../sim/types/types';
import { usePromotionSheet } from './paper/pictures';
import { PrizePicture } from './fury-demo';
import { FuryNews } from './fury-feats';
import { Buffet, buffetAt } from './matinee/buffet';
import './matinee/buffet.css';
import { CurtainPony } from './cameos/portrait';
import './cameos/curtain.css';
import './paper/wallet.css';
import './paper/prizes.css';
import './paper/tickets.css';
import './paper/splits.css';

interface PerksProps extends PrizeActions {
  award?: ReactNode;
  onPause: () => void;
  clock: FuryClock;
  offer: ReturnType<typeof perkDef>[];
  held: readonly PerkId[];
  nextStop: number;
  /** What the judges made of the level, if they saw it. */
  rank: { level: number; grade: Rank; verdict: string } | null;
  /** Lines the level added to the rap sheet. */
  news: readonly string[];
  interlude?: ReactNode;
  /** Coins the run holds, and what another draw costs. */
  coins: number;
  bribe: ReturnType<typeof nextBribe>;
}

const UPGRADE: Record<GadgetId, readonly [string, string]> = {
  beans: ['Gas pierces 2 bodies.', 'One fart, 3 bodies.'],
  sheepish: ['Bowls through 3 bodies.', 'Bowls through 4 bodies.'],
  cod: ['Longer sucker punch.', 'More reach. Double damage.'],
  coil: ['Faster arse lightning.', 'Zaps 2 at once.'],
  honk: ['Blocks a hit. Bites sooner.', 'Blocks a hit. Twice as fast as MK1.'],
  fridge: ['Wider splat. Stays longer.', 'Wider splat. Fires 2 fish.'],
  frog: ['Drops 2 fat frogs.', 'Drops 3 fat frogs.'],
};

function Benefits({ id, held }: { id: GadgetId; held: number }) {
  const was = gadgetPeriod({ id, level: held });
  const now = gadgetPeriod({ id, level: held + 1 });
  return (
    <span>
      {UPGRADE[id][held - 1]}{' '}
      <span className="fury-recharge">
        Recharge{' '}
        <b>
          {was} → {now} beats
        </b>
      </span>
    </span>
  );
}

function Rosette({ rank }: Pick<PerksProps, 'rank'>) {
  if (!rank) return null;
  return (
    <p className="fury-rank" data-grade={rank.grade}>
      <span className="fury-award">
        <CurtainPony stop={rank.level - 1} fresh deaths={0} place="ribbon" />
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
      </span>
      <span>
        Level {rank.level} clear<small>{rank.verdict}</small>
      </span>
    </p>
  );
}

function bribeLabel(deal: PerksProps['bribe'], coins: number) {
  if (!deal) return 'All loot shown';
  if (coins < deal.cost) return 'Need ' + (deal.cost - coins) + ' more';
  return deal.fresh.length === 1
    ? '1 fresh pick'
    : deal.fresh.length + ' fresh picks';
}

function bribeClosed(deal: PerksProps['bribe'], coins: number) {
  return !deal || coins < deal.cost;
}

function Bribe({
  bribe,
  coins,
  rerolls,
  onReroll,
}: Pick<PerksProps, 'coins' | 'bribe' | 'rerolls' | 'onReroll'>) {
  // A release on the old price must not buy the next. Keep keyboard focus across the swap.
  const focused = useRef(false);
  const price = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    if (focused.current) button.focus({ preventScroll: true });
    return () => {
      focused.current = button.matches(':focus');
    };
  }, []);
  return (
    <div className="fury-bribe">
      <MenuButton
        key={rerolls}
        ref={price}
        className="fury-reroll"
        onClick={onReroll}
        disabled={bribeClosed(bribe, coins)}
        aria-describedby="fury-wallet"
      >
        <i aria-hidden="true" data-paid={rerolls > 0} />
        <span>
          {bribe ? 'Bribe the corpse' : 'Picked clean'}
          <small>{bribeLabel(bribe, coins)}</small>
        </span>
        {bribe && (
          <b>
            {bribe.cost.toLocaleString('en-US')} <small>coins</small>
          </b>
        )}
      </MenuButton>
      <output id="fury-wallet">
        You have <b>{coins.toLocaleString('en-US')}</b>{' '}
        {coins === 1 ? 'coin' : 'coins'}
      </output>
    </div>
  );
}

function RewardHeader({
  props,
  hire,
}: {
  props: PerksProps;
  hire: string | undefined;
}) {
  const { rank } = props;
  const touch = useTouchLabels();
  return (
    <header className={props.interlude ? 'fury-diner' : undefined}>
      <div className="fury-finish">
        <Rosette rank={rank} />
        <FurySplits clock={props.clock} />
      </div>
      {props.award ?? <h2>Loot the corpse</h2>}
      {props.interlude}
      <p id="fury-pick">
        {hire ? (
          <>
            Pick any perk. <b>{hire}</b> rides free.
          </>
        ) : props.interlude ? (
          'Pick one for this run.'
        ) : props.award ? (
          'Pick a perk. Keep it for this run.'
        ) : (
          'Pick one. Keep it for this run.'
        )}
        {!touch && (
          <span className="fury-tray-hint fury-key-only">
            {' '}
            ← → Select · Enter Confirm
          </span>
        )}
      </p>
    </header>
  );
}

function useTrayFocus(closed: boolean, pause: () => void) {
  const counter = useRef<HTMLElement>(null);
  useLayoutEffect(() => bindFuryMenuPad(counter.current, { pause }), [pause]);
  // When the last bribe disables the focused button, Tab should start at the new cards.
  useLayoutEffect(() => {
    const tray = counter.current;
    if (tray?.querySelector('.fury-unlock:focus')) return;
    tray?.focus({ preventScroll: true });
  }, [closed]);
  return counter;
}

/** The reward for a dead boss: take one perk or pay to see others. */
export function FuryPerks(props: PerksProps) {
  const { offer, held, rank, news, onPause } = props;
  const arrival = [...held];
  const hire = hireCrew(arrival, props.nextStop);
  const free = hire ? perkName(hire, perkLevel(arrival, hire)) : undefined;
  const sheet = usePromotionSheet(arrival.some(isGadget));
  const opening = rank?.level === 1 && props.rerolls === 0;
  const { choose, touch, cancel } = useTrayChoice(props);
  const { keyDown, shortcut } = usePrizeKeys();
  const counter = useTrayFocus(bribeClosed(props.bribe, props.coins), onPause);
  return (
    <section
      ref={counter}
      onKeyDownCapture={keyDown}
      onPointerDownCapture={touch}
      onPointerCancelCapture={cancel}
      tabIndex={-1}
      data-kiln-arrows=""
      className="fury-veil fury-perks"
      style={sheet}
      aria-label="Choose a perk"
      aria-describedby="fury-pick"
    >
      <div className="fury-prizes">
        <RewardHeader props={props} hire={free} />
        <div className="fury-perk-row" data-opening={opening}>
          {offer.map((perk, index) => {
            const { id } = perk;
            const level = perkLevel(arrival, id);
            const machine = isGadget(id);
            const upgrade = machine && level > 0;
            const key = shortcut(index);
            return (
              <MenuButton
                key={perk.id}
                className="fury-perk"
                aria-keyshortcuts={key}
                data-upgrade={upgrade || undefined}
                onClick={(event) => choose(event, index)}
              >
                <span className="fury-prize-art">
                  <PrizePicture
                    perk={perk.id}
                    opening={opening}
                    level={level + 1}
                  />
                  {key && (
                    <kbd className="fury-key-only" aria-hidden="true">
                      {key}
                    </kbd>
                  )}
                  {machine && <em>{upgrade ? 'Upgrade' : 'Crew'}</em>}
                </span>
                <strong>{perkName(perk.id, level + 1)}</strong>
                {upgrade ? (
                  <Benefits id={id} held={level} />
                ) : (
                  <span>{perk.blurb}</span>
                )}
              </MenuButton>
            );
          })}
        </div>
        <Bribe
          coins={props.coins}
          bribe={props.bribe}
          rerolls={props.rerolls}
          onReroll={choose}
        />
        <FuryNews news={news} />
      </div>
    </section>
  );
}

/** The perk screen of a run waiting at its pick. */
export function OfferPerks({
  award,
  free,
  covered,
  host,
  run,
  ui,
}: {
  free: boolean;
  covered: FuryKit['covered'];
  host: PreparedHost;
  run: Run<FuryTypes>;
  ui: FuryUi;
  award?: ReactNode;
}) {
  const send = useCommand(run);
  const pause = useCallback(() => run.pause(), [run]);
  function command(choice: FuryTypes['command']) {
    send(choice);
    const { frames } = host.platform;
    if (FURY_DEBUG && frames instanceof HeldFrames) frames.settleChoice();
  }
  const { state, offer } = ui;
  useLayoutEffect(() => {
    covered.set(state);
    return () => covered.set(null);
  }, [covered, state]);
  const rank = state.rank && {
    level: state.stop + 1,
    grade: state.rank,
    verdict: rankVerdict(state, state.rank),
  };
  return (
    <FuryPerks
      interlude={
        buffetAt(state.route, state.stop) && (
          <Buffet
            frames={host.platform.frames}
            still={host.platform.caps.motion === 'reduced'}
            elapsed={state.time - state.since}
          />
        )
      }
      award={award}
      onPause={pause}
      clock={furyClock(state)}
      offer={offer.map(perkDef)}
      held={state.perks}
      nextStop={state.stop + 1}
      onPick={(index) => command({ type: 'pick', index })}
      rank={rank}
      news={free ? [] : state.news}
      coins={ui.coins}
      bribe={nextBribe(state)}
      rerolls={state.rerolls}
      onReroll={() => command({ type: 'reroll' })}
    />
  );
}
