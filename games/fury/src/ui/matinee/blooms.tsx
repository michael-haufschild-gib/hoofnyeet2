import { holdPose } from './pose';
import { ease } from '../../../../../packages/core/src/index';
import { BOOT, KICK, REEL, RIP, type CartoonCel } from './take';

const ANGLES = [0, 51, 103, 154, 206, 257, 309];

const POP = (
  <path
    d="M-24 -30L-36 -102L2 -39L51 -93L36 -42L107 -51L57 -6L122 32L55 28L85 94L16 57L-16 101L-23 49L-79 85L-49 24L-113 16L-49 -8L-99 -74Z"
    strokeWidth="6"
  />
);

function Puff({ progress }: { progress: number }) {
  const u = ease.outCubic(progress);
  const tail = 1 - progress;
  const zoom = ease.outQuad(progress * 5) * (1 - ease.inQuad(progress));

  return (
    <g>
      <g transform={`rotate(${-8 + 14 * u}) scale(${zoom})`} fill="#ffb218">
        {POP}
        <g fill="#fff7b8" transform="scale(.6)">
          {POP}
        </g>
      </g>
      {ANGLES.map((a, n) => (
        <g
          key={a}
          transform={`translate(0 ${108 * progress * progress}) rotate(${a})`}
        >
          <g
            transform={`translate(0 ${-(137 + 21 * (n % 3)) * u}) scale(${tail})`}
          >
            <path
              d="M0 25Q-4 9 -12 2C-25 -26 23 -34 16 -4Q3 8 0 25Z"
              fill="url(#cel-wool)"
              strokeWidth="5"
            />
            <ellipse rx="5" ry="3" cx="-4" cy="-10" fill="#fff" stroke="none" />
          </g>
        </g>
      ))}
    </g>
  );
}

function Spray({ age }: { age: number }) {
  if (age <= 0 || age >= 1) return null;
  const radius = ease.outCubic(age);
  return (
    <g strokeWidth="3.7" fill="url(#cel-cherry)">
      {ANGLES.map((a, i) => {
        const distance = radius * (121 + 67 * (i % 3));
        return (
          <g
            key={a}
            transform={`translate(0 ${309 * age * age}) rotate(${a + 17})`}
          >
            <g transform={`translate(0 ${-distance}) scale(${1 - age})`}>
              <path d="M-9 -2C-16 -32 16 -35 12 -8Q9 7 0 47Q0 17 -9 -2Z" />
              <ellipse
                cy="-13"
                cx="-3"
                rx="3"
                ry="5"
                fill="#ffb2bb"
                stroke="none"
              />
              <ellipse cy="-43" cx="7" rx="6" ry="11" />
              <ellipse cy="28" cx="17" rx="6" ry="9" />
            </g>
          </g>
        );
      })}
    </g>
  );
}

function Drip({ t }: { t: number }) {
  const drop = ease.linear((t - 5.08) / 0.29);
  const tap = holdPose(t, 5.34, 5.43, 5.48, 5.59);
  const puddle = holdPose(t, 4.94, 5.06, 6.29, 6.8);
  if (!puddle) return null;
  return (
    <g fill="url(#cel-cherry)" strokeWidth="3">
      {drop > 0 && drop < 1 && (
        <g
          transform={`translate(${640 - 10 * drop} ${446 + 83 * drop * drop})`}
        >
          <path d="M1 -15C7 -3 16 12 0 12Q-15 11 1 -15Z" />
          <circle cx="-2" cy="1" r="3" fill="white" stroke="none" />
        </g>
      )}
      <g transform={`translate(633 535) scale(${puddle})`}>
        <path d="M-32 3C-61 -15 -27 -5 -21 -10C-12 -16 41 -1 30 4Q56 11 16 10Q-30 16 -32 3Z" />
        <ellipse rx="9" ry="4" cx="48" cy="-3" />
        <ellipse rx="7" ry="3" cx="-54" cy="11" />
        <path d="M-24 -2L-17 -3M-2 6L8 6" stroke="#ffb593" />
        <path
          transform={`scale(${tap})`}
          d="M-12 1L-18 -22L-8 -10L-7 -38L0 -23L21 -38L9 -4"
        />
      </g>
    </g>
  );
}

function Shards({ cel }: { cel: CartoonCel }) {
  const { t } = cel;
  const strike = t < 3 ? KICK : BOOT;
  const age = (t - strike) / 0.36;
  return (
    <g>
      {age >= 0 && age < 1 && (
        <g transform="translate(667 362)">
          <Puff progress={age} />
        </g>
      )}
      <g transform="translate(554 239)">
        <Spray age={(t - RIP) / 0.68} />
      </g>
      <g transform="translate(670 394)">
        <Spray age={(t - BOOT) / 0.55} />
      </g>
    </g>
  );
}

/** Each burst starts where the hoof or teeth made contact. */
export function Business({ cel }: { cel: CartoonCel }) {
  const { t, pony, lamb } = cel;
  const love =
    holdPose(t, 0, 0.11, 0.23, 0.35) + holdPose(t, 7.1, 7.29, 7.33, 7.46);
  const spark = holdPose(t, 1.76, 1.89, 2.16, 2.31);
  const nip =
    holdPose(t, 0.23, 0.27, 0.31, 0.38) + holdPose(t, 3.14, 3.19, 3.24, 3.33);
  return (
    <g>
      {love > 0 && (
        <use
          href="#cel-heart"
          transform={`translate(${lamb.head.x + 44} ${lamb.head.y - 117 * love}) rotate(-14) scale(${1.42 * love})`}
        />
      )}
      {spark > 0 && (
        <g transform={`translate(172 109) scale(${spark})`}>
          <use href="#cel-twinkle" transform="scale(1.5)" />
          <use href="#cel-twinkle" transform="translate(236 93)" />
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
      {nip > 0 && (
        <g
          transform={`translate(${lamb.mouth.x - 17} ${lamb.mouth.y}) scale(${nip * 0.29})`}
          fill="#ffda42"
        >
          {POP}
        </g>
      )}
      <Drip t={t} />
      <Shards cel={cel} />
    </g>
  );
}

/** Low haze, separate from the distant hills and the shadows under each foot. */
export function Chaff({ cel }: { cel: CartoonCel }) {
  const { t, camera } = cel;
  const wind = (camera.x - 480) * 0.27;
  return (
    <g stroke="none" fill="#fff28c">
      {ANGLES.map((a) => {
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
