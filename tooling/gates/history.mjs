/**
 * Exemptions only shrink and the wave only rises, measured against a base
 * manifest from git: the merge base with VERIFY_BASE when that is set; in
 * GitHub Actions, the merge base with the pull request's base branch, or the
 * commit a push started from; else HEAD while the manifest has uncommitted
 * changes (the pre-commit hook) and HEAD~1 on a clean tree. Each exemption
 * the base lacks must take the place of one for the same rule and owner whose
 * file is gone (a move); no `until` may move later. The commit that first
 * adds `exempt` seeds it. Outside a git work tree (the fixture repositories
 * of the gate tests) there is no history to compare.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const MANIFEST = 'tooling/gates/manifest.json';
const NO_COMMIT = /^0+$/;

/**
 * Each way the manifest grew its exemptions or lowered its wave since the
 * base. `env` supplies VERIFY_BASE and the GitHub Actions variables.
 */
export function historyProblems(root, manifest, env = process.env) {
  const base = baseManifest(root, env);
  if (base === null) return [];
  const problems = [];
  if (manifest.wave < base.manifest.wave)
    problems.push(
      `[AGENT FIX]: ${MANIFEST} wave went down from ${base.manifest.wave} (${base.ref}) to ${manifest.wave}. The wave only rises: lowering it revives expired exemptions.`,
    );
  if (!Array.isArray(base.manifest.exempt)) return problems;
  const before = byRuleAndOwner(base.manifest.exempt);
  for (const [key, entries] of byRuleAndOwner(manifest.exempt))
    problems.push(
      ...groupProblems(root, base.ref, entries, before.get(key) ?? []),
    );
  return problems;
}

/** The exemption entries per rule and owner. */
function byRuleAndOwner(exempt) {
  const groups = new Map();
  for (const entry of exempt) {
    const key = `${entry.rule}\t${entry.owner}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return groups;
}

/**
 * One rule and owner's exemptions against the base: a kept file keeps its
 * until or an earlier one; a new file must replace a dropped one whose path
 * is gone, at that one's until or earlier.
 */
function groupProblems(root, ref, entries, was) {
  const files = new Set(entries.map((entry) => entry.file));
  const moved = was.filter(
    (old) => !files.has(old.file) && !existsSync(join(root, old.file)),
  );
  return entries.flatMap((entry) => {
    const kept = was.find((old) => old.file === entry.file);
    const from = kept ?? moved.shift();
    if (from === undefined)
      return [
        `[AGENT FIX]: ${MANIFEST} adds a ${entry.rule} exemption for ${entry.file} (owner ${entry.owner}) that ${ref} does not have. Exemptions only shrink: fix the code the rule reports instead of exempting it. A moved file keeps its exemption only once its old path is gone.`,
      ];
    if (entry.until <= from.until) return [];
    return [
      `[AGENT FIX]: ${MANIFEST} moves the until of ${entry.owner}'s ${entry.rule} exemption for ${entry.file} from ${from.until} (${ref}) to ${entry.until}. Never extend an exemption; ${entry.owner} fixes the file.`,
    ];
  });
}

/** The manifest at the comparison commit with that ref, or null without one. */
function baseManifest(root, env) {
  const git = (...args) =>
    spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  const top = git('rev-parse', '--show-toplevel');
  if (
    top.status !== 0 ||
    realpathSync(top.stdout.trim()) !== realpathSync(root)
  )
    return null;
  const ref = baseRef(git, root, env);
  const shown = ref && git('show', `${ref}:${MANIFEST}`);
  if (!shown || shown.status !== 0) return null;
  return { ref, manifest: JSON.parse(shown.stdout) };
}

/** VERIFY_BASE's merge base, the GitHub base, HEAD while the manifest is edited, else HEAD~1. */
function baseRef(git, root, env) {
  const target = env.VERIFY_BASE || pullRequestBase(env);
  if (target) {
    const merged = git('merge-base', target, 'HEAD');
    return merged.status === 0 ? merged.stdout.trim() : null;
  }
  const before = pushBase(git, env);
  if (before) return before;
  const head = git('show', `HEAD:${MANIFEST}`);
  if (head.status !== 0) return null;
  const current = readFileSync(join(root, MANIFEST), 'utf8');
  if (current !== head.stdout) return 'HEAD';
  return git('rev-parse', '-q', '--verify', 'HEAD~1').status === 0
    ? 'HEAD~1'
    : null;
}

/** origin/<base branch> of a GitHub pull request run, or null. */
function pullRequestBase(env) {
  return env.GITHUB_BASE_REF ? `origin/${env.GITHUB_BASE_REF}` : null;
}

/** The commit a GitHub push run started from, when the clone has it; else null. */
function pushBase(git, env) {
  if (env.GITHUB_EVENT_NAME !== 'push' || !env.GITHUB_EVENT_PATH) return null;
  if (!existsSync(env.GITHUB_EVENT_PATH)) return null;
  const { before } = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  if (typeof before !== 'string' || NO_COMMIT.test(before)) return null;
  const known = git('cat-file', '-e', `${before}^{commit}`).status === 0;
  return known ? before : null;
}
