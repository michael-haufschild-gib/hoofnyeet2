import { ease } from '../../../../../packages/core/src/index';
import { actorDef } from '../../sim/content/roster';
import { venueAt } from '../../sim/content/venues';
import { DRIVE_SPEED } from '../../sim/tuning';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import { pictureOf } from '../gear/acts';
import type { Show } from '../show';

type Contact = Extract<FuryEvent, { type: 'stage' }>;

function prop(show: Show, cell: number, tall: number) {
  const picture = pictureOf(show.art.cutout('workshop', cell), tall);
  picture.label = 'machinery-' + cell;
  return picture;
}

/** Two fast opposing strokes, then it grins, drools and drops through the track. */
function press(show: Show, ev: Contact) {
  const x = ev.x,
    y = -ev.y - 50;
  const jaw = prop(show, 1, 110);
  const tongue = prop(show, 3, 52);
  const teeth = prop(show, 0, 110);
  show.machinery.play(0.58, jaw, (k) => {
    const close = ease.outCubic(k * 10);
    const down = ease.smoothstep((k - 0.55) / 0.45);
    jaw.position.set(x, y + 90 - 62 * close + 85 * down);
    jaw.rotation = 0.12 * (close - 1);
    jaw.alpha = 1 - down;
  });
  show.machinery.play(0.58, tongue, (k) => {
    const flex = ease.outCubic((k - 0.12) * 4);
    tongue.position.set(jaw.x - ev.side * 26 * flex, jaw.y - 17 + flex * 6);
    tongue.rotation = ev.side * Math.sin(k * 15) * 0.42;
    tongue.scale.set(-ev.side * 0.38 * flex, 0.25 + flex * 0.18);
    tongue.alpha = jaw.alpha * flex;
  });
  show.machinery.play(0.58, teeth, (k) => {
    const slam = ease.outCubic(k * 10);
    const spring = ease.smoothstep((k - 0.11) * 5);
    const sink = ease.smoothstep((k - 0.55) / 0.45);
    teeth.position.set(x, y - 130 + 96 * slam - 16 * spring + 133 * sink);
    teeth.rotation = ev.side * (spring - 0.4) * 0.24;
    teeth.alpha = 1 - sink;
  });
  show.stage.shake(0.21);
}

function feather(show: Show, ev: Contact, i: number) {
  const fluff = prop(show, 6, 24 + 12 * show.roll());
  const height = ev.action === 'lift' ? 170 : 73;
  const arc = height * (0.54 + show.roll());
  const start = -ev.y * (ev.action === 'lift' ? 0.2 : 1) - 20;
  const drift = i * 32 - 42;
  const angle = show.roll() * 6;
  show.machinery.play(0.45 + show.roll() * 0.45, fluff, (k) => {
    fluff.position.set(
      ev.x + drift * ease.outCubic(2 * k) + 12 * Math.sin(k * 8 + angle),
      start - 4 * k * (1 - k) * arc + 105 * k * k,
    );
    fluff.rotation = angle + k * drift * 0.14;
    fluff.alpha = Math.min(1, (1 - k) * 3);
  });
}

/** The grate is under the rider as it crests, irrespective of the initial camera width. */
function geyser(show: Show, ev: Contact) {
  const grate = prop(show, 4, 104);
  const spout = prop(show, 5, 195);
  show.machinery.play(0.56, grate, (k) => {
    grate.position.set(ev.x, 7);
    grate.scale.y = 0.4 * ease.outCubic(k * 12);
    grate.alpha = 1 - ease.smoothstep((k - 0.7) / 0.3);
  });
  spout.anchor.y = 0.92;
  show.machinery.play(0.47, spout, (k) => {
    const reach = 0.64 + ease.outCubic(k * 7) * 0.85;
    spout.position.set(ev.x, 2);
    spout.scale.set(ev.side * (0.59 + Math.sin(k * 20) * 0.14), reach);
    spout.rotation = -ev.side * (0.19 * k + 0.08);
    spout.alpha = 0.73 * (1 - ease.smoothstep((k - 0.26) / 0.74));
  });
  for (let i = 0; i < 4; i++) feather(show, ev, i);
}

function puff(show: Show, ev: Contact) {
  const air = prop(show, 5, 98);
  const sock = prop(show, 7, 84);
  const { x, y, side } = ev;
  const high = -y - 48;
  show.machinery.play(0.33, air, (k) => {
    air.rotation = -side * Math.PI * 0.5;
    air.position.set(x + side * (230 * k - 88), high - 14 * k);
    air.scale.set(0.42 + 0.29 * k, 1.6 - 0.62 * k);
    air.alpha = 0.86 - 0.86 * k;
  });
  show.machinery.play(0.44, sock, (k) => {
    const wind = Math.sin(k * Math.PI);
    sock.position.set(x - side * 32, high - 30 + 10 * Math.sin(13 * k));
    sock.scale.set(side * (0.46 + 0.26 * wind), 0.56 - 0.18 * wind);
    sock.rotation = side * Math.sin(k * 17) * 0.26;
    sock.alpha = Math.min(1, (1 - k) * 3.6);
  });
  for (let i = 0; i < 3; i++) feather(show, ev, i);
}

function spring(show: Show, ev: Contact) {
  const bolt = prop(show, 2, 107);
  bolt.anchor.y = 0.95;
  show.machinery.play(0.44, bolt, (k) => {
    const pop = ease.outCubic(k * 6);
    const settle = ease.smoothstep((k - 0.24) / 0.76);
    bolt.position.set(ev.x, 4);
    bolt.scale.set(
      ev.side * (0.8 - 0.2 * pop),
      0.27 + 0.88 * pop - 0.97 * settle,
    );
    bolt.rotation = -ev.side * 0.33 * Math.sin(k * 16) * (1 - k);
    bolt.alpha = 1 - settle;
  });
}

/** Follow the ejected load through real hits and retire it as soon as it stops traveling. */
function fling(show: Show, s: FuryState, ev: Contact) {
  const cargo = venueAt(s.route, s.stop).resident?.partner;
  if (!cargo) return;
  const picture = pictureOf(show.art.actor(cargo), actorDef(cargo).h);
  const y = -ev.y - 98;
  const from = Math.abs(ev.x);
  let last = from;
  let spent = -1;
  const side = ev.side;
  picture.label = cargo;
  show.extras.play(0.54, picture, (k) => {
    const missile = s.missiles.find((m) => m.uid === ev.uid && !m.bounced);
    if (missile) last = missile.d;
    else if (spent < 0) spent = k;
    const coast = spent < 0 ? 0 : k - spent;
    const at = last + coast * DRIVE_SPEED * 0.42;
    picture.position.set(
      side * at,
      y + ease.outCubic((at - from) / 85) * (-47 - y) - 80 * coast,
    );
    picture.rotation = side * k * 17;
    picture.alpha = Math.min(1, (1 - k) * 4, Math.max(0, 1 - coast * 5));
  });
}

function unpin(show: Show, ev: Contact) {
  for (let i = 0; i < 6; i++) {
    const link = prop(show, i === 0 ? 9 : 8, i === 0 ? 56 : 27);
    const dx = ev.side * (16 + i * 13);
    const h = show.roll() * 82 + 35;
    const spin = show.roll() * 14 - 7;
    show.extras.play(0.53, link, (k) => {
      link.position.set(
        ev.x - dx + dx * k * 1.8,
        -ev.y - 54 - 4 * h * k * (1 - k) + 122 * k * k,
      );
      link.rotation = k * spin;
      link.alpha = Math.min(1, (1 - k) * 4);
    });
  }
}

/** Props follow real contact events. The scenery never gets to invent an attack. */
export function stageMachinery(show: Show, s: FuryState, ev: Contact) {
  switch (ev.action) {
    case 'carry':
      return fling(show, s, ev);
    case 'yank':
      return unpin(show, ev);
    case 'spring':
      return spring(show, ev);
    case 'press':
      return press(show, ev);
    case 'lift':
      return geyser(show, ev);
    case 'shove':
    case 'pop':
    case 'gust':
      return puff(show, ev);
  }
}
