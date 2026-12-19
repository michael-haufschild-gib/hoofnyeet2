import type { Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { isBank } from '../../sim/content/roster';
import { DRIVE_SPEED } from '../../sim/tuning';
import type { FuryEvent, Side } from '../../sim/types/types';
import { pictureOf } from '../gear/acts';
import type { Show } from '../show';
import { alleyDepth, alleyRise, alleyScale } from './alley';
import type { Player } from './player';

type Prize = Extract<FuryEvent, { type: 'kill' }>;
type Win = Extract<FuryEvent, { type: 'jackpot' }>;

function shower(
  show: Show,
  texture: Texture,
  x: number,
  y: number,
  count: number,
  height: number,
) {
  for (let i = 0; i < count; i++) {
    const coin = pictureOf(texture, height * (0.62 + show.roll() * 0.55));
    const size = coin.scale.x;
    const vx = 2 * ((i + 0.18 + show.roll() * 0.64) / count - 0.5) * 190;
    const peak = 45 + show.roll() * 100;
    const spin = show.roll() * 13 + 4;
    show.extras.play(0.44 + show.roll() * 0.33, coin, (k) => {
      coin.position.set(x + vx * k, y - peak * 4 * k * (1 - k) + 178 * k * k);
      coin.rotation = k * spin;
      coin.scale.x = size * Math.cos(spin * k);
      coin.alpha = Math.min(1, (1 - k) * 4);
    });
  }
}

/** A couple of coins will do per catch. Save the avalanche for the last. */
export function clink(show: Show, uid: number) {
  const bank = show.cast.where(uid);
  if (bank)
    shower(show, show.art.actor('piggy', 3), bank.x, bank.y - 38, 2, 24);
}

function bankrupt(show: Show, toy: Player) {
  const body = toy.view;
  const x = body.x,
    y = body.y;
  const h = body.scale.y,
    w = body.scale.x;
  show.extras.play(0.13, body, (k) => {
    const wind = ease.smoothstep(k);
    body.scale.set(w * (1 - 0.55 * wind), h * (1 + 0.35 * wind));
    body.alpha = 1 - wind * wind;
  });
  bankCoins(show, x, y);
}

function bankCoins(show: Show, x: number, y: number) {
  shower(show, show.art.cutout('spares', 11), x, y, 5, 38);
  shower(show, show.art.actor('piggy', 3), x, y, 8, 39);
  show.cues.play('kill-pinata', show.roll());
  show.gore.spray(x, y, 0xffdf62, 14, 0);
  show.stage.shake(0.42);
}

/** Spring out from under the roosters so the beaks meet above the teeth. */
function smooch(show: Show, toy: Player, side: Side) {
  const body = toy.view;
  const x = body.x,
    y = body.y;
  const w = body.scale.x,
    h = body.scale.y;
  show.extras.play(0.53, body, (k) => {
    const close = ease.outCubic(k * 5);
    const spit = ease.outQuad((k - 0.28) / 0.72);
    const squeeze = 1 - 0.28 * close - 0.15 * spit;
    toy.flail(3.2 * k);
    body.scale.set(w * squeeze, h * squeeze);
    body.position.set(
      x + (side * 29 - x) * close + spit * 326 * side,
      y - (132 + y) * close - 60 * spit * (1 - spit) + 184 * spit * spit,
    );
    body.rotation = side * (Math.sin(k * 14) * 0.14 + spit * 6);
    body.alpha = Math.min(1, (1 - k) * 3);
  });
}

/** Continue the actual roll at drive speed, tracking the same upstage turn as the pins. */
function bowl(show: Show, toy: Player, ev: Prize) {
  const body = toy.view;
  const d = Math.abs(ev.x);
  const duration = 0.43;
  show.extras.play(duration, body, (k) => {
    const at = d + k * duration * DRIVE_SPEED;
    const depth = alleyDepth(show.stage.layout.span, at);
    const scale = alleyScale(depth) * 0.96;
    const squash = Math.max(0, 1 - 7 * k);
    toy.roll(at);
    body.position.set(ev.side * (at - depth), -44 * scale - alleyRise(depth));
    body.scale.set(
      -ev.side * scale * (1 - 0.36 * squash),
      scale * (1 + 0.21 * squash),
    );
  });
}

function scatter(show: Show, toy: Player, ev: Prize) {
  const body = toy.view;
  const x = body.x,
    y = body.y;
  const h = body.scale.y,
    w = body.scale.x;
  const distance = Math.min(245, 65 + ev.chain * 45);
  const arc = 95 + ev.chain * 18;
  const dir = ev.side * (ev.chain % 2 === 0 ? -1 : 1);
  const dx = dir * distance - ev.side * 117;
  show.extras.play(0.78, body, (k) => {
    const leap = Math.max(0, k - 0.055);
    const squash = Math.max(0, 1 - k * 10);
    toy.flail(k * 3.7);
    body.position.set(
      x + dx * leap,
      y - 4 * arc * leap * (1 - leap) + 160 * leap * leap,
    );
    body.rotation = leap * dir * (ev.chain + 1) * Math.PI;
    body.scale.set(w * (1 - 0.42 * squash), h * (1 + 0.32 * squash));
    body.alpha = Math.min(1, (1 - k) * 4);
  });
  show.gore.spray(x, y, 0xffc42a, 8, ev.side);
  show.cues.play('kill-shot', show.roll());
}

/** Each skill test has its own finish, including the consolation prize on a GOOD ball. */
export function prizeFlight(show: Show, ev: Prize) {
  const toy = show.cast.release(ev.uid);
  if (!toy) return;
  if (isBank(ev.actor)) {
    if (!show.halftime.dunk(ev.uid, toy, (x, y) => bankCoins(show, x, y)))
      bankrupt(show, toy);
    return;
  }
  if (ev.actor === 'braces' || ev.actor === 'frenchie')
    return smooch(show, toy, ev.side);
  if (ev.actor === 'gutterBall' && ev.grade === 'perfect')
    return bowl(show, toy, ev);
  scatter(show, toy, ev);
}

function hickey(show: Show) {
  const kiss = pictureOf(show.art.actor('braces', 2), 65);
  const base = kiss.scale.x;
  show.extras.play(0.37, kiss, (k) => {
    const pop = ease.outCubic((k - 0.15) * 6);
    const stretch = Math.sin(k * 16);
    kiss.position.set(0, -128 + 49 * ease.inQuad(k));
    kiss.scale.set(
      base * pop * (1 + 0.24 * stretch),
      base * pop * (1 - 0.22 * stretch),
    );
    kiss.rotation = 0.22 * stretch;
    kiss.alpha = Math.min(1, 4 * (1 - k));
  });
  shower(show, show.art.cutout('spares', 7), 0, -128, 5, 30);
  const molar = pictureOf(show.art.actor('gutterBall', 2), 46);
  show.extras.play(0.89, molar, (k) => {
    molar.position.set(-321 * ease.outQuad(k), -126 - k * 202);
    molar.rotation = Math.sin(k * 14) * 0.62;
    molar.alpha = Math.min(1, 3 * (1 - k));
  });
}

/** Only the second kiss and the last pin pay off. The crowd reacts at the point of contact. */
export function jackpotShow(show: Show, ev: Win) {
  const kiss = ev.prize === 'kiss';
  const depth = alleyDepth(show.stage.layout.span, Math.abs(ev.x));
  const x = ev.x - Math.sign(ev.x) * depth;
  if (kiss) hickey(show);
  else
    shower(show, show.art.actor('piggy', 3), x, -54 - alleyRise(depth), 8, 42);
  show.banner.show({
    title: kiss ? 'GET A ROOM!' : 'STRIKE!',
    sub: (kiss ? 'TONGUE BONUS' : 'THREE COCKS. ONE BALL.') + '  +' + ev.coins,
    minor: true,
    color: 0xffdd65,
    span: 1.26,
  });
  show.arena.crowd.cheer(x);
  show.stage.shake(0.38);
}
