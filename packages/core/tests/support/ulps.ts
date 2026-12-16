const view = new DataView(new ArrayBuffer(8));

/** x's bits as a signed integer that orders like x (-0 and 0 both map to 0). */
function ordinal(x: number): bigint {
  view.setFloat64(0, x);
  const bits = view.getBigInt64(0);
  return bits < 0n ? -(bits & 0x7fffffffffffffffn) : bits;
}

/**
 * Units in the last place between a and b: 0 for equal values (0 and -0
 * count as equal) and for two NaNs, Infinity when only one is NaN.
 */
export function ulpDistance(a: number, b: number): number {
  if (Number.isNaN(a) || Number.isNaN(b))
    return Number.isNaN(a) && Number.isNaN(b) ? 0 : Number.POSITIVE_INFINITY;
  const gap = ordinal(a) - ordinal(b);
  return Number(gap < 0n ? -gap : gap);
}

/** x as 16 lowercase hex digits of its IEEE 754 bits; 'nan' for any NaN. */
export function bitsOf(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  view.setFloat64(0, x);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
}

/** The double whose bits bitsOf wrote. */
export function fromBits(hex: string): number {
  if (hex === 'nan') return Number.NaN;
  view.setBigUint64(0, BigInt('0x' + hex));
  return view.getFloat64(0);
}
