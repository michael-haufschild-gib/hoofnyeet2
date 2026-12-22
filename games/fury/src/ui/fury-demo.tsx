import { PaperPicture, ticketPlate } from './paper/pictures';
import {
  type AnimationEvent,
  type SyntheticEvent,
  useContext,
  useRef,
} from 'react';
import { outfitCell } from '../content/outfit';
import { promotionCell } from '../content/promotions';
import { gadgetPeriod } from '../sim/gear/gadgets';
import { isGadget, type GadgetId, type PerkId } from '../sim/types/perk-ids';
import './paper/demo.css';
import './cameos/trinkets.css';

const UPGRADE: Record<GadgetId, readonly [string, string]> = {
  beans: ['Gas pierces 2 bodies.', 'One fart, 3 bodies.'],
  sheepish: ['Bowls through 3 bodies.', 'Bowls through 4 bodies.'],
  cod: ['Longer sucker punch.', 'More reach. Double damage.'],
  coil: ['Faster arse lightning.', 'Zaps 2 at once.'],
  honk: ['Blocks a hit. Bites sooner.', 'Blocks a hit. Twice as fast as MK1.'],
  fridge: ['Wider splat. Stays longer.', 'Wider splat. Fires 2 fish.'],
  frog: ['Drops 2 fat frogs.', 'Drops 3 fat frogs.'],
};

/** Show the actual firing interval and the next rank’s attack on an upgrade card. */
export function GadgetBenefits({ id, held }: { id: GadgetId; held: number }) {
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

type Demonstration = 'pinball' | 'rubber' | 'frog';

// An alternate opening draw may have only one or two of the three acts.
// The earliest start in demo.css wraps while all the later acts are at rest.
function firstAct(offer: readonly { id: PerkId }[]) {
  if (offer.some((card) => card.id === 'pinball')) return 'fury-roll';
  if (offer.some((card) => card.id === 'rubber')) return 'fury-twang';
  if (offer.some((card) => card.id === 'frog')) return 'fury-pancake';
  return undefined;
}

// A late iteration event could strand a sheep in flight. Try the next
// wrap if we missed the start of the shared hold (at least 5%).
function settleDemos(event: AnimationEvent<HTMLElement>, laps: number) {
  if (laps < 3 || !(event.target instanceof Element)) return;
  const action = event.target.getAnimations()[0];
  const phase = action?.effect?.getComputedTiming().progress;
  if (typeof phase === 'number' && phase < 0.04)
    event.currentTarget.dataset.demosResting = '';
}

/** Let the opening prizes rest together after three quiet turns, keeping their stagger. */
export function usePrizeDemos(offer?: readonly { id: PerkId }[]) {
  const laps = useRef(0);
  const lead = offer && firstAct(offer);
  if (!lead) return {};

  function wake({ currentTarget }: SyntheticEvent<HTMLElement>) {
    if (!laps.current) return;
    laps.current = 0;
    delete currentTarget.dataset.demosResting;
  }

  function turn(event: AnimationEvent<HTMLElement>) {
    if (event.animationName !== lead) return;
    laps.current += 1;
    settleDemos(event, laps.current);
  }

  return {
    onAnimationIteration: turn,
    onAnimationStart(event: AnimationEvent<HTMLElement>) {
      if (event.animationName === lead) wake(event);
    },
    onPointerDown: wake,
    onPointerMove: wake,
    onFocus: wake,
    onKeyDown: wake,
    onClickCapture: wake,
  };
}

/** A hoof, one eye and a mouth readable even on a 20 px sheep. */
function Wool({ motion }: { motion: string }) {
  return (
    <g className={motion}>
      <path d="M-13 9L-18 19H-10L-5 8M5 9L7 20H15L12 8" fill="#773648" />
      <path
        d="M-17 7Q-26 3 -19 -5Q-21 -13 -12 -13Q-9 -22 0 -16Q9 -21 15 -12Q23 -11 19 -2Q25 5 16 9Q14 17 5 13Q0 18 -5 13Q-14 18 -17 7Z"
        fill="#fff9dc"
      />
      <path
        d="M-9 5Q-2 10 3 6Q9 8 16 2Q16 11 6 10Q-4 15 -9 5"
        fill="#ffa67b"
        stroke="none"
      />
      <path d="M-13 -13Q-5 -21 2 -14Q-1 -6 -11 -8" fill="#ff966d" />
      <path d="M-17 -13Q-4 -17 -5 -2Q-6 9 -16 8Q-25 9 -23 1Z" fill="#ffbf8d" />
      <ellipse
        cx="-16"
        cy="-7"
        rx="5.9"
        ry="7.2"
        fill="white"
        strokeWidth="2"
      />
      <circle cx="-18" cy="-7" r="2.6" fill="#290d24" stroke="none" />
      <path d="M-20 4Q-16 -2 -12 3" strokeWidth="3.6" fill="none" />
    </g>
  );
}

function Strike() {
  return (
    <>
      <path
        d="M9 82L112 77L109 88ZM46 94L121 88L118 96Z"
        fill="#e92d4c"
        stroke="none"
      />
      <g transform="translate(95 81)">
        <Wool motion="fury-first-pin" />
      </g>
      <g transform="translate(146 81)">
        <Wool motion="fury-last-pin" />
      </g>
      <g transform="translate(32 81) scale(-1 1)">
        <Wool motion="fury-bowler" />
      </g>
    </>
  );
}

function Return() {
  return (
    <>
      <path d="M152 96L148 34L165 31L170 96Z" fill="#ab4b44" />
      <path d="M156 41L160 72M162 78L163 88" stroke="#ffba6b" />
      <path
        d="M67 29H123C158 29 165 80 124 85H36"
        fill="none"
        stroke="#fff9dc"
        strokeWidth="9"
      />
      <path d="M45 72L19 85L45 97L39 85Z" fill="#fff9dc" stroke="none" />
      <g transform="translate(86 81)">
        <Wool motion="fury-rebound-pin" />
      </g>
      <g transform="translate(128 50)">
        <Wool motion="fury-rebound" />
      </g>
    </>
  );
}

function Rain() {
  return (
    <>
      <path
        d="M14 40L10 77M52 17L47 49M141 9L136 32M166 32L162 76"
        stroke="white"
        strokeWidth="5"
      />
      <g transform="translate(83 93)">
        <path
          className="fury-frog-burst"
          d="M-55 3Q-83 1 -78 -14Q-69 -20 -55 3M-44 -5Q-66 -24 -59 -29Q-46 -33 -44 -5M48 6Q68 -20 77 -12Q81 0 48 6M43 0Q48 -33 57 -25Q66 -17 43 0"
          fill="#e8214e"
          strokeWidth="2"
        />
      </g>
      <g transform="translate(80 78)">
        <Wool motion="fury-flattened" />
      </g>
    </>
  );
}

/** A silent sideshow on each of the three opening tickets. */
function Demo({ id }: { id: Demonstration }) {
  const picture = useContext(PaperPicture);
  return (
    <span className="fury-demo" data-act={id} aria-hidden="true">
      <svg
        viewBox="0 0 180 116"
        stroke="var(--ink)"
        strokeWidth="3.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          d="M8 99Q62 94 172 99Q93 112 8 99"
          fill="#7a19335e"
          stroke="none"
        />
        {id === 'pinball' && <Strike />}
        {id === 'rubber' && <Return />}
        {id === 'frog' && <Rain />}
      </svg>
      <img
        src={picture('/arcade/gear/' + id + '.webp')}
        alt=""
        width={160}
        height={160}
      />
      {id === 'frog' && (
        <img
          src={picture('/arcade/gear/frog.webp')}
          alt=""
          width={160}
          height={160}
        />
      )}
    </span>
  );
}

/** Offers and inventory share the illustration. Only equipped pieces need a fitting sheet. */
export function PrizePicture({
  perk,
  offer,
  level,
  loading,
}: {
  perk: PerkId;
  offer?: 'opening' | 'ticket';
  level: number;
  loading?: 'lazy';
}) {
  const picture = useContext(PaperPicture);
  if (
    offer === 'opening' &&
    (perk === 'pinball' || perk === 'rubber' || perk === 'frog')
  )
    return <Demo id={perk} />;
  const [page, cell] =
    level > 1 && isGadget(perk)
      ? (['promotions', promotionCell(perk, level)] as const)
      : outfitCell(perk);
  const icon =
    page === 'promotions'
      ? undefined
      : picture('/arcade/gear/' + perk + '.webp');
  const plate = offer ? ticketPlate(icon) : undefined;
  return (
    <span
      aria-hidden="true"
      className="fury-machine-icon"
      data-page={plate ? 'ticket' : page}
      style={plate}
      data-prize={perk}
      data-column={cell % 4}
      data-row={Math.floor(cell / 4)}
    >
      {icon && (
        <img
          key={perk}
          src={icon}
          alt=""
          width={96}
          height={96}
          loading={loading}
          decoding={offer ? 'sync' : undefined}
          onLoad={(event) => {
            event.currentTarget.dataset.ready = 'true';
          }}
        />
      )}
    </span>
  );
}
