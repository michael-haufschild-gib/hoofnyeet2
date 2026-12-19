import { createContext, type CSSProperties } from 'react';
import type { FuryPrints } from '../../prints';

/** The same posters also hang on the title, before a run owns the files. */
export const PaperPicture = createContext<FuryPrints['get']>((path) => path);

/** Supply the plates to CSS, which would otherwise make separate requests on opening a menu. */
export function paperSheets(
  get: FuryPrints['get'],
): CSSProperties & Record<`--${string}`, string> {
  const sheet = (path: string) => 'url("' + get(path) + '")';
  return {
    '--paper-face': sheet('/arcade/reactions.webp'),
    '--paper-badges': sheet('/arcade/arcade-icons.webp'),
    '--paper-bribe': sheet('/arcade/honours.webp'),
    '--paper-bridle': sheet('/arcade/cast/bridle.webp'),
    '--paper-farrier': sheet('/arcade/cast/farrier.webp'),
    '--paper-saddlebag': sheet('/arcade/cast/saddlebag.webp'),
    '--paper-sidecar': sheet('/arcade/cast/sidecar.webp'),
    '--paper-tack': sheet('/arcade/cast/tack.webp'),
    '--paper-promotions': sheet('/arcade/cast/promotions.webp'),
  };
}
