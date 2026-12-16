/**
 * Payne–Hanek reduction for |x| ≥ 2^20·π/2, a port of FreeBSD msun
 * k_rem_pio2.c at double precision: x times 2/π in exact 24-bit pieces,
 * keeping only the bits that decide x mod π/2. Integer work happens on
 * doubles below 2^53, so every step is exact.
 */

import { pow2, reduced } from './shared.ts';

/** 2/π in 24-bit pieces, most significant first (1584 bits). */
const TWO_OVER_PI = [
  0xa2f983, 0x6e4e44, 0x1529fc, 0x2757d1, 0xf534dd, 0xc0db62, 0x95993c,
  0x439041, 0xfe5163, 0xabdebb, 0xc561b7, 0x246e3a, 0x424dd2, 0xe00649,
  0x2eea09, 0xd1921c, 0xfe1deb, 0x1cb129, 0xa73ee8, 0x8235f5, 0x2ebb44,
  0x84e99c, 0x7026b4, 0x5f7e41, 0x3991d6, 0x398353, 0x39f49c, 0x845f8b,
  0xbdf928, 0x3b1ff8, 0x97ffde, 0x05980f, 0xef2f11, 0x8b5a0a, 0x6d1f6d,
  0x367ecf, 0x27cb09, 0xb74f46, 0x3f669e, 0x5fea2d, 0x7527ba, 0xc7ebe5,
  0xf17b3d, 0x0739f7, 0x8a5292, 0xea6bfb, 0x5fb11f, 0x8d5d08, 0x560330,
  0x46fc7b, 0x6babf0, 0xcfbc20, 0x9af436, 0x1da9e3, 0x91615e, 0xe61b08,
  0x659985, 0x5f14a0, 0x68408d, 0xffd880, 0x4d7327, 0x310606, 0x1556ca,
  0x73a8c9, 0x60e27b, 0xc08c6b,
];

/** π/2 in 24-bit pieces. */
const PIO2 = [
  1.570796251296997, 7.549789415861596e-8, 5.390302529957765e-15,
  3.282003415807913e-22, 1.270655753080676e-29,
];

/** Pieces of the product formed up front (fdlibm's jk for 53 bits). */
const JK = 4;
/** Most pieces a reduction may grow to while hunting for nonzero bits. */
const MAX_PIECES = 16;
const TWO23 = pow2(23);
const TWO24 = pow2(24);
const TWO_M24 = pow2(-24);
const TWO_32 = pow2(32);
const TWO_M8 = pow2(-8);
const TWO_88 = pow2(88);
const TWO_M64 = pow2(-64);

/** Element i of `list`, 0 past either end. */
function at(list: readonly number[], i: number): number {
  return list[i] ?? 0;
}

/** One reduction: x's pieces, the 2/π pieces they meet, and the product. */
class Reduction {
  /** x = Σ x[i]·2^(e0 − 24i). */
  readonly x: number[];
  readonly jx: number;
  readonly jv: number;
  /** 2/π pieces aligned with x: f[i] = TWO_OVER_PI[jv − jx + i]. */
  readonly f: number[] = [];
  /** q[i] = Σ x[j]·f[jx + i − j], the product's pieces. */
  readonly q: number[] = [];
  /** The product's fraction bits in 24-bit pieces, least significant first. */
  iq: number[] = [];
  jz = JK;
  q0: number;
  n = 0;
  ih = 0;

  constructor(x: number[], e0: number) {
    this.x = x;
    this.jx = x.length - 1;
    const jv = Math.floor((e0 - 3) / 24);
    this.jv = jv < 0 ? 0 : jv;
    this.q0 = e0 - 24 * (this.jv + 1);
    for (let i = 0; i <= JK; i += 1) this.addPiece(i);
  }

  /** Extends f and computes q[i]. */
  addPiece(i: number): void {
    for (let k = this.f.length; k <= this.jx + i; k += 1) {
      const j = this.jv - this.jx + k;
      this.f[k] = j < 0 ? 0 : at(TWO_OVER_PI, j);
    }
    let sum = 0;
    for (let j = 0; j <= this.jx; j += 1)
      sum += at(this.x, j) * at(this.f, this.jx + i - j);
    this.q[i] = sum;
  }

  /** Splits q into iq; returns the integer part above the pieces. */
  distill(): number {
    this.iq = [];
    let z = at(this.q, this.jz);
    for (let j = this.jz; j > 0; j -= 1) {
      const carry = Math.floor(TWO_M24 * z);
      this.iq.push(z - TWO24 * carry);
      z = at(this.q, j - 1) + carry;
    }
    return z;
  }

  /** Sets n (x·2/π mod 8) and ih (whether the fraction passed 1/2); returns the fraction. */
  quadrant(top: number): number {
    let z = top * pow2(this.q0);
    z -= 8 * Math.floor(z * 0.125);
    this.n = Math.floor(z);
    z -= this.n;
    this.ih = 0;
    const last = this.jz - 1;
    if (this.q0 > 0) {
      const unit = pow2(24 - this.q0);
      const whole = Math.floor(at(this.iq, last) / unit);
      this.n += whole;
      this.iq[last] = at(this.iq, last) - whole * unit;
      this.ih = Math.floor(at(this.iq, last) / pow2(23 - this.q0));
    } else if (this.q0 === 0) this.ih = Math.floor(at(this.iq, last) / TWO23);
    else if (z >= 0.5) this.ih = 2;
    return this.ih > 0 ? this.complement(z) : z;
  }

  /** Replaces the fraction q by 1 − q (the reduction then goes negative). */
  complement(fraction: number): number {
    this.n += 1;
    let carry = 0;
    for (let i = 0; i < this.jz; i += 1) {
      const piece = at(this.iq, i);
      if (carry !== 0) this.iq[i] = 0xffffff - piece;
      else if (piece !== 0) {
        carry = 1;
        this.iq[i] = 0x1000000 - piece;
      }
    }
    if (this.q0 > 0) {
      const unit = pow2(24 - this.q0);
      const last = at(this.iq, this.jz - 1);
      this.iq[this.jz - 1] = last - Math.floor(last / unit) * unit;
    }
    if (this.ih !== 2) return fraction;
    return carry === 0 ? 1 - fraction : 1 - fraction - pow2(this.q0);
  }

  /**
   * When every fraction bit formed so far cancelled, adds pieces and returns
   * true so the caller distils again; false once the fraction has bits.
   */
  needsMore(z: number): boolean {
    if (z !== 0 || this.jz >= MAX_PIECES) return false;
    for (let i = this.jz - 1; i >= JK; i -= 1)
      if (at(this.iq, i) !== 0) return false;
    let k = 1;
    while (k <= JK && at(this.iq, JK - k) === 0) k += 1;
    for (let i = this.jz + 1; i <= this.jz + k; i += 1) this.addPiece(i);
    this.jz += k;
    return true;
  }

  /** Drops zero top pieces, or splits the fraction into the top piece(s). */
  settle(z: number): void {
    if (z === 0) {
      this.jz -= 1;
      this.q0 -= 24;
      while (this.jz > 0 && at(this.iq, this.jz) === 0) {
        this.jz -= 1;
        this.q0 -= 24;
      }
      return;
    }
    const top = z * pow2(-this.q0);
    if (top < TWO24) {
      this.iq[this.jz] = Math.floor(top);
      return;
    }
    const high = Math.floor(TWO_M24 * top);
    this.iq[this.jz] = top - TWO24 * high;
    this.jz += 1;
    this.q0 += 24;
    this.iq[this.jz] = high;
  }

  /** Multiplies the fraction pieces by π/2 into `reduced` (negated when ih). */
  finish(): void {
    const pieces: number[] = [];
    let unit = pow2(this.q0);
    for (let i = this.jz; i >= 0; i -= 1) {
      pieces[i] = unit * at(this.iq, i);
      unit *= TWO_M24;
    }
    const products: number[] = [];
    for (let i = this.jz; i >= 0; i -= 1) {
      let sum = 0;
      for (let k = 0; k <= JK && k <= this.jz - i; k += 1)
        sum += at(PIO2, k) * at(pieces, i + k);
      products[this.jz - i] = sum;
    }
    let hi = 0;
    for (let i = this.jz; i >= 0; i -= 1) hi += at(products, i);
    let lo = at(products, 0) - hi;
    for (let i = 1; i <= this.jz; i += 1) lo += at(products, i);
    reduced.hi = this.ih === 0 ? hi : -hi;
    reduced.lo = this.ih === 0 ? lo : -lo;
  }
}

/** |x| as three 24-bit pieces and the exponent e0 of the first. */
function split(ax: number): { pieces: number[]; e0: number } {
  let z = ax;
  let e0 = 0;
  while (z >= TWO_88) {
    z *= TWO_M64;
    e0 += 64;
  }
  while (z >= TWO_32) {
    z *= TWO_M8;
    e0 += 8;
  }
  while (z >= TWO24) {
    z *= 0.5;
    e0 += 1;
  }
  while (z < TWO23) {
    z *= 2;
    e0 -= 1;
  }
  const pieces: number[] = [];
  for (let i = 0; i < 2; i += 1) {
    const piece = Math.floor(z);
    pieces.push(piece);
    z = (z - piece) * TWO24;
  }
  pieces.push(z);
  while (pieces.length > 1 && pieces[pieces.length - 1] === 0) pieces.pop();
  return { pieces, e0 };
}

/**
 * Writes x − n·π/2 into `reduced` for a finite |x| ≥ 2^20·π/2 and returns
 * n (mod 8, signed like x).
 */
export function reduceLarge(x: number): number {
  const ax = x < 0 ? -x : x;
  const { pieces, e0 } = split(ax);
  const reduction = new Reduction(pieces, e0);
  let z = reduction.quadrant(reduction.distill());
  while (reduction.needsMore(z)) z = reduction.quadrant(reduction.distill());
  reduction.settle(z);
  reduction.finish();
  if (x >= 0) return reduction.n;
  reduced.hi = -reduced.hi;
  reduced.lo = -reduced.lo;
  return -reduction.n;
}
