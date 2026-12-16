import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';

/** How the world maps onto the canvas, recomputed on every resize. */
export interface Layout {
  width: number;
  height: number;
  /** Height of the playfield; the rest of a portrait screen holds the pads. */
  play: number;
  portrait: boolean;
  /** Pixels per world unit. */
  zoom: number;
  /** Screen position of the pony's hooves. */
  cx: number;
  ground: number;
  /** World units visible either side of the pony. */
  span: number;
  /**
   * Screen height of the top of the strip the fight happens in. Nothing that
   * only decorates is allowed to sit below it for long.
   */
  lane: number;
}

/** World units above the ground that the fighters' heads reach. */
export const HEADROOM = 170;

const BLANK: Layout = {
  width: 1,
  height: 1,
  play: 1,
  portrait: false,
  zoom: 1,
  cx: 0,
  ground: 0,
  span: 400,
  lane: 0,
};

/** Fits the playfield: a strip across a landscape screen, the top of a tall one. */
export function fitLayout(width: number, height: number): Layout {
  const portrait = height > width * 1.15;
  const play = portrait ? Math.round(height * 0.7) : height;
  const zoom = Math.min(width / (portrait ? 580 : 760), play / 470);
  const ground = Math.round(play * (portrait ? 0.83 : 0.76));
  return {
    width,
    height,
    play,
    portrait,
    zoom,
    cx: width / 2,
    ground,
    span: width / 2 / zoom,
    lane: ground - HEADROOM * zoom,
  };
}

/** Seconds a frame may take before it counts as late: under 26 a second. */
const LATE = 0.038;
/** Seconds of frames looked at before deciding to draw fewer pixels. */
const WATCH = 2.5;
/** Pixel density given up each time most of those frames were late. */
const GIVE = 0.25;

/** Share of a backdrop's height hidden behind the track. */
const SUNK = 0.13;

/**
 * The Pixi application and its layers. `world` is in sim units with the pony
 * at its origin and up as negative y; `screen` is in pixels.
 */
export class FuryStage {
  readonly app = new Application();
  /** Everything the colour grade and shockwaves apply to. */
  readonly scene = new Container();
  readonly backdrop = new Sprite();
  private readonly incoming = new Sprite();
  private readonly shade = new Graphics();
  /** Screen-space effects between the painting and the world. */
  readonly air = new Container();
  readonly world = new Container();
  /** The crowd and its fence, behind the track. */
  readonly back = new Container();
  readonly terrain = new Container();
  readonly floor = new Container();
  /** Trackside clutter, behind the fighters. */
  readonly decor = new Container();
  readonly actors = new Container();
  readonly fx = new Container();
  readonly screen = new Container();
  layout = BLANK;
  private trauma = 0;
  private punch = 0;
  private fade = 1;
  private clock = 0;
  /** Frames seen since the pace was last judged, and how many ran late. */
  private pace = { time: 0, frames: 0, late: 0 };
  /** Judgements in a row that found the stage struggling. */
  private strikes = 0;
  /** True once the renderer exists. Before that there is nothing to destroy. */
  private ready = false;
  /** True once the stage has been told to go, which may be before it is ready. */
  private gone = false;

  /** Creates the renderer inside `host` and builds the layer tree. */
  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      preference: 'webgl',
      antialias: false,
      backgroundColor: 0x120a12,
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    this.ready = true;
    if (this.gone) {
      this.app.destroy(true, { children: true });
      return;
    }
    host.appendChild(this.app.canvas);
    this.backdrop.anchor.set(0.5, 1);
    this.incoming.anchor.set(0.5, 1);
    this.incoming.alpha = 0;
    this.actors.sortableChildren = true;
    this.world.addChild(
      this.back,
      this.terrain,
      this.floor,
      this.decor,
      this.actors,
      this.fx,
    );
    this.scene.addChild(
      this.backdrop,
      this.incoming,
      this.air,
      this.world,
      this.shade,
    );
    this.app.stage.addChild(this.scene, this.screen);
    this.resize();
  }

  /** Recomputes the layout from the canvas size. */
  resize() {
    const { width, height } = this.app.screen;
    this.layout = fitLayout(width, height);
    this.fitBackdrop(this.backdrop);
    this.fitBackdrop(this.incoming);
    const { play } = this.layout;
    this.shade
      .clear()
      .rect(0, play, width, Math.max(0, height - play))
      .fill(0x150c16);
  }

  private fitBackdrop(sprite: Sprite) {
    const { width, ground } = this.layout;
    const texture = sprite.texture;
    if (texture === Texture.EMPTY) return;
    const shown = texture.height * (1 - SUNK);
    const scale = Math.max(width / texture.width, ground / shown) * 1.04;
    sprite.scale.set(scale);
    sprite.position.set(width / 2, ground + texture.height * scale * SUNK);
  }

  /** Swaps the painting behind the fight, cross-fading from the old one. */
  setBackdrop(texture: Texture, instant = false) {
    if (instant || this.backdrop.texture === Texture.EMPTY) {
      this.backdrop.texture = texture;
      this.fade = 1;
    } else {
      this.incoming.texture = texture;
      this.fade = 0;
    }
    this.resize();
  }

  /** Adds camera shake; 1 is a death, 0.2 an ordinary kick. */
  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Kicks the camera zoom, which then settles back. */
  zoomPunch(amount: number) {
    this.punch = Math.min(0.12, this.punch + amount);
  }

  private crossfade(dt: number) {
    if (this.fade >= 1) return;
    this.fade = Math.min(1, this.fade + dt / 0.6);
    this.incoming.alpha = this.fade;
    if (this.fade < 1) return;
    this.backdrop.texture = this.incoming.texture;
    this.incoming.alpha = 0;
    this.fitBackdrop(this.backdrop);
  }

  /**
   * Draws fewer pixels once most frames have run late twice in a row, so a
   * phone that cannot keep up keeps the beat instead. Never below one pixel
   * per CSS pixel, and never back up: flipping densities is worse than soft.
   */
  private govern() {
    const pace = this.pace;
    const took = this.app.ticker.deltaMS / 1000;
    pace.time += Math.min(took, 0.1);
    pace.frames += 1;
    if (took > LATE) pace.late += 1;
    if (pace.time < WATCH) return;
    this.strikes = pace.late > pace.frames * 0.6 ? this.strikes + 1 : 0;
    this.pace = { time: 0, frames: 0, late: 0 };
    const renderer = this.app.renderer;
    if (this.strikes < 2 || renderer.resolution <= 1) return;
    this.strikes = 0;
    const { width, height } = this.app.screen;
    renderer.resize(width, height, Math.max(1, renderer.resolution - GIVE));
  }

  /** Settles shake and zoom and places the world for this frame. */
  frame(dt: number) {
    this.govern();
    this.clock += dt;
    this.crossfade(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.punch *= Math.exp(-dt * 9);
    const power = this.trauma * this.trauma * 22 * this.layout.zoom;
    const dx = Math.sin(this.clock * 71) * power;
    const dy = Math.cos(this.clock * 89) * power * 0.7;
    const { cx, ground, zoom, width } = this.layout;
    this.world.scale.set(zoom * (1 + this.punch));
    this.world.position.set(cx + dx, ground + dy);
    this.world.rotation = Math.sin(this.clock * 53) * power * 0.0004;
    this.backdrop.x = width / 2 + dx * 0.5;
    this.incoming.x = this.backdrop.x;
  }

  /** Tears down the renderer and removes the canvas. */
  dispose() {
    if (this.gone) return;
    this.gone = true;
    if (this.ready) this.app.destroy(true, { children: true });
  }
}
