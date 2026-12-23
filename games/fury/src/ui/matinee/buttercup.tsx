import { attachAt, holdPose, placeCel, type CelJoint } from './pose';
import { ButtercupFace } from './face';
import { REEL, type CartoonCel } from './take';

type Pony = CartoonCel['pony'];

const LOCK = (
  <g>
    <path
      d="M22 -8Q-17 -82 -78 -44Q-147 -1 -168 -54C-195 -7 -136 31 -106 19C-115 39 -142 47 -156 20Q-146 91 -48 42Q3 46 22 -8Z"
      fill="url(#cel-copper)"
    />
    <path
      d="M-2 -12C-45 -82 -84 3 -137 -13C-92 14 -58 -39 -46 -15Q-84 11 -112 11Q-80 23 -58 10Q-60 24 -103 39Q-44 30 -35 7Q-15 6 -2 -12Z"
      fill="url(#cel-flame)"
      stroke="none"
    />
    <path
      d="M-22 -23Q-43 -55 -82 -27M-98 -19L-109 -15M-169 -38Q-168 -22 -154 -17"
      stroke="#ffda69"
      strokeWidth="4"
      fill="none"
    />
    <path
      d="M-176 -13Q-172 19 -129 18Q-159 10 -176 -13Z"
      fill="#942034"
      stroke="none"
    />
  </g>
);

function Locks({ bend }: { bend: number }) {
  return (
    <g>
      {LOCK}
      <path
        d={`M-7 -24Q-41 ${-73 + bend} -98 ${-27 + bend}Q-121 ${-9 + bend} -143 ${-32 + bend}Q-118 ${-3 + bend} -89 ${-19 + bend}Q-22 ${-53 + bend} -7 -6Z`}
        fill="url(#cel-flame)"
        strokeWidth="3"
      />
      <path
        d={`M-37 ${-41 + bend * 0.52}Q-67 ${-41 + bend} -88 ${-29 + bend}`}
        stroke="#ffe691"
        strokeWidth="4"
        fill="none"
      />
    </g>
  );
}

function Mane({ p }: { p: Pony }) {
  const sway = Math.sin((p.t * Math.PI * 12) / REEL);
  const raise = -28 * p.buck + 9 * p.itch;
  return (
    <g>
      <g
        transform={`translate(-75 37) rotate(${sway * 5 + raise - 59}) scale(.73 .9)`}
      >
        {LOCK}
      </g>
      <g
        transform={`translate(-58 -4) rotate(${sway * 8 + raise - 33}) scale(.9 .98)`}
      >
        {LOCK}
      </g>
      <g
        transform={`translate(-80 -48) rotate(${sway * 6 + raise - 13}) scale(1.01 1.03)`}
      >
        <Locks bend={sway * 8 + p.buck * 13} />
      </g>
      <path
        d="M-140 -59C-159 -112 -101 -102 -117 -126Q-88 -117 -102 -94Q-110 -77 -91 -62Z"
        fill="url(#cel-flame)"
        strokeWidth="5"
      />
    </g>
  );
}

function Tail({ cel }: { cel: CartoonCel }) {
  const { pony, lamb, t } = cel;
  const { bite, mouth } = lamb;
  const phase = (t * Math.PI * 10) / REEL;
  const trail = Math.sin(phase - 0.84);
  const root = attachAt(pony.chest, -132, -12);
  const dx = 960 - mouth.x - root.x;
  const dy = mouth.y - root.y;
  const whip =
    holdPose(t, 0.68, 0.79, 0.81, 1.2) + holdPose(t, 5.22, 5.41, 5.69, 6);
  const wave =
    0.26 * Math.sin(phase) +
    0.87 * pony.buck +
    1.09 * whip -
    0.42 * pony.crouch -
    0.29;
  // The tip is caught between the incisors until the tail whips free.
  const angle = (1 - bite) * wave + bite * Math.atan2(-dy, -dx);
  const reach = 0.91 * (1 - bite) + (bite * Math.hypot(dx, dy)) / 142;
  return (
    <g transform={placeCel({ ...root, angle })}>
      <g
        transform={`translate(-43 34) rotate(${-36 + trail * 11 + 31 * bite}) scale(.6 .9)`}
      >
        {LOCK}
      </g>
      <g transform={`scale(${reach} ${0.96 - 0.47 * bite})`}>
        <Locks bend={trail * 12} />
      </g>
      <path
        transform={`scale(1 ${1 - bite})`}
        d="M-39 -39Q-66 -77 -109 -28Q-59 -89 -39 -39Z"
        fill="url(#cel-flame)"
        strokeWidth="4"
      />
    </g>
  );
}

const BODY = (
  <g>
    <path
      d="M-144 -12Q-137 -112 -31 -96Q62 -83 108 -107Q189 -60 151 31C101 140 -94 122 -134 48Q-152 21 -144 -12Z"
      fill="url(#cel-cream)"
    />
    <path
      d="M-135 26Q-114 57 -69 66L-84 56Q-43 85 8 78L-2 74Q73 77 109 42L99 56L142 33C112 108 -74 118 -125 54Z"
      stroke="none"
      fill="#df6062"
      opacity=".47"
    />
    <path
      d="M-135 -30Q-120 -85 -57 -88Q-104 -73 -135 -30Z"
      fill="#fffdd3"
      stroke="none"
    />
    <g stroke="none" fill="#ef9954" transform="translate(-89 -42) rotate(-39)">
      <ellipse rx="11" ry="8" cx="-14" cy="-9" />
      <ellipse rx="14" ry="11" cx="-1" cy="15" />
      <ellipse rx="14" ry="10" cx="17" cy="-9" />
    </g>
    <path
      d="M-48 -50Q-36 -41 -23 -41M-67 -26L-58 -19M34 54L52 51"
      fill="none"
      stroke="#f4a365"
      strokeWidth="4"
    />
  </g>
);

function Neck({ p }: { p: Pony }) {
  const { head, chest } = p;
  const x = head.x - chest.x;
  const y = head.y - chest.y;
  return (
    <g transform={`translate(${chest.x} ${chest.y})`}>
      <path
        d={`M16 -40Q24 -83 ${x - 36} ${y - 12}L${x + 31} ${y + 2}Q${x + 35} 31 103 55L57 32Z`}
        fill="url(#cel-cream)"
        stroke="none"
      />
      <path
        d={`M${x - 59} ${y + 56}Q${x - 17} ${y + 103} ${x + 28} ${y + 77}L${x + 7} ${y + 114}L${x - 18} ${y + 99}L${x - 8} ${y + 117}Z`}
        fill="#df7254"
        stroke="none"
      />
    </g>
  );
}

function shoe(p: Pony, front: boolean, near: boolean) {
  const { buck, crouch, lift, t } = p;
  const leg = near ? 1 : -1;
  if (front) {
    const up = near ? lift : 0;
    return {
      x: 687 + 43 * leg - 25 * up,
      y: 535 + 6 * leg - 65 * up + 6 * up * Math.sin((t * Math.PI * 12) / REEL),
      angle: 0.89 * up,
      sole: up,
    };
  }
  return {
    x: 486 - 40 * leg - (196 - 27 * leg) * buck + 40 * crouch,
    y: 535 + 6 * leg - (201 + 44 * leg) * buck - 21 * crouch,
    angle: (1.52 + 0.23 * leg) * buck + 0.16 * crouch,
    sole: buck,
  };
}

function Leg({ p, front, near }: { p: Pony; front: boolean; near: boolean }) {
  const side = near ? 1 : -1;
  const hip = attachAt(p.chest, front ? 91 + side * 5 : -102 - side * 8, 28);
  const foot = shoe(p, front, near);
  const ankle = attachAt(foot, 0, -39);
  const knee = front
    ? p.crouch * 44 + (near ? 116 * p.lift : 4)
    : -28 - 36 * p.crouch + 21 * p.buck;
  const x = (ankle.x + hip.x) / 2 + knee;
  const y = (ankle.y + hip.y) / 2 + (front ? 0 : 11 * p.buck);
  const left = attachAt(foot, -25, -26);
  const right = attachAt(foot, 25, -27);
  const start = { ...hip, angle: Math.atan2(hip.x - x, y - hip.y) };
  const mid = { x, y, angle: Math.atan2(hip.x - ankle.x, ankle.y - hip.y) };
  const a = attachAt(start, -33, 0);
  const b = attachAt(start, 33, 0);
  const c = attachAt(start, -32, -42);
  const d = attachAt(start, 32, -42);
  const e = attachAt(mid, -23, 0);
  const f = attachAt(mid, 23, 0);
  // Keep the cap in the fill, but break the ink where the near leg meets the barrel.
  const shin = `M${b.x} ${b.y}Q${f.x} ${f.y} ${right.x} ${right.y}L${left.x} ${left.y}Q${e.x} ${e.y} ${a.x} ${a.y}`;
  return (
    <g>
      <path
        d={`${shin}C${c.x} ${c.y} ${d.x} ${d.y} ${b.x} ${b.y}Z`}
        fill={near ? 'url(#cel-leg)' : 'url(#cel-shade)'}
        stroke={near ? 'none' : undefined}
      />
      <path
        d={`M${a.x} ${a.y}Q${e.x} ${e.y} ${left.x} ${left.y}L${ankle.x} ${ankle.y}Q${x} ${y} ${a.x} ${a.y}Z`}
        fill="#cc504c"
        opacity=".4"
        stroke="none"
      />
      {near && (
        <>
          <path d={shin} fill="none" />
          <g transform={placeCel(start)} fill="none">
            <path d="M-33 0C-33 -14 -27 -24 -17 -28M33 0Q33 -7 31 -12" />
            <path d="M-20 3Q-19 -10 -11 -13" stroke="#ffffc5" strokeWidth="5" />
          </g>
        </>
      )}
      <g transform={placeCel(foot)}>
        <use href="#cel-toe" />
        <g transform={`scale(1 ${foot.sole})`}>
          <ellipse cy="-7" rx="29" ry="13" strokeWidth="4" fill="#461f35" />
          <path
            d="M-17 -4Q-6 -19 19 -9"
            fill="none"
            stroke="#a05652"
            strokeWidth="4"
          />
        </g>
        <path
          d="M-23 -42L-9 -36L-13 -46L7 -38L4 -48L24 -40Q11 -63 -23 -42Z"
          fill={near ? '#fca776' : '#aa4547'}
          stroke="none"
        />
      </g>
    </g>
  );
}

/** Hind and fore legs solve back from the sole so an acting beat never lifts a planted foot. */
export function Buttercup({ cel }: { cel: CartoonCel }) {
  const p = cel.pony;
  return (
    <g transform="translate(960 0) scale(-1 1)">
      <Tail cel={cel} />
      <Leg p={p} front={false} near={false} />
      <Leg p={p} front near={false} />
      <g transform={placeCel(p.chest)}>{BODY}</g>
      <Neck p={p} />
      <Leg p={p} front={false} near />
      <Leg p={p} front near />
      <g transform={placeCel(p.head)}>
        <Mane p={p} />
        <ButtercupFace p={p} />
      </g>
    </g>
  );
}

/** Register both hind legs to the near sole. Buttercup vaults the counter with the same hip, hock and shoes as the title kick. */
export function SeatedPony({ p, boot }: { p: Pony; boot: CelJoint }) {
  const foot = shoe(p, false, true);
  return (
    <>
      {boot.y < 584 && (
        <g
          transform={`translate(${boot.x} ${boot.y}) scale(-.9 .9) translate(${-foot.x} ${-foot.y})`}
        >
          <g
            transform={`${placeCel(attachAt(p.chest, -123, -18))} rotate(${13 + 34 * p.buck}) scale(.63)`}
          >
            {LOCK}
          </g>
          <Leg p={p} front={false} near={false} />
          <g transform={placeCel(p.chest)}>{BODY}</g>
          <Leg p={p} front={false} near />
        </g>
      )}
      <g transform={`${placeCel(p.head)} scale(.77)`} strokeWidth="7">
        <Mane p={p} />
        <ButtercupFace p={p} />
      </g>
    </>
  );
}
