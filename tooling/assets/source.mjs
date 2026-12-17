/**
 * A game's assets.json, checked before any media file is read:
 *
 *   {
 *     "images": { "<id>": "<url>" | { "url": "<url>", "frames"?: …, "grid"?: … } },
 *     "sounds": { "<id>": "<url>" | { "url": "<url>" } },
 *     "fonts": { "<id>": { "url": "<url>", "family": "<css family>", "weight"?: "700" } },
 *     "groups": { "<group>": ["<id>", …] }
 *   }
 *
 * A url is a public path under /art/, /arcade/, /audio/ or /fonts/ (the
 * folders the build versions): PNG, WebP or AVIF for images, MP3 for sounds,
 * WOFF2 for fonts. Ids are unique across sections, and every entry is in a
 * group, so nothing is listed that nothing loads.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ID = /^[A-Za-z0-9][\w./-]*$/;
const MEDIA_PATH = /^\/(?:art|arcade|audio|fonts)\/(?:[\w.-]+\/)*[\w-][\w.-]*$/;
const SECTIONS = {
  images: { format: /\.(?:png|webp|avif)$/, keys: ['url', 'frames', 'grid'] },
  sounds: { format: /\.mp3$/, keys: ['url'] },
  fonts: { format: /\.woff2$/, keys: ['url', 'family', 'weight'] },
};
const TOP_KEYS = [...Object.keys(SECTIONS), 'groups'];
const FORMAT_NAMES = {
  images: 'a PNG, WebP or AVIF',
  sounds: 'an MP3',
  fonts: 'a WOFF2',
};

/** True for a plain JSON object. */
export function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A spec's url and key problem, or null when its keys and url are sound. */
function shapeProblem(section, spec) {
  const { keys, format } = SECTIONS[section];
  const unknown = Object.keys(spec).filter((key) => !keys.includes(key));
  if (unknown.length > 0)
    return `has unknown keys ${unknown.join(', ')}; allowed: ${keys.join(', ')}`;
  if (typeof spec.url !== 'string' || !MEDIA_PATH.test(spec.url))
    return 'needs a url: a public path under /art/, /arcade/, /audio/ or /fonts/';
  if (!format.test(spec.url))
    return `url ${spec.url} is not ${FORMAT_NAMES[section]} file`;
  if (spec.frames !== undefined && spec.grid !== undefined)
    return 'has both frames and grid; give one';
  return null;
}

/** An entry's spec with its url form expanded: {url, ...}, or a reason it is not one. */
function specOf(section, raw) {
  const fonts = section === 'fonts';
  const spec = typeof raw === 'string' && !fonts ? { url: raw } : raw;
  if (!isObject(spec))
    return `must be ${fonts ? 'an object' : 'a url or an object'}`;
  const problem = shapeProblem(section, spec);
  if (problem !== null) return problem;
  return fonts ? fontSpec(spec) : spec;
}

/** A font spec with its weight defaulted, or a reason it is not one. */
function fontSpec(spec) {
  if (typeof spec.family !== 'string' || spec.family.trim() === '')
    return 'needs a family: the CSS font-family its text uses';
  const weight = spec.weight ?? '400';
  if (typeof weight !== 'string' || !/^[1-9]00$/.test(weight))
    return `weight ${JSON.stringify(weight)} is not a CSS weight from '100' to '900'`;
  return { ...spec, weight };
}

/** Why entry `id` of `section` cannot be catalogued, or its spec. */
function checkedEntry(section, id, raw, seen) {
  if (!ID.test(id))
    return 'is no id: an id starts with a letter or digit and holds only letters, digits and _ . / -';
  if (seen.has(id))
    return `has the id of an entry of ${seen.get(id)}; ids are unique across sections`;
  return specOf(section, raw);
}

/** The checked entries of one section, each problem pushed to `problems`. */
function sectionEntries(section, listed, where, seen, problems) {
  const entries = [];
  for (const [id, raw] of Object.entries(listed)) {
    const at = `${where} ${section}.${id}`;
    const spec = checkedEntry(section, id, raw, seen);
    if (typeof spec === 'string') problems.push(`[AGENT FIX]: ${at} ${spec}.`);
    else entries.push({ section, id, spec, where: at });
    if (!seen.has(id)) seen.set(id, section);
  }
  return entries;
}

/**
 * Every entry of the source, checked: [{section, id, spec, where}]. `seen`
 * gets every id listed, valid or not, by its first section.
 */
function sourceEntries(source, where, seen, problems) {
  return Object.keys(SECTIONS).flatMap((section) => {
    const listed = source[section] ?? {};
    if (isObject(listed))
      return sectionEntries(section, listed, where, seen, problems);
    problems.push(`[AGENT FIX]: ${where} ${section} must map ids to entries.`);
    return [];
  });
}

/** The groups of the source, checked: Map<group, ids>. */
function sourceGroups(source, where, known, problems) {
  const groups = new Map();
  if (!isObject(source.groups)) {
    problems.push(
      `[AGENT FIX]: ${where} needs groups: each load group's name and the ids it loads.`,
    );
    return groups;
  }
  for (const [group, ids] of Object.entries(source.groups)) {
    const at = `${where} groups.${group}`;
    if (!ID.test(group) || !Array.isArray(ids)) {
      problems.push(
        `[AGENT FIX]: ${at}: a group is a name (letters, digits, _ . / -) and a list of ids.`,
      );
      continue;
    }
    const unknown = ids.filter((id) => !known.has(id));
    const twice = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (unknown.length > 0)
      problems.push(
        `[AGENT FIX]: ${at} names ${unknown.join(', ')}, which no section lists.`,
      );
    if (twice.length > 0)
      problems.push(`[AGENT FIX]: ${at} lists ${twice.join(', ')} twice.`);
    groups.set(group, ids);
  }
  return groups;
}

/**
 * The checked source of `gameDir`'s assets.json ({entries, groups}), or
 * null when it cannot be read; every problem goes to `problems` as an
 * [AGENT FIX] line naming `where` (its repository path) and the key.
 */
export function readSource(gameDir, where, problems) {
  let source;
  try {
    source = JSON.parse(readFileSync(join(gameDir, 'assets.json'), 'utf8'));
  } catch (error) {
    problems.push(
      `[AGENT FIX]: ${where} cannot be read as JSON (${error.message}). Write the game's media list there.`,
    );
    return null;
  }
  if (!isObject(source)) {
    problems.push(
      `[AGENT FIX]: ${where} must hold an object of ${TOP_KEYS.join(', ')}.`,
    );
    return null;
  }
  const extra = Object.keys(source).filter((key) => !TOP_KEYS.includes(key));
  if (extra.length > 0)
    problems.push(
      `[AGENT FIX]: ${where} has unknown keys ${extra.join(', ')}; allowed: ${TOP_KEYS.join(', ')}.`,
    );
  const seen = new Map();
  const entries = sourceEntries(source, where, seen, problems);
  const groups = sourceGroups(source, where, seen, problems);
  const grouped = new Set([...groups.values()].flat());
  for (const { id, where: at } of entries)
    if (!grouped.has(id))
      problems.push(
        `[AGENT FIX]: ${at} is in no group, so nothing would load it. Add it to a group or remove it.`,
      );
  return { entries, groups };
}
