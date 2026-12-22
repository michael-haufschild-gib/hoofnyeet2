import { useContext } from 'react';
import { coatAt, resultPicture, resultPose } from '../../content/coats';
import { PaperPicture } from '../paper/pictures';
import { CURTAIN_PIECES } from './joints';
import { watchPortrait } from './encore';

const TRIM = ['hat', 'stars', 'gasp', 'corn', 'feather'];

interface Print {
  stop: number;
  fresh: boolean;
  deaths: number;
  place: 'report' | 'ribbon';
}

/** The original portrait remains a real image for offline use and reduced motion.
 * Moving pieces reference that one cached print. No additional cast or clock. */
export function CurtainPony({ stop, fresh, deaths, place }: Print) {
  const get = useContext(PaperPicture);
  const coat = coatAt(stop);
  const pose = resultPose(fresh, deaths);
  const src = get(resultPicture(stop, fresh, deaths));
  const { style, parts } = CURTAIN_PIECES[coat][pose];
  // Keep the tail moving unless a drink, nod or trophy carries the pose.
  const restTail = parts.some(
    ({ act }) => act === 'glass' || act === 'nod' || act === 'cup',
  );
  return (
    <span
      aria-hidden="true"
      className="fury-cutout"
      data-coat={coat}
      data-pose={pose}
      data-place={place}
    >
      <span className="fury-paper-act" key={coat + pose} ref={watchPortrait}>
        <img
          className={
            place === 'report' ? 'fury-portrait' : 'fury-rosette-print'
          }
          src={src}
          width={512}
          height={512}
          alt=""
          style={style}
        />
        {parts.map((part) => (
          <img
            key={part.act}
            data-cut={part.act}
            data-accent={
              TRIM.includes(part.act) ||
              (restTail && part.act === 'tail') ||
              undefined
            }
            src={src}
            width={512}
            height={512}
            alt=""
            style={part.style}
          />
        ))}
      </span>
    </span>
  );
}
