/**
 * Making and retiring renderers: WebGL2 only, a fresh canvas for each one,
 * and Pixi's own animation loop kept off so the host's frame is the only one.
 */

import type { ViewportInfo } from '@kiln/core';
import 'pixi.js/filters';
import { Ticker, WebGLRenderer } from 'pixi.js';
import { installPatches } from './pixi-patches.ts';

/** A CSS drawing box and the density requested by the device. */
export type RenderView = Pick<ViewportInfo, 'width' | 'height' | 'dpr'>;

/** Again reports the layout even when the drawing box has not changed. Keep the current view in that case. */
export function resizedView(current: RenderView, view: RenderView): RenderView {
  const width = Math.max(1, Math.round(view.width));
  const height = Math.max(1, Math.round(view.height));
  const { dpr } = view;
  if (
    width === current.width &&
    height === current.height &&
    dpr === current.dpr
  )
    return current;
  return { width, height, dpr };
}

/** A renderer and the canvas made for it. */
export interface Gpu {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: WebGLRenderer;
}

/** The drawing buffer: CSS px, and device pixels per CSS px. */
export interface Surface {
  readonly width: number;
  readonly height: number;
  readonly resolution: number;
}

/**
 * True when the page can make a WebGL2 context, probed on a scratch canvas
 * whose context is released at once. Pixi would silently fall back to
 * WebGL1 when webgl2 is refused, so this runs before any renderer exists.
 */
export function probeWebGL2(doc: Document): boolean {
  const gl = doc.createElement('canvas').getContext('webgl2');
  if (gl === null) return false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}

/** The drawing buffer's attributes: opaque, no antialias, a stencil for masks. */
const ATTRIBUTES: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  premultipliedAlpha: true,
  preserveDrawingBuffer: false,
  stencil: true,
};

/**
 * A WebGL2 renderer on a fresh canvas of `doc` (a lost canvas keeps
 * returning its lost context, so a renderer never reuses one), not yet in
 * the page. The host asks the canvas for webgl2 itself and hands Pixi the
 * context, so Pixi never falls back to WebGL1; 'unsupported' when the
 * canvas refuses. Pixi's environment imports are skipped: events and
 * accessibility never load. A failed init loses its context and rethrows.
 */
export async function makeGpu(
  doc: Document,
  surface: Surface,
): Promise<Gpu | 'unsupported'> {
  installPatches();
  const canvas = doc.createElement('canvas');
  const context = canvas.getContext('webgl2', ATTRIBUTES);
  if (context === null) return 'unsupported';
  const renderer = new WebGLRenderer();
  try {
    await renderer.init({
      canvas,
      context,
      width: surface.width,
      height: surface.height,
      resolution: surface.resolution,
      autoDensity: true,
      antialias: false,
      skipExtensionImports: true,
    });
  } catch (error) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
  if (renderer.context.webGLVersion === 2) return { canvas, renderer };
  retire({ canvas, renderer });
  return 'unsupported';
}

/** Renderers already destroyed: a recreate that failed leaves the host holding one. */
const retired = new WeakSet<WebGLRenderer>();

/**
 * Destroys `gpu`'s renderer and removes its canvas, once. Pixi's destroy
 * calls loseContext, which on a context already lost is an
 * INVALID_OPERATION in WebKit, so a lost context's extension is dropped
 * first.
 */
export function retire(gpu: Gpu): void {
  const { canvas, renderer } = gpu;
  canvas.remove();
  if (retired.has(renderer)) return;
  retired.add(renderer);
  if (renderer.gl.isContextLost())
    Reflect.deleteProperty(renderer.context.extensions, 'loseContext');
  renderer.destroy();
}

/**
 * Stops Pixi's system ticker, which would otherwise run an animation loop
 * of its own for its scheduler and GC: RenderHost.render pumps it from the
 * host's frame. Returns what puts it back as it was.
 */
export function quietTicker(): () => void {
  const ticker = Ticker.system;
  const { autoStart, started } = ticker;
  ticker.autoStart = false;
  ticker.stop();
  return () => {
    ticker.autoStart = autoStart;
    if (started) ticker.start();
  };
}

/** Advances Pixi's system ticker (its scheduler and GC) to `ms`, the host's frame time. */
export function pumpTicker(ms: number): void {
  Ticker.system.update(ms);
}
