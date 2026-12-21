#!/bin/sh
set -eu
cd "$(dirname "$0")/../../../.."
test "$(uname -s)" = Darwin || { echo "The WKWebView test needs macOS." >&2; exit 1; }
kit=apps/mobile/node_modules/@capacitor/ios/Sources/Capacitor
test -f output/mobile-native/ios/App/App/public/index.html || { echo "Run pnpm build:mobile first." >&2; exit 1; }
tmp=$(mktemp -d "${TMPDIR:-/tmp}/fury-webkit.XXXXXX")
trap 'rm -r "$tmp"' EXIT
printf '%s\n' '#import <WebKit/WebKit.h>' > "$tmp/Imports.h"
swiftc -parse-as-library -j 1 -import-objc-header "$tmp/Imports.h" \
    "$kit/WebViewAssetHandler.swift" "$kit/Router.swift" \
    output/mobile-native/ios/App/App/FuryProfileStore.swift \
    apps/mobile/tests/webkit/LocalPlayer.swift -o "$tmp/player"
"$tmp/player" "$tmp/store" apps/mobile/tests/bridge.js apps/mobile/tests/webkit/controls.js
