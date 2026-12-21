type Frame = readonly [
  focusX: number,
  portraitX: number,
  ridge: number,
  lowest: number,
  minimumSpan?: number,
  halfClearance?: number,
];

// Horizontal focus uses the shipped 1368-wide pictures. The lowest point
// is measured in the rig's own space (1536-wide for the two machines).
/** Bounds in painting coordinates, shared by the camera and the lowest moving part. */
export const RETURN_FRAMING: Partial<Record<number, Frame>> = {
  13: [1040, 0.64, 0.675, 609],
  14: [850, 0.53, 0.668, 603],
  15: [824, 0.48, 0.68, 689],
  16: [879, 0.58, 0.691, 630, 0.85, 0.125],
  25: [796, 0.55, 0.756, 685],
  26: [750, 0.52, 0.729, 657],
  27: [804, 0.52, 0.679, 689, 0.87, 0.106],
  28: [915, 0.57, 0.69, 620],
};

/** Keep the point of contact on a portrait screen while leaving room for shake. */
export function frameReturnVenue(
  level: number,
  width: number,
  ground: number,
  lane: number,
) {
  const framing = RETURN_FRAMING[level];
  if (!framing) return null;
  const [x, fraction, ridge, , field = 1.04, clearance = 0] = framing;
  // Expose the right mountain or pier from the adjacent print on short screens.
  // The sign stays far enough from the join that its reflection cannot enter.
  // Lower corners of the rolling track drop furthest at desktop widths.
  const guard =
    field < 1 ? Math.min(1.1, 1.065 + Math.max(0, width - 1280) / 25000) : 1.1;
  const artwork = Math.max(
    width * field,
    ((lane + 4) * 1.5) / ridge,
    ((ground - lane) * 1.5 * guard) / (1 - ridge),
  );
  const span = Math.abs(artwork - width * 1.04) < 1 ? width * 1.04 : artwork;
  const height = span / 1.5;
  const room = (span - 1.04 * width) * 0.5;
  if (room < 0) {
    const sweep = Math.min(span * 0.05, span * clearance + room, -room);
    return { span, top: lane - ridge * height, pan: room - sweep };
  }
  const desired = (fraction - 0.5) * width - (x / 1368 - 0.5) * span;
  return {
    span,
    top: lane - ridge * height,
    pan: room > 0 ? Math.max(-room, Math.min(room, desired)) : 0,
  };
}

/** The short panorama uses both prints. Ease towards the seam limit instead
 * of letting a long slide expose the far edge of the paired background.
 * @hot
 */
export function rollReturnVenue(
  shift: number,
  pan: number,
  span: number,
  margin: number,
) {
  if (margin <= span + 0.25) return shift + pan;
  const range = span + Math.abs(pan) - margin;
  return pan + (range * shift) / (range + Math.abs(shift));
}
