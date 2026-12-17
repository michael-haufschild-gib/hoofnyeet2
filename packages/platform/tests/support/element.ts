/**
 * An element for node tests of the platform's DOM code: a style, children,
 * a box the test sets, and pointer capture of the pointers the test puts
 * down. A capture ends only when released: this element never lets go of
 * one on its own, as a browser does after pointerup and pointercancel.
 */

/** A CSSStyleDeclaration's property calls, over a Map. */
export class FakeStyle {
  readonly properties = new Map<string, string>();

  getPropertyValue(name: string): string {
    return this.properties.get(name) ?? '';
  }

  setProperty(name: string, value: string | null): void {
    if (value === null || value === '') this.properties.delete(name);
    else this.properties.set(name, value);
  }

  removeProperty(name: string): string {
    const before = this.getPropertyValue(name);
    this.properties.delete(name);
    return before;
  }
}

/** Where an element sits, in client px. */
export interface FakeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** An element in no document: events reach only its own listeners. */
export class FakeElement extends EventTarget {
  readonly style = new FakeStyle();
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  parent: FakeElement | null = null;
  box: FakeBox = { left: 0, top: 0, width: 0, height: 0 };
  /** The pointers that are down, which setPointerCapture may take. */
  readonly down = new Set<number>();
  readonly captured = new Set<number>();
  /** Every pointer releasePointerCapture was called for, in order. */
  readonly released: number[] = [];

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  append(...children: FakeElement[]): void {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }

  remove(): void {
    const siblings = this.parent?.children ?? [];
    const index = siblings.indexOf(this);
    if (index >= 0) siblings.splice(index, 1);
    this.parent = null;
  }

  getBoundingClientRect(): DOMRect {
    const { left, top, width, height } = this.box;
    return {
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({ left, top, width, height }),
    };
  }

  /** Throws NotFoundError, as a browser does, for a pointer that is not down. */
  setPointerCapture(pointerId: number): void {
    if (!this.down.has(pointerId))
      throw new DOMException('no active pointer', 'NotFoundError');
    this.captured.add(pointerId);
  }

  hasPointerCapture(pointerId: number): boolean {
    return this.captured.has(pointerId);
  }

  releasePointerCapture(pointerId: number): void {
    this.released.push(pointerId);
    this.captured.delete(pointerId);
  }

  /** Element.closest for a plain element: it is no control or field. */
  closest(): null {
    return null;
  }
}

/** `element` as the HTMLElement the viewport takes; it reads only what FakeElement has. */
export function asHtml(element: FakeElement): HTMLElement {
  return element as unknown as HTMLElement;
}
