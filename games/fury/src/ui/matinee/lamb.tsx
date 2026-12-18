import { holdPose, placeCel, REEL, type CartoonCel } from './take';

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
  const settle = holdPose(t, 6.47, 6.61, 6.66, 6.99) + lamb.hit;
  const squish = 1 - 0.29 * settle - 0.16 * lamb.brace;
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
      {cel.worn > 0.5 && (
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
  const { t, fly, trot, tug, brace, hit, land, pick } = l;
  const swing = Math.sin(t * 8 + fore * 1.6) * far;
  const reach =
    swing * trot * 0.66 +
    fore * Math.sin(Math.PI * fly) * 1.3 -
    0.43 * tug +
    fore * (0.24 - far * 0.08);
  const bottom =
    73 -
    18 * brace -
    33 * (hit + land) -
    27 * pick * (fore === -1 ? 1 : 0) -
    20 * Math.max(0, swing) * trot +
    12 * l.sniff;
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

function Look({ l, far }: { l: Lamb; far: boolean }) {
  const away = !far && l.t > 11.45 && l.t < 16.28;
  const long = 1 + 0.58 * l.spit;
  const mad = l.mad;
  const recoil = holdPose(l.t, 6.28, 6.54, 7.75, 9.72);
  return (
    <g
      transform={far ? 'translate(-41 -7) scale(.72 .84)' : 'translate(-6 -5)'}
    >
      {l.lid > 0.68 ? (
        <path d="M-16 5Q-1 -11 16 6" fill="none" />
      ) : (
        <g transform={`scale(${long} ${1 - l.lid})`}>
          <ellipse
            rx="18"
            ry="25"
            fill={away ? '#680827' : 'url(#cel-eye)'}
            strokeWidth="4"
          />
          {!away && (
            <g
              transform={`translate(${-4 + 6 * l.pick} ${-4 + 8 * l.pick + 5 * mad}) scale(${1 - recoil * 0.44})`}
            >
              {PUPIL}
            </g>
          )}
          {away && (
            <path
              d="M-9 18Q-11 46 -6 43Q-3 42 -3 32Q2 44 4 33L7 17Z"
              fill="url(#cel-cherry)"
              strokeWidth="2"
            />
          )}
        </g>
      )}
      <path
        d={`M-18 ${-34 + 24 * mad - 5 * recoil}Q-6 ${-45 + 34 * mad - 10 * recoil} 19 ${-33 + mad * 5}`}
        fill="none"
        strokeWidth="6"
      />
    </g>
  );
}

function Muzzle({ l }: { l: Lamb }) {
  const { t, mad, fly, hit } = l;
  const yelp =
    Math.sin(Math.PI * fly) + holdPose(t, 6.56, 6.99, 8.8, 9.2) + hit;
  const lip = mad + yelp > 0.5;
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
      <path d="M-43 20L-33 29Q-14 35 -4 22" fill="none" strokeWidth="4" />
      {lip && (
        <g transform={`translate(-23 34) scale(1 ${1 + yelp * 0.53})`}>
          <path
            d="M-16 -5Q-6 -17 13 -8Q24 10 4 15Q-17 15 -16 -5Z"
            fill="#650821"
            strokeWidth="4"
          />
          <path
            d="M-11 -4Q0 -11 10 -6L11 2Q5 5 2 3L1 -2L0 4L-9 5Z"
            fill="white"
            stroke="none"
          />
          <path d="M-6 9Q-4 4 9 10Q4 15 -6 9Z" fill="#ff7585" stroke="none" />
        </g>
      )}
      <path
        d="M-56 13Q-54 3 -33 10Q-27 16 -44 23Q-54 21 -56 13Z"
        fill="url(#cel-melon)"
        strokeWidth="3"
      />
    </g>
  );
}

function LambHead({ l }: { l: Lamb }) {
  const { head, naked, t, mad, hit, smash } = l;
  const lift =
    11 * Math.sin((t * Math.PI * 24) / REEL) -
    34 * mad -
    43 * smash +
    29 * hit +
    43 * l.spit +
    14 * l.trot;
  return (
    <g transform={placeCel(head)}>
      <g transform={`translate(-44 -14) scale(-.8 .8) rotate(${lift - 4})`}>
        {EARS}
      </g>
      <path
        d="M-61 -1C-57 -76 53 -84 55 -8Q56 50 -9 55Q-73 51 -61 -1Z"
        fill={naked > 0.5 ? 'url(#cel-melon)' : 'url(#cel-chin)'}
      />
      <g transform={`translate(44 -10) rotate(${lift + 19})`}>{EARS}</g>
      <Look l={l} far />
      <Look l={l} far={false} />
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
      <LambHead l={lamb} />
    </g>
  );
}

/** The loose eye's nerve stretches around the mane before snapping back into its socket. */
export function YoYo({ cel }: { cel: CartoonCel }) {
  const { t, lamb, eye } = cel;
  if (t <= 11.45 || t >= 16.28) return null;
  const x = lamb.eye.x;
  const y = lamb.eye.y;
  const bow =
    holdPose(t, 11.45, 12.21, 12.59, 13.88) * (112 + 19 * Math.sin(17 * t));
  const wink = holdPose(t, 13.22, 13.31, 13.42, 13.56);
  const nerve = `M${x} ${y}Q${(x + eye.x) / 2} ${(y + eye.y) / 2 + bow} ${eye.x} ${eye.y}`;
  return (
    <g>
      <path d={nerve} fill="none" strokeWidth="13" />
      <path d={nerve} fill="none" stroke="#ff2250" strokeWidth="8" />
      <path
        d={nerve}
        fill="none"
        stroke="#ff9091"
        strokeDasharray="17 31"
        strokeWidth="3"
      />
      <g transform={`${placeCel(eye)} scale(1.54)`}>
        <g transform={`scale(1 ${1 - wink})`}>
          <circle r="19" fill="url(#cel-eye)" strokeWidth="3" />
          <path
            d="M-16 4Q-8 2 -13 -6M12 -10L8 -3L14 -2M10 14L7 11"
            stroke="#ed3750"
            strokeWidth="1.5"
            fill="none"
          />
          {PUPIL}
        </g>
        {t > 12.52 && t < 15.5 && (
          <g strokeWidth="3.5" fill="none">
            <path d="M-19 -20Q-4 -36 14 -22M-28 19Q-17 31 -5 25" />
            {wink > 0.6 && <path d="M-19 3Q-4 -14 22 1" />}
          </g>
        )}
      </g>
    </g>
  );
}
