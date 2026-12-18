import type { ViewportInfo } from '../../../../../packages/core/src/index';

/**
 * Reserve the pause button's 44 px even on small phones. Spread the meters
 * out to the sides on wide screens so the combo can grow between them.
 */
export function fitScoreboard(view: ViewportInfo, ui: number) {
  const { width, safe } = view;
  const top = Math.max(8, safe.top);
  const left = Math.max(10 * ui, safe.left + 4);
  const right = width - Math.max(10 * ui, safe.right + 4);
  const beforePause = width - Math.max(8, safe.right) - 44 - 10 * ui;
  const rail = beforePause - left;
  const wide = rail >= 600 * ui;
  const head = wide ? 182 * ui : rail * 0.24;
  const rageEnd = left + (wide ? head : (rail - 7 * ui) / 3);
  const weaponStart = wide ? beforePause - 230 * ui : rageEnd + 7 * ui;
  const flank = Math.min((right - left) * 0.37, 226 * ui);
  const scoreX = wide ? width / 2 : left + rail / 2;
  const scoreSpace = wide
    ? width - 2 * (head + Math.max(width - beforePause, left))
    : rail - 2 * head;
  return {
    left,
    right,
    top,
    beforePause,
    head,
    scoreX,
    scoreSpace: Math.max(1, scoreSpace - 6 * ui),
    rageEnd,
    weaponStart,
    flank,
    gaugeY: top + 44 * ui,
    statusY: top + 73 * ui,
    bottom: top + 90 * ui,
  };
}
