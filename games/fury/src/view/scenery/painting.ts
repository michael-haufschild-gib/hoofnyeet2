import { CLIMATE } from '../../content/climate';
import type { ClimateWorks } from './climate/factory';
import type { RidgeFrame } from './showground/ridge';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Tier } from '../../../../../packages/core/src/index';
import { realmArt, WAVES } from '../../sim/content/realms';
import { specialCharge } from '../../sim/combat/charge';
import { specialCost } from '../../sim/types/special';
import type { ActorId } from '../../sim/content/roster';
import type { Venue } from '../../sim/content/venues';
import type { FuryEvent, FuryState, Phase, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Layout } from '../controls/layout';
import { composePicture } from './composition';
import { sceneryCast } from './booking';
import { rollReturnVenue } from './venues/framing';
import type { Showground } from './showground/showground';
import { FarmWinds } from './sky';
import { powerStrokes } from './strokes';
import { Windmill } from './windmill';

class Landscape {
  readonly image: Sprite;
  readonly front = new Container();
  readonly details;
  private cutoff = 1;
  readonly depths;

  constructor(picture: Texture, art: FuryArt, scene: Venue) {
    this.image = new Sprite(picture);
    this.image.anchor.set(0.5, 1);
    const cast = sceneryCast(scene.level);
    this.depths =
      cast && scene.id === 'flume'
        ? new cast.SunkenFlume(picture, art.get(realmArt('reef')), scene)
        : null;
    if (this.depths) this.front.addChild(this.depths.view);
    this.details = cast ? cast.dress(scene, art, picture) : new Windmill(art);
    if (this.details) this.front.addChild(this.details.view);
  }

  fit(
    scale: number,
    top: number,
    visible: number,
    lane: number,
    focus: number,
  ) {
    const { width, height } = this.image.texture;
    const unit = Math.abs(scale);
    this.image.scale.set(scale, unit);
    this.image.y = top + height * unit;
    this.front.scale.copyFrom(this.image.scale);
    this.front.y = top;
    this.cutoff = (lane - top) / (height * unit);
    this.depths?.fit(-top / (height * unit), this.cutoff);
    const rig = this.details;
    if (!rig) return;
    if (rig instanceof Windmill) rig.fit(width, height, visible, lane / unit);
    if ('headland' in rig) rig.headland?.fit(this.front, visible);
    const horizon = top / (height * unit);
    if ('serve' in rig) rig.fitSky(horizon, visible, focus);
    else if ('fitSky' in rig) rig.fitSky(horizon, visible);
  }

  get midway() {
    const rig = this.details;
    return rig && 'partSea' in rig ? rig : null;
  }

  get responsive() {
    const rig = this.details;
    return rig && 'wreck' in rig ? rig : null;
  }

  /** Moving the whole assembly keeps the parts registered to the paint throughout a trip. @hot */
  place(x: number, seen: boolean, time: number, tier: Tier, fade: number) {
    this.front.visible = seen;
    if (!seen) {
      this.image.visible = false;
      return;
    }
    this.image.x = x;
    this.image.visible = !this.depths?.frame(Math.max(0, time - fade));
    if (!this.details) return;
    this.front.x = x - (this.image.texture.width * this.image.scale.x) / 2;
    this.details.frame(time, tier, this.cutoff, fade);
  }
}

/** A continuous strip of scenery. Clouds pass between the mountains and the windmill. */
export class Painting {
  readonly view = new Container({ label: 'painting' });
  readonly wind: FarmWinds | null;
  readonly racket: Showground | null;
  readonly works: ClimateWorks | null;
  private readonly main: Landscape;
  private readonly mirror: Landscape;
  private readonly scene: Venue;
  private readonly fade: number;
  private span = 1;
  private pan = 0;
  private centre = 0;
  private margin = 0;
  private time = 0;
  private wrecked = false;
  private readonly tide;

  /** The neighbour on the far side of the seam never supplies another wheel. */
  get mill() {
    return this.main.details instanceof Windmill ? this.main.details : null;
  }

  /** A short screen can see the mirror while the main strip is parked. */
  get flumeFlooded() {
    return this.main.depths?.flooded || this.mirror.depths?.flooded;
  }

  constructor(picture: Texture, art: FuryArt, venue: Venue, fade: number) {
    this.scene = venue;
    this.fade = fade;
    this.main = new Landscape(picture, art, this.scene);
    this.mirror = new Landscape(picture, art, this.scene);
    this.view.addChild(this.main.image, this.mirror.image);
    this.tide = this.main.midway?.partSea(picture);
    if (this.tide) this.view.addChild(this.tide.view);
    this.wind = venue.level === 1 ? new FarmWinds(art) : null;
    if (this.wind) this.view.addChild(this.wind.view);
    this.view.addChild(this.main.front, this.mirror.front);
    const cast = sceneryCast(venue.level);
    this.works =
      cast && venue.level === CLIMATE.level ? new cast.ClimateWorks(art) : null;
    if (this.works) this.view.addChild(this.works.view);
    this.racket = cast?.showground(venue, art) ?? null;
    if (this.racket) this.view.addChild(this.racket.view);
    if (this.tide) this.view.addChild(this.tide.divers);
  }

  /** Sink the foot of each image into the track. Refitting leaves motion on its original timeline. */
  fit(width: number, ground: number, lane: number) {
    const { span, top, pan } = composePicture(
      this.scene.id,
      width,
      ground,
      lane,
      this.scene.level,
    );
    this.span = span;
    this.pan = pan;
    this.tide?.fit(width, ground, lane, pan, span);
    const scale = span / this.main.image.texture.width;
    this.centre = width / 2;
    this.margin = (width + span) / 2 + 0.02 * width;
    const focus = 0.5 - pan / span;
    this.main.fit(scale, top, width / span, lane, focus);
    this.mirror.fit(-scale, top, width / span, lane, focus);
    this.wind?.fit(width, span, top, lane);
    this.works?.fit(width, ground, lane);
    this.racket?.fit(width, ground, lane);
  }

  /** Keep simultaneous legs separate from the strikes of an ongoing act. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    if (!events.length || this.mill) return;
    if (s.phase === 'clear') this.crown(s);
    powerStrokes(this, s.time, events);
    for (const ev of events) {
      if (ev.type === 'phase') this.serve(ev.phase);
      if (ev.type === 'kick' && ev.d > 0) this.connect(s, ev.side);
    }
  }

  // A returned shot can wound the boss and finish the fight between draws.
  private connect(s: FuryState, side: Side) {
    if (!this.wrecked && (holdsBank(s) || stageDamage(s))) this.wreck();
    this.kick(side);
  }

  private serve(phase: Phase) {
    const a = this.main.details;
    const b = this.mirror.details;
    if (a && 'serve' in a) a.serve(this.time, phase);
    if (b && 'serve' in b) b.serve(this.time, phase);
  }

  // Catch the actual clear even if a skipped draw goes straight to travel.
  private crown(s: FuryState, layout?: Layout) {
    if (s.stop !== 199 || this.scene.level !== 32) return;
    const freed = s.phase === 'clear' ? this.time - this.fade : undefined;
    this.main.midway?.dome?.reign(freed, layout);
    this.mirror.midway?.dome?.reign(freed, layout);
  }

  /** Even the first blow can advance the machine it breaks. */
  strike(side: Side) {
    if (!this.wrecked) this.wreck();
    this.kick(side);
  }

  /** A leg that connects at both ends of the screen still moves the set only once. */
  kick(side: Side) {
    this.works?.kick(this.time, side);
    this.racket?.kick(this.time, side);
    this.main.responsive?.kick(this.time, side);
    this.mirror.responsive?.kick(this.time, side);
  }

  /** Raise the entire station together on short screens, leaving paint behind the lower keys. */
  private frameBelt(layout?: Layout) {
    if (!layout?.roof) return 0;
    const { ground, roof, play, sky, board, ui } = layout;
    const edge = board.split ? ground : sky.bout.top;
    const paint = ground + roof - this.main.front.y;
    const lip = (470 * this.span) / 1536;
    return Math.max(0, Math.min(paint - play - 2, paint - lip - edge + 3 * ui));
  }

  /** An empty move leaves the backdrop intact. A cover that saved the pony counts. */
  react(s: FuryState, layout?: Layout) {
    this.crown(s, layout);
    if (this.scene.level === 29) {
      const beltAge = layout?.beltAge;
      this.view.y = this.frameBelt(layout);
      const a = this.main.midway;
      const b = this.mirror.midway;
      if (a) a.beltAge = beltAge;
      if (b) b.beltAge = beltAge;
    }
    if (s.phase === 'clear') this.tide?.lastWash(s, layout);
    if (this.wrecked || !(this.racket || this.main.responsive)) return;
    if (stageDamage(s)) this.wreck();
  }

  private wreck() {
    if (!(this.racket || this.main.responsive)) return;
    this.wrecked = true;
    this.racket?.wreck(this.time);
    this.main.responsive?.wreck(this.time);
    this.mirror.responsive?.wreck(this.time);
  }

  /** Only one copy of the reef supplies a seal for the throne, even across a seam. */
  rivals(
    s: FuryState,
    find: (uid: number) => Container | null,
    world: Container,
    crowd: RidgeFrame['crowd'],
  ) {
    this.works?.rivals(s, find);
    this.racket?.rivals(s, find, world, crowd);
    const rig = this.main.details;
    if (s.phase !== 'boss' || !rig || !('rival' in rig)) return;
    for (const e of s.enemies) {
      if (e.actor !== 'lobster') continue;
      const body = find(e.uid);
      if (body) rig.rival(e, body);
    }
  }

  /** Keep a headliner that caught a prop through its last motion. */
  finish(foe: ActorId, body: Container, world: Container) {
    const rig = this.main.details;
    if (rig && 'rival' in rig) return rig.finish(foe, body);
    return this.racket?.finish(foe, body, world);
  }

  /** A whole period is two paintings so the joins match at both seams. @hot */
  place(shift: number, time: number, tier: Tier) {
    const period = this.span * 2;
    this.time = time;
    const offset = rollReturnVenue(shift, this.pan, this.span, this.margin);
    const x = offset - Math.round(offset / period) * period;
    this.tide?.frame(time, this.fade);
    const other = x + (x > 0 ? -this.span : this.span);
    this.main.place(
      this.centre + x,
      Math.abs(x) <= this.margin,
      time,
      tier,
      this.fade,
    );
    this.mirror.place(
      this.centre + other,
      Math.abs(other) < this.margin,
      time,
      tier,
      this.fade,
    );
    this.wind?.frame(time, shift);
    this.works?.frame(shift, time, this.fade, tier);
    this.racket?.frame(shift, time, this.fade);
  }
}

// The last kill advances the wave and enters the lull before we receive its kick.
function holdsBank(s: FuryState) {
  const closing = s.phase === 'lull' && s.wave === WAVES && s.since === s.time;
  return (
    (closing || (s.phase === 'wave' && s.wave === WAVES - 1)) &&
    specialCharge(s) === specialCost(s.stop)
  );
}

function stageDamage(s: FuryState) {
  // Only redeemed performances enter this stop's bill, including a guard save.
  if (s.meter.scored?.length) return true;
  const then = s.checkpoint.tally;
  if (s.tally.lastSpecial?.atHit !== then.lastSpecial?.atHit) return true;
  if (s.tally.bosses > then.bosses) return true;
  if (s.phase !== 'boss') return false;
  for (const foe of s.enemies)
    if (foe.kind === 'boss' && foe.hp < foe.maxHp) return true;
  return false;
}
