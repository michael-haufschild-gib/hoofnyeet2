import { type BuffetCel } from './break';
import { attachAt, placeCel, type CelJoint, poseProgress } from './pose';

const PLATE = (
  <g strokeWidth="4">
    <ellipse cy="5" rx="82" ry="17" fill="#952042" stroke="none" />
    <ellipse rx="80" ry="15" fill="url(#cel-eye)" />
    <ellipse rx="58" ry="7" fill="#f3b7a8" stroke="#db715c" />
  </g>
);

/** A shared prop with its lip at the origin so the coffee doesn't slide off during a sip. */
export const COFFEE_CUP = (
  <g strokeWidth="5">
    <path
      d="M1 9C-33 0 -32 46 5 36"
      stroke="#2c132c"
      fill="none"
      strokeWidth="18"
    />
    <path
      d="M1 9C-33 0 -32 46 5 36"
      stroke="#8ffde8"
      fill="none"
      strokeWidth="9"
    />
    <path d="M0 0L5 44Q24 54 62 46L67 0Z" fill="url(#cel-shell)" />
    <path d="M9 12L12 30" stroke="#ffffd2" fill="none" strokeWidth="4" />
    <use href="#cel-heart" transform="translate(36 27) scale(.75)" />
    <ellipse cx="33" rx="34" ry="8" fill="#fffbd0" />
    <ellipse
      cx="33"
      cy="1"
      rx="28"
      ry="5"
      fill="url(#cel-coffee)"
      stroke="none"
    />
  </g>
);

function Crumbs({ cel }: { cel: BuffetCel }) {
  const u = poseProgress(cel.t, 3.22, 3.73);
  if (u === 0 || u === 1) return null;
  return (
    <g transform={placeCel(cel.lip)} strokeWidth="3" fill="#ffcb51">
      {[-1, 0, 1].map((i) => (
        <g
          key={i}
          transform={`translate(${(42 + i * 44) * u} ${110 * u * u - 46 * u * (1 + i)}) rotate(${210 * u * i})`}
        >
          <path d="M2 -6L11 4L-4 7L-7 -1Z" />
          <circle cx="-19" cy="13" r="3" stroke="none" />
        </g>
      ))}
    </g>
  );
}

function Doughnut({ cel }: { cel: BuffetCel }) {
  if (cel.bites === 2) return null;
  return (
    <g transform={placeCel(cel.dish)} strokeWidth="5">
      <clipPath id="second-bite">
        <path d="M-20 -38Q8 -28 -8 -14Q8 -9 -6 0Q10 10 -3 19Q6 33 -11 42H60V-38Z" />
      </clipPath>
      <g clipPath={cel.bites ? 'url(#second-bite)' : undefined}>
        <path
          d="M-45 -1C-45 -34 40 -38 46 -3C54 33 -43 37 -45 -1Z"
          fill="url(#cel-brass)"
        />
        <path
          d="M-45 -4C-45 -34 39 -38 46 -6Q48 8 31 2Q28 15 15 6Q-12 25 -20 7Q-32 17 -34 4Q-44 6 -45 -4Z"
          fill="#ff75ab"
          stroke="#8c1948"
          strokeWidth="3.5"
        />
        <ellipse cy="-11" rx="12" ry="5" fill="#86253c" strokeWidth="3" />
        <path d="M-25 -14L-30 -8M-6 -1L0 1M21 -15L29 -11" stroke="#fffedb" />
        <path d="M-23 -4L-20 0M12 -2L18 -6M32 -8L35 -4" stroke="#26c9df" />
      </g>
    </g>
  );
}

function Reach({ hand, shoulder }: { hand: CelJoint; shoulder: number }) {
  const elbow = attachAt(hand, -43, 32);
  const arm = `M${shoulder} ${Math.max(257, hand.y - 30)} Q${elbow.x} ${elbow.y + 19} ${hand.x - 22} ${hand.y + 9}`;
  return (
    <g fill="none">
      <path d={arm} strokeWidth="39" />
      <path d={arm} stroke="#ffe6ad" strokeWidth="28" />
      <g transform={placeCel(hand)}>
        <use href="#cel-toe" transform="rotate(-125) scale(.77)" />
      </g>
    </g>
  );
}

/** Leave the crockery under the hooves, even during the kick. */
export function ServicePlates({ cel }: { cel: BuffetCel }) {
  return (
    <>
      <g transform="translate(117 272)">{PLATE}</g>
      <g transform={`translate(${cel.plate.x} 268)`}>{PLATE}</g>
      <g transform={`translate(${cel.plate.x + 235} 269) scale(.78 1)`}>
        {PLATE}
        <path
          d="M-51 -3Q-32 -11 -2 -6Q16 -11 39 0Q27 8 9 4Q-5 11 -40 2Z"
          fill="#cc1236"
          stroke="none"
        />
        <path d="M-10 -3H11" strokeWidth="3" stroke="#ff95a4" />
      </g>
    </>
  );
}

/** Two hooves. One tends the coffee, the other steals the sheep’s entire breakfast. */
export function RoomService({ cel }: { cel: BuffetCel }) {
  const hand = attachAt(cel.cup, -7, 26, 0.4);
  return (
    <>
      <Reach hand={attachAt(cel.grab, -30, 15)} shoulder={81} />
      <Doughnut cel={cel} />
      <g transform={placeCel(cel.cup)}>{COFFEE_CUP}</g>
      <Reach hand={hand} shoulder={3} />
      <Crumbs cel={cel} />
    </>
  );
}
