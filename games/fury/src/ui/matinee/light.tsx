import { REEL, type CartoonCel } from './take';

/** Dust thrown up when the airborne pair land, on the near side of their feet. */
export function Dust({ cel }: { cel: CartoonCel }) {
  const { t, camera } = cel;
  const u = (t - (t < 3 ? 1.48 : t < 6 ? 4.9 : 6.4)) / 0.51;
  const dust = u > 0 && u < 1;
  const wind = Math.cos((t * Math.PI * 6) / REEL);
  return (
    <g stroke="none">
      <g
        transform={`translate(${(480 - camera.x) * 0.53} 0)`}
        fill="#ffcc74"
        opacity=".62"
      >
        <path
          d={`M230 511Q${300 + 55 * wind} 487 389 505Q${303 + 51 * wind} 496 230 511Z`}
        />
        <path
          d={`M555 568Q${717 - 68 * wind} 550 898 571Q${719 - 45 * wind} 555 555 568Z`}
        />
      </g>
      {dust &&
        [367, 527, 780, 850].map((x, i) => (
          <g
            key={x}
            opacity={1 - u}
            transform={`translate(${x - (1 - 2 * (i % 2)) * 69 * u} ${531 - 30 * u}) scale(${1.2 * u})`}
          >
            <path
              d="M-53 4Q-71 -14 -42 -21C-67 -44 -22 -56 -11 -31Q8 -33 13 -19Q38 -22 28 -1Z"
              fill="#ffe7aa"
            />
            <circle cx="-59" cy="-54" r="6" fill="#fff4d5" />
            <circle cx="7" cy="-30" r="4" fill="#ffdc82" />
          </g>
        ))}
    </g>
  );
}

/** Wide, soft cast shadows plus narrow dark contacts that lift with each hoof. */
export function CastShadows({ cel }: { cel: CartoonCel }) {
  const { lamb, pony } = cel;
  const loft = Math.max(lamb.loft, lamb.riding);
  return (
    <g stroke="none" fill="#45142d">
      <ellipse cx="382" cy="537" rx="228" ry="28" opacity=".15" />
      <ellipse cx="382" cy="533" rx="206" ry="19" opacity=".4" />
      <ellipse cx="315" cy="530" rx="38" ry="8" opacity=".51" />
      <ellipse
        cx="231"
        cy="541"
        rx="42"
        ry="7"
        opacity={0.45 * (1 - pony.lift)}
      />
      <g opacity={0.55 * (1 - pony.buck)}>
        <ellipse cx="433" cy="530" rx="41" ry="6" />
        <ellipse cx="515" cy="541" rx="39" ry="6" />
      </g>
      <g transform={`translate(${lamb.chest.x} 535)`}>
        <ellipse rx="98" ry="16" opacity={0.46 - 0.21 * loft} />
        <ellipse rx="75" ry="7" opacity={0.38 * (1 - loft)} />
      </g>
    </g>
  );
}
