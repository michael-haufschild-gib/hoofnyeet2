/**
 * The pixel size of a PNG, WebP or AVIF from its header, as the browser
 * decodes it: the catalog records it, so a frame can be checked against
 * its sheet and a group's GPU bytes counted before anything loads.
 */

/** A DataView over `bytes`. */
function viewOf(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Text of `length` bytes at `at`, as Latin-1. */
function text(bytes, at, length) {
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

/** PNG: the IHDR chunk follows the 8-byte signature. */
function pngSize(bytes) {
  if (text(bytes, 12, 4) !== 'IHDR')
    throw new Error('its PNG header has no IHDR chunk');
  const view = viewOf(bytes);
  return { w: view.getUint32(16), h: view.getUint32(20) };
}

/** A 24-bit little-endian number at `at`. */
function u24(bytes, at) {
  return bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
}

/** WebP: the first chunk is VP8X (extended), VP8L (lossless) or VP8 (lossy). */
function webpSize(bytes) {
  const chunk = text(bytes, 12, 4);
  if (chunk === 'VP8X') return { w: 1 + u24(bytes, 24), h: 1 + u24(bytes, 27) };
  if (chunk === 'VP8L') {
    const bits = viewOf(bytes).getUint32(21, true);
    return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (chunk === 'VP8 ') {
    const view = viewOf(bytes);
    return {
      w: view.getUint16(26, true) & 0x3fff,
      h: view.getUint16(28, true) & 0x3fff,
    };
  }
  throw new Error(
    `its first WebP chunk is ${JSON.stringify(chunk)}, not VP8X, VP8L or VP8`,
  );
}

/** The size and header length of the box at `at`: size 1 means a 64-bit size follows, 0 that it runs to `end`. */
function boxSize(view, at, end) {
  const size32 = view.getUint32(at);
  if (size32 === 1)
    return { size: Number(view.getBigUint64(at + 8)), header: 16 };
  return { size: size32 === 0 ? end - at : size32, header: 8 };
}

/** The ISO BMFF boxes from `start` to `end`: [{type, at (payload start), end}]. */
function boxes(bytes, start, end) {
  const view = viewOf(bytes);
  const found = [];
  for (let at = start; at + 8 <= end;) {
    const { size, header } = boxSize(view, at, end);
    if (size < header || at + size > end)
      throw new Error('an AVIF box runs past its parent');
    found.push({
      type: text(bytes, at + 4, 4),
      at: at + header,
      end: at + size,
    });
    at += size;
  }
  return found;
}

/** The one child box of `type`, or the [AGENT FIX]-free Error naming what is missing. */
function child(children, type, where) {
  const box = children.find((candidate) => candidate.type === type);
  if (box === undefined)
    throw new Error(`its AVIF ${where} has no ${type} box`);
  return box;
}

/** The primary item's id from pitm (a full box: version, flags, then the id). */
function primaryItem(bytes, pitm) {
  const view = viewOf(bytes);
  return bytes[pitm.at] === 0
    ? view.getUint16(pitm.at + 4)
    : view.getUint32(pitm.at + 4);
}

/**
 * One ipma entry at `at`: the item's id, its property indices (1-based
 * into ipco) and where the next entry starts. Version 0 has 16-bit ids;
 * flag 1 makes each index 15 bits wide instead of 7.
 */
function ipmaEntry(bytes, at, version, wide) {
  const view = viewOf(bytes);
  const idBytes = version === 0 ? 2 : 4;
  const id = idBytes === 2 ? view.getUint16(at) : view.getUint32(at);
  const links = bytes[at + idBytes];
  const first = at + idBytes + 1;
  const indexBytes = wide ? 2 : 1;
  const indices = Array.from({ length: links }, (_, link) => {
    const offset = first + indexBytes * link;
    return wide ? view.getUint16(offset) & 0x7fff : bytes[offset] & 0x7f;
  });
  return { id, indices, next: first + links * indexBytes };
}

/** The ipco property indices (1-based) ipma associates with `item`. */
function itemProperties(bytes, ipma, item) {
  const version = bytes[ipma.at];
  const wide = (bytes[ipma.at + 3] & 1) === 1;
  const count = viewOf(bytes).getUint32(ipma.at + 4);
  let at = ipma.at + 8;
  for (let entry = 0; entry < count; entry += 1) {
    const { id, indices, next } = ipmaEntry(bytes, at, version, wide);
    if (id === item) return indices;
    at = next;
  }
  throw new Error(
    `its AVIF ipma box has no properties for the primary item ${item}`,
  );
}

/** AVIF: the ispe of the primary item (pitm, ipma, ipco), turned by its irot. */
function avifSize(bytes) {
  const meta = child(boxes(bytes, 0, bytes.length), 'meta', 'file');
  const inMeta = boxes(bytes, meta.at + 4, meta.end);
  const iprp = boxes(
    bytes,
    child(inMeta, 'iprp', 'meta').at,
    child(inMeta, 'iprp', 'meta').end,
  );
  const ipco = child(iprp, 'ipco', 'iprp');
  const properties = boxes(bytes, ipco.at, ipco.end);
  const item = primaryItem(bytes, child(inMeta, 'pitm', 'meta'));
  const linked = itemProperties(bytes, child(iprp, 'ipma', 'iprp'), item).map(
    (index) => properties[index - 1],
  );
  const ispe = linked.find((box) => box?.type === 'ispe');
  if (ispe === undefined)
    throw new Error(`its AVIF primary item ${item} has no ispe property`);
  const view = viewOf(bytes);
  const size = {
    w: view.getUint32(ispe.at + 4),
    h: view.getUint32(ispe.at + 8),
  };
  const irot = linked.find((box) => box?.type === 'irot');
  const quarter = irot === undefined ? 0 : bytes[irot.at] & 3;
  return quarter % 2 === 1 ? { w: size.h, h: size.w } : size;
}

/**
 * {w, h} in px of the PNG, WebP or AVIF in `bytes`. Throws an Error saying
 * what is wrong with any other file, or with a header it cannot read.
 */
export function imageSize(bytes) {
  if (bytes.length < 30) throw new Error('it is too short to be a picture');
  if (text(bytes, 1, 3) === 'PNG') return pngSize(bytes);
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 4) === 'WEBP')
    return webpSize(bytes);
  if (text(bytes, 4, 4) === 'ftyp' && /^avi[fs]$/.test(text(bytes, 8, 4)))
    return avifSize(bytes);
  throw new Error('it is no PNG, WebP or AVIF');
}
