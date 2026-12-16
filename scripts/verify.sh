#!/usr/bin/env bash
# The single verification entry point. The pre-commit hook runs --diff and CI
# runs --all; both call this file, so local checks and CI cannot drift.
#
#   --diff  for changed files: format, type-check and strict ratchet (when
#           TypeScript inputs changed), the rule tests (when gate tooling
#           changed), the unit tests that reach a changed file, and every cheap
#           whole-tree gate: lint, AST, duplication, size, exports,
#           architecture, closure, doc references, goldens.
#   --all   every gate: the above whole-tree, the full unit suite, the
#           production build and its debug-handle scan, the asset inventory,
#           the browser specs in three engines and the VRT stills.
#
# Every step runs even after one fails; the exit code is 1 when any failed.
# Each run writes .logs/<run-id>/<step>.log and verify-summary.json
# ({run, mode, ok, ms, failed, steps: [{name, ok, ms, budgetS, slow, log,
# tail}]}); .logs/latest links the newest run. --all holds .logs/verify.lock,
# so two full runs never share dist-e2e. Step names and time budgets are
# tooling/gates/manifest.json `steps`. VERIFY_BASE=<ref> diffs against a ref.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

MODE="${1:---all}"
if [[ "$MODE" != "--all" && "$MODE" != "--diff" ]]; then
  echo "usage: scripts/verify.sh [--all|--diff]" >&2
  exit 2
fi

BIN=node_modules/.bin
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$"
RUN_DIR=".logs/$RUN_ID"
LOCK=.logs/verify.lock
STEPS_FILE="$RUN_DIR/steps.tsv"
FAILED=()
CHANGED_LIST=""
HOLDS_LOCK=""

if [[ ! -x "$BIN/tsc" ]]; then
  printf 'FAIL: dependencies | Run pnpm install first.\n'
  exit 1
fi

cleanup() {
  if [[ -n "$CHANGED_LIST" ]]; then rm -f "$CHANGED_LIST"; fi
  if [[ -n "$HOLDS_LOCK" ]]; then rm -f "$LOCK"; fi
}
trap cleanup EXIT

# One full run at a time. The lock is a symlink naming its owner, created
# atomically; a lock whose owner is gone is stale and is replaced.
take_lock() {
  local owner
  mkdir -p .logs
  if ! ln -s "$$ $RUN_ID" "$LOCK" 2>/dev/null; then
    owner=$(readlink "$LOCK" || true)
    if kill -0 "${owner%% *}" 2>/dev/null; then
      printf 'FAIL: lock | verify --all run %s (pid %s) holds %s. Wait for it to finish, then run again.\n' \
        "${owner#* }" "${owner%% *}" "$LOCK"
      exit 1
    fi
    rm -f "$LOCK"
    ln -s "$$ $RUN_ID" "$LOCK"
  fi
  HOLDS_LOCK=1
}

now_ms() {
  if [[ -n "${EPOCHREALTIME:-}" ]]; then
    local micros="${EPOCHREALTIME//[.,]/}"
    echo $((micros / 1000))
  else
    perl -MTime::HiRes=time -e 'printf "%d\n", time * 1000'
  fi
}

# Runs one gate with its output in $RUN_DIR/<name>.log and records the result.
step() {
  local name="$1"
  shift
  local log="$RUN_DIR/$name.log" start status=0
  start=$(now_ms)
  printf '$ %s\n' "$*" >"$log"
  "$@" >>"$log" 2>&1 </dev/null || status=$?
  record "$name" "$status" $(($(now_ms) - start))
}

# Records a step that cannot run because the step it needs failed.
skip() {
  printf 'not run: %s failed\n' "$2" >"$RUN_DIR/$1.log"
  record "$1" skipped 0
}

record() {
  local name="$1" status="$2" ms="$3"
  printf '%s\t%s\t%s\n' "$name" "$status" "$ms" >>"$STEPS_FILE"
  if [[ "$status" == 0 ]]; then
    printf 'ok    %-20s %6s\n' "$name" "$(seconds "$ms")"
  else
    FAILED+=("$name")
    printf 'FAIL  %-20s %6s  %s\n' "$name" "$(seconds "$ms")" "$RUN_DIR/$name.log"
  fi
}

seconds() {
  printf '%d.%ds' $(($1 / 1000)) $((($1 % 1000) / 100))
}

passed() {
  [[ "$(awk -F'\t' -v step="$1" '$1 == step { print $2 }' "$STEPS_FILE")" == 0 ]]
}

# Module boundaries over every code root; cycles that predate the rules are
# listed as known.
architecture() {
  local roots=() root
  while IFS= read -r root; do roots+=("$root"); done < <(node tooling/gates/roots.mjs)
  "$BIN/depcruise" ${roots[@]+"${roots[@]}"} \
    --config .dependency-cruiser.cjs --ignore-known .guardrails/depcruise-known-violations.json
}

# Files added, copied, modified or renamed relative to HEAD (or VERIFY_BASE),
# plus untracked files.
changed_files() {
  if [[ -n "${VERIFY_BASE:-}" ]]; then
    git diff --name-only --diff-filter=ACMR "$VERIFY_BASE...HEAD"
  elif git rev-parse -q --verify HEAD >/dev/null; then
    git diff --name-only --diff-filter=ACMR HEAD
    git ls-files --others --exclude-standard
  else
    git ls-files --cached --others --exclude-standard
  fi
}

# Changed files matching an extended regex, one per line; no match is not an error.
pick() {
  grep -E "$1" "$CHANGED_LIST" || [[ $? -eq 1 ]]
}

# Patterns for pick. Kept in variables: bash 3.2 cannot parse a parenthesised
# regex literal inside a process substitution.
FORMATTED='\.(ts|tsx|js|jsx|mjs|cjs|json|md|ya?ml|css)$'
TYPE_INPUTS='\.(ts|tsx)$|^tsconfig[^/]*\.json$|^package\.json$|^pnpm-lock\.yaml$'
GATE_TOOLING='^(lint-rules|scripts/lint|scripts/guardrails|tooling/gates)/|^scripts/(verify\.sh|check-doc-refs\.mjs)$|^(\.oxlintrc\.json|\.dependency-cruiser\.cjs|package\.json|\.githooks/pre-commit|\.github/workflows/ci\.yml)$'
AST_RULES='^(\.ast-grep/|sgconfig\.yml$)'

# The whole-tree gates both modes run.
static_gates() {
  step ast-grep-ratchet node scripts/guardrails/ast-grep-ratchet.mjs
  step duplication node scripts/guardrails/duplication.mjs
  step file-size node scripts/guardrails/file-size.mjs
  step unique-exports node scripts/guardrails/unique-exports.mjs
  step architecture architecture
  step doc-refs node scripts/check-doc-refs.mjs
  step closure node tooling/gates/closure.mjs --check
}

run_diff() {
  CHANGED_LIST=$(mktemp)
  changed_files | sort -u >"$CHANGED_LIST"

  local format=() changed=() tests=() file
  while IFS= read -r file; do
    if [[ "$file" != pnpm-lock.yaml ]]; then format+=("$file"); fi
  done < <(pick "$FORMATTED")
  while IFS= read -r file; do changed+=("$file"); done <"$CHANGED_LIST"

  if ((${#format[@]})); then step format "$BIN/oxfmt" --check "${format[@]}"; fi
  if [[ -n "$(pick "$TYPE_INPUTS")" ]]; then
    step typecheck "$BIN/tsc" --noEmit
    step strict-ratchet node scripts/guardrails/tsc-ratchet.mjs
  fi
  # The whole-tree lint, as in --all: oxlint applies type-aware rules to .mjs
  # files differently when they are passed one by one.
  step lint pnpm -s lint
  if [[ -n "$(pick "$GATE_TOOLING")" ]]; then
    step lint-rule-tests node --test lint-rules/*.test.js
  fi
  if [[ -n "$(pick "$AST_RULES")" ]]; then
    step ast-grep-rule-tests "$BIN/ast-grep" test --skip-snapshot-tests
  fi
  static_gates
  step golden pnpm -s golden
  if ((${#changed[@]})); then
    while IFS= read -r file; do tests+=("$file"); done < <(node scripts/guardrails/affected-tests.mjs "${changed[@]}")
  fi
  if ((${#tests[@]})); then step unit-tests node scripts/guardrails/run-tests.mjs unit "${tests[@]}"; fi
}

run_all() {
  step format "$BIN/oxfmt" --check
  step typecheck "$BIN/tsc" --noEmit
  step strict-ratchet node scripts/guardrails/tsc-ratchet.mjs
  step lint pnpm -s lint
  step lint-rule-tests pnpm -s lint:rules
  step ast-grep-rule-tests "$BIN/ast-grep" test --skip-snapshot-tests
  static_gates
  step unit-tests pnpm -s test
  step golden pnpm -s golden
  step build pnpm -s build
  if passed build; then
    step check-dist node tooling/build/check-dist.mjs
  else
    skip check-dist build
  fi
  step asset-inventory node scripts/fury-asset-inventory.mjs --check
  step e2e pnpm -s e2e
  step vrt pnpm -s vrt
}

if [[ "$MODE" == "--all" ]]; then take_lock; fi
mkdir -p "$RUN_DIR"
: >"$STEPS_FILE"
ln -sfn "$RUN_ID" .logs/latest
# Keep the newest 20 runs.
ls -1dt .logs/*T*Z-*/ 2>/dev/null | tail -n +21 | while IFS= read -r old; do rm -rf "$old"; done
printf 'verify %s | logs: %s\n' "$MODE" "$RUN_DIR"

if [[ "$MODE" == "--diff" ]]; then run_diff; else run_all; fi

node scripts/guardrails/verify-summary.mjs "$RUN_DIR" "$MODE"
SUMMARY="$RUN_DIR/verify-summary.json"
if ((${#FAILED[@]})); then
  for name in "${FAILED[@]}"; do
    printf '\n--- %s (last 40 lines of %s)\n' "$name" "$RUN_DIR/$name.log"
    tail -n 40 "$RUN_DIR/$name.log"
  done
  failed_names=$(IFS=,; echo "${FAILED[*]}")
  printf '\nFAIL: verify %s: %d of %d steps failed (%s) | summary: %s\n' \
    "$MODE" "${#FAILED[@]}" "$(wc -l <"$STEPS_FILE" | tr -d ' ')" "${failed_names//,/, }" "$SUMMARY"
  exit 1
fi
printf '\nPASS: verify %s (%d steps) | summary: %s\n' "$MODE" "$(wc -l <"$STEPS_FILE" | tr -d ' ')" "$SUMMARY"
