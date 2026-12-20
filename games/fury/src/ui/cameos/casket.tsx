import { CurtainPony } from './portrait';

/** Hinges stay on the rear rim when the funeral is interrupted. */
function Lining() {
  return (
    <svg
      className="fury-lining"
      viewBox="0 0 320 264"
      stroke="#1b0c20"
      strokeWidth="6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        fill="#884031"
        d="M44 206L22 102Q19 87 30 77L76 35Q86 27 101 27H219Q234 27 244 35L290 77Q301 87 298 102L276 206Z"
      />
      <path
        fill="#482134"
        d="M50 194L31 98Q30 92 35 87L84 44Q89 40 100 40H220Q230 40 236 44L285 87Q290 92 289 98L270 194Z"
      />
      <path fill="#a92a4a" d="M60 186L43 101L94 55H226L277 101L260 186Z" />
      <path
        d="M45 115L83 154L95 134L51 95M43 99L83 65M275 115L237 154L225 134L269 95M277 99L237 65"
        stroke="#661b3c"
        fill="none"
      />
      <path
        d="M51 132L67 115L83 100M269 132L253 115L237 100"
        fill="none"
        stroke="#e75863"
      />
      <path d="M36 76L76 40M284 76L244 40" stroke="#ffbd59" strokeWidth="4" />
      <path
        d="M20 101L19 89L27 78L41 90L40 98L44 119L24 122ZM300 101L301 89L293 78L279 90L280 98L276 119L296 122Z"
        fill="#f0a843"
        strokeWidth="4"
      />
      <path d="M29 96L33 108M291 96L287 108" stroke="#fff2a4" />
    </svg>
  );
}

function Rail() {
  return (
    <svg
      className="fury-coffin"
      viewBox="0 0 320 264"
      stroke="#1b0c20"
      strokeWidth="6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        d="M6 192L43 163L55 166L26 187L54 197H266L294 187L265 166L277 163L314 192L304 235L266 251H54L16 235Z"
        fill="#713032"
      />
      <path
        d="M16 186L54 202H266L304 186L314 192L304 235L266 251H54L16 235L6 192Z"
        fill="#a04b35"
      />
      <path
        d="M54 212V251H266V212M7 202L54 221M313 202L266 221"
        fill="#713032"
      />
      <path
        d="M6 192L54 208H266L314 192M54 245H266"
        stroke="#ffbd58"
        strokeWidth="5"
      />
      <path
        fill="#f9ad3e"
        d="M25 204L61 216V234L23 219ZM295 204L259 216V234L297 219Z"
      />
      <path
        d="M32 211L52 218M288 211L268 218"
        stroke="#ffef9a"
        strokeWidth="4"
      />
      <path
        d="M72 228L85 232M248 228L235 232"
        stroke="#a95a43"
        strokeWidth="4"
      />
      <rect x="89" y="201" width="142" height="55" rx="10" fill="#d28a39" />
      <rect
        x="93"
        y="204"
        width="134"
        height="44"
        rx="7"
        fill="#ffe38f"
        stroke="none"
      />
      <path d="M103 226H104M217 226H216" />
    </svg>
  );
}

/** A record belongs on the score slip. The pony still arrives in a box. */
export function OpenCasket({ stop, deaths }: { stop: number; deaths: number }) {
  return (
    <figure
      className="fury-casket"
      aria-label="Buttercup kicks the coffin sign from R.I.P. to B.R.B."
    >
      <Lining />
      <CurtainPony stop={stop} fresh={false} deaths={deaths} place="report" />
      <div className="fury-box">
        <Rail />
        <span className="fury-plate" aria-hidden="true">
          <span>R.I.P.</span>
          <span>B.R.B.</span>
        </span>
      </div>
    </figure>
  );
}
