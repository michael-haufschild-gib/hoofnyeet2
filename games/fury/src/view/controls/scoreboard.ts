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
    short: width > view.height && view.height <= 320,
    split,
    left,
    right,
    top,
    beforePause,
    cashX: beforePause,
    plateScale: ui,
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

// Three stacked rows would cover the eyes on both perches. Keep the original
// statusY for the stage's vault clearance, but put the plates in the top row.
function shallowBoard(
  board: ReturnType<typeof regularBoard>,
  view: ViewportInfo,
  ui: number,
) {
  const right = board.beforePause;
  const flank = (right - board.left) * 0.255;
  const left = board.left + flank + 6 * ui;
  const end = right - flank - 6 * ui;
  const rageEnd = left + (end - left - 7 * ui) * 0.315;
  const gaugeY = board.top + 18 * ui;
  const numbersY = board.top + 50 * ui;
  const cx = view.width / 2;
  const room = Math.min(view.height * 0.39, cx * 0.43, right - cx);
  const head = 64 * ui;
  const comboSpace = (2 * room - head - 8 * ui) * 0.35;
  const scoreSpace = 2 * room - head - 8 * ui - comboSpace;
  return {
    ...board,
    shallow: true,
    head,
    gaugeY,
    numbersY,
    scoreX: cx - room + scoreSpace / 2,
    scoreSpace,
    comboY: numbersY,
    comboX: cx + room - head - 4 * ui - comboSpace / 2,
    comboSpace,
    cashX: cx + room,
    statusY: board.bottom - 11 * ui,
    plateY: board.top + 13 * ui,
    bout: {
      left,
      rageEnd,
      weaponStart: rageEnd + 7 * ui,
      beforePause: end,
      gaugeY,
      statusY: board.statusY,
      right,
      flank,
    },
  };
}

/** Tuck the meters between score and combo during a fight so the actors have both wings. */
export function fitScoreboard(view: ViewportInfo, ui: number) {
  const board = regularBoard(view, ui);
  if (!board.split) {
    if (board.short && board.beforePause - board.left >= 300)
      return shallowBoard(board, view, ui);
    return { ...board, shallow: false, plateY: board.statusY, bout: board };
  }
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
  // Keep the top edge still when a notch pushes the second row over a face.
  const plateScale = board.short && board.top >= 20 ? 0.8 * ui : ui;
  const plateY = board.gaugeY - 13 * (ui - plateScale);
  return { ...board, shallow: false, plateY, plateScale, bout };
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
  const top = board.shallow ? board.numbersY + 19 * ui : statusY - 10 * ui;
  const tall = 69 * ui;
  const single = { top, bottom: top + tall };
  const edge = Math.min(right - 80 * ui, Math.max(right - flank, cx + gap));
  const end = Math.max(
    board.left + 80 * ui,
    Math.min(board.left + flank, cx - gap),
  );
  const offset = board.shallow ? 0 : 31 * ui;
  return {
    left: { ...single, left: board.left, right: end },
    right: { ...single, left: edge, right },
    duet: {
      left: edge,
      right,
      top: top + offset,
      bottom: top + offset + tall,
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

function openingBill(
  board: ReturnType<typeof fitScoreboard>,
  bout: Strip,
  cx: number,
  ground: number,
  zoom: number,
  ui: number,
): Strip {
  if (!board.shallow)
    return {
      ...bout,
      bottom: board.split
        ? Math.max(bout.bottom, ground - 198 * zoom)
        : bout.bottom,
    };
  // Above the pony, spend the space vacated by the third row on the instruction.
  const half = Math.min(94 * ui, 146 * zoom);
  const top = board.numbersY + 19 * ui;
  return {
    left: cx - half,
    right: cx + half,
    top,
    bottom: top + 43 * ui,
    singleLine: true,
  };
}

// The Dome's telescope catches to the right of the split score, left of
// the portrait camera. Hold the opposite half for the whole call.
function sideBills(
  board: ReturnType<typeof fitScoreboard>,
  strip: Strip,
  opening: Strip,
  ring: Strip,
  ui: number,
  cx: number,
) {
  const { shallow, split, left, right } = board;
  // A single low shelf fits the stamp and the joke side by side. A
  // shallow score instead leaves a whole second row below the gear.
  const inline = !split && !shallow && strip.bottom - strip.top < 50 * ui;
  const end = inline
    ? strip.left + 0.39 * (strip.right - strip.left)
    : strip.right;
  const verdict = {
    inline,
    left: shallow ? left + board.flank + 6 * ui : strip.left,
    right: shallow ? right - (right - left) / 4 : end,
    top: shallow ? board.numbersY + 18 * ui : strip.top,
    bottom: shallow
      ? strip.bottom + 4 * ui
      : Math.max(strip.bottom, board.statusY),
    singleLine: true,
  };
  const wide = split || board.short;
  const dome = wide
    ? { ...strip, right: Math.min(strip.right, 1.04 * cx) }
    : { ...strip, left: Math.max(strip.left, 1.11 * cx) };
  const challenge = {
    ...opening,
    left: shallow ? Math.max(dome.left, cx - 150 * ui) : dome.left,
    right: dome.right,
  };
  // Stay inside the reserved ring. The two grades flank its outer edges.
  const court = wide
    ? ring
    : {
        ...ring,
        left: Math.max(ring.left, Math.min(cx, ring.right - 84 * ui)),
      };
  return { verdict, dome, challenge, court };
}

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
  const strip = { top, bottom, left, right };
  // Between unscaled bosses only the pony's lane stays clear all the way up.
  const wingRoom = cx >= 370 * zoom ? gap : cx;
  const edge = split ? board.numbersY + 17 * ui : board.bout.statusY + 24 * ui;
  const bout: Strip = {
    top: Math.max(top, edge),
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
  const orbit = { left, right, top: bandTop, bottom: bandTop + cap };
  const opening = openingBill(board, bout, cx, ground, zoom, ui);
  return {
    ...strip,
    orbit,
    ...callSlots(strip, cx, inner, zoom),
    ...sideBills(board, strip, opening, ring, ui, cx),
    ...satelliteBands(board, ui, cap, bout, ring),
    bout,
    ring,
    wings: bankWings(board, ui, cx, zoom, ground),
    opening,
    flightY: clear + 32 * flightScale + (air - 64 * flightScale) * 0.25,
    flightScale,
    signTop,
    signScale,
    stack,
    gap,
  };
}
