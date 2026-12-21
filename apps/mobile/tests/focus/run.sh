#!/bin/sh
# Run both focus policies without an iOS or Android SDK.
set -eu

fail() {
  printf 'FuryFocus: %s\n' "$1" >&2
  exit 1
}

[ -n "${JAVA_HOME:-}" ] || fail 'set JAVA_HOME to a JDK with --release 21 support'
[ -x "$JAVA_HOME/bin/javac" ] || fail "missing compiler at $JAVA_HOME/bin/javac"
[ -x "$JAVA_HOME/bin/java" ] || fail "missing runtime at $JAVA_HOME/bin/java"
command -v swiftc >/dev/null 2>&1 || fail 'swiftc is required on PATH'
if [ "$(command -v swiftc)" = /usr/bin/swiftc ] && command -v xcode-select >/dev/null 2>&1; then
  xcode-select -p >/dev/null 2>&1 || fail 'swiftc requires an active developer toolchain'
fi

tests=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
mobile="$tests/../.."
android="$mobile/android/app/src/main/java/invalid/kiln/fury/offline"
ios="$mobile/ios/App/App"
umask 077
base=$(CDPATH= cd -P "${TMPDIR:-/tmp}" && pwd)
scratch=$(mktemp -d "$base/fury-focus.XXXXXXXX")
trap 'rm -r "$scratch"' 0
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
export TMPDIR="$scratch"

"$JAVA_HOME/bin/javac" --release 21 -encoding UTF-8 -d "$scratch/classes" \
  "$android/FuryFocusState.java" "$tests/java/FuryFocusStateTest.java"
"$JAVA_HOME/bin/java" -cp "$scratch/classes" invalid.kiln.fury.offline.FuryFocusStateTest

swiftc -swift-version 5 -module-cache-path "$scratch/modules" \
  "$ios/FuryFocusState.swift" "$tests/swift/main.swift" -o "$scratch/focus"
"$scratch/focus"
