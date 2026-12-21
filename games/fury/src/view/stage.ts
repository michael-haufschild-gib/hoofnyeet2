import { STEP } from '../sim/tuning';
import { powerAvailable } from '../sim/types/footwork';
import type { FuryState, Side } from '../sim/types/types';
import {
  ease,
  type DeviceClass,
  type ViewportInfo,
} from '../../../../packages/core/src/index';
import { furyControls } from '../controls';
import { Container, type Filter, Graphics, Rectangle } from 'pixi.js';
import type { RenderHost } from '../../../../packages/render/src/index';
import type { FuryArt } from './art';
import { TornSky } from './fx/torn-sky';
import { WingedShoe } from './headliners/winged-shoe';
import { SHOE_SHEET } from './pictures';
import { Scenery } from './arena/parallax';
import { SHOULDER } from './arena/running-lane';
import { fightZoom, turnBelt } from './controls/gravity';
import type { Layout } from './controls/layout';
import { fitScoreboard, fitSky } from './controls/scoreboard';

export {
  hitLabelArea,
  type HitLabelRoom,
  type Layout,
} from './controls/layout';

/** World units above the ground that the fighters' heads reach. */
export const HEADROOM = 170;

// Fast debris needs a small overscan beyond the peak of the recoil.
const CULL_MARGIN = 22;
const KICK_SHAKE = 16;
const RECOIL = 0.22;
const ROLL = 0.0004;
const MAX_PUSH = 0.16;
const PUSH_Y = 76;

// The opaque strip starts 11 units above ground. At these sizes even the
// far corner rolls by <8 units. Keep all downward shake and pan plus two
// CSS pixels for the blur footprint and outward rounding.
function backdropHeight({ play, ground, width, zoom }: Layout, r: number) {
  if (
    !(r >= 1 && r <= 2) ||
    width > 1920 ||
    zoom < 0.4 ||
    zoom > 2.5 ||
    play - ground > 300 * zoom
  )
    return play;
  const down = Math.ceil(KICK_SHAKE * 0.7 + MAX_PUSH * PUSH_Y);
  const cut = Math.ceil(ground + down * zoom + 2);
  // Stay in the original Pixi pool bucket even when the Belt flips back.
  const half = 2 ** (Math.ceil(Math.log2(Math.ceil(play * r))) - 1);
  return Math.min(play, Math.max(cut, Math.ceil((half + 1) / r)));
}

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
export function fitLayout(
  view: ViewportInfo,
  device: DeviceClass = 'mobile',
  power = true,
): Layout {
  const { width, height } = view;
  const controls = furyControls(view, device, power);
  const { play, portrait } = controls;
  const zoom = fightZoom(width, portrait, play);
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
    roof: 0,
    beltAge: undefined,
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
  private readonly device: DeviceClass;
  private readonly host: StageHost;
  private viewport: ViewportInfo;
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
  private readonly distance = new Container({ label: 'distant scenery' });
  private readonly field = new Rectangle();
  private fieldResolution = 0;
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
  /** The final knockout tears this sheet between scenery and fighters. */
  readonly paper: TornSky;
  private shoe: WingedShoe | null = null;
  private solo?: { view: Container; place: Container };
  private subject = 0;
  private contactY = 0;
  private stop = 0;
  private pressSide: Side | 0 = 0;
  private clock = 0;

  /** Builds the layer tree under `host`'s root, laid out on a `width` × `height` CSS px canvas. */
  constructor(
    host: StageHost,
    view: ViewportInfo,
    art: FuryArt,
    device: DeviceClass = 'mobile',
    stop?: number,
  ) {
    this.viewport = view;
    this.device = device;
    this.host = host;
    // The stage survives a canvas replacement. The screen rectangle belongs to the renderer.
    const attach = () => {
      host.renderer.background.color = BACKGROUND;
      this.scene.filterArea = host.renderer.screen;
      this.field.height = this.layout.play;
      this.fieldResolution = 0;
    };
    this.scenery = new Scenery(host, art);
    this.actors.sortableChildren = true;
    this.set.addChild(this.terrain, this.floor, this.decor);
    this.distance.addChild(this.scenery.view, this.air, this.back);
    this.world.addChild(this.actors, this.fx);
    this.scene.addChild(this.distance, this.set);
    this.paper = host.scope('level').own(new TornSky());
    this.fight.addChild(this.paper.view, this.world, this.shade);
    if (art.ready(SHOE_SHEET)) this.mountShoe(art);
    this.layout = fitLayout(
      view,
      this.device,
      stop === undefined || powerAvailable(stop),
    );
    attach();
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
    this.viewport = view;
    this.layout = fitLayout(view, this.device, this.layout.pads.P.w > 0);
    this.place();
  }

  /** Demolition joins the four slots into two pedals even on the first wreck. */
  controls(s: FuryState) {
    const power = s.phase === 'demolition' || powerAvailable(s.stop);
    if (power !== Boolean(this.layout.pads.P.w)) {
      const { pads } = furyControls(this.viewport, this.device, power);
      this.layout = { ...this.layout, pads };
    }
    return this.layout;
  }

  private place() {
    this.scenery.resize(this.layout);
    const { width, height, play } = this.layout;
    this.field.width = width;
    this.field.height = play;
    this.fieldResolution = 0;
    this.shade
      .clear()
      .rect(0, play, width, Math.max(0, height - play))
      .fill(0x150c16);
  }

  /** Keep the crowd one plane behind the racing surface and every live actor. */
  focusBackground(filter: Filter) {
    this.distance.filters = filter;
    this.distance.filterArea = this.field;
  }

  // Ground mounts at least two overlapping tiles before the first pose.
  private fitBackdrop() {
    const track = this.terrain.children[0];
    const resolution =
      this.layout.roof === 0 &&
      this.terrain.isRenderable &&
      this.terrain.alpha === 1 &&
      track?.isRenderable &&
      track.alpha === 1 &&
      track.y === -SHOULDER &&
      track.children.length >= 2
        ? this.host.renderer.resolution
        : 0;
    if (resolution === this.fieldResolution) return;
    this.fieldResolution = resolution;
    this.field.height = backdropHeight(this.layout, resolution);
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
  closeUp(x: number, y: number, stop: number, press: Side | 0 = 0) {
    const first = this.clock - this.closeAt >= 0.2;
    this.subject = first ? x : 0;
    this.contactY = first ? y : (y + this.contactY) * 0.5;
    this.stop = stop;
    this.pressSide = press;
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

  /** On a narrow stage the winning foot and the prize take opposite corners. */
  get pressCorner() {
    return this.layout.portrait ? this.pressSide : 0;
  }

  /** Seconds on the same clock as the departing actors, including any held contact. */
  get closingAge() {
    return this.clock - this.closeAt;
  }

  // The torn sky hides the painting. Keep the flues behind the split planet until both halves land.
  private frameFlues(age: number) {
    const painting = this.scenery.live;
    const works = painting?.works;
    if (!painting || !works) return;
    const flues = works.view;
    works.punch(age);
    if (this.paper.view.visible) {
      if (flues.parent !== this.fight)
        this.fight.addChildAt(flues, this.fight.getChildIndex(this.world));
    } else if (flues.parent === this.fight) painting.view.addChild(flues);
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
    this.frameFlues(age);
    this.shoe.pose(age, layout, x, y, this.stop, this.pressCorner);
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
    const push = travel * (span < 360 ? 0.09 : MAX_PUSH);
    const pan = Math.max(-span, Math.min(span, this.subject)) * push * zoom;
    this.world.scale.set(zoom * (1 + this.punch + push));
    this.world.position.set(cx + dx - pan, ground + dy + push * zoom * PUSH_Y);
    this.world.rotation =
      power > 0 ? Math.sin(recoil * Math.PI * 2) * power * ROLL : 0;
    turnBelt(this.layout, this.world, this.scenery.view, this.air);
    this.followCamera(this.back);
    this.followCamera(this.set);
    this.fitBackdrop();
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
