#!/usr/bin/env bash
# Fury's visual regression: games/fury/tests/browser/fury-stills.spec.ts in chromium on
# SwiftShader, inside the Playwright image whose tag is the installed
# @playwright/test version, so every machine draws the same pixels.
#
#   scripts/vrt.sh               compare with games/fury/tests/browser/__screenshots__
#   scripts/vrt.sh --update      re-record them (an approved pixel change only)
#   scripts/vrt.sh -g title      any other arguments go to Playwright
#
# The e2e build is made on the host into output/vrt/site. What the tests need
# is copied into a fresh container (no bind mounts, so Docker needs no access
# to this folder); the report comes back to output/vrt, and with --update the
# baselines too. For a manual run inside that image, set VRT_IN_IMAGE=1.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

update=()
if [[ "${1:-}" == "--update" ]]; then
  update=(--update-snapshots=all)
  shift
fi

site=output/vrt/site
baselines=games/fury/tests/browser/__screenshots__
mkdir -p output/vrt "$baselines"
node_modules/.bin/vite build --mode e2e --outDir "$site" --emptyOutDir --logLevel warn

export VRT=1 E2E_OUT_DIR="$site" E2E_RESULTS=output/vrt/out
run=(node node_modules/@playwright/test/cli.js test --project=stills ${update[@]+"${update[@]}"} "$@")
if [[ "${VRT_IN_IMAGE:-}" == 1 ]]; then
  exec "${run[@]}"
fi

version=$(node -p "require('@playwright/test/package.json').version")
name=$(basename "$PWD")
cid=$(docker create --init --ipc=host -w "/$name" -e VRT -e E2E_OUT_DIR -e E2E_RESULTS \
  "mcr.microsoft.com/playwright:v$version-noble" "${run[@]}")
trap 'docker rm -f "$cid" >/dev/null 2>&1 || true' EXIT

# The runner, the specs and what they import, and the site. node_modules keeps
# pnpm's links, so the three Playwright packages travel with their store dirs.
store=node_modules/.pnpm
inputs=(package.json tsconfig.json playwright.config.ts packages
  games/fury/package.json games/fury/src games/fury/tests/support games/fury/tests/fixtures
  "$baselines" "$site" node_modules/@playwright
  "$store/@playwright+test@$version" "$store/playwright@$version" "$store/playwright-core@$version")
inputs+=(games/fury/tests/browser/fury-*.ts)
# macOS tar would carry xattrs (com.apple.provenance), which docker cp cannot set.
(cd .. && COPYFILE_DISABLE=1 tar --no-xattrs -cf - "${inputs[@]/#/$name/}") | docker cp - "$cid:/"

status=0
docker start -a "$cid" || status=$?
rm -rf output/vrt/out
docker cp "$cid:/$name/output/vrt/out" output/vrt/out 2>/dev/null || true
if ((${#update[@]})) && ((status == 0)); then
  docker cp "$cid:/$name/$baselines/." "$baselines"
fi
exit "$status"
