import { holdPose, placeCel, poseProgress } from './pose';
import { CelIris } from './paint';
import { REEL, type CartoonCel } from './take';

type Lamb = CartoonCel['lamb'];

const EARS = (
  <g>
    <path
      d="M-6 -9C23 -19 53 -15 49 4C45 33 14 37 -4 9Z"
      fill="url(#cel-cream)"
    />
    <path
      d="M-3 4Q53 -11 36 10Q24 28 -3 4Z"
      fill="url(#cel-gum)"
      stroke="none"
    />
  </g>
);

const SCALP = (
  <g fill="url(#cel-wool)">
    <path d="M-56 -19C-80 -28 -72 -49 -55 -51Q-55 -77 -32 -73Q-19 -93 3 -79C25 -90 41 -75 42 -60Q74 -60 64 -27Q76 4 47 5Q30 6 29 -16C14 -6 1 -16 -2 -26Q-26 -14 -32 -32Q-42 -18 -56 -19Z" />
    <path
      d="M-14 -59Q9 -49 14 -65M38 -48Q49 -40 40 -34M-55 -39Q-45 -52 -35 -41"
      stroke="#f6bb82"
      strokeWidth="4"
      fill="none"
    />
    <path
      d="M-50 -58Q-44 -72 -30 -67M-22 -72Q-19 -76 -10 -76M-1 -72Q17 -81 29 -69"
      stroke="#ffffec"
      fill="none"
    />
  </g>
);

function Coat({ cel }: { cel: CartoonCel }) {
  const { t, wool, size, lamb } = cel;
  const settle = holdPose(t, 1.58, 1.68, 1.72, 1.89);
  const squish = 1 - 0.29 * settle - 0.16 * lamb.brace * (1 - lamb.naked);
  return (
    <g
      transform={`${placeCel(wool)} scale(${size / squish} ${size * squish})`}
      fill="url(#cel-wool)"
    >
      <path d="M-72 -30Q-76 -57 -47 -56C-37 -78 -8 -72 2 -64C16 -75 43 -69 45 -53Q80 -54 76 -26C94 -17 94 8 78 17Q84 47 52 46Q45 72 15 58C-1 75 -28 69 -30 58Q-58 72 -64 49C-87 48 -100 28 -85 11Q-105 -16 -72 -30Z" />
      <path
        d="M-64 -31Q-67 -50 -45 -49Q-28 -75 2 -56Q17 -67 33 -56M60 -42Q70 -40 69 -30"
        stroke="#ffffec"
        fill="none"
      />
      <path
        d="M37 -39C16 -53 -8 -28 1 -13C10 4 38 -1 32 -16Q27 -27 19 -17M49 18Q77 15 66 -13M-69 17Q-69 38 -45 34M-13 38Q3 56 19 36M49 -21Q52 -35 38 -29"
        stroke="#f5b177"
        strokeWidth="4"
        fill="none"
      />
      <path
        d="M-70 21Q-57 39 -43 29Q-28 53 -8 38Q7 58 35 31Q57 42 73 17C73 38 60 42 49 39Q42 63 16 51Q-7 67 -29 50Q-50 65 -61 42Q-78 38 -70 21Z"
        stroke="none"
        fill="#dd7473"
        opacity=".39"
      />
      {lamb.naked > 0.5 && (
        <path
          d="M-39 21Q-21 3 -4 16T27 9"
          stroke="#fffbdf"
          strokeWidth="5"
          fill="none"
        />
      )}
    </g>
  );
}

function LambLeg({ l, fore, far }: { l: Lamb; fore: number; far: number }) {
  const { t, loft, trot, tug, brace, hit, land, bite } = l;
  const swing = Math.sin(t * 20 + fore * 1.6) * far;
  const reach =
    swing * (trot * 0.66 + tug * 0.48) +
    fore * loft * 1.3 -
    0.39 * tug +
    fore * (0.24 - far * 0.08);
  const bottom =
    73 -
    18 * brace -
    33 * (hit + land) -
    14 * bite * (fore === -1 ? 1 : 0) -
    20 * Math.max(0, swing) * trot +
    11 * bite;
  const knee = 5 * fore + 14 * (brace + hit + land) * fore;
  const hip = 39 * fore + far * 14;
  return (
    <g transform={`translate(${hip} 14) rotate(${reach * -57.3})`}>
      <path
        d={`M-14 1Q-5 -19 13 1Q${13 + knee} 23 12 ${bottom - 12}L-11 ${bottom - 12}Q${-13 + knee} 20 -14 1Z`}
        fill={far === 1 ? 'url(#cel-cream)' : 'url(#cel-shade)'}
      />
      <use href="#cel-toe" transform={`translate(0 ${bottom}) scale(.5)`} />
    </g>
  );
}

const PUPIL = (
  <g>
    <ellipse rx="11" ry="16" fill="url(#cel-coffee)" strokeWidth="2.5" />
    <ellipse rx="6" ry="11" cy="-2" fill="#2d0f21" strokeWidth="2" />
    <circle cx="-4" cy="-8" r="4.4" fill="white" stroke="none" />
    <circle cx="4" cy="4" r="2.3" fill="white" stroke="none" />
  </g>
);

function Look({ l, far, gold }: { l: Lamb; far: boolean; gold: boolean }) {
  const { mad, t, tug } = l;
  const open = 1 - poseProgress(l.lid, 0, 0.86);
  const panic =
    holdPose(t, 1.44, 1.77, 2.24, 2.48) + holdPose(t, 4.3, 4.49, 5.74, 6.05);
  const flank = holdPose(t, 1.7, 1.88, 2, 2.28);
  const gum = holdPose(t, 4.87, 5.16, 5.31, 5.55);
  const up = gold ? holdPose(t, 5.13, 5.25, 5.66, 5.84) : 0;
  // Track the crown from wherever the last look left the pupils.
  const across = -5 + 14 * flank + 3 * gum;
  const down = -5 + 15 * (flank + gum) + 9 * l.riding;
  const x = across + ((far ? 5 : -2) - across) * up;
  const y = down - (down + 13) * up;
  return (
    <g
      transform={far ? 'translate(-41 -7) scale(.72 .84)' : 'translate(-6 -5)'}
    >
      {l.lid > 0.68 ? (
        <path d="M-16 5Q-1 -11 16 6" fill="none" />
      ) : (
        <g
          transform={`scale(${1 + 0.11 * panic} ${open * (1 + 0.12 * panic)})`}
        >
          <ellipse rx="18" ry="25" fill="url(#cel-eye)" strokeWidth="4" />
          <CelIris
            rx={16}
            ry={23}
            open={open}
            x={x}
            y={y * (1 - 0.63 * l.lid)}
            size={1 - 0.44 * panic - 0.17 * tug}
          >
            {PUPIL}
          </CelIris>
        </g>
      )}
      <path
        d={`M-18 ${-34 + 25 * mad - 5 * panic}Q-6 ${-45 + 34 * mad - 10 * panic} 19 ${-33 + mad * 5}`}
        fill="none"
        strokeWidth="6"
      />
    </g>
  );
}

function Muzzle({ l }: { l: Lamb }) {
  const { t, loft, hit } = l;
  const lick = 1 - holdPose(t, 0.01, 0.23, 7.17, 7.48);
  const gulp =
    holdPose(t, 0.01, 0.18, 0.22, 0.3) + holdPose(t, 2.67, 2.93, 3.13, 3.21);
  const yelp = holdPose(t, 4.35, 4.51, 5.42, 5.7);
  const jaw = 6 + 17 * loft + 22 * gulp + 18 * yelp + 7 * hit + 6 * lick;
  return (
    <g>
      <ellipse
        cx="23"
        cy="20"
        rx="24"
        ry="13"
        fill="url(#cel-blush)"
        stroke="none"
      />
      <path d="M10 21L13 17M19 20L22 16" stroke="#fff9d2" strokeWidth="3" />
      <g transform="translate(-33 34)">
        <path
          d={`M-24 -7Q-13 -14 30 -13Q39 ${jaw - 3} 12 ${jaw + 2}Q-14 ${jaw + 8} -24 -7Z`}
          fill="#5e0c25"
          strokeWidth="4"
        />
        <path
          d={`M-7 ${jaw - 4}Q9 ${jaw - 13} 21 ${jaw - 3}Q11 ${jaw + 4} -7 ${jaw - 4}Z`}
          fill="#ff6684"
          stroke="none"
        />
        <g transform={`translate(7 8) scale(${lick})`}>
          <path
            d="M13 1Q-11 21 -26 8Q-59 -9 -56 11Q-44 36 -6 21Q15 15 13 1Z"
            fill="url(#cel-gum)"
            strokeWidth="4"
          />
          <path
            d="M-43 9Q-34 8 -22 16"
            stroke="#fffacb"
            fill="none"
            strokeWidth="3"
          />
        </g>
      </g>
      <path
        d="M-57 12Q-54 2 -33 9Q-28 14 -44 21Q-54 21 -57 12Z"
        fill="url(#cel-melon)"
        strokeWidth="3"
      />
    </g>
  );
}

/** Draw the face at its pivot so the same joint carries the teeth and any props. */
export function LambHead({ l, gold }: { l: Lamb; gold: boolean }) {
  const { naked, t, mad, hit, smash } = l;
  const lift =
    11 * Math.sin((t * Math.PI * 24) / REEL) -
    34 * mad -
    43 * smash +
    29 * hit +
    43 * l.recoil +
    14 * l.trot;
  return (
    <g>
      <g transform={`translate(-44 -14) scale(-.8 .8) rotate(${lift - 4})`}>
        {EARS}
      </g>
      <path
        d="M-61 -1C-57 -76 53 -84 55 -8Q56 50 -9 55Q-73 51 -61 -1Z"
        fill={naked > 0.5 ? 'url(#cel-melon)' : 'url(#cel-chin)'}
      />
      <g transform={`translate(44 -10) rotate(${lift + 19})`}>{EARS}</g>
      <Look l={l} gold={gold} far />
      <Look l={l} gold={gold} far={false} />
      <Muzzle l={l} />
      <g transform={`translate(0 -42) scale(${1 - naked}) translate(0 42)`}>
        {SCALP}
      </g>
      {naked > 0.5 && (
        <path
          d="M-21 -47L-22 -56M-8 -53L-6 -61M8 -54Q24 -91 35 -73Q39 -62 25 -67"
          fill="none"
          strokeWidth="4"
        />
      )}
    </g>
  );
}

const SILKS = ['#ea1f3d', '#0a9ba8', '#923cb4', '#387437'];

// Hand-lettered bibs stay legible at phone size, even before the fonts arrive.
const DIGITS = [
  'M11 0C-2 0 -2 35 11 35S24 0 11 0Z',
  'M0 8L11 0V35M1 35H21',
  'M0 7C3 -6 29 -1 18 14L0 35H21',
  'M1 3C18 -9 31 13 10 16C31 13 23 43 0 32',
  'M20 24H0L13 0M15 13V35',
  'M21 0H3L1 15C31 5 26 46 0 32',
  'M20 2C1 -10 -6 37 11 35C30 35 19 3 2 20',
  'M0 0H21L6 35',
  'M10 0C-1 0 -4 13 10 17C28 22 22 35 10 35S-4 21 10 17C26 11 25 0 10 0Z',
  'M2 32C21 45 32 0 11 0C-5 0 -3 25 19 17',
];

function Bib({ cel }: { cel: CartoonCel }) {
  const { lamb, ticket } = cel;
  const digits = String(ticket);
  return (
    <g
      transform={`${placeCel(lamb.chest)} translate(29 3) rotate(${-10 + 14 * lamb.loft}) scale(${1 - 0.22 * lamb.naked})`}
    >
      <path
        d="M-35 -30H35L38 30Q0 38 -38 30Z"
        fill={SILKS[(ticket - 1) % 4]}
        strokeWidth="4"
      />
      <path
        d="M-30 -24H30M-31 25Q0 30 32 24"
        stroke="#ffcd6c"
        strokeWidth="3"
      />
      <g
        stroke="#ffffda"
        strokeWidth="8"
        fill="none"
        transform={`translate(${digits.length === 2 ? -25 : -10} -17)`}
      >
        <path d={DIGITS[Number(digits[0])]} />
        {digits.length === 2 && (
          <path d={DIGITS[Number(digits[1])]} transform="translate(30)" />
        )}
      </g>
    </g>
  );
}

/** The wool departs in one piece. Legs, tail and the unfortunate animal underneath stay put. */
export function Lamb({ cel }: { cel: CartoonCel }) {
  const { lamb } = cel;
  return (
    <g strokeWidth="5.6">
      <g transform={placeCel(lamb.chest)}>
        <LambLeg l={lamb} fore={-1} far={-1} />
        <LambLeg l={lamb} fore={1} far={-1} />
        <path
          d="M55 -11C119 -25 67 -49 79 -18Q86 -1 92 -26"
          fill="none"
          stroke="#8a273b"
          strokeWidth="8"
        />
        <ellipse rx="69" ry="46" fill="url(#cel-melon)" />
        <path d="M33 -13L42 -20M44 -3L49 -8M9 -30L12 -36" strokeWidth="3" />
        <path d="M24 27Q32 33 34 22" strokeWidth="3" fill="none" />
        <LambLeg l={lamb} fore={-1} far={1} />
        <LambLeg l={lamb} fore={1} far={1} />
      </g>
      <Coat cel={cel} />
      <Bib cel={cel} />
      <g transform={placeCel(lamb.head)}>
        <LambHead l={lamb} gold={cel.gold} />
      </g>
    </g>
  );
}
