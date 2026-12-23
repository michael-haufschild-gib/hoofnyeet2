import type { CSSProperties } from 'react';

type Cut =
  | 'tail'
  | 'heel'
  | 'kick'
  | 'salute'
  | 'hat'
  | 'stars'
  | 'gasp'
  | 'corn'
  | 'feather'
  | 'nod'
  | 'glass'
  | 'cup'
  | 'left-eye'
  | 'right-eye';
type PrintStyle = CSSProperties & Record<'--cut' | '--pin', string>;

const percent = (n: number) => Math.round((n * 100000) / 512) / 1000 + '%';
const point = (x: number, y: number) => percent(x) + ' ' + percent(y);

/** Leave a lip of ink at the hinge. Points left of or above the seam lift cleanly. */
export function paperPiece(
  act: Cut,
  [x, y]: readonly [number, number],
  path: readonly number[],
  [dx, dy]: readonly [number, number] = [0, 0],
  [seamX, seamY]: readonly [number, number] = [0, 0],
) {
  const face: string[] = [];
  const hole: string[] = [];
  for (let i = 0; i < path.length; i += 2) {
    const a = path[i] ?? 0,
      b = path[i + 1] ?? 0;
    face.push(point(a, b));
    hole.push(a < seamX || b < seamY ? point(a, b) : point(a + dx, b + dy));
  }
  const style: PrintStyle = {
    '--cut': 'polygon(' + face.join(',') + ')',
    '--pin': point(x, y),
  };
  return { act, style, hole: hole.join(',') + ',' + hole[0] + ',0% 0%' };
}

/** A pupil can turn over its white without moving the eyelid. */
export function paperIris(
  x: number,
  y: number,
  r: number,
  act: 'left-eye' | 'right-eye',
) {
  const pin = point(x, y);
  const style: PrintStyle = {
    '--cut': 'circle(' + percent(r) + ' at ' + pin + ')',
    '--pin': pin,
  };
  return { act, style, hole: '' };
}

/** Cut out moving silhouettes once, independent of card size and device pixel ratio. */
export function paperAct(...parts: ReturnType<typeof paperPiece>[]) {
  const holes = parts
    .map((p) => p.hole)
    .filter(Boolean)
    .join(',');
  const style: PrintStyle = {
    '--cut':
      'polygon(evenodd,0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,' + holes + ')',
    '--pin': point(256, 464),
  };
  return { style, parts };
}
