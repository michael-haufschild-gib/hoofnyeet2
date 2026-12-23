import type { ReactNode } from 'react';

const PAINTS = [
  ['cream', '#fff9ce', '#ffdaa1', '#ee8774'],
  ['leg', '#ffe3ae', '#ffd19c', '#ef8872'],
  ['chin', '#fff9df', '#ffebc1', '#ed997b'],
  ['shade', '#eda46d', '#cd705f', '#973451'],
  ['melon', '#ffc08d', '#ff8175', '#e1435b'],
  ['flame', '#ffde69', '#ff7b22', '#c01e29'],
  ['copper', '#ffa037', '#e54b20', '#8b1736'],
  ['shell', '#90fff0', '#259ea4', '#123459'],
  ['brass', '#fffcb1', '#ffb918', '#c04612'],
  ['hoof', '#ad5b48', '#693044', '#351730'],
  ['gum', '#ffafa9', '#fa5869', '#c32054'],
  ['wool', '#ffffe3', '#ffefcb', '#f6ad88'],
  ['eye', '#ffd3bf', '#fff', '#ffdace'],
  ['iris', '#2b1430', '#186080', '#40edde'],
  ['coffee', '#2b1429', '#7c311c', '#ffba39'],
  ['cherry', '#ff8390', '#eb1745', '#98123f'],
] as const;

interface IrisProps {
  rx: number;
  ry: number;
  open: number;
  x: number;
  y: number;
  size: number;
  children: ReactNode;
}

/** A closing lid crosses a round pupil. Undo the squash inside the aperture. */
export function CelIris({ rx, ry, open, x, y, size, children }: IrisProps) {
  if (open <= 0) return null;
  const blink = open < 1;
  const width = blink ? rx : 1;
  const span = blink ? ry * open : 1;
  return (
    <g
      clipPath={blink ? 'url(#cel-lid)' : undefined}
      transform={blink ? `scale(${rx} ${ry})` : undefined}
    >
      <g
        transform={`translate(${x / width} ${y / span}) scale(${size / width} ${size / span})`}
      >
        {children}
      </g>
    </g>
  );
}

/** Reuse the cels that only change registration. The title and the interval never play together. */
export const CEL_PAINT = (
  <defs>
    <clipPath id="cel-lid">
      <circle r="1" />
    </clipPath>
    {PAINTS.map(([key, light, mid, shade]) => (
      <linearGradient
        key={key}
        id={'cel-' + key}
        x1="28%"
        y1="0%"
        x2="43%"
        y2="100%"
      >
        <stop stopColor={light} />
        <stop offset="51%" stopColor={mid} />
        <stop offset="100%" stopColor={shade} />
      </linearGradient>
    ))}
    <radialGradient id="cel-blush">
      <stop stopColor="#ff575f" />
      <stop offset="100%" stopColor="#ff777a" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="cel-dust">
      <stop stopColor="#ffdb91" stopOpacity=".7" />
      <stop offset="1" stopColor="#ffc774" stopOpacity="0" />
    </radialGradient>
    <g id="cel-twinkle" strokeWidth="3" fill="#fff7a2">
      <path d="M0 -20Q3 -3 15 0Q3 3 0 20Q-3 3 -15 0Q-3 -3 0 -20Z" />
    </g>
    <g id="cel-heart" strokeWidth="4" fill="url(#cel-cherry)">
      <path d="M0 14C-41 -13 -6 -26 0 -10C8 -25 37 -11 0 14Z" />
      <path d="M-11 -6Q-11 -10 -8 -10" fill="none" stroke="#ffeddb" />
    </g>
    <g id="cel-toe">
      <path
        d="M-25 -37Q-29 -23 -26 -9Q-19 -2 2 -2L30 -2Q37 -10 28 -39Q10 -46 -25 -37Z"
        fill="url(#cel-hoof)"
      />
      <path
        d="M-23 -35Q8 -41 24 -36L29 -14L18 -30L-22 -31Z"
        fill="#f6976f"
        stroke="none"
      />
      <path d="M24 -27L26 -18" stroke="#ffd098" strokeWidth="3" />
      <path d="M-22 -10Q-5 -7 26 -8" strokeWidth="3" fill="none" />
    </g>
  </defs>
);
