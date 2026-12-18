import { Container, Graphics, Text } from 'pixi.js';
import { DISPLAY_FONT } from '../popups';

/** Where the board stands, in world units from the pony. */
const POST = -174;
const INK = 0x1c0a14;
/** World height the ropes hang from, which is somewhere off the screen. */
const HUNG = -1100;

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
 * The safety board hung behind the track. It counts the seconds since the
 * last fatality on site, which is to say that it mostly says nought.
 */
export class SafetySign {
  readonly view = new Container();
  private readonly count = boardLine(42, 0xc81e2e, -226);
  private readonly best = boardLine(12, INK, -199);
  private shown = -1;
  private record = 0;
  private kills = -1;
  /** When somebody last died here, by the simulation's clock. */
  private last = 0;

  constructor() {
    const board = new Graphics()
      .rect(-58, HUNG, 3, -290 - HUNG)
      .rect(55, HUNG, 3, -290 - HUNG)
      .fill(0x3a2a22)
      .roundRect(-78, -290, 156, 102, 9)
      .fill(0xf6ecc9)
      .roundRect(-78, -290, 156, 102, 9)
      .stroke({ color: INK, width: 5 })
      .rect(-75, -287, 150, 9)
      .fill(0xffc928);
    const title = boardLine(14, INK, -266);
    title.text = 'SECONDS SINCE';
    const under = boardLine(14, INK, -252);
    under.text = 'LAST FATALITY';
    this.view.addChild(board, title, under, this.count, this.best);
    this.view.pivot.set(0, HUNG);
    this.view.y = HUNG;
  }

  /** Wipes the board for a new site. */
  reset() {
    this.record = 0;
    this.kills = -1;
  }

  /** Tells the board how many have died so far in the run. */
  report(kills: number, time: number) {
    if (kills === this.kills) return;
    this.kills = kills;
    this.last = time;
  }

  /** Counts up, and lets the board swing a little where it hangs. */
  update(time: number, scroll: number) {
    this.view.x = POST - scroll;
    this.view.rotation = Math.sin(time * 0.9) * 0.012;
    const since = Math.max(0, Math.floor(time - this.last));
    if (since === this.shown) return;
    this.shown = since;
    this.record = Math.max(this.record, since);
    this.count.text = String(since);
    this.best.text = 'SITE RECORD: ' + this.record;
  }
}
