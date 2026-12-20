import { useContext } from 'react';
import { REEL } from './take';
import { headlinerPath } from '../../posters';
import { PaperPicture } from '../paper/pictures';
import { COFFEE_CUP } from './service';
import { holdPose, placeCel } from './pose';
import type { BuffetCel } from './break';

const BOOTH = (
  <g>
    <defs>
      <pattern
        id="buffet-cloth"
        width="56"
        height="42"
        patternUnits="userSpaceOnUse"
        patternTransform="skewX(-18)"
      >
        <rect width="56" height="42" fill="#ffefc6" />
        <path d="M0 0H28V42H0ZM28 21H56V42H28Z" fill="#f88773" />
        <rect y="21" width="28" height="21" fill="#c52e48" />
      </pattern>
      <linearGradient id="buffet-light" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#39203f" />
        <stop offset="1" stopColor="#2fb6ba" />
      </linearGradient>
      <g id="buffet-lamp">
        <path d="M0 0V42" />
        <ellipse cy="62" rx="17" ry="16" fill="#ffffd9" stroke="#ffc34d" />
        <path d="M-33 59Q0 2 33 59Z" fill="url(#cel-brass)" />
        <path d="M-33 62H33" stroke="#ffe295" />
      </g>
    </defs>
    <rect width="720" height="300" fill="url(#buffet-light)" stroke="none" />
    <path
      d="M-4 100H724M-4 146H724M176 55V176M360 55V176M548 55V176"
      stroke="#20607a"
      fill="none"
      strokeWidth="4"
    />
    <path
      d="M-9 175Q56 134 158 180Q366 159 575 178Q663 137 730 175V260H-9Z"
      fill="url(#cel-cherry)"
    />
    <path
      d="M-9 183Q56 142 158 188Q366 167 575 186Q663 145 730 183"
      fill="none"
      stroke="#ffae71"
    />
    <use href="#buffet-lamp" x="45" />
    <use href="#buffet-lamp" x="675" />
  </g>
);

function Part({
  actor,
  cell,
  size,
}: {
  actor: 'floss' | 'corn';
  cell: number;
  size: number;
}) {
  return (
    <svg
      x={-size / 2}
      y={-size / 2}
      width={size}
      height={size}
      overflow="hidden"
      viewBox={`${(cell % 3) * 100} ${Math.floor(cell / 3) * 100} 100 100`}
    >
      <use href={'#booth-' + actor} />
    </svg>
  );
}

function Floss({ floss }: Pick<BuffetCel, 'floss'>) {
  const { head, recoil, cup } = floss;
  return (
    <g>
      <g transform={`translate(${head.x + 9} ${head.y + 65})`}>
        <Part actor="floss" cell={0} size={122} />
      </g>
      <g transform={placeCel(head)}>
        <Part actor="floss" cell={1} size={112} />
        <g
          transform={`translate(10 ${-58 - 21 * recoil}) rotate(${28 * recoil + 6})`}
        >
          <Part actor="floss" cell={2} size={76} />
        </g>
      </g>
      <g transform={`${placeCel(cup)} scale(.6)`}>{COFFEE_CUP}</g>
    </g>
  );
}

function Concession({ t }: { t: number }) {
  const jump = holdPose(t, 6, 6.14, 6.26, 6.66);
  const gulp = holdPose(t, 3.27, 3.51, 3.92, 4.41);
  const tilt = Math.sin((t * Math.PI * 6) / REEL);
  return (
    <g
      transform={`translate(${285 - 8 * jump} ${162 - 12 * jump + 2 * tilt}) rotate(${4 * tilt - 15 * jump + 9 * gulp})`}
    >
      <g transform="translate(0 21)">
        <Part actor="corn" cell={0} size={128} />
      </g>
      <g transform={`translate(0 ${-42 - 9 * jump})`}>
        <Part actor="corn" cell={1} size={140} />
      </g>
      <g transform={`translate(8 ${12 + 4 * gulp}) scale(-1 1)`}>
        <Part actor="corn" cell={2} size={75} />
      </g>
      <g
        transform={`translate(${16 - 8 * gulp} ${43 - 25 * gulp}) rotate(${-31 * gulp + 10 * jump}) scale(.63)`}
      >
        {COFFEE_CUP}
      </g>
    </g>
  );
}

function BossSheets() {
  const picture = useContext(PaperPicture);
  return (
    <defs>
      <image
        id="booth-corn"
        href={picture(headlinerPath('popcorn'))}
        width="300"
        height="200"
      />
      <image
        id="booth-floss"
        href={picture(headlinerPath('floss'))}
        width="300"
        height="200"
      />
    </defs>
  );
}
const SHEETS = <BossSheets />;

/** The cast keeps its actual moving parts. Both sheets still belong to the outgoing stop. */
export function BackBooth({ t, floss }: Pick<BuffetCel, 't' | 'floss'>) {
  return (
    <>
      {SHEETS}
      {BOOTH}
      <Concession t={t} />
      <Floss floss={floss} />
      <path d="M0 229H720V260H0Z" fill="#7b2939" />
      <path d="M0 234H720" stroke="#ffca6c" strokeWidth="6" />
    </>
  );
}

/** The same cloth is stretched over the counter in front of the actors. */
export const TABLECLOTH = (
  <path d="M-8 236H728V310H-8Z" fill="url(#buffet-cloth)" strokeWidth="5" />
);
