import { MidwayPress } from '../midway/studio.mjs';
import { cut, feature } from './cut.mjs';

async function grill() {
  const p = new MidwayPress(21);
  await p.plate();
  const lid = [806, 199, 340, 196];
  await p.put(
    'kettle lid',
    await cut(
      p.picture,
      lid,
      'M24 177 Q2 164 19 148 Q28 127 42 110 Q16 112 16 99 Q18 88 44 89 L41 81 Q36 70 23 54 Q17 40 53 23 Q86 7 89 15 Q92 36 105 55 L111 58 Q140 36 134 56 L124 69 L145 66 L145 61 L153 55 L153 36 Q153 30 163 25 Q198 25 226 34 Q235 34 235 52 L235 66 L245 73 Q311 99 324 164 Q331 174 327 181 C265 156 80 154 24 177 Z M149 65 L154 64 L157 57 L158 40 L163 35 L226 43 L229 63 L237 70 Q209 59 149 65 Z',
    ),
  );
  await p.put(
    'embers',
    await cut(
      p.bare,
      [814, 357, 341, 103],
      'M0 33 C60 0 243 -10 325 28 L325 103 H0Z',
    ),
  );
  await p.cast('banger', 'bereaved', 0, 2);
  await p.cast('skull', 'disco', 0, 0);
  await p.cast('ribs', 'disco', 0, 2);
  await p.cast('jaw', 'disco', 1, 0);
  await p.cast('panic', 'breakfast', 2, 2);
  await p.cast('flame', 'disco', 3, 1);
  await p.cast('cinder', 'chasm', 3, 0);
  await p.cast('bone', 'disco', 1, 1);
  await p.finish();
}

async function gilded() {
  const p = new MidwayPress(22);
  await p.cast('hen', 'wingnuts', 0, 0);
  await feature(
    p,
    'soprano',
    'wingnuts',
    [144, 0, 144, 144],
    'M0 0H144V144H96L91 119 Q105 89 111 68 L64 76 L96 128 L96 144 H0Z',
  );
  await feature(
    p,
    'beak',
    'wingnuts',
    [202, 64, 57, 62],
    'M5 9 L53 3 Q35 22 41 61 H19 L6 29Z',
  );
  await p.cast('plume', 'wingnuts', 2, 0);
  await p.cast('claw', 'wingnuts', 3, 0);
  await p.cast('crown', 'encore', 0, 1);
  await p.cast('link', 'workshop', 0, 2);
  await p.cast('cuff', 'disco', 2, 1);
  await p.cast('ruff', 'buzzed', 3, 2);
  await p.cast('down', 'found', 3, 1);
  await p.cast('royal spring', 'breakfast', 3, 0);
  await p.finish();
}

async function crypt() {
  const p = new MidwayPress(23);
  await p.plate();
  await p.put(
    'vault',
    await cut(
      p.picture,
      [875, 344, 268, 165],
      'M27 156 C44 11 122 -25 184 43 Q232 85 241 155 L209 141 L198 158 L176 134 L154 157 L137 140 L115 155 L90 138 L75 154 L61 141Z',
    ),
  );
  await p.put(
    'bow',
    await cut(
      p.picture,
      [875, 474, 268, 174],
      'M27 24 L61 9 L75 22 L90 6 L115 23 L137 8 L154 25 L176 2 L198 26 L209 9 L241 23 L248 53 L252 56 L251 69 L246 72 L242 126 L233 134 L228 116 Q217 92 207 115 L205 133 L179 134 L160 168 H71 L54 137 L23 132 L25 79 L22 77 L23 53Z',
    ),
  );
  const cavity = await cut(
    p.picture,
    [899, 470, 224, 43],
    'M0 22 Q105 -21 224 22 Q105 61 0 22Z',
  );
  await p.put('interior', cavity.linear([0.37, 0.25, 0.21, 1], [0, 0, 0, 0]));
  await p.cast('wig', 'gavel', 2, 0);
  await p.cast('clerk', 'gavel', 1, 0);
  await p.cast('curl', 'found', 2, 2);
  await p.cast('summons', 'gavel', 3, 2);
  await p.cast('quill', 'found', 3, 1);
  await p.finish();
}

async function noon() {
  const p = new MidwayPress(24);
  await p.put(
    'cushion',
    await cut(
      p.picture,
      [797, 537, 150, 44],
      'M2 35 L7 24 L27 13 L33 7 L46 10 L63 3 L77 9 L115 5 L139 19 L150 42 H0Z',
    ),
  );
  await p.put(
    'chalice',
    await cut(
      p.picture,
      [944, 470, 81, 107],
      'M7 34 L12 12 L19 21 L25 17 L31 34 L42 16 L52 19 L60 12 L70 27 L74 87 L79 105 H0Z',
    ),
  );
  await p.cast('marshal', 'runaway', 1, 1);
  await p.cast('brawler', 'cluck', 2, 1);
  await p.cast('bell', 'runaway', 2, 1);
  await p.cast('fist', 'cinders', 2, 2);
  await p.cast('horn', 'pant', 2, 2);
  await p.cast('dust', 'egged', 1, 0);
  await p.cast('spring', 'breakfast', 3, 0);
  await p.cast('visor', 'forelock', 2, 2);
  await p.finish();
}

await grill();
await gilded();
await crypt();
await noon();
