import { Container, type Texture } from 'pixi.js';
import { paintGrid } from '../paint-grid';

type Edge = readonly (readonly [y: number, x: number])[];

// Finish at the outline of the cliff and at the edge of the final gold
// coin, leaving the still water or the planks below as a continuous floor.
const ICE: Edge = [
  [0, 1351],
  [92, 1328],
  [136, 1334],
  [152, 1314],
  [175, 1318],
  [217, 1327],
  [223, 1322],
  [266, 1325],
  [270, 1340],
  [291, 1345],
  [304, 1351],
  [312, 1353],
  [327, 1352],
  [335, 1338],
  [344, 1330],
  [348, 1320],
  [358, 1312],
  [373, 1313],
  [391, 1306],
  [406, 1306],
  [416, 1301],
  [427, 1308],
  [437, 1306],
  [446, 1313],
  [453, 1312],
  [464, 1305],
  [479, 1298],
  [492, 1297],
  [496, 1302],
  [509, 1309],
  [516, 1307],
  [529, 1312],
  [541, 1308],
  [552, 1309],
  [563, 1299],
  [574, 1295],
  [582, 1298],
  [588, 1281],
  [592, 1288],
  [601, 1305],
  [610, 1317],
  [632, 1337],
  [647, 1345],
  [655, 1373],
  [662, 1384],
  [668, 1386],
];
const PIER: Edge = [
  [0, 1268],
  [172, 1296],
  [248, 1292],
  [264, 1280],
  [272, 1278],
  [288, 1284],
  [320, 1281],
  [344, 1283],
  [352, 1291],
  [368, 1297],
  [384, 1298],
  [392, 1310],
  [400, 1317],
  [416, 1326],
  [440, 1328],
  [448, 1336],
  [456, 1342],
  [472, 1352],
  [492, 1353],
  [495, 1351],
  [498, 1353],
  [501, 1357],
  [504, 1350],
  [508, 1352],
  [511, 1354],
  [514, 1350],
  [518, 1355],
  [521, 1352],
  [526, 1348],
  [537, 1350],
  [542, 1352],
  [552, 1353],
  [554, 1340],
  [562, 1339],
  [577, 1342],
  [586, 1343],
  [606, 1345],
  [611, 1359],
  [616, 1364],
  [625, 1367],
  [634, 1368],
  [649, 1364],
  [660, 1359],
  [671, 1352],
  [680, 1345],
  [685, 1348],
];

function sampleBank(
  uvs: Float32Array,
  i: number,
  x: number,
  y: number,
  edge: Edge,
) {
  if (edge === ICE) {
    uvs[i] = ((1744 - x) * 0.65) / 1368;
    uvs[i + 1] = (y - 17 * Math.max(0, Math.min(1, (y - 300) / 350))) / 912;
  } else {
    uvs[i] = (162 + (x - 1348) * 0.59) / 1368;
    uvs[i + 1] =
      (y - 16 * Math.min(1, y / 172) - 11 * Math.max(0, (y - 557) / 126)) / 912;
  }
}

function coast(view: Container, picture: Texture, edge: Edge, band: number) {
  const alpha = (band + 1) * 0.2;
  const mesh = view.addChild(
    paintGrid(picture, 'headland', 1, edge.length - 1, 1, alpha),
  );
  const { positions, uvs } = mesh.geometry;
  let i = 0;
  for (const [y, bank] of edge) {
    const feather =
      edge === PIER ? Math.max(0, Math.min(13, (503 - y) * 0.25)) : 0;
    for (let j = 0; j < 2; j++) {
      const x = band === 4 && j === 1 ? 1736 : bank + feather * (band + j - 2);
      positions[i] = x;
      positions[i + 1] = y;
      sampleBank(uvs, i, x, y, edge);
      i += 2;
    }
  }
}

/** Borrow the opposite shore of the same painting for the exposed headland.
 * The Landscape owns these fixed strips so they dissolve with the picture.
 */
export class Headland {
  private readonly picture: Texture;
  private readonly edge: Edge;
  private strip?: Container;
  covered = false;

  constructor(picture: Texture, level: 16 | 27) {
    this.picture = picture;
    this.edge = level === 16 ? ICE : PIER;
  }

  fit(front: Container, visible: number) {
    const short = visible * 1.04 > 1.00001;
    this.covered = short && front.scale.x < 0;
    const show = short && !this.covered;
    if (show && !this.strip) {
      const strip = front.addChild(new Container({ label: 'far-shore' }));
      strip.scale.set(this.picture.width / 1368, this.picture.height / 912);
      // The cloud banks need a softer join than the rock face and pier.
      if (this.edge === PIER)
        for (let band = 0; band < 4; band++)
          coast(strip, this.picture, this.edge, band);
      coast(strip, this.picture, this.edge, 4);
      this.strip = strip;
    }
    if (this.strip) this.strip.visible = show;
  }
}
