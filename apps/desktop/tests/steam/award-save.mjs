/** A campaign with individually controlled milestones for Steam reads and writes. */
export function awardSave(changes = {}, version = 20) {
  const data = {
    kills: 0,
    best: 0,
    bestCombo: 0,
    bestWorlds: 0,
    feats: [],
    ...changes,
  };
  return JSON.stringify({ version, data });
}
