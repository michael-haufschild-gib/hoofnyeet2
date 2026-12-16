/**
 * The size and shape rules of the agent docs (design section 5): the root
 * AGENTS.md at most 100 lines, any nested AGENTS.md at most 40, a skill's
 * SKILL.md at most 150 with a name equal to its folder and a description of
 * at most 1,536 characters, at most 32 KiB of AGENTS.md text on the way from
 * the root to any folder, and no line numbers anywhere in them (line numbers
 * rot with the next edit; name the symbol or the file instead).
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT_AGENTS_LINES = 100;
const NESTED_AGENTS_LINES = 40;
const SKILL_LINES = 150;
const SKILL_DESCRIPTION_CHARS = 1536;
const CHAIN_BYTES = 32 * 1024;
const SKILL = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/;

/** A file:line, #L12 or "line 12" pointer into a file. */
const LINE_NUMBER =
  /[\w./-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|ya?ml|css|sh):\d+|#L\d+\b|\blines? \d+\b/i;

/** True for the documents agents load: AGENTS.md, CLAUDE.md, skills. */
export function isAgentDoc(path) {
  return (
    /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/.test(path) ||
    path.startsWith('.claude/skills/')
  );
}

/** Every size, chain and shape problem of the given agent docs. */
export function agentDocProblems(root, paths) {
  const texts = new Map(
    paths.map((path) => [path, readFileSync(join(root, path), 'utf8')]),
  );
  return [
    ...[...texts].flatMap(([path, text]) => capProblems(path, text)),
    ...chainProblems(texts),
    ...[...texts]
      .filter(([path]) => SKILL.test(path))
      .flatMap(([path, text]) => skillProblems(path, text)),
  ];
}

/** Line-number pointers in one line of an agent doc or rule message. */
export function lineNumberIn(text) {
  return LINE_NUMBER.exec(text)?.[0] ?? null;
}

/** The line cap of one agent doc, or null when it has none. */
function capOf(path) {
  if (path === 'AGENTS.md' || path === 'CLAUDE.md') return ROOT_AGENTS_LINES;
  if (path.endsWith('/AGENTS.md')) return NESTED_AGENTS_LINES;
  return SKILL.test(path) ? SKILL_LINES : null;
}

/** The doc's line count against its cap. */
function capProblems(path, text) {
  const cap = capOf(path);
  const lines = text.replace(/\n$/, '').split('\n').length;
  if (cap === null || lines <= cap) return [];
  return [
    `[AGENT FIX]: ${path} has ${lines} lines; the cap is ${cap}. Keep only contracts an agent cannot read from the code, its TSDoc or its tests, and move procedures into a skill.`,
  ];
}

/** Each AGENTS.md with the ones above it stays within what an agent loads. */
function chainProblems(texts) {
  const agents = [...texts.keys()].filter((path) =>
    /(?:^|\/)AGENTS\.md$/.test(path),
  );
  return agents.flatMap((path) => {
    const chain = agents.filter((other) => isAncestorDoc(other, path));
    const bytes = chain.reduce(
      (sum, other) => sum + Buffer.byteLength(texts.get(other)),
      0,
    );
    if (bytes <= CHAIN_BYTES) return [];
    return [
      `[AGENT FIX]: ${chain.join(' + ')} add up to ${bytes} bytes; an agent loads them together and the limit is ${CHAIN_BYTES}. Shorten the deepest of them.`,
    ];
  });
}

/** True when `doc` sits in `path`'s folder or one above it. */
function isAncestorDoc(doc, path) {
  const folder = dirname(doc);
  return folder === '.' || `${dirname(path)}/`.startsWith(`${folder}/`);
}

/** A skill names its folder and describes when to use it, briefly. */
function skillProblems(path, text) {
  const folder = SKILL.exec(path)[1];
  const front = frontmatter(text);
  const name = front.get('name') ?? '';
  const description = front.get('description') ?? '';
  const problems = [];
  if (name !== folder)
    problems.push(
      `[AGENT FIX]: ${path} must open with frontmatter \`name: ${folder}\` (its folder name).`,
    );
  if (description === '' || description.length > SKILL_DESCRIPTION_CHARS)
    problems.push(
      `[AGENT FIX]: ${path} needs a frontmatter \`description\` of 1 to ${SKILL_DESCRIPTION_CHARS} characters saying when to use the skill (it has ${description.length}).`,
    );
  return problems;
}

/**
 * The top-level keys of a document's YAML frontmatter, each value unquoted
 * and with a folded or literal block (`>-`, `|`) joined into one line.
 */
export function frontmatter(text) {
  const lines = (/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '').split('\n');
  const fields = new Map();
  let key = null;
  for (const line of lines) {
    const entry = /^([\w-]+):\s*(.*)$/.exec(line);
    if (entry) {
      key = entry[1];
      fields.set(key, /^[>|][+-]?$/.test(entry[2]) ? '' : unquote(entry[2]));
    } else if (key !== null && /^\s+\S/.test(line)) {
      fields.set(key, `${fields.get(key)} ${line.trim()}`.trim());
    }
  }
  return fields;
}

/** A YAML scalar without its surrounding quotes. */
function unquote(value) {
  return value.trim().replace(/^(['"])(.*)\1$/, '$2');
}
