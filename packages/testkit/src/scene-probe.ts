/**
 * sceneProbe: a Pixi scene as plain data, for tests that check what a view
 * built and in which order it draws, without a GPU or a screenshot.
 */

/**
 * The part of a pixi.js Container sceneProbe reads. It is shaped like
 * Container rather than importing it, as pixi.js is a root dependency and
 * not testkit's; any Container is one.
 */
export interface ProbeContainer {
  readonly label: string | null;
  readonly visible: boolean;
  readonly alpha: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scale: { readonly x: number; readonly y: number };
  readonly children: readonly ProbeContainer[];
}

/**
 * One container of a scene, in draw order. `path` joins the labels from the
 * root down with '/', a child without a label written `#<index>`; numbers
 * are rounded to 6 decimals, so Node and every engine print them alike.
 */
export interface SceneLine {
  readonly path: string;
  readonly visible: boolean;
  readonly alpha: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/** `value` at 6 decimals, with -0 written as 0. */
function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6 + 0;
}

/** Appends `node` and then its children, depth first, to `out`. */
function walk(node: ProbeContainer, path: string, out: SceneLine[]): void {
  out.push({
    path,
    visible: node.visible,
    alpha: round6(node.alpha),
    x: round6(node.x),
    y: round6(node.y),
    rotation: round6(node.rotation),
    scaleX: round6(node.scale.x),
    scaleY: round6(node.scale.y),
  });
  node.children.forEach((child, index) =>
    walk(child, `${path}/${child.label || `#${index}`}`, out),
  );
}

/**
 * Every container under `root`, `root` first, in the order Pixi draws them:
 * a parent before its children, children in the order of their array.
 */
export function sceneProbe(root: ProbeContainer): SceneLine[] {
  const out: SceneLine[] = [];
  walk(root, root.label || '#0', out);
  return out;
}
