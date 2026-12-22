import { Container, Graphics, Text } from 'pixi.js';
import { nextRandom, stream } from '../../../../../packages/core/src/index';
import { DISPLAY_FONT } from '../popups';
import { ringLettering } from '../controls/print';
import type { Layout } from '../stage';

const INK = 0x1c0a14;

function inspection(seed: number, stop: number) {
  return nextRandom(stream(seed, 'safety-board', stop));
}

/** The lowest ticket in a seven-stop neighbourhood wins. A retry or a direct start needs no history. */
export function safetyStop(seed: number, stop: number) {
  const ticket = inspection(seed, stop);
  for (let d = 1; d <= 3; d++) {
    if (
      inspection(seed, stop - d) <= ticket ||
      inspection(seed, stop + d) < ticket
    )
      return false;
  }
  return true;
}

/** One centred line of lettering for a board behind the track. */
export function boardLine(size: number, color: number, y: number) {
  const text = new Text({
    text: '',
    style: { fontFamily: DISPLAY_FONT, fontSize: size, fill: color },
    resolution: 2,
  });
  text.anchor.set(0.5);
  text.y = y;
  return text;
}

/**
 * The safety board behind the track. It counts the seconds since the
 * last fatality on site, which is to say that it mostly says nought.
 */
export class SafetySign {
  readonly view = new Container();
  private readonly post = new Graphics()
    .rect(-7, 0, 14, 1)
    .fill(INK)
    .rect(-4, 0, 8, 1)
    .fill(0x9c593a)
    .rect(-4, 0, 3, 1)
    .fill(0xc38759);
  private readonly count = ringLettering(32);
  private readonly best = boardLine(13, INK, -199);
  private shown = -1;
  private record = 0;
  private scheduled = true;
  private kills = -1;
  /** When somebody last died here, by the simulation's clock. */
  private last = 0;

  constructor() {
    this.count.tint = 0xff4647;
    this.count.y = -223;
    const board = new Graphics()
      .roundRect(-78, -290, 156, 102, 9)
      .fill(0xf6ecc9)
      .roundRect(-78, -290, 156, 102, 9)
      .stroke({ color: INK, width: 5 })
      .rect(-75, -287, 150, 9)
      .fill(0xffc928)
      .circle(-68, -199, 2.5)
      .circle(68, -199, 2.5)
      .fill(INK);
    for (let x = -73; x < 70; x += 19) {
      board
        .moveTo(x, -278)
        .lineTo(x + 8, -287)
        .lineTo(x + 17, -287)
        .lineTo(x + 9, -278)
        .closePath();
    }
    board.fill(INK);
    const title = boardLine(16, INK, -266);
    title.text = 'SECONDS SINCE';
    const under = boardLine(16, INK, -250);
    under.text = 'LAST FATALITY';
    this.view.addChild(this.post, board, title, under, this.count, this.best);
  }

  /** Local regulations can replace the counter without moving the post. */
  notice(local: Container | null) {
    this.view.visible = this.scheduled || !!local;
    for (const tile of this.view.children)
      if (tile !== this.post) tile.visible = !local;
    if (local) this.view.addChild(local);
  }

  /** Wipes the board for a new site. */
  reset(scheduled = true) {
    this.scheduled = scheduled;
    this.view.visible = scheduled || !this.count.visible;
    this.record = 0;
    this.shown = -1;
    this.kills = -1;
  }

  /** Tells the board how many have died so far in the run. */
  report(kills: number, time: number) {
    if (!this.scheduled || kills === this.kills) return;
    this.kills = kills;
    this.last = time;
  }

  /** Keep the post planted in the turf even when the HUD pushes the sign down. */
  update(time: number, scroll: number, layout: Layout) {
    if (!this.view.visible) return;
    const { signTop, signScale } = layout.sky;
    const x = layout.board.left + 93 * signScale - scroll * layout.zoom;
    const ceiling = layout.roof > 0;
    const up = ceiling ? -1 : 1;
    this.view.position.set(x, signTop + (ceiling ? -188 : 290) * signScale);
    this.view.scale.set(signScale, signScale * up);
    this.post.y = ceiling ? -290 : -188;
    this.post.scale.y =
      up * Math.max(1, (layout.ground - signTop) / signScale - 102);
    this.view.rotation = Math.sin(time * 0.9) * 0.011;
    if (!this.count.visible) return;
    const since = Math.max(0, Math.floor(time - this.last));
    if (since === this.shown) return;
    this.shown = since;
    this.record = Math.max(this.record, since);
    this.count.text = String(since);
    this.best.text = 'SITE RECORD: ' + this.record;
  }
}
