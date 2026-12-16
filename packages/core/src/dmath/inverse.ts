/**
 * atan2 and acos, ports of FreeBSD msun s_atan.c, e_atan2.c and e_acos.c
 * (the fdlibm versions V8 ships). Error below 1 ulp.
 */

import { isNegative, magnitude } from './shared.ts';

/** atan(0.5), atan(1), atan(1.5), atan(∞) as hi + lo. */
const ATAN_HI = [
  0.4636476090008061, 0.7853981633974483, 0.982793723247329, 1.5707963267948966,
];
const ATAN_LO = [
  2.2698777452961687e-17, 3.061616997868383e-17, 1.3903311031230998e-17,
  6.123233995736766e-17,
];
const AT0 = 0.3333333333333293;
const AT1 = -0.19999999999876483;
const AT2 = 0.14285714272503466;
const AT3 = -0.11111110405462356;
const AT4 = 0.09090887133436507;
const AT5 = -0.0769187620504483;
const AT6 = 0.06661073137387531;
const AT7 = -0.058335701337905735;
const AT8 = 0.049768779946159324;
const AT9 = -0.036531572744216916;
const AT10 = 0.016285820115365782;
const TWO_66 = 73786976294838210000;
const TWO_M27 = 7.450580596923828e-9;

const PI = 3.141592653589793;
const PI_LO = 1.2246467991473532e-16;
const PI_O_2 = 1.5707963267948966;
const PI_O_4 = 0.7853981633974483;
const TWO_60 = 1152921504606847000;

const PIO2_HI = 1.5707963267948966;
const PIO2_LO = 6.123233995736766e-17;
const PS0 = 0.16666666666666666;
const PS1 = -0.3255658186224009;
const PS2 = 0.20121253213486293;
const PS3 = -0.04005553450067941;
const PS4 = 0.0007915349942898145;
const PS5 = 0.00003479331075960212;
const QS1 = -2.403394911734414;
const QS2 = 2.0209457602335057;
const QS3 = -0.6882839716054533;
const QS4 = 0.07703815055590194;
/** fdlibm compares high words; this is the exact bound of acos's tiny test. */
const ACOS_TINY = 6.938900521352129e-18;

/** fdlibm's s1 + s2: atan(t) ≈ t − t·(s1 + s2) for |t| < 0.4375. */
function atanSeries(t: number): number {
  const z = t * t;
  const w = z * z;
  const s1 =
    z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))));
  const s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))));
  return s1 + s2;
}

/** The breakpoint (0..3: 0.5, 1, 1.5, ∞) atan expands around for |x| ≥ 0.4375. */
function pivotOf(ax: number): number {
  if (ax < 0.6875) return 0;
  if (ax < 1.1875) return 1;
  return ax < 2.4375 ? 2 : 3;
}

/** |x| moved next to its breakpoint: t = (|x| − c)/(1 + c·|x|). */
function towards(ax: number, id: number): number {
  if (id === 0) return (2 * ax - 1) / (2 + ax);
  if (id === 1) return (ax - 1) / (ax + 1);
  if (id === 2) return (ax - 1.5) / (1 + 1.5 * ax);
  return -1 / ax;
}

/** atan(x) within 1 ulp. */
function atan(x: number): number {
  const ax = magnitude(x);
  if (!(ax < TWO_66)) {
    if (Number.isNaN(x)) return x + x;
    return x > 0
      ? at(ATAN_HI, 3) + at(ATAN_LO, 3)
      : -at(ATAN_HI, 3) - at(ATAN_LO, 3);
  }
  if (ax < 0.4375) return ax < TWO_M27 ? x : x - x * atanSeries(x);
  const id = pivotOf(ax);
  const t = towards(ax, id);
  const z = at(ATAN_HI, id) - (t * atanSeries(t) - at(ATAN_LO, id) - t);
  return x < 0 ? -z : z;
}

/** Element i of a constant table. */
function at(table: readonly number[], i: number): number {
  return table[i] ?? 0;
}

/** ±a with the sign of y. */
function signed(a: number, yNegative: boolean): number {
  return yNegative ? -a : a;
}

/** atan2 when y or x is ±0 and neither is NaN. */
function atan2Zero(y: number, xNegative: boolean, yNegative: boolean): number {
  if (y !== 0) return signed(PI_O_2, yNegative);
  return xNegative ? signed(PI, yNegative) : y;
}

/** atan2 when x or y is ±Infinity and neither is NaN or ±0. */
function atan2Infinite(
  y: number,
  x: number,
  xNegative: boolean,
  yNegative: boolean,
): number {
  if (Number.isFinite(x)) return signed(PI_O_2, yNegative);
  if (!Number.isFinite(y))
    return signed(xNegative ? 3 * PI_O_4 : PI_O_4, yNegative);
  return signed(xNegative ? PI : 0, yNegative);
}

/** The angle of (x, y) in [−π, π] within 1 ulp, with IEEE signed zeros. */
export function atan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return x + y;
  if (x === 1) return atan(y);
  const xNegative = isNegative(x);
  const yNegative = isNegative(y);
  if (y === 0 || x === 0) return atan2Zero(y, xNegative, yNegative);
  if (!Number.isFinite(x) || !Number.isFinite(y))
    return atan2Infinite(y, x, xNegative, yNegative);
  return atan2Finite(y, x, xNegative, yNegative);
}

/** atan2 for finite, nonzero x and y: atan(|y/x|) moved into x's half-plane. */
function atan2Finite(
  y: number,
  x: number,
  xNegative: boolean,
  yNegative: boolean,
): number {
  const ay = magnitude(y);
  const ax = magnitude(x);
  if (ay > ax * TWO_60) return signed(PI_O_2, yNegative);
  const z = xNegative && ay * TWO_60 < ax ? 0 : atan(magnitude(y / x));
  if (!xNegative) return signed(z, yNegative);
  return yNegative ? z - PI_LO - PI : PI - (z - PI_LO);
}

/** p(z)/q(z), the rational approximation acos's three branches share. */
function rational(z: number): number {
  const p = z * (PS0 + z * (PS1 + z * (PS2 + z * (PS3 + z * (PS4 + z * PS5)))));
  const q = 1 + z * (QS1 + z * (QS2 + z * (QS3 + z * QS4)));
  return p / q;
}

/** s with all but its 21 leading significant bits cleared, for 0 < s < 0.5. */
function leading21(s: number): number {
  let unit = 0.25;
  while (s < unit) unit *= 0.5;
  unit *= 9.5367431640625e-7;
  return Math.floor(s / unit) * unit;
}

/** acos(x) in [0, π] within 1 ulp; NaN outside [-1, 1]. */
export function acos(x: number): number {
  const ax = magnitude(x);
  if (!(ax < 1)) {
    if (x === 1) return 0;
    if (x === -1) return PI + 2 * PIO2_LO;
    return (x - x) / (x - x);
  }
  if (ax < 0.5) {
    if (ax < ACOS_TINY) return PIO2_HI + PIO2_LO;
    return PIO2_HI - (x - (PIO2_LO - x * rational(x * x)));
  }
  if (x < 0) {
    const z = (1 + x) * 0.5;
    const s = Math.sqrt(z);
    return PI - 2 * (s + (rational(z) * s - PIO2_LO));
  }
  const z = (1 - x) * 0.5;
  const s = Math.sqrt(z);
  const df = leading21(s);
  const c = (z - df * df) / (s + df);
  return 2 * (df + (rational(z) * s + c));
}
