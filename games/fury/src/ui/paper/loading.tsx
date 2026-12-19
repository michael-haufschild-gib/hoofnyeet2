import { useEffect, useState } from 'react';
import { type Signal, signal } from '../../../../../packages/core/src/index';
import { useSignal } from '../../../../../packages/react/src/index';
import { standardRoute } from '../../sim/content/realms';
import { venueAt } from '../../sim/content/venues';

const RIVETS = [
  [100, 32],
  [190, 32],
  [105, 70],
  [189, 69],
  [150, 92],
] as const;

/** One attempt owns its marks. An old download can never advance a new ticket. */
export function loadingTicket(
  stop: number,
  from: 'launch' | 'travel' | 'again' | 'retry',
): LoadingTicket {
  const ready = signal<number>(from === 'again' ? RIVETS.length : 0);
  return {
    level: stop + 1,
    venue: venueAt(standardRoute(), stop).title,
    defer: from === 'travel' || from === 'again',
    ready,
    mark: () => ready.set(ready.get() + 1),
  };
}

/** The destination the player chose and its five sets of local media. */
export interface LoadingTicket {
  readonly level: number;
  readonly venue: string;
  readonly defer: boolean;
  readonly ready: Signal<number>;
  readonly mark: () => void;
}

function Rivets({ done }: { done: number }) {
  return RIVETS.map(([x, y], i) => (
    <g key={i} transform={`translate(${x} ${y})`} strokeWidth="3.5">
      <circle r="7.5" fill="#5a2131" />
      {done > i && (
        <g className="fury-rivet">
          <path d="M-10 1L-5 -8L5 -8L10 0L6 9L-6 9Z" fill="#55e7da" />
          <path d="M-6 0L-3 -5H3L6 0Z" fill="#dafcfa" stroke="none" />
          <path d="M-4 3L3 -2" strokeLinecap="round" />
        </g>
      )}
    </g>
  ));
}

function Anvil({ done }: { done: number }) {
  return (
    <svg viewBox="0 -16 280 192" aria-hidden="true">
      <ellipse cx="139" cy="164" rx="107" ry="9" fill="#180d23" opacity=".65" />
      <g stroke="var(--ink)" strokeWidth="5" strokeLinejoin="round">
        <path
          d="M28 117H250L239 135H211Q179 137 188 152L203 155L205 165H85L86 155L105 151Q107 138 91 136Q44 135 28 117Z"
          fill="#633f7b"
        />
        <path
          d="M83 116H214L195 136H183Q173 145 180 153L194 159H99L117 152Q124 142 110 134Z"
          fill="#996fb0"
          stroke="none"
        />
        <path
          d="M20 111Q41 111 63 115H247L242 126H53Q31 122 20 111Z"
          fill="#dac9ff"
        />
        <path d="M69 118H205" stroke="white" strokeWidth="3" />
        <path d="M93 155H177" stroke="#debfff" strokeWidth="3" />
        <g className="fury-smith" strokeWidth="3.2" strokeLinecap="round">
          <path
            d="M122 130L139 136Q117 153 122 130ZM171 130L154 136Q177 153 171 130Z"
            fill="white"
          />
          <path
            d="M132 135V138M161 135V138M138 148Q147 141 155 148"
            fill="none"
          />
        </g>
        <g className="fury-shoe">
          <path
            d="M87 24L116 14L123 32Q103 58 128 80Q157 99 176 69Q184 56 168 33L173 14L205 23Q228 62 201 97Q163 136 113 105Q70 77 87 24Z"
            fill="#d75215"
          />
          <path
            d="M87 19L113 11L123 24Q98 61 132 74Q158 83 173 62Q181 45 166 25L174 8L201 17Q223 53 200 86Q161 128 109 98Q72 73 87 19Z"
            fill="#ffbe21"
          />
          <path
            d="M93 21L110 16L116 23L97 30ZM172 23L177 14L194 20L198 26ZM181 52Q174 80 143 81Q170 92 193 57Z"
            stroke="none"
            fill="#fff7a8"
          />
          <path
            d="M100 49Q97 80 133 94M188 42Q205 69 166 91"
            stroke="#ea781c"
            strokeWidth="13"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M87 44Q86 83 126 98"
            fill="none"
            stroke="#fff4a4"
            strokeLinecap="round"
            strokeWidth="5"
          />
          <Rivets done={done} />
        </g>
      </g>
      <g
        className="fury-sparks"
        fill="#ffdf72"
        stroke="var(--ink)"
        strokeLinejoin="round"
        strokeWidth="2"
      >
        <path d="M49 78L15 44L61 72L49 68L77 102L14 69ZM225 97L239 48L243 67L262 35L255 77L248 71ZM232 106L272 80L265 99Z" />
        <path
          d="M56 12L61 29L77 34L62 40L56 55L50 40L32 34L50 29ZM21 82L24 90L32 93L24 96L21 104L18 96L9 93L18 90ZM230 11L233 20L242 23L233 26L230 35L227 26L218 23L227 20Z"
          fill="#fff9de"
        />
      </g>
    </svg>
  );
}

/** Block input immediately. A crossing already waiting in memory keeps its last painted frame. */
export function FuryLoading({ ticket }: { ticket: LoadingTicket }) {
  const [shown, show] = useState(!ticket.defer);
  const done = useSignal(ticket.ready) ?? 0;
  useEffect(() => {
    if (!ticket.defer) return undefined;
    const timer = setTimeout(() => show(true), 180);
    return () => clearTimeout(timer);
  }, [ticket]);
  if (!shown) return <div className="fury-boarding" aria-busy="true" />;
  return (
    <output className="fury-loading">
      <span className="fury-destination">
        <strong>Level {ticket.level}</strong>
        <span>{ticket.venue}</span>
      </span>
      <progress
        className="fury-sr"
        aria-label={`Level ${ticket.level} · ${ticket.venue}`}
        value={done}
        max={RIVETS.length}
        aria-valuetext={`${done} of ${RIVETS.length} media sets ready`}
      />
      <span className="fury-forge">
        <Anvil done={done} />
      </span>
      <span>Sharpening hooves…</span>
    </output>
  );
}
