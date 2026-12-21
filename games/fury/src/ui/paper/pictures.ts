import { createContext, useContext, type CSSProperties } from 'react';
import { outfitPages } from '../../content/outfit';
import type { FuryKit } from '../../game';
import type { FuryPrints } from '../../prints';
import type { PerkId } from '../../sim/types/perk-ids';

/** The same posters also hang on the title, before a run owns the files. */
export const PaperPicture = createContext<FuryPrints['get']>((path) => path);

type PaperStyle = CSSProperties & Record<`--${string}`, string>;

/** The shop can offer a promotion on the same trip as a free recruit. */
export function usePromotionSheet(show: boolean): PaperStyle | undefined {
  const picture = useContext(PaperPicture);
  if (!show) return undefined;
  return {
    '--paper-promotions':
      'url("' + picture('/arcade/cast/promotions.webp') + '")',
  };
}

/** Cards can show the cached illustration before the image element fires its load event. */
export function ticketPlate(icon: string | undefined): PaperStyle | undefined {
  return icon ? { '--plate': 'url("' + icon + '")' } : undefined;
}

/** Each equipped sheet is shared by the pause preview and the whole inventory. */
export function fittedSheets(
  art: FuryKit['art'],
  held: readonly PerkId[],
): PaperStyle {
  const sheets: PaperStyle = {};
  for (const page of outfitPages(held)) {
    const path = '/arcade/cast/' + page + '.webp';
    // A focus loss can coincide with banking a pick, before the trip has loaded it.
    if (page !== 'coldcase' && art.ready(path))
      sheets[`--paper-${page}`] = 'url("' + art.prints.get(path) + '")';
  }
  return sheets;
}

/** The face, badges and bribe can appear even with an empty saddle. */
export function paperSheets(get: FuryPrints['get']): PaperStyle {
  const sheet = (path: string) => 'url("' + get(path) + '")';
  return {
    '--paper-face': sheet('/arcade/reactions.webp'),
    '--paper-badges': sheet('/arcade/arcade-icons.webp'),
    '--paper-bribe': sheet('/arcade/honours.webp'),
  };
}
