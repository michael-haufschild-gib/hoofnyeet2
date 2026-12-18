import { ease } from '../../../../../packages/core/src/index';
import { holdPose, placeCel, REEL, type CartoonCel } from './take';

const PETALS = [0, 51, 103, 154, 206, 257, 309];

function Daisy({ cel }: { cel: CartoonCel }) {
  const { t, lamb } = cel;
  const wobble = Math.sin((t * Math.PI * 24) / REEL);
  const nudge = lamb.sniff * (1 + 0.19 * Math.sin(t * 22));
  const stretch = 1 + 0.42 * nudge;
  const { flower, rest: ground } = cel;
  const sideEye =
    holdPose(t, 19.32, 19.65, 21.1, 21.37) -
    holdPose(t, 20.41, 20.48, 20.59, 20.77);
  const dx = -73 * stretch;
  const dy = -34 + wobble * 6 * (1 - ground) + nudge * 9;
  return (
    <g transform={placeCel(flower)} strokeWidth="4">
      <path d={`M3 0Q-57 5 ${dx} ${dy}`} fill="none" strokeWidth="11" />
      <path
        d={`M3 0Q-57 5 ${dx} ${dy}`}
        fill="none"
        stroke="#aaca29"
        strokeWidth="5"
      />
      <path d="M-28 -3Q-26 -22 -48 -24Q-51 -8 -28 -3Z" fill="#71c82a" />
      <g
        transform={`translate(${dx} ${dy}) rotate(${wobble * 10 * (1 - ground) + 39 * nudge})`}
      >
        {PETALS.map((angle) => (
          <ellipse
            key={angle}
            transform={`rotate(${angle})`}
            cy="-18"
            rx="10"
            ry="16"
            fill="url(#cel-eye)"
          />
        ))}
        <circle r="13" fill="url(#cel-brass)" />
        <circle cx="-4" cy="-5" r="3" stroke="none" fill="#fffeed" />
        {sideEye > 0 && (
          <g transform={`scale(1 ${sideEye})`}>
            <circle r="13" fill="url(#cel-eye)" />
            <ellipse
              cx="-3"
              rx="7"
              ry="10"
              fill="url(#cel-coffee)"
              strokeWidth="2"
            />
            <circle cx="-5" cy="-4" r="3" fill="#fffee4" stroke="none" />
          </g>
        )}
      </g>
    </g>
  );
}

const POP = (
  <path
    d="M-24 -30L-36 -102L2 -39L51 -93L36 -42L107 -51L57 -6L122 32L55 28L85 94L16 57L-16 101L-23 49L-79 85L-49 24L-113 16L-49 -8L-99 -74Z"
    strokeWidth="6"
  />
);

function Puff({ progress, small }: { progress: number; small: boolean }) {
  const u = ease.outCubic(progress);
  const tail = 1 - progress;
  const zoom = ease.outQuad(progress * 5) * (1 - ease.inQuad(progress));
  const drop = small ? 'url(#cel-cherry)' : 'url(#cel-wool)';
  return (
    <g transform={`scale(${small ? 0.51 : 1})`}>
      <g
        transform={`rotate(${-8 + 14 * u}) scale(${zoom})`}
        fill={small ? '#ed2240' : '#ffb218'}
      >
        {POP}
        <g fill="#fff7b8" transform="scale(.6)">
          {POP}
        </g>
      </g>
      {PETALS.map((a, n) => (
        <g
          key={a}
          transform={`translate(0 ${108 * progress * progress}) rotate(${a})`}
        >
          <g
            transform={`translate(0 ${-(137 + 21 * (n % 3)) * u}) scale(${tail})`}
          >
            <path
              d="M0 25Q-4 9 -12 2C-25 -26 23 -34 16 -4Q3 8 0 25Z"
              fill={drop}
              strokeWidth="5"
            />
            <ellipse rx="5" ry="3" cx="-4" cy="-10" fill="#fff" stroke="none" />
          </g>
        </g>
      ))}
    </g>
  );
}

/** The bloom drops into the dust and lies there until the lamb picks it up. */
export function Business({ cel }: { cel: CartoonCel }) {
  const { t, pony, lamb } = cel;
  const gone = holdPose(t, 0.15, 0.51, 1.29, 1.79);
  const spark = holdPose(t, 7.32, 7.8, 8.67, 8.99);
  return (
    <g>
      <Daisy cel={cel} />
      {gone > 0 && (
        <use
          href="#cel-heart"
          transform={`translate(789 ${285 - 62 * (t - 0.15)}) rotate(-14) scale(${1.7 * gone})`}
        />
      )}
      {spark > 0 && (
        <g transform={`translate(172 109) scale(${spark})`}>
          <use href="#cel-twinkle" transform="scale(1.5)" />
          <use href="#cel-twinkle" transform="translate(206 109)" />
          <use href="#cel-twinkle" transform="translate(-45 39) scale(.72)" />
        </g>
      )}
      {pony.itch > 0 && (
        <path
          d="M148 97Q89 87 117 119L148 122M142 137Q103 139 127 155Z"
          fill="#aaf4ff"
          strokeWidth="4"
        />
      )}
      {t >= 5.33 && t < 5.8 && (
        <g transform="translate(664 361)">
          <Puff progress={(t - 5.33) / 0.47} small={false} />
        </g>
      )}
      {t >= 11.45 && t < 11.87 && (
        <g transform={placeCel(lamb.eye)}>
          <Puff progress={(t - 11.45) / 0.42} small />
        </g>
      )}
      {t >= 16.24 && t < 16.67 && (
        <g transform="translate(788 445)">
          <Puff progress={(t - 16.24) / 0.43} small={false} />
        </g>
      )}
    </g>
  );
}

/** Low haze, separate from the distant hills and the shadows under each foot. */
export function Chaff({ cel }: { cel: CartoonCel }) {
  const { t, camera } = cel;
  const wind = (camera.x - 480) * 0.27;
  return (
    <g stroke="none" fill="#fff28c">
      {PETALS.map((a) => {
        const u = (t / REEL + a / 351) % 1;
        const x = 1040 * u - wind;
        const y = 130 + a * 0.83 + 32 * Math.sin(15 * u);
        return (
          <g
            key={a}
            transform={`translate(${x} ${y}) rotate(${a + u * 260})`}
            opacity={Math.sin(u * Math.PI)}
          >
            <ellipse rx="7" ry="2.5" />
            <ellipse cx="19" cy="14" rx="2.2" ry="2.3" />
            <ellipse cx="74" cy="195" rx="4" ry="2.8" />
          </g>
        );
      })}
      <ellipse
        cx={354 - wind}
        cy="428"
        rx="548"
        ry="65"
        fill="url(#cel-dust)"
      />
    </g>
  );
}
