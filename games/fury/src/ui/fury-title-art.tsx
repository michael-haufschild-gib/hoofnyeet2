import { memo, type CSSProperties } from 'react';
import type { titleBilling } from './matinee/billing';

const GLYPHS = {
  sound:
    'M2 9H7L14 3V21L7 15H2ZM17 9Q20 12 17 15L18 17Q23 12 18 7ZM20 4L19 6Q25 12 19 18L20 20Q28 12 20 4Z',
  music:
    'M8 3L22 1V16Q22 20 17 20C11 20 12 13 19 13V7L11 9V18Q11 22 6 22C-1 22 1 14 8 15Z',
  play: 'M4 4C4 1 6 0 9 2L21 10Q24 12 21 14L9 22C6 24 4 23 4 20Z',
  film: 'M0 3H24V21H0ZM2 5V8H5V5ZM2 10V14H5V10ZM2 16V19H5V16ZM19 5V8H22V5ZM19 10V14H22V10ZM19 16V19H22V16ZM9 7L16 12L9 17Z',
  pause: 'M4 2H10V22H4ZM14 2H20V22H14Z',
  rap: 'M4 3H8V1H16V3H20Q22 3 22 6V20Q22 23 19 23H5Q2 23 2 20V6Q2 3 4 3M7 9V11H17V9ZM7 14V16H17V14ZM7 18V20H13V18Z',
  controls:
    'M4 7Q6 3 12 5Q20 3 21 9L23 17Q23 22 19 20L15 16H9L5 20Q1 22 1 17ZM6 8V10H4V12H6V14H8V12H10V10H8V8ZM15 10A1.5 1.5 0 1 0 15.1 10ZM19 8A1.5 1.5 0 1 0 19.1 8Z',
  check: 'M1 13L5 9L10 14L20 3L24 7L10 22Z',
  lock: 'M3 10H5V8C5 -2 19 -2 19 8V10H21V23H3ZM9 10H15V8C15 3 9 3 9 8ZM11 20H13V17Q16 14 12 13Q8 14 11 17Z',
  next: 'M8 1L20 12L8 23L5 19L12 12L5 5Z',
  restart: 'M3 1L6 5A10 10 0 1 1 2 15H7A5 5 0 1 0 9 9L13 12L1 13Z',
  exit: 'M1 1H13V6H10V5H6V19H10V18H13V23H1ZM8 10H16V5L24 12L16 19V14H8Z',
  skull:
    'M7 17C-2 14 0 2 12 2C24 2 26 14 17 17V22H14V19H13V22H11V19H10V22H7ZM4 8C4 17 12 15 11 11ZM20 8C20 17 12 15 13 11ZM10 17H14L12 14Z',
};

/** Title controls keep their accessible text when the icons stand alone. */
export function TitleGlyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d={GLYPHS[name]} />
    </svg>
  );
}

type TitlePose = ReturnType<typeof titleBilling>;

function Print({ part }: { part: 'wordmark' | 'high' | 'low' }) {
  return (
    <img
      className={part === 'wordmark' ? 'fury-wordmark' : `fury-star-${part}`}
      src="/arcade/wordmark-816.webp"
      srcSet="/arcade/wordmark-608.webp 608w, /arcade/wordmark-816.webp 816w, /arcade/wordmark-1088.webp 1088w"
      sizes="(orientation: portrait) 59vw, 32vw"
      alt={part === 'wordmark' ? 'Hoof & Yeet' : ''}
      width={816}
      height={628}
    />
  );
}

const PRINT = (
  <>
    <Print part="wordmark" />
    <Print part="high" />
    <Print part="low" />
  </>
);

function shift({ x, y }: { x: number; y: number }) {
  return `translate(${x / 8.16}%,${y / 6.28}%)`;
}

function starTransform(p: NonNullable<TitlePose>['high']) {
  return `${shift(p)} rotate(${p.angle}rad) scale(${p.size})`;
}

function poseStyle(pose: TitlePose) {
  if (!pose) return undefined;
  const { sign, high, low, above, beside } = pose;
  const move: CSSProperties & Record<`--${string}`, string> = {
    '--sign': `${shift(sign)} rotate(${sign.angle}rad) skewX(${sign.shear}rad)`,
    '--high': starTransform(high),
    '--low': starTransform(low),
    '--above': shift(above),
    '--beside': shift(beside),
  };
  return move;
}

const BADGE = 'M60 22L64 30L74 32L66 38L68 47L60 42L52 47L54 38L46 32L56 30Z';

/** The same projector stops both the cast and the lettering. The controls stay independent. */
export const TitleHead = memo(function TitleHead({
  pose,
}: {
  pose: TitlePose;
}) {
  return (
    <div className="fury-title-head">
      <div className="fury-title-sign" style={poseStyle(pose)}>
        {PRINT}
      </div>
      <h1>
        <svg viewBox="0 0 440 74" preserveAspectRatio="none" aria-hidden="true">
          <g
            stroke="#2d0e29"
            strokeWidth="5"
            strokeLinejoin="round"
            fill="#7d164a"
          >
            <path d="M52 26L4 22L20 47L3 68L72 72Z M388 26L436 22L420 47L437 68L368 72Z" />
            <path
              d="M72 71L42 55L69 40ZM368 71L398 55L371 40Z"
              fill="#48112c"
            />
            <path
              d="M35 11Q220 -5 405 11L398 58Q220 46 42 58Z"
              fill="#30102b"
            />
          </g>
          <path
            d="M43 16Q220 1 397 16M48 52Q220 40 392 52"
            stroke="#af4051"
            strokeWidth="2.5"
            fill="none"
          />
          <g fill="#ffd159">
            <path
              d={BADGE}
              transform={`rotate(${pose?.leftDegrees ?? 0} 60 34)`}
            />
            <path
              d={BADGE}
              transform={`translate(320) rotate(${pose?.rightDegrees ?? 0} 60 34)`}
            />
          </g>
        </svg>
        <span>Hind Legs of Fury</span>
      </h1>
    </div>
  );
});
