function observeDuel(e, increment) {
  if (e.duel) increment('duel.' + e.duel.stage);
}
function eventPath(e, increment) {
  if (e.type === 'clang' && e.side !== undefined) increment('clang.side');
  if (e.type === 'hit' && e.source === 'special' && e.returned !== undefined)
    increment('hit.command-return');
  if (e.type === 'bonk' && e.guarded) increment('bonk.' + e.guarded);
  if (e.type === 'rampart') increment('rampart.' + e.stage);
  if (e.type === 'kill') observeDuel(e, increment);
  if (e.type === 'kick' && e.demolition)
    increment('demolition.' + e.demolition.reaction);
}

/** Measure which actual event paths were reached, separately for every source recording. */
export function eventCoverage(events) {
  const counts = {};
  const increment = (name) => {
    counts[name] = (counts[name] ?? 0) + 1;
  };
  for (const [, e] of events) {
    increment(e.type);
    eventPath(e, increment);
  }
  return counts;
}
