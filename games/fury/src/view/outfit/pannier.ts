import { Container } from 'pixi.js';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { onFoot, type Fitting } from '../../content/outfit';
import type { Dressed, Pin } from './pins';

function dangling(pin: Pin) {
  return (
    pin.id !== 'lifering' &&
    pin.id !== 'udder' &&
    pin.id !== 'ghostly' &&
    (pin.page === 'tack' || pin.page === 'saddlebag')
  );
}

const CALLS: Partial<Record<FuryEvent['type'], Fitting>> = {
  revive: 'defib',
  piano: 'piano',
  trick: 'confetti',
  coins: 'magnet',
  armed: 'pepper',
  rank: 'jury',
};

// A piano can also cause an explosion, drop coins and arm AUTO on the same tick.
const PRIORITY: Partial<Record<Fitting, number>> = {
  magnet: 0,
  aftershock: 0,
  honey: 1,
  teapot: 1,
  valve: 1,
  pepper: 1,
  confetti: 2,
  blackhole: 4,
  defib: 4,
};

function takesClasp(next: Pin, worn: Pin, age: number) {
  const rank = PRIORITY[next.id] ?? 3;
  // Coins arrive on almost every kill. Give an echo its own turn between showers.
  if (rank === 0) return age >= (next === worn ? 3 : 2);
  if (age >= 0.49) return true;
  return next !== worn && rank >= (PRIORITY[worn.id] ?? 3);
}

/** A compact case leaves the bend of the belly visible even after a long campaign. */
function straps(view: Container, art: FuryArt) {
  const shoulder = stuntProp(art, 'tack', view, 9, 38, 'surcingle');
  shoulder.width = 15;
  shoulder.position.set(-9, -3);
  shoulder.rotation = -0.12;
  const bag = stuntProp(art, 'tack', view, 8, 24, 'leather');
  bag.width = 29;
  bag.position.set(-9, 2);
  return view.addChild(new Container({ label: 'girth' }));
}

/** Each passive has its own piece. The newest purchase rides outside until a perk takes effect. */
export class Pannier {
  private readonly worn: Dressed;
  private readonly belt = new Container({ label: 'saddlebags' });
  private badge?: Pin;
  private shownAt = -3;
  private spent = false;
  private stretch = 0;

  constructor(
    w: Dressed,
    list: Pin[],
    art: FuryArt,
    torso: Container,
    tail: Container,
  ) {
    this.worn = w;
    if (w.lifering) w.lifering.fit(torso, -2, 9, 53, 0.39, 0.53).height = 39;
    w.udder?.fit(torso, 1, 19, 32, 0.5, -0.045);
    w.ghostly?.fit(tail, -10, w.tailwind ? 16 : -8, 36, 0.75, 0.48);
    const cargo = list.filter(dangling);
    const newest = cargo.at(-1);
    if (!newest) return;
    this.badge = newest;
    torso.addChild(this.belt);
    const row = straps(this.belt, art);
    for (const pin of cargo) pin.fit(row, -10, 7, 26).visible = pin === newest;
  }

  private fire(pin: Pin | undefined, time: number) {
    if (!pin) return;
    const old = this.badge;
    if (old && dangling(pin)) {
      if (!takesClasp(pin, old, time - this.shownAt)) return;
      if (old !== pin) {
        old.part.visible = false;
        pin.part.visible = true;
        this.badge = pin;
      }
      this.shownAt = time;
    }
    pin.fire(time);
  }

  /** Only the first wound opens the pocket singularity. Honey runs out after four extensions. */
  private gains(s: FuryState) {
    if (s.pony.blackholeUsed && !this.spent)
      this.fire(this.worn.blackhole, s.time);
    if (s.meter.stretch > this.stretch) this.fire(this.worn.honey, s.time);
    this.spent = s.pony.blackholeUsed;
    this.stretch = s.meter.stretch;
  }

  /** Only blasts that scheduled another detonation deserve the charge. */
  private echo(s: FuryState, x: number) {
    if (!this.worn.aftershock) return;
    for (const strike of s.strikes)
      if (strike.echo && strike.side * strike.d === x)
        return this.fire(this.worn.aftershock, s.time);
  }

  private moves(s: FuryState, ev: FuryEvent) {
    switch (ev.type) {
      case 'hurt':
      case 'kick':
        this.gains(s);
        break;
      case 'phase':
        this.spent = s.pony.blackholeUsed;
        this.stretch = s.meter.stretch;
        if (ev.phase === 'pick' && s.offer.length > 3)
          this.fire(this.worn.discount, s.time);
        break;
      case 'rampage':
        this.stretch = s.meter.stretch;
        // The wedding veil can start a wave already raging.
        if (ev.on && s.time > s.since) this.fire(this.worn.teapot, s.time);
        break;
      case 'blast':
        this.echo(s, ev.x);
    }
  }

  /** Some passive perks modify an existing award without raising their own proc. */
  cue(s: FuryState, ev: FuryEvent) {
    if (ev.type === 'proc') {
      if (!onFoot(ev.perk)) this.fire(this.worn[ev.perk], s.time);
      return;
    }
    if (!this.badge) return;
    const id = CALLS[ev.type];
    if (id) this.fire(this.worn[id], s.time);
    else this.moves(s, ev);
  }

  private bob(time: number, kick: number, swing: number) {
    const { ghostly, udder, lifering } = this.worn;
    if (ghostly) {
      const ghost = ghostly.view;
      ghost.rotation = 0.17 * Math.sin(time * 4.7) + 0.18 * kick;
      ghostly.part.y = Math.sin(time * 4) * 4 + ghostly.force * 13;
      ghostly.part.x = kick * -9 - ghostly.force * 21;
      ghost.alpha = 0.84;
    }
    if (udder) {
      udder.view.rotation =
        kick * 0.38 + Math.sin(time * 5) * 0.06 - swing * 0.55;
      udder.view.scale.y = 1 + udder.force * 0.47 - 0.13 * kick + 0.23 * swing;
    }
    if (lifering) {
      lifering.view.rotation =
        0.06 +
        Math.sin(time * 5.57) * 0.031 +
        lifering.force * 0.17 +
        swing * 0.19;
      lifering.view.scale.y = 1 - 0.24 * kick + lifering.force * 0.38;
    }
  }

  /** The pressure gauge tilts with the charge and the singularity runs backwards. */
  private dial(pin: Pin, s: FuryState, time: number) {
    const { id, part, force } = pin;
    if (id === 'blackhole')
      part.rotation = -1.8 * time + (s.pony.blackholeUsed ? 1.38 * pin.age : 0);
    if (id === 'valve') part.rotation = (s.meter.meter - 0.71) * 0.93 + force;
    if (id === 'teapot')
      part.rotation =
        -s.meter.rage * 0.36 + Math.sin(time * 15) * s.meter.rage * 0.058;
    if (id === 'pepper') part.rotation = force * 0.45;
  }

  /** The charm follows the belt a moment after the hoof plants. @hot */
  pose(s: FuryState, time: number, kick: number, swing: number) {
    this.bob(time, kick, swing);
    const pin = this.badge;
    if (!pin) return;
    this.dial(pin, s, time);
    // Tuck above the kicking knee. A live charm drops clear of the saddle.
    this.belt.position.set(
      2 * kick + swing,
      -8 - 2 * kick + swing + 5 * pin.force,
    );
    this.belt.rotation = 0.049 * kick - 0.14 * swing;
    const sway = 0.064 * Math.sin(time * 6.1);
    pin.view.rotation =
      0.1 + sway + 0.21 * kick + pin.force * 0.46 - 0.34 * swing;
    pin.view.scale.set(1 + pin.force * 0.63);
    pin.part.y = -pin.force * 4 + swing * 2;
  }
}
