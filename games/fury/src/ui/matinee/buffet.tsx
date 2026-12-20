import type { FramePort } from '../../../../../packages/core/src/index';
import { bossAt, plusOneAt, type RealmId } from '../../sim/content/realms';
import { COFFEE_SECONDS, buffetTake, type BuffetCel } from './break';
import { SeatedPony } from './buttercup';
import { LambHead } from './lamb';
import { BackBooth, TABLECLOTH } from './booth';
import { CEL_PAINT } from './paint';
import { attachAt, placeCel } from './pose';
import { useProjector } from './projector';
import { RoomService, ServicePlates } from './service';

function Smoke({ cel }: { cel: BuffetCel }) {
  const wave = Math.sin(8 * cel.t);
  const upright = (-180 * cel.ember.angle) / Math.PI;
  return (
    <g transform={placeCel(cel.ember)} strokeWidth="3.5">
      <path d="M0 -6H70V6H0Z" fill="#fffbe5" />
      <path d="M50 -6H70V6H50Z" fill="#ee943a" />
      <path d="M0 -6H14V6H0Z" fill="#d3adc3" />
      <path
        d="M0 -7Q-9 -2 0 7L5 4L2 -1L5 -5Z"
        fill="#ff4d1c"
        stroke="#ffd044"
        strokeWidth="2.4"
      />
      <g transform={`rotate(${upright})`} fill="none" stroke="#eaffed">
        <path
          d={`M0 -4 C${-13 + wave * 11} -17 ${19 + wave * 4} -32 0 -44 S${-4 + wave * 11} -65 2 -77`}
          opacity=".82"
          strokeWidth="6"
        />
        <path d={`M-7 -25 Q${-18 + wave * 7} -46 -8 -53`} opacity=".62" />
      </g>
    </g>
  );
}

function Wound() {
  return (
    <g transform="translate(28 -26)" strokeWidth="3">
      <path
        d="M-7 2L16 1C7 15 23 19 10 31C5 42 22 56 10 69Q2 75 4 56L0 34Q-7 50 -9 36Z"
        fill="#d40937"
        stroke="#891238"
      />
      <path d="M-3 33L-1 17M8 49L10 57" stroke="#ff6575" fill="none" />
      <g transform="rotate(-21)">
        <rect x="-19" y="-6" width="44" height="16" rx="5" fill="#ffbc65" />
        <path d="M-13 2H-12M18 0H19M18 4H19" strokeWidth="2" />
        <path d="M1 -3V6M-4 2H6" stroke="#b12333" strokeWidth="4" />
      </g>
    </g>
  );
}

function Diners({ cel }: { cel: BuffetCel }) {
  return (
    <>
      <path
        d="M-30 300Q-12 162 73 163Q127 170 166 278"
        fill="url(#cel-cream)"
      />
      <g transform={`${placeCel(cel.lamb.head)} scale(1.2)`} strokeWidth="5">
        <path
          d="M-39 72Q-64 58 -42 42Q-39 24 -13 30Q9 14 39 29Q70 26 72 54Q96 67 77 93H-35Z"
          fill="url(#cel-wool)"
        />
        <path d="M-28 35L-10 92H32L53 28" fill="#e43a5e" />
        <LambHead l={cel.lamb} gold={false} />
        <Wound />
      </g>
      <Smoke cel={cel} />
    </>
  );
}

function Spill({ cel }: { cel: BuffetCel }) {
  const { head, hit } = cel.lamb;
  const u = (cel.t * 2) % 1;
  const drop = attachAt(head, 44, 47);
  const y = drop.y + (266 - drop.y) * u * u;
  return (
    <>
      {head.x < 690 && (
        <g transform={`translate(${drop.x} ${y})`}>
          <path
            d="M0 -18Q-16 1 0 3Q14 2 0 -18Z"
            fill="#f71846"
            stroke="#951037"
            strokeWidth="3"
          />
          <path d="M-3 -4L-2 -7" stroke="#ffe7cc" strokeWidth="2" />
        </g>
      )}
      {hit > 0 && (
        <path
          transform={`translate(${cel.boot.x} ${cel.boot.y}) scale(${hit})`}
          d="M-56 -22L-23 -24L-32 -52L-6 -31L11 -65L22 -28L57 -47L39 -13L72 -5L41 9L56 35L19 26L9 48L-7 29L-35 56L-31 18L-59 19L-33 4Z"
          fill="#fff384"
          stroke="#eb2737"
        />
      )}
    </>
  );
}

function Balloon({ line }: { line: BuffetCel['line'] }) {
  if (!line) return null;
  const sheep = line === 'ETERNAL RECURRENCE.';
  return (
    <g>
      <g transform={sheep ? 'translate(720) scale(-1 1)' : undefined}>
        <path
          d="M98 7Q45 7 47 41Q48 67 90 66H169L187 91L219 67H632Q675 67 673 31Q671 5 628 7Z"
          fill="#fffbde"
          strokeWidth="7"
        />
      </g>
      <text
        aria-hidden="true"
        fill="#31122b"
        stroke="#31122b"
        strokeWidth="1.5"
        fontSize={line.length > 17 ? 46 : 48}
        textLength="504"
        lengthAdjust="spacingAndGlyphs"
        x="360"
        y="54"
        textAnchor="middle"
      >
        {line}
      </text>
    </g>
  );
}

/** The L39 curtain call leaves all of L40 for fighting. */
export function buffetAt(route: readonly RealmId[], stop: number) {
  return (
    stop === 38 &&
    bossAt(route, stop).actor === 'popcorn' &&
    plusOneAt(route, stop)?.actor === 'floss'
  );
}

interface BreakProps {
  frames: FramePort;
  elapsed: number;
  still: boolean;
}

/** One scene in the normal reward tray. Rerolls keep it mounted and Resume picks up from the pick clock. */
export function Buffet({ frames, elapsed, still }: BreakProps) {
  const time = useProjector(frames, !still, elapsed, COFFEE_SECONDS);
  const cel = buffetTake(still ? 2 : time);
  return (
    <svg
      className="fury-buffet"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 720 300"
      stroke="#310f29"
      strokeWidth="6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-labelledby="diner-title"
      aria-describedby="diner-story"
    >
      <title id="diner-title">Coffee break</title>
      <desc id="diner-story">
        Buttercup steals the sheep’s doughnut. “Nietzsche again?” “Eternal
        recurrence.” “We just did this.” She kicks the sheep out. It comes
        straight back with a fresh doughnut. “Fuck. He was right.”
      </desc>
      {CEL_PAINT}
      <BackBooth t={cel.t} floss={cel.floss} />
      <Diners cel={cel} />
      {TABLECLOTH}
      <ServicePlates cel={cel} />
      <Spill cel={cel} />
      <SeatedPony p={cel.pony} boot={cel.boot} />
      <RoomService cel={cel} />
      <Balloon line={cel.line} />
    </svg>
  );
}
