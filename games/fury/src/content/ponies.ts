/**
 * The pony's coats, in the order a run wears them. `mane` and `coat` are RGB
 * components in 0..1 that the palette shader paints over the base art.
 */
export const PONIES = [
  { id: 'buttercup', mane: [1, 0.39, 0.12], coat: [1, 0.9, 0.7] },
  { id: 'bubblegum', mane: [0.98, 0.24, 0.57], coat: [1, 0.84, 0.87] },
  { id: 'pistachio', mane: [0.23, 0.7, 0.39], coat: [0.92, 0.94, 0.74] },
  { id: 'midnight', mane: [0.38, 0.54, 1], coat: [0.62, 0.66, 0.85] },
] as const;

/** Identifier of one PONIES entry. */
export type PonyId = (typeof PONIES)[number]['id'];
