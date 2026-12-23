import { holdPose, poseProgress } from './pose';
import { CelIris } from './paint';
import { REEL, type CartoonCel } from './take';

type Pony = CartoonCel['pony'];

const EAR = (
  <g>
    <path
      d="M-11 4Q-52 -18 -29 -84Q-25 -96 -15 -90Q39 -52 11 6Z"
      fill="url(#cel-cream)"
    />
    <path
      d="M-8 -8Q-31 -21 -21 -71Q9 -48 1 -10Z"
      fill="url(#cel-gum)"
      stroke="#952340"
      strokeWidth="3"
    />
    <path
      d="M-34 -44L-35 -64Q-32 -82 -24 -86L-26 -70Z"
      fill="#ffffbb"
      stroke="none"
    />
  </g>
);

const HELMET = (
  <g>
    <path
      fill="url(#cel-shell)"
      d="M-109 -20C-114 -123 20 -177 88 -91Q138 -96 122 -74L61 -81L-99 0Z"
    />
    <path
      fill="#17617d"
      stroke="none"
      d="M-98 -57Q-62 -77 13 -75L28 -77L-93 -31ZM34 -111L54 -82L73 -83Q65 -102 34 -111Z"
    />
    <path
      fill="none"
      stroke="#fffeca"
      strokeWidth="5"
      d="M-92 -63Q-48 -135 26 -108"
    />
    <path
      d="M-41 -93Q-14 -113 14 -101Q3 -88 -41 -93Z"
      fill="#fffee0"
      stroke="none"
    />
    <path d="M16 -113Q51 -109 66 -72" strokeWidth="3" fill="none" />
    <path
      d="M-102 -17Q8 -103 100 -95Q136 -92 121 -73Q110 -81 84 -79Q9 -79 -98 7Z"
      fill="url(#cel-shell)"
      strokeWidth="5"
    />
    <path
      d="M-96 -20Q39 -102 110 -90"
      stroke="#baffed"
      strokeWidth="3"
      fill="none"
    />
    <path
      d="M-99 -9Q-112 120 3 121L-12 107Q-87 105 -87 -7Z"
      fill="#16657c"
      strokeWidth="5"
    />
    <circle cx="-94" cy="-1" r="17" fill="url(#cel-brass)" strokeWidth="4" />
    <circle
      cx="-95"
      cy="-2"
      r="10"
      fill="none"
      stroke="#ffeba3"
      strokeWidth="2"
    />
    <circle cx="-99" cy="-6" r="4" fill="white" stroke="none" />
  </g>
);

function Lash({ p, far }: { p: Pony; far: boolean }) {
  const { lid, glance, smug, itch, buck } = p;
  const open = 1 - poseProgress(lid, 0, 0.86);
  const doubt =
    holdPose(p.t, 1.42, 1.64, 1.83, 2.02) +
    holdPose(p.t, 3.13, 3.38, 3.85, 4.17);
  const brow = -49 + 11 * smug + 4 * buck + (far ? -5 : 16) * doubt;
  const h = 41 + 5 * itch - 8 * smug;
  // The glance and the smirk use the same corner of the eye.
  const aside = glance * (1 - p.sniff);
  const pupil =
    (far ? -4 : -2) -
    10 * glance -
    (9 - 7 * aside) * smug -
    4 * buck +
    19 * p.sniff;
  const rise =
    1 - 9 * itch - 4 * glance - (13 - 6 * glance) * doubt + 11 * p.sniff;
  return (
    <g
      transform={far ? 'translate(55 -9) scale(.79 .94)' : 'translate(-22 -1)'}
    >
      {lid <= 0.65 ? (
        <g transform={`translate(0 ${16 * lid}) scale(1 ${open})`}>
          <ellipse rx="36" ry={h} fill="url(#cel-eye)" strokeWidth="5" />
          <CelIris
            rx={34}
            ry={h - 2}
            open={open}
            x={pupil}
            y={rise - 10 * lid}
            size={1 - 0.45 * (buck + itch)}
          >
            <ellipse rx="17" ry="23" fill="url(#cel-iris)" strokeWidth="3" />
            <ellipse rx="11" ry="17" cy="-2" fill="#260f27" stroke="none" />
            <circle cx="-5" cy="-10" r="6.8" fill="white" stroke="none" />
            <circle cx="6" cy="8" r="3.4" fill="white" stroke="none" />
          </CelIris>
          <path
            d={`M-36 3Q-31 ${-h - 32} 23 ${-h + 8}Q1 ${-h - 4} -19 ${-h + 18}Q-29 -14 -36 3Z`}
            stroke="none"
            fill="#301027"
          />
          <path
            d={
              far
                ? 'M31 -12Q45 -18 45 -30M23 -27Q33 -31 33 -43'
                : 'M-34 -5Q-47 -6 -51 -15M-31 -16Q-46 -19 -49 -32M-25 -26Q-36 -30 -39 -43'
            }
            fill="none"
            strokeWidth="5"
          />
        </g>
      ) : (
        <path
          d="M-47 7Q-32 18 -29 14Q-6 -6 30 14Q2 6 -22 26Z"
          strokeWidth="4"
          fill="#341127"
        />
      )}
      <path
        d={`M-27 ${brow + 8}Q-9 ${brow - 22 - 10 * glance} 24 ${brow + 2}Q-6 ${brow - 9} -27 ${brow + 8}Z`}
        fill="#391029"
        strokeWidth="4"
      />
    </g>
  );
}

const SNOUT = (
  <g>
    <path
      d="M20 31Q31 -2 71 4Q113 -12 135 20C158 59 121 85 92 82Q41 79 20 31Z"
      fill="url(#cel-melon)"
      strokeWidth="5"
    />
    <path
      d="M38 16Q47 8 74 10Q107 -2 126 18Q109 10 74 18Q56 12 38 16Z"
      fill="#ffebbe"
      stroke="none"
    />
    <path
      d="M52 28Q62 17 72 44Q50 40 52 28ZM108 38Q110 11 122 20Q128 32 108 38Z"
      fill="#761339"
      stroke="#d13d51"
      strokeWidth="3"
    />
    <path d="M45 20L47 19M93 11L100 10" strokeWidth="5" stroke="#fffbe1" />
    <path
      d="M72 69Q105 87 131 55Q107 74 72 69Z"
      stroke="none"
      fill="#ce3853"
      opacity=".56"
    />
  </g>
);

function Tongue({ p }: { p: Pony }) {
  const { t, jaw, itch, buck } = p;
  const endY =
    6 + 13 * Math.cos((t * Math.PI * 16) / REEL) - 43 * buck + 12 * itch;
  const arch = -37 + 13 * Math.sin((t * Math.PI * 16) / REEL);
  const length = 0.1 + 0.99 * jaw + 0.13 * buck;
  return (
    <g transform={`translate(15 ${61 + 44 * jaw}) scale(${length} ${jaw})`}>
      <path
        d={`M14 -6C11 38 -25 22 -41 8Q-76 ${arch} -98 ${endY + 7}
        C-118 ${endY + 33} -153 ${endY - 26} -99 ${endY - 32}Q-67 ${arch - 10} -37 -11Q-21 -4 -18 -25Q10 -34 14 -6Z`}
        fill="url(#cel-gum)"
        strokeWidth="5"
      />
      <path
        d={`M-6 4Q-50 ${arch + 16} -86 ${endY - 21}Q-49 ${arch + 20} -6 4Z`}
        fill="#bb2652"
        stroke="none"
      />
      <path
        d={`M-116 ${endY - 18}L-111 ${endY - 22}M-102 ${endY - 25}L-98 ${endY - 26}`}
        fill="none"
        stroke="#fffbda"
        strokeWidth="5"
      />
    </g>
  );
}

function Grin({ p }: { p: Pony }) {
  const { jaw, tug, smug } = p;
  const bottom = 69 + 55 * jaw;
  const low = 45 + 12 * tug - 12 * smug;
  return (
    <g>
      <path
        d={`M-43 ${low}Q-3 56 17 21L98 66Q62 ${bottom} 18 ${bottom}Q-9 ${bottom} -23 ${low + 4}Z`}
        fill="#570827"
        strokeWidth="6"
      />
      <path
        d={`M-48 ${low + 11}Q-46 ${low - 3} -32 ${low - 6}`}
        fill="none"
        strokeWidth="4"
      />
      <path
        d={`M17 35L76 64L65 ${74 + jaw * 14}Q61 ${81 + jaw * 15} 45 ${73 + jaw * 15}Q23 ${79 + jaw * 14} 19 65Z`}
        fill="url(#cel-eye)"
        strokeWidth="4"
      />
      <path d={`M45 ${73 + jaw * 14}L48 64`} strokeWidth="3" />
      {jaw > 0.08 && <Tongue p={p} />}
      <g
        transform={`translate(80 37) scale(${1 + 0.14 * p.sniff}) translate(-80 -37)`}
      >
        {SNOUT}
      </g>
    </g>
  );
}

/** The helmet pitches independently of the ear flick and the long follow-through of the tongue. */
export function ButtercupFace({ p }: { p: Pony }) {
  const { t, jaw, itch, buck, glance, lid } = p;
  const flick =
    holdPose(t, 0.26, 0.35, 0.4, 0.61) + holdPose(t, 4.46, 4.52, 4.58, 4.7);
  const ear =
    8 * Math.sin((t * Math.PI * 10) / REEL) +
    31 * buck -
    25 * glance -
    28 * flick;
  const chin = 101 + jaw * 37;
  return (
    <g>
      <g transform={`translate(38 -94) rotate(${38 - ear / 2}) scale(.74)`}>
        {EAR}
      </g>
      <path
        d={`M-97 8Q-101 -78 32 -90Q102 -93 112 24Q140 84 77 ${chin - 20}Q44 ${chin + 10} 6 ${chin}Q-99 ${chin - 12} -97 8Z`}
        fill="url(#cel-chin)"
      />
      <path
        d="M8 -40Q31 -56 8 -79Q64 -62 88 -80Q73 -42 48 -54Q46 -36 8 -40Z"
        fill="url(#cel-flame)"
        strokeWidth="4"
      />
      <Lash p={p} far />
      <Lash p={p} far={false} />
      <path
        d={`M-71 43Q-49 ${15 - itch * 8} -16 30L-25 50L-63 54Z`}
        stroke="none"
        fill="#ffe6b3"
      />
      <ellipse
        cx="-47"
        cy="41"
        rx="40"
        ry="21"
        fill="url(#cel-blush)"
        stroke="none"
        opacity={0.6 + itch * 0.4}
      />
      <path
        d="M-77 46Q-58 13 -18 30Q-58 21 -77 46Z"
        stroke="none"
        fill="#853042"
      />
      <path d="M-64 49L-61 45M-53 47L-49 42" stroke="#fff6de" strokeWidth="3" />
      {HELMET}
      <g
        transform={`translate(-62 -67) rotate(${ear - 9 - 23 * itch - lid * 17}) scale(.98)`}
      >
        {EAR}
      </g>
      <Grin p={p} />
    </g>
  );
}
