import type { ViewportInfo } from '../../../../packages/core/src/index';
import { furyControls, type FuryPadLayout } from '../controls';
import { Container, Graphics, type Texture } from 'pixi.js';
import type { RenderHost } from '../../../../packages/render/src/index';
import { Scenery, type SceneryTrack } from './arena/parallax';
import { fitScoreboard, fitSky } from './controls/scoreboard';

/** How the world maps onto the canvas, recomputed on every resize. */
export interface Layout extends FuryPadLayout {
  board: ReturnType<typeof fitScoreboard>;
  sky: ReturnType<typeof fitSky>;
  width: number;
  height: number;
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

/** Fits the playfield: a strip across a landscape screen, the top of a tall one. */
export function fitLayout(view: ViewportInfo): Layout {
  const { width, height } = view;
  const controls = furyControls(view);
  const { play, portrait } = controls;
  const zoom = Math.min(width / (portrait ? 580 : 760), play / 470);
  const ground = Math.round(
    Math.min(
      play * (portrait ? 0.83 : 0.76),
      controls.pads.L.y - 19 * controls.ui,
    ),
  );
  const board = fitScoreboard(view, controls.ui);
  const lane = ground - HEADROOM * zoom;
  return {
    width,
    height,
    ...controls,
    board,
    sky: fitSky(board, controls.ui, ground, zoom, lane, width / 2),
    zoom,
    cx: width / 2,
    ground,
    span: width / 2 / zoom,
    lane,
  };
}

/** What shows where nothing is drawn. */
const BACKGROUND = 0x120a12;

/** What the stage draws on: the page's render host, its root, its renderer, and the scopes, tier and passes the scenery uses. */
export type StageHost = Pick<
  RenderHost,
  'stage' | 'renderer' | 'scope' | 'quality' | 'passes' | 'on'
>;

/**
 * Fury's layers on the page's renderer. `world` is in sim units with the
 * pony at its origin and up as negative y; `screen` is in pixels.
 */
export class FuryStage {
  private readonly detach: () => void;
  /** The action under the buttons and lettering. */
  readonly scene = new Container();
  /** The world's painting and its parallax layers, behind everything else. */
  private readonly scenery: Scenery;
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
  layout: Layout;
  private trauma = 0;
  private punch = 0;
  private clock = 0;

  /** Builds the layer tree under `host`'s root, laid out on a `width` × `height` CSS px canvas. */
  constructor(host: StageHost, view: ViewportInfo) {
    // The stage survives a canvas replacement. The screen rectangle belongs to the renderer.
    const attach = () => {
      host.renderer.background.color = BACKGROUND;
      this.scene.filterArea = host.renderer.screen;
    };
    attach();
    this.detach = host.on('recreated', attach);
    this.scenery = new Scenery(host);
    this.actors.sortableChildren = true;
    this.world.addChild(
      this.back,
      this.terrain,
      this.floor,
      this.decor,
      this.actors,
      this.fx,
    );
    this.scene.addChild(this.scenery.view, this.air, this.world, this.shade);
    host.stage.addChild(this.scene, this.screen);
    this.layout = fitLayout(view);
    this.place();
  }

  /** Keeps the painted buttons in sync with hit testing after rotation and inset changes. */
  resize(view: ViewportInfo) {
    this.layout = fitLayout(view);
    this.place();
  }

  private place() {
    this.scenery.resize(this.layout);
    const { width, height, play } = this.layout;
    this.shade
      .clear()
      .rect(0, play, width, Math.max(0, height - play))
      .fill(0x150c16);
  }

  /**
   * Swaps the painting behind the fight and its layers for the world the
   * track is dressed as by the next frame, cross-fading from the old one.
   */
  setBackdrop(texture: Texture, instant = false) {
    this.scenery.show(texture, instant);
  }

  /** Adds camera shake; 1 is a death, 0.2 an ordinary kick. */
  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Kicks the camera zoom, which then settles back. */
  zoomPunch(amount: number) {
    this.punch = Math.min(0.12, this.punch + amount);
  }

  /** Settles shake and zoom and places the world and the scenery for this frame, the track rolled as `track` says. */
  frame(dt: number, track: SceneryTrack) {
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.punch *= Math.exp(-dt * 9);
    const power = this.trauma * this.trauma * 22 * this.layout.zoom;
    const dx = Math.sin(this.clock * 71) * power;
    const dy = Math.cos(this.clock * 89) * power * 0.7;
    const { cx, ground, zoom } = this.layout;
    this.world.scale.set(zoom * (1 + this.punch));
    this.world.position.set(cx + dx, ground + dy);
    this.world.rotation = Math.sin(this.clock * 53) * power * 0.0004;
    return this.scenery.frame(dt, track, dx * 0.5);
  }

  /** Takes the layers off the renderer's root and frees them; the renderer stays. */
  dispose() {
    this.detach();
    this.scenery.dispose();
    // With an options object Pixi only frees a Graphics context when explicitly asked.
    this.scene.destroy({ children: true, context: true });
    this.screen.destroy({ children: true, context: true });
  }
}
