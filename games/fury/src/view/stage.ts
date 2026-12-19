import { STEP } from '../sim/tuning';
import type { FuryState } from '../sim/types/types';
import { ease, type ViewportInfo } from '../../../../packages/core/src/index';
import { furyControls, type FuryPadLayout } from '../controls';
import { Container, Graphics } from 'pixi.js';
import type { RenderHost } from '../../../../packages/render/src/index';
import type { FuryArt } from './art';
import { TornSky } from './fx/torn-sky';
import { WingedShoe } from './headliners/winged-shoe';
import { SHOE_SHEET } from './pictures';
import { Scenery } from './arena/parallax';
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

// Fast debris needs a small overscan beyond the peak of the recoil.
const CULL_MARGIN = 22;
const KICK_SHAKE = 16;
const RECOIL = 0.22;
const ROLL = 0.0004;

/**
 * Whether a freely rotating particle might touch the canvas, even at full camera shake.
 * A punch only zooms in. The smallest possible projection of its centre on either axis
 * is bounded by cos(a) >= 1 - a²/2 and |sin(a)| <= |a| for the largest roll a.
 * @hot
 */
export function particleInSight(
  layout: Layout,
  x: number,
  y: number,
  size: number,
) {
  const roll = CULL_MARGIN * layout.zoom * ROLL;
  const projection = 1 - (roll * roll) / 2;
  const extra = CULL_MARGIN + size;
  const across = Math.abs(x);
  return (
    across * projection <= layout.span + extra + Math.abs(y) * roll &&
    -y * projection <= layout.ground / layout.zoom + extra + across * roll
  );
}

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

/**
 * The orchestra plays every sim tick. Let the actors keep up even when physics caps dt.
 * Half a tick places exact cue boundaries between two samples despite clock roundoff.
 */
export function curtainDelta(s: FuryState, age: number, dt: number) {
  if (s.phase !== 'clear' || dt === 0) return dt;
  return Math.max(0, s.time - s.since + STEP * 0.5 - age);
}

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
  /** The detonation tears through the set, leaving the actors in front of the hole. */
  readonly scene = new Container({ label: 'paper set' });
  readonly fight = new Container({ label: 'ringside' });
  /** The world's painting and its parallax layers, behind everything else. */
  readonly scenery: Scenery;
  private readonly shade = new Graphics();
  /** Screen-space effects between the painting and the world. */
  readonly air = new Container();
  private readonly set = new Container();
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
  /** World-space beams drawn above the blood on the glass, below the controls. */
  readonly overhead = this.screen.addChild(new Container());
  readonly labels = new Container();
  layout: Layout;
  private impact = 0;
  private impactAt = -1;
  private punch = 0;
  private closeAt = -2;
  private readonly paper: TornSky;
  private shoe: WingedShoe | null = null;
  private solo?: { view: Container; place: Container };
  private subject = 0;
  private contactY = 0;
  private stop = 0;
  private clock = 0;

  /** Builds the layer tree under `host`'s root, laid out on a `width` × `height` CSS px canvas. */
  constructor(host: StageHost, view: ViewportInfo, art: FuryArt) {
    // The stage survives a canvas replacement. The screen rectangle belongs to the renderer.
    const attach = () => {
      host.renderer.background.color = BACKGROUND;
      this.scene.filterArea = host.renderer.screen;
    };
    attach();
    this.scenery = new Scenery(host, art);
    this.actors.sortableChildren = true;
    this.set.addChild(this.back, this.terrain, this.floor, this.decor);
    this.world.addChild(this.actors, this.fx);
    this.scene.addChild(this.scenery.view, this.air, this.set);
    this.paper = host.scope('level').own(new TornSky());
    this.fight.addChild(this.paper.view, this.world, this.shade);
    if (art.ready(SHOE_SHEET)) this.mountShoe(art);
    this.layout = fitLayout(view);
    this.place();
    host.stage.addChild(this.scene, this.fight, this.screen);
    this.detach = host.on('recreated', attach);
  }

  private mountShoe(art: FuryArt) {
    this.shoe = new WingedShoe(art);
    this.fight.addChildAt(this.shoe, this.fight.getChildIndex(this.shade));
  }

  /** Reserve the original depth even when a rail guest leaves during the knockout. */
  finishSpecial(view: Container) {
    if (this.solo || !this.shoe) return;
    const place = new Container({ visible: false });
    this.decor.addChildAt(place, this.decor.getChildIndex(view));
    this.world.addChildAt(view, this.world.getChildIndex(this.actors));
    this.solo = { view, place };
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

  /** A strike, its victims and the resulting debris share a single recoil. */
  shake(amount: number) {
    const hit = Math.min(1, amount);
    if (this.clock - this.impactAt < RECOIL && this.impact >= hit) return;
    this.impact = hit;
    this.impactAt = this.clock;
  }

  /** A pile-up cannot compound the zoom while a special is playing. */
  zoomPunch(amount: number) {
    this.punch = Math.max(this.punch, Math.min(0.085, amount * 0.8));
  }

  /** Frame the finishing blow. Two simultaneous knockouts share the centre. */
  closeUp(x: number, y: number, stop: number) {
    const first = this.clock - this.closeAt >= 0.2;
    this.subject = first ? x : 0;
    this.contactY = first ? y : (y + this.contactY) * 0.5;
    this.stop = stop;
    this.closeAt = this.clock;
    this.punch = 0;
    return first;
  }

  /** The set disappears behind the paper. Only the acts in progress follow the fighters through. */
  finishTrick(stunts: Container, kittens?: Container) {
    if (!this.shoe) return;
    let depth = this.world.getChildIndex(this.actors);
    while (stunts.children.length)
      this.world.addChildAt(stunts.removeChildAt(0), depth++);
    if (kittens) this.world.addChildAt(kittens, depth);
  }

  /** Seconds on the same clock as the departing actors, including any held contact. */
  get closingAge() {
    return this.clock - this.closeAt;
  }

  private finale(age: number) {
    if (this.solo && !this.solo.view.visible) {
      const { view, place } = this.solo;
      this.decor.addChildAt(view, this.decor.getChildIndex(place));
      place.destroy();
      this.solo = undefined;
    }
    if (!this.shoe) return;
    if (age >= 1.5 && !this.shoe.visible && !this.paper.view.visible) return;
    const { layout, world } = this;
    const x = world.x + this.subject * world.scale.x;
    const y = world.y + this.contactY * world.scale.y;
    this.scene.visible = !this.paper.pose(
      age,
      layout.width,
      layout.play,
      x,
      y,
      this.stop,
    );
    this.shoe.pose(age, layout, x, y, this.stop);
    this.labels.alpha =
      1 - ease.smoothstep(age / 0.18) + ease.smoothstep((age - 1.12) / 0.3);
  }

  private followCamera(layer: Container) {
    layer.scale.copyFrom(this.world.scale);
    layer.position.copyFrom(this.world.position);
    layer.rotation = this.world.rotation;
  }

  /** Settles camera shake and zoom over the track's current scroll in world units. */
  frame(dt: number, scroll: number) {
    this.clock += dt;
    const recoil = Math.min(1, (this.clock - this.impactAt) / RECOIL);
    const envelope = (1 - recoil) * (1 - recoil);
    this.punch *= Math.exp(-dt * 9);
    const age = this.closingAge;
    const lock = 1 - ease.smoothstep((age - 0.52) / 0.53);
    const travel = ease.outCubic(age / 0.19) * lock;
    const power =
      this.impact *
      (0.42 + this.impact * 0.58) *
      envelope *
      KICK_SHAKE *
      this.layout.zoom *
      (1 - 0.67 * lock);
    const dx = Math.sin(recoil * Math.PI * 3) * power;
    const dy = Math.sin(recoil * Math.PI * 4) * power * 0.7;
    const { cx, ground, zoom, span } = this.layout;
    const push = travel * (span < 360 ? 0.09 : 0.16);
    const pan = Math.max(-span, Math.min(span, this.subject)) * push * zoom;
    this.world.scale.set(zoom * (1 + this.punch + push));
    this.world.position.set(cx + dx - pan, ground + dy + push * zoom * 76);
    this.world.rotation =
      power > 0 ? Math.sin(recoil * Math.PI * 2) * power * ROLL : 0;
    this.followCamera(this.set);
    if (this.overhead.children.length) this.followCamera(this.overhead);
    this.finale(age);
    return this.scenery.frame(dt, scroll, dx * 0.5);
  }

  /** Takes the layers off the renderer's root and frees them; the renderer stays. */
  dispose() {
    this.detach();
    this.scenery.dispose();
    // With an options object Pixi only frees a Graphics context when explicitly asked.
    this.scene.destroy({ children: true, context: true });
    this.fight.destroy({ children: true, context: true });
    this.screen.destroy({ children: true, context: true });
  }
}

// The pony's face owns the centre. Leave the death count legible at the left.
function waveLabels(layout: Layout, x: number, speaking: boolean) {
  const { board, sky, ground, zoom, cx, ui } = layout;
  const west = x < cx;
  const right = west ? cx - sky.gap : board.right;
  let left = west ? board.left : cx + sky.gap;
  let top =
    (speaking ? Math.max(sky.bottom, board.bottom) : board.bottom) + 3 * ui;
  let bottom = ground - 108 * zoom;
  if (west && !sky.stack) left += 180 * sky.signScale;
  if (west && sky.stack) {
    const above = sky.signTop - 5 * sky.signScale;
    const below = sky.signTop + 108 * sky.signScale + 3 * ui;
    bottom = ground - 96 * zoom;
    if (above - top > bottom - below) bottom = above;
    else top = Math.max(top, below);
  }
  return { left, right, top, bottom };
}

/** Region left to impact lettering by the live bill and the fighters. */
export type HitLabelRoom =
  | 'wave'
  | 'below'
  | 'boss'
  | 'wings'
  | 'hidden'
  | 'orbital';

function boutLabels(layout: Layout, west: boolean, speaking: boolean) {
  const { board, ui, sky, cx } = layout;
  const { ring, bout } = sky;
  const { top, bottom } = ring;
  // On a short screen the biggest heads cross the inner ends of their
  // armour. Use the vacant card for the grades whenever it falls quiet.
  if (board.split && !speaking) {
    const left = west ? bout.left : cx + 2 * ui;
    const right = west ? cx - 2 * ui : bout.right;
    return { left, right, top, bottom };
  }
  const left = west ? ring.outerLeft : ring.right + 4 * ui;
  const right = west ? ring.left - 4 * ui : ring.outerRight;
  return { left, right, top, bottom };
}

// The satellite takes the roof. Leave its operator, the switch and the egg clear.
function broadcastLabels(layout: Layout, west: boolean) {
  const { ground, zoom, board, sky, cx, ui } = layout;
  const gap = 140 * zoom;
  const left = west ? board.left : cx + gap;
  const right = west ? cx - gap : board.right;
  const bottom = ground - 18 * zoom;
  const desk = Math.max(board.bottom, sky.bottom) + 132 * zoom;
  const top = Math.min(bottom - 40 * ui, Math.max(ground - 132 * zoom, desk));
  const payHeight = Math.min(23 * ui, (bottom - top) * 0.35);
  return { left, right, top, bottom, boss: false, payTop: top, payHeight };
}

/** Grade and takings share one wing. Neither may stray into the return flight. */
export function hitLabelArea(layout: Layout, x: number, room: HitLabelRoom) {
  const { ui, cx, sky, board } = layout;
  const west = x < cx;
  if (room === 'orbital') return broadcastLabels(layout, west);
  const boss = room === 'boss' || room === 'wings';
  const box = boss
    ? boutLabels(layout, west, room === 'wings')
    : waveLabels(layout, x, room === 'below');
  let payTop = box.top;
  let payHeight = Math.min(30 * ui, (box.bottom - box.top) * 0.45);
  // In waves the price still fits above the sign when the cry goes below.
  if (!boss && west && sky.stack) {
    const high =
      (room === 'below' ? Math.max(board.bottom, sky.bottom) : board.bottom) +
      3 * ui;
    const air = sky.signTop - 5 * sky.signScale - high;
    if (air >= 22 * ui) {
      payTop = high;
      payHeight = Math.min(air, 30 * ui);
    }
  }
  return { ...box, boss, payTop, payHeight };
}
