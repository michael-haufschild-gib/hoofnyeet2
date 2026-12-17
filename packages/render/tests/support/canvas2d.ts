/**
 * Text for node tests: a 2D canvas context good enough for Pixi to measure
 * and draw bitmap font glyphs (every glyph 0.55 em wide, ascent 0.8 em,
 * descent 0.2 em), and the page's font faces for RenderHost.font.
 */

/** A 2D context: measures text from its font's px size and logs the glyphs drawn. */
export class Fake2D {
  font = '10px sans-serif';
  /** Every fillText call's text, in order. */
  readonly drawn: string[] = [];
  readonly canvas: unknown;

  constructor(canvas: unknown) {
    this.canvas = canvas;
  }

  measureText(text: string): {
    width: number;
    actualBoundingBoxLeft: number;
    actualBoundingBoxRight: number;
    actualBoundingBoxAscent: number;
    actualBoundingBoxDescent: number;
  } {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10);
    const width = text.length * size * 0.55;
    return {
      width,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: width,
      actualBoundingBoxAscent: size * 0.8,
      actualBoundingBoxDescent: size * 0.2,
    };
  }

  fillText(text: string): void {
    this.drawn.push(text);
  }
}

/** A Fake2D whose every other method does nothing, as a canvas's getContext('2d') hands it out. */
export function fake2D(canvas: unknown): Fake2D {
  return new Proxy(new Fake2D(canvas), {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (value !== undefined || typeof key !== 'string') return value;
      return () => undefined;
    },
  });
}

/** One face in the page's font set. */
export interface FakeFace {
  readonly family: string;
  status: 'unloaded' | 'loading' | 'loaded' | 'error';
}

/** The page's FontFaceSet: faces the test adds, and check() true once every face of the family asked for is loaded. */
export class FakeFonts {
  readonly faces: FakeFace[] = [];
  /** check() calls, in order. */
  readonly checked: string[] = [];

  /** Adds a face of `family` in `status` and returns it, to load it later. */
  add(family: string, status: FakeFace['status']): FakeFace {
    const face: FakeFace = { family, status };
    this.faces.push(face);
    return face;
  }

  check(font: string): boolean {
    this.checked.push(font);
    return this.faces.every(
      (face) => !font.includes(face.family) || face.status === 'loaded',
    );
  }

  forEach(fn: (face: FakeFace) => void): void {
    for (const face of this.faces) fn(face);
  }
}
