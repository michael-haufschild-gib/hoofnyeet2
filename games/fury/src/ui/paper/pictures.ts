import { createContext, useContext, type CSSProperties } from 'react';
import type { FuryPrints } from '../../prints';

/** The same posters also hang on the title, before a run owns the files. */
export const PaperPicture = createContext<FuryPrints['get']>((path) => path);

type PaperStyle = CSSProperties & Record<`--${string}`, string>;

/** The rank plate belongs to the active shop or inventory. The first machine can join after Play. */
export function usePromotionSheet(show: boolean): PaperStyle | undefined {
  const picture = useContext(PaperPicture);
  if (!show) return undefined;
  return {
    '--paper-promotions':
      'url("' + picture('/arcade/cast/promotions.webp') + '")',
  };
}

/** Supply the plates to CSS, which would otherwise make separate requests on opening a menu. */
export function paperSheets(get: FuryPrints['get']): PaperStyle {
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
  };
}
