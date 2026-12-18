import { draws } from '../draws';
import type { FuryState, Note } from '../types/types';

/** The first six stops give each single silhouette time to make sense. */
export const RIDERS_FROM = 6;

function saddle(note: Note) {
  if (note.cloak || note.link || note.lift) return false;
  return (
    note.kind === 'grunt' || note.kind === 'runner' || note.kind === 'tank'
  );
}

function capacity(stop: number) {
  if (stop < 10) return stop < 8 ? 1 : 2;
  if (stop < 27) return stop < 17 ? 3 : 4;
  return stop < 39 ? 5 : 6;
}

/**
 * Back rows arrive on the shoulders of a visible attacker. They share its
 * beat and its footprint, never a second attack or a surprise lane change.
 */
export function seatRiders(s: FuryState, chart: Note[]) {
  if (s.stop < RIDERS_FROM) return;
  const roll = draws(s.seed, 'fury:riders', s.stop, s.wave);
  const first = Math.min(0.35, (s.stop - RIDERS_FROM) * 0.024);
  const later = Math.min(0.38, Math.max(0, s.stop - 20) * 0.011);
  const high = capacity(s.stop);
  const low = Math.min(4, 1 + Math.floor(s.stop / 16));
  for (const note of chart) {
    if (!saddle(note) || roll() >= 0.1 + first + later) continue;
    note.riders = low + Math.floor(roll() * (high - low + 1));
  }
}
