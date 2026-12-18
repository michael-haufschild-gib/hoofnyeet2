import { Business, Chaff } from './blooms';
import { Buttercup } from './buttercup';
import { CastShadows, Dust } from './light';
import { Incisors } from './bite';
import { Lamb } from './lamb';
import { CEL_PAINT } from './paint';
import type { CartoonCel } from './take';

/** Cinemascope within the title, independent of controls and their focus. */
export function Short({ cel }: { cel: CartoonCel }) {
  const { camera } = cel;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 960 640"
      stroke="#321226"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {CEL_PAINT}
      <Chaff cel={cel} />
      <g
        transform={`translate(480 320) scale(${camera.z}) translate(${-camera.x} ${-camera.y})`}
      >
        <CastShadows cel={cel} />
        <Buttercup cel={cel} />
        <Lamb cel={cel} />
        <Incisors cel={cel} />
        <Business cel={cel} />
        <Dust cel={cel} />
      </g>
    </svg>
  );
}
