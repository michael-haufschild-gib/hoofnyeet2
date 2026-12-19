import { MidwayPress, crop } from '../midway/studio.mjs';
import { cut, feature } from './cut.mjs';

async function fossil() {
  const p = new MidwayPress(33);
  await p.put(
    'crag',
    await cut(
      p.picture,
      [826, 287, 244, 353],
      'M45 0 L36 23 L39 31 L35 39 L39 51 L35 66 L22 75 L19 104 L23 126 L20 139 L32 158 L14 186 L15 220 L26 226 L31 259 L18 282 L28 324 L45 340 L35 353 H244 V0Z',
    ),
  );
  await feature(
    p,
    'saurian',
    'chasm',
    [144, 288, 144, 144],
    'M0 0 H144 V144 H61 L67 98 L91 88 L86 62 L75 54 L59 67 L31 72 L26 90 L0 85Z',
  );
  await feature(
    p,
    'jawbone',
    'chasm',
    [161, 335, 83, 51],
    'M46 25 L60 8 Q79 9 75 41 L62 49 L2 55 L2 37 L18 24Z',
  );
  await p.cast('talon', 'chasm', 3, 2);
  await p.cast('fossil', 'cretaceous', 0, 2);
  await p.cast('bait', 'catering', 1, 2);
  await p.put(
    'twine',
    await crop('public/arcade/cast/workshop.webp', [334, 353, 42, 15]),
  );
  await feature(
    p,
    'comb',
    'wingnuts',
    [163, 0, 80, 55],
    'M0 0 H80 V38 L70 34 L56 30 L42 36 L31 61 H0Z',
  );
  await p.cast('plumage', 'wingnuts', 2, 0);
  await p.cast('yolk', 'chasm', 3, 0);
  await p.cast('cravat', 'found', 3, 2);
  await p.put(
    'boulder',
    await cut(p.picture, [907, 320, 26, 26], 'M4 8 L17 3 L23 10 L19 23 L2 17Z'),
  );
  await p.finish();
}

async function shell() {
  const p = new MidwayPress(34);
  await p.plate();
  await p.put(
    'pearl',
    await cut(
      p.picture,
      [1063, 411, 100, 124],
      'M5 66 C12 27 32 -6 57 4 C78 13 100 52 94 82 Q88 122 55 118 L30 121 Q-2 109 5 66Z',
    ),
  );
  await p.put(
    'fork',
    await cut(
      p.bare,
      [1037, 420, 155, 146],
      'M20 117 L10 80 L9 47 C-2 20 27 22 18 45 L16 44 Q16 118 58 119 Q151 122 137 31 L133 28 L132 20 Q140 -1 152 14 L151 27 L145 31 L148 70 L139 107 L100 139 H49Z',
    ),
  );
  await p.cast('wig curl', 'found', 2, 2);
  await p.cast('high note', 'brass', 2, 0);
  await p.cast('gaze', 'brass', 3, 0);
  await p.cast('mic', 'earful', 3, 0);
  const wrist = await crop(
    'public/arcade/cast/earful.webp',
    [492, 113, 35, 15],
  );
  await p.put('elbow', wrist.rotate(90));
  await p.cast('griddle', 'egged', 0, 0);
  await p.cast('albumen', 'egged', 1, 0);
  await p.cast('soloist', 'egged', 2, 0);
  await p.cast('gem', 'encore', 3, 1);
  await p.cast('droplet', 'chasm', 3, 0);
  await p.finish();
}

async function nursery() {
  const p = new MidwayPress(35);
  await p.plate();
  const egg = await cut(
    p.picture,
    [949, 419, 145, 174],
    'M4 100 C3 46 42 -8 86 6 Q137 12 142 74 L139 116 Q135 132 125 135 L51 167 Q8 160 4 100Z',
  );
  await p.put('deliverer', egg.clone());
  await p.put(
    'rail',
    await cut(
      p.bare,
      [788, 514, 320, 161],
      'M0 130 H50 L71 135 Q184 95 297 22 L320 0 V161 H0Z',
    ),
  );
  const bead = await crop(
    p.picture,
    [956, 437, 121, 121],
    '<circle cx="1016" cy="497" r="58"/>',
  );
  for (const [name, gain, bias] of [
    ['apricot', [1, 1.16, 1.12, 1], [0, 13, 9, 0]],
    ['pistachio', [0.6, 1.13, 1.12, 1], [10, 25, 32, 0]],
    ['rose', [0.96, 0.89, 1.11, 1], [0, 0, 16, 0]],
  ])
    await p.put(name, bead.clone().linear(gain, bias));
  await p.cast('worry', 'belters', 1, 2);
  await p.cast('push', 'belters', 2, 1);
  await p.cast('glove', 'cinders', 2, 2);
  await p.cast('blockage', 'spares', 0, 0);
  await p.cast('bomb', 'cluck', 0, 1);
  await p.cast('latrine', 'chew', 0, 2);
  await p.cast('key', 'spares', 0, 1);
  await p.cast('axle', 'school', 0, 2);
  await p.cast('parcel', 'runaway', 3, 2);
  await p.finish();
}

async function clock() {
  const p = new MidwayPress(36);
  await p.put(
    'basket',
    await cut(
      p.picture,
      [707, 464, 450, 174],
      'M0 0 H59 Q141 54 215 34 L227 31 L239 38 Q376 47 408 0 H450 V174 H0Z',
    ),
  );
  const left = 'M8 89 C7 16 92 -5 109 51 L109 149 H77 Q23 147 8 89Z';
  const right = 'M1 52 Q11 1 63 24 C110 48 120 132 49 149 H1Z';
  await p.put('west hatch', await cut(p.picture, [824, 620, 110, 154], left));
  await p.put('east hatch', await cut(p.picture, [934, 620, 110, 154], right));
  const arch =
    'M7 91 C5 20 85 -12 110 48 Q129 0 174 24 C219 49 227 136 162 151 H58 Q19 140 7 91Z';
  const dark = await crop(
    p.picture,
    [868, 444, 132, 31],
    '<path transform="translate(868 444) scale(.6 .2)" d="' + arch + '"/>',
  );
  await p.put('belfry', dark.linear([0.42, 0.52, 0.67, 1], [0, 0, 0, 0]));
  await p.cast('brood', 'pant', 0, 2);
  await p.cast('goose', 'pant', 1, 2);
  await p.cast('fan', 'wingnuts', 2, 0);
  await p.cast('cog', 'school', 0, 2);
  await p.cast('windup', 'spares', 0, 1);
  await p.cast('alarm', 'cranky', 0, 0);
  await p.cast('coil', 'pant', 2, 2);
  await p.cast('hatchling', 'found', 1, 2);
  await p.cast('tail', 'wingnuts', 3, 0);
  await p.cast('alarm bell', 'cranky', 2, 0);
  await p.cast('fluff', 'found', 3, 1);
  await p.finish();
}

await fossil();
await shell();
await nursery();
await clock();
