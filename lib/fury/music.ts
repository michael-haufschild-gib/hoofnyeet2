/**
 * Tempo of every bundled loop. Each file is exactly thirty seconds and a whole
 * number of beats long, so a looping source never drifts off its grid.
 */
export const TRACKS = {
  farm: 144,
  candy: 160,
  carnival: 156,
  office: 116,
  moon: 124,
  afterlife: 108,
  'boss-act1': 168,
  'boss-act2': 172,
  'boss-act3': 174,
  main: 148,
} as const;

/** Name of one bundled loop; also its file name under /audio. */
export type TrackId = keyof typeof TRACKS;

/** Seconds of decoder padding before the first beat of every file. */
export const TRACK_LEAD = 0.023;

/** Seconds per beat of a track played at `rate`. */
export function trackBeat(track: TrackId, rate: number) {
  return 60 / TRACKS[track] / rate;
}

/** The boss theme for a route position: one per act of four worlds. */
export function bossTrack(stop: number): TrackId {
  const act = Math.floor((stop % 12) / 4);
  if (act === 0) return 'boss-act1';
  return act === 1 ? 'boss-act2' : 'boss-act3';
}

/** Every lap of the tour plays its music a little faster, up to a fifth. */
export function lapRate(stop: number) {
  return Math.min(1.2, 1 + Math.floor(stop / 12) * 0.05);
}
