import type { ViewportInfo } from '../../../../../packages/core/src/index';

/**
 * The sides of a wide screen carry the whole scoreboard, leaving space
 * between them for the punchline even when the pony jumps. On a phone
 * held upright the sky itself has enough room, so use the full width.
 */
function regularBoard(view: ViewportInfo, ui: number) {
  const { width, safe } = view;
  const top = Math.max(8, safe.top);
  const left = Math.max(10 * ui, safe.left + 4);
  const right = width - Math.max(10 * ui, safe.right + 4);
  const beforePause = width - Math.max(8, safe.right) - 44 - 10 * ui;
  const rail = beforePause - left;
  const span = right - left;
  const split = span >= 550 * ui;
  const flank = Math.min(span * (split ? 0.29 : 0.37), 240 * ui);
  const head = split ? flank * 0.38 : rail * 0.24;
  const rageEnd = left + (split ? flank : (rail - 7 * ui) / 3);
  const weaponStart = split
    ? Math.min(right - flank, beforePause - 146 * ui)
    : rageEnd + 7 * ui;
  const scoreSpace = Math.max(
    1,
    (split ? flank - head : rail - 2 * head) - 6 * ui,
  );
  const comboSpace = Math.max(
    1,
    (split ? beforePause - weaponStart - head : span - 2 * flank) - 8 * ui,
  );
  const numbersY = top + 15 * ui;
  const statusY = top + 73 * ui;
  return {
    // The host draws at most 2 device pixels per CSS pixel, even at its best tier.
    density: Math.min(view.dpr, 2),
    split,
    left,
    right,
    top,
    beforePause,
    head,
    scoreX: split ? rageEnd - scoreSpace / 2 : left + rail / 2,
    scoreSpace,
    numbersY,
    comboSpace,
    comboX: split ? weaponStart + comboSpace / 2 : (left + right) / 2,
    comboY: split ? numbersY : statusY,
    rageEnd,
    weaponStart,
    flank,
    gaugeY: top + 44 * ui,
    statusY,
    bottom: top + 90 * ui,
  };
}

/** Tuck the meters between score and combo during a fight so the actors have both wings. */
export function fitScoreboard(view: ViewportInfo, ui: number) {
  const board = regularBoard(view, ui);
  if (!board.split) return { ...board, bout: board };
  const left = board.rageEnd + 6 * ui;
  const beforePause = board.weaponStart - 6 * ui;
  const rageEnd = left + (beforePause - left - 7 * ui) / 3;
  const bout = {
    left,
    rageEnd,
    weaponStart: rageEnd + 7 * ui,
    beforePause,
    gaugeY: board.numbersY,
    statusY: board.gaugeY,
    right: board.beforePause,
    flank: board.beforePause - board.weaponStart,
  };
  return { ...board, bout };
}

/** A live bank crosses the centre. Keep the opening in one place until the first volley ends. */
function bankWings(
  board: ReturnType<typeof fitScoreboard>,
  ui: number,
  cx: number,
  zoom: number,
  ground: number,
) {
  // Leave room for Brunnhilde at full stretch, plus the camera punch.
  const rail = board.bottom + 6 * ui;
  const ceiling = ground - 420 * zoom;
  if (ceiling - rail >= 84 * ui) {
    const overhead = {
      left: board.left,
      right: board.right,
      top: rail,
      bottom: Math.min(ceiling, rail + 126 * ui),
    };
    return { left: overhead, right: overhead, duet: overhead };
  }
  const gap = 101 * zoom;
  const { flank, statusY, right } = board.bout;
  const top = statusY - 10 * ui;
  const tall = 69 * ui;
  const single = { top, bottom: top + tall };
  const edge = Math.min(right - 80 * ui, Math.max(right - flank, cx + gap));
  const end = Math.max(
    board.left + 80 * ui,
    Math.min(board.left + flank, cx - gap),
  );
  return {
    left: { ...single, left: board.left, right: end },
    right: { ...single, left: edge, right },
    duet: {
      left: edge,
      right,
      top: top + 31 * ui,
      bottom: top + 31 * ui + tall,
    },
  };
}

type Strip = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  singleLine?: boolean;
};

/** Only the live broadcast moves the grades below, freeing both gutters for a narrow title. */
function satelliteBands(
  board: ReturnType<typeof fitScoreboard>,
  ui: number,
  cap: number,
  bout: Strip,
  ring: Strip,
) {
  const orbitBout = { ...ring, bottom: ring.top + cap };
  const width = Math.min(
    bout.right - bout.left,
    Math.max(ring.right - ring.left, 125 * ui),
  );
  const center = (ring.left + ring.right) / 2;
  const left = Math.max(
    bout.left,
    Math.min(bout.right - width, center - width / 2),
  );
  const orbitLive = { ...orbitBout, left, right: left + width };
  // On a short screen the banks take the centre and the pilot takes the right.
  const top = board.bout.statusY + 24 * ui;
  const orbitBank = board.split
    ? {
        left: board.left,
        right: board.left + 112 * ui,
        top,
        bottom: top + 14 * ui,
      }
    : orbitLive;
  return { orbitBout, orbitLive, orbitBank };
}

function callSlots(strip: Strip, cx: number, inset: number, zoom: number) {
  const { top, bottom, left, right } = strip;
  const west = Math.max(left, cx - inset);
  const east = Math.min(right, cx + inset);
  // A shallow phone needs a long single line. Taller stages can break
  // the words to leave the full reach of the flipping chef or flying halo.
  const singleLine = bottom - top < 68;
  const shoulder = (singleLine ? 50 : 106) * zoom;
  return {
    inner: { top, bottom, left: west, right: east },
    west: { top, bottom, left, right: cx - shoulder, singleLine },
    east: { top, bottom, left: cx + shoulder, right, singleLine },
  };
}

/** The pony reaches 245 world units above the track in mid-Assquake. */
const JUMP = 252;

/** Reserve space for hand lettering, then route scenery below both rows of live information. */
export function fitSky(
  board: ReturnType<typeof fitScoreboard>,
  ui: number,
  ground: number,
  zoom: number,
  lane: number,
  cx: number,
) {
  const { split } = board;
  // Beside the board, budget at least 75px for a pop. Phones without
  // that much width stack the pop underneath, leaving room for two lines.
  const gap = 115 * zoom;
  const wing = cx - board.left - gap;
  const stack = wing < 156;
  const signScale = Math.max(
    0.25,
    Math.min(
      zoom,
      (ground - 134 * zoom - board.bottom - 7 * ui) / 108,
      (wing - (stack ? 0 : 75)) / 180,
    ),
  );
  const reserve = stack ? 96 * zoom + 108 * signScale + 10 * ui + 44 : 0;
  const start = (split ? board.top : board.bottom) + 3 * ui;
  const room = Math.max(
    30 * ui,
    ground - Math.max(JUMP * zoom, reserve) - start,
  );
  const height = Math.min(130 * ui, room);
  const top = start + 0.35 * (room - height);
  const bottom = top + height;
  const clear = Math.max(board.bottom, bottom);
  const air = Math.max(1, lane - clear);
  const flightScale = Math.min(1.5, ui, air / 64);
  const signTop = Math.max(clear + 7 * ui, ground - 290 * zoom);
  const left = (split ? board.rageEnd : board.left) + 5 * ui;
  const right = (split ? board.weaponStart : board.right) - 5 * ui;
  // Between unscaled bosses only the pony's lane stays clear all the way up.
  const wingRoom = cx >= 370 * zoom ? gap : cx;
  const bout: Strip = {
    top: Math.max(
      top,
      split ? board.numbersY + 17 * ui : board.statusY + 24 * ui,
    ),
    left: Math.max(left, cx - wingRoom),
    right: Math.min(right, cx + wingRoom),
    bottom,
  };
  // During a bout the grades share a row with the card. On a short
  // screen it is the row between the two plates, beside the pause key.
  const inset = split ? board.bout.flank + 5 * ui : 0;
  const outerLeft = board.left + inset;
  const outerRight = board.bout.right - inset;
  const reserveWing = Math.min(125 * ui, (outerRight - outerLeft) * 0.3);
  const ring = {
    ...bout,
    outerLeft,
    outerRight,
    left: Math.max(bout.left, Math.min(cx, outerLeft + reserveWing)),
    right: Math.min(bout.right, Math.max(cx, outerRight - reserveWing)),
  };
  const bandTop = Math.max(start, ground - 495 * zoom);
  const cap = Math.min(24 * ui, 32 * zoom);
  const inner = bottom > board.bottom ? gap - 3 * ui : cx;
  const strip = { top, bottom, left, right };
  const orbit = { left, right, top: bandTop, bottom: bandTop + cap };
  return {
    ...strip,
    orbit,
    ...callSlots(strip, cx, inner, zoom),
    ...satelliteBands(board, ui, cap, bout, ring),
    bout,
    ring,
    wings: bankWings(board, ui, cx, zoom, ground),
    opening: {
      ...bout,
      bottom: split ? Math.max(bottom, ground - 198 * zoom) : bottom,
    },
    flightY: clear + 32 * flightScale + (air - 64 * flightScale) * 0.25,
    flightScale,
    signTop,
    signScale,
    stack,
    gap,
  };
}
