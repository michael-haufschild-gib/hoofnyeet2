import { holdPose, placeCel } from './pose';
import { RIP, type CartoonCel } from './take';

const PAIR = (
  <g strokeWidth="3.8">
    <path d="M-18 -9Q-15 -18 -1 -11Q14 -16 18 -8L16 11Q9 19 0 11Q-10 16 -17 12Z" />
    <path d="M0 11L-1 -8" />
    <path d="M-13 -5L-13 4M4 -4L4 -1" stroke="white" />
  </g>
);

function BiteMark({ cel }: { cel: CartoonCel }) {
  const { lamb, teeth, torn, t } = cel;
  const stretch = holdPose(t, 4.31, 4.52, 4.63, 4.77);
  const m = lamb.mouth;
  const bleed = `M${m.x} ${m.y}Q${(teeth.x + m.x) / 2} ${m.y + stretch * 51} ${teeth.x} ${teeth.y}`;
  if (!torn) return null;
  return (
    <g strokeWidth="3.4" fill="url(#cel-cherry)">
      <g transform={placeCel(m)}>
        <path d="M-17 -8Q-14 -21 6 -12Q26 -16 19 -3Q7 4 10 -5Q0 2 -4 -4Q-17 6 -17 -8Z" />
        <path d="M-17 -3Q-10 1 -8 -4Q-5 4 0 4Q10 6 7 11Q5 14 3 12C-1 10 2 22 9 22Q2 29 -4 21Q-8 14 -9 28Q-15 39 -18 27Q-19 13 -17 -3Z" />
        <path d="M-14 4V9M-14 22V25" stroke="#ffccd0" />
      </g>
      {t < RIP + 0.12 && (
        <g fill="none" strokeWidth="9">
          <path d={bleed} />
          <path d={bleed} stroke="#ed1346" strokeWidth="5" />
        </g>
      )}
      <g transform={placeCel(teeth)}>
        <path d="M-15 -7Q-22 -49 -14 -42Q-4 -38 -3 -17Q10 -57 13 -32L14 -7Z" />
        <path d="M-16 -27L-13 -19M9 -29L6 -21" stroke="#ffead5" />
      </g>
    </g>
  );
}

function Clump({ cel }: { cel: CartoonCel }) {
  const { grip, root, teeth } = cel;
  if (grip === 0) return null;
  const dx = teeth.x - root.x;
  const dy = teeth.y - root.y;
  const reach = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const end = reach - 5;
  const thickness = grip * Math.min(1, reach / 106);
  return (
    <g transform={`${placeCel({ ...root, angle })} scale(1 ${thickness})`}>
      <path
        d={`M-9 -44Q19 -55 24 -39Q40 -49 43 -33Q${end / 2} -12 ${end} -6L${end} 10Q${end / 2} 21 44 39Q27 56 17 42Q4 53 -13 43`}
        fill="url(#cel-wool)"
        strokeWidth="5"
      />
      <path
        d={`M-3 -27Q14 -25 8 -11Q${end / 2} 3 ${end} -1Q${end / 2} 14 -4 21`}
        stroke="none"
        fill="#fffcdd"
      />
      <path
        d={`M1 23Q15 33 20 22L${end} 5`}
        stroke="#ec995e"
        strokeWidth="4"
        fill="none"
      />
    </g>
  );
}

const CURL = (
  <g strokeWidth="3.7">
    <path
      d="M0 -1C-29 -28 -33 20 -44 -7Q-43 -16 -35 -13C-40 -25 -60 -8 -45 8Q-25 23 -5 8L-2 14L6 2Z"
      fill="#4b2230"
    />
    <path
      d="M-36 9Q-29 9 -23 3L-15 -4Q-29 -2 -36 9Z"
      fill="#945043"
      stroke="none"
    />
  </g>
);

function Handlebar({ cel }: { cel: CartoonCel }) {
  const { moustache, t } = cel;
  if (!moustache) return null;
  const { curl, transfer, coil } = moustache;
  const flutter = 6 * Math.sin(t * 21) + 31 * cel.pony.sniff + 29 * coil;
  const blast = holdPose(t, 5.74, 5.86, 5.93, 6.09);
  return (
    <g>
      {blast > 0 && (
        <g
          transform={`translate(141 313) rotate(-82) scale(${blast})`}
          fill="url(#cel-eye)"
          strokeWidth="4"
        >
          <path d="M-7 10Q-69 32 -59 73Q-66 57 -82 64Q-91 77 -71 79C-112 133 -150 68 -119 53Q-152 7 -99 12Q-91 -26 -54 -8Z" />
          <path d="M-4 7L-52 14M-17 0L-44 1" stroke="#fff4c1" />
          <circle cx="-88" cy="96" r="9" />
        </g>
      )}
      <g transform={`${placeCel(curl)} scale(${0.86 + 0.68 * transfer})`}>
        <g transform={`rotate(${flutter})`}>{CURL}</g>
        <g transform={`scale(-1 1) rotate(${flutter})`}>{CURL}</g>
      </g>
    </g>
  );
}

function Gold({ cel }: { cel: CartoonCel }) {
  const { t } = cel;
  const glint =
    holdPose(t, 0, 0.11, 0.19, 0.3) +
    holdPose(t, 2.31, 2.4, 2.51, 2.65) +
    holdPose(t, 5.18, 5.28, 5.43, 5.66);
  return (
    <g>
      <path
        d="M-17 -3L-2 -8L-8 -1L-17 4ZM3 9L16 -3L8 9Z"
        fill="#ffffb5"
        stroke="none"
      />
      <g transform={`translate(12 -8) scale(${glint})`}>
        <use href="#cel-twinkle" />
        <use href="#cel-twinkle" transform="translate(-34 19) scale(.6)" />
      </g>
    </g>
  );
}

/** Keep each bite on the mouth joint. Only the final pull separates the teeth from the jaw. */
export function Incisors({ cel }: { cel: CartoonCel }) {
  const { teeth, lamb, torn } = cel;
  return (
    <g>
      {lamb.bite > 0 && (
        <g transform={`${placeCel(lamb.mouth)} scale(${lamb.bite})`}>
          <path
            d="M-49 -10Q-39 -8 -31 -17L-20 -7L8 4Q-39 18 -50 1Z"
            fill="url(#cel-flame)"
            strokeWidth="4"
          />
        </g>
      )}
      <Clump cel={cel} />
      <BiteMark cel={cel} />
      <g
        transform={`${placeCel(teeth)} scale(${torn ? 1.24 : 1})`}
        fill={cel.gold ? 'url(#cel-brass)' : 'url(#cel-eye)'}
      >
        {PAIR}
        {cel.gold && <Gold cel={cel} />}
      </g>
      <Handlebar cel={cel} />
    </g>
  );
}
