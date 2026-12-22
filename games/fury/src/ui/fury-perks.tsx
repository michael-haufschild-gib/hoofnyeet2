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
import { hireCrew } from '../sim/gear/crew';
import { isGadget, type PerkId, perkLevel } from '../sim/types/perk-ids';
import type { Rank } from '../sim/types/types';
import { usePromotionSheet } from './paper/pictures';
import { PrizePicture, GadgetBenefits, usePrizeDemos } from './fury-demo';
import { FuryNews } from './fury-feats';
import { Buffet, buffetAt } from './matinee/buffet';
import { CurtainPony } from './cameos/portrait';

interface PerksProps extends PrizeActions {
  watched?: number;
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

function rewardPitch(props: PerksProps, hire?: string) {
  if (props.watched !== undefined)
    return 'She picks it. Someone else pays for it.';
  if (hire)
    return (
      <>
        Pick any perk. <b>{hire}</b> rides free.
      </>
    );
  if (props.interlude) return 'Pick one for this run.';
  return props.award
    ? 'Pick a perk. Keep it for this run.'
    : 'Pick one. Keep it for this run.';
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
        {rewardPitch(props, hire)}
        {!touch && props.watched === undefined && (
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

function ticketKind({ rank, rerolls }: PerksProps) {
  return rank?.level === 1 && rerolls === 0 ? 'opening' : 'ticket';
}

function prizeLabel(id: PerkId, level: number, blurb: string) {
  return isGadget(id) && level > 0 ? (
    <GadgetBenefits id={id} held={level} />
  ) : (
    <span>{blurb}</span>
  );
}

function crewBadge(id: PerkId, level: number) {
  if (!isGadget(id)) return null;
  return <em>{level > 0 ? 'Upgrade' : 'Crew'}</em>;
}

/** The reward for a dead boss: take one perk or pay to see others. */
export function FuryPerks(props: PerksProps) {
  const { offer, held, news, onPause } = props;
  const arrival = [...held];
  const hire = hireCrew(arrival, props.nextStop);
  const free = hire ? perkName(hire, perkLevel(arrival, hire)) : undefined;
  const sheet = usePromotionSheet(arrival.some(isGadget));
  const ticket = ticketKind(props);
  const demos = usePrizeDemos(ticket === 'opening' ? offer : undefined);
  const { choose, touch, cancel } = useTrayChoice(props);
  const { keyDown, shortcut } = usePrizeKeys();
  const counter = useTrayFocus(bribeClosed(props.bribe, props.coins), onPause);
  return (
    <section
      ref={counter}
      {...demos}
      onKeyDownCapture={keyDown}
      onPointerDownCapture={touch}
      onPointerCancelCapture={cancel}
      tabIndex={-1}
      inert={props.watched !== undefined}
      data-kiln-arrows=""
      className="fury-veil fury-perks"
      style={sheet}
      aria-label={
        props.watched === undefined ? 'Choose a perk' : 'Buttercup’s pick'
      }
      aria-describedby="fury-pick"
    >
      <div className="fury-prizes">
        <RewardHeader props={props} hire={free} />
        <div className="fury-perk-row" data-opening={ticket === 'opening'}>
          {offer.map((perk, index) => {
            const { id } = perk;
            const level = perkLevel(arrival, id);
            const upgrade = isGadget(id) && level > 0;
            const key =
              props.watched === undefined ? shortcut(index) : undefined;
            return (
              <MenuButton
                key={perk.id}
                className="fury-perk"
                disabled={props.watched !== undefined}
                data-chosen={props.watched === index || undefined}
                aria-keyshortcuts={key}
                data-upgrade={upgrade || undefined}
                onClick={(event) => choose(event, index)}
              >
                <span className="fury-prize-art">
                  <PrizePicture
                    perk={perk.id}
                    offer={ticket}
                    level={level + 1}
                  />
                  {key && (
                    <kbd className="fury-key-only" aria-hidden="true">
                      {key}
                    </kbd>
                  )}
                  {crewBadge(id, level)}
                </span>
                <strong>{perkName(perk.id, level + 1)}</strong>
                {prizeLabel(id, level, perk.blurb)}
              </MenuButton>
            );
          })}
        </div>
        {props.watched === undefined && (
          <Bribe
            coins={props.coins}
            bribe={props.bribe}
            rerolls={props.rerolls}
            onReroll={choose}
          />
        )}
        <FuryNews news={news} />
      </div>
    </section>
  );
}

/** The perk screen of a run waiting at its pick. */
export function OfferPerks({
  watched,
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
  watched?: number;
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
      watched={watched}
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
