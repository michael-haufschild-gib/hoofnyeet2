#!/bin/bash
# JAVA_HOME=/path/to/jdk bash apps/mobile/tests/profile/check.sh
set -eu
cd "$(dirname "$0")/../.."

fail() { echo "Profile tests: $*" >&2; exit 1; }
command -v node >/dev/null || fail "Node.js is required."
[ "$(uname -s)" = Darwin ] || fail "Run on macOS for Darwin and CryptoKit."
[ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ] && [ -x "$JAVA_HOME/bin/javac" ] ||
    fail "Point JAVA_HOME at a JDK with Java 21 or newer."

scratch=$(mktemp -d "${TMPDIR:-/tmp}/fury-profile.XXXXXXXX")
trap 'rm -r "$scratch"' EXIT
trap 'exit 1' HUP INT TERM
export TMPDIR="$scratch"
command -v swiftc >/dev/null && swiftc --version >/dev/null 2>&1 || fail "macOS Swift toolchain is required."
node --import tsx tests/profile/schema.mjs > "$scratch/cases"

android=android/app/src/main/java/invalid/kiln/fury/offline
"$JAVA_HOME/bin/javac" --release 21 -Xlint:all -d "$scratch/classes" \
    "$android/FuryProfileStore.java" tests/profile/java/FuryProfileStoreTest.java
"$JAVA_HOME/bin/java" -Djava.io.tmpdir="$scratch" -cp "$scratch/classes" \
    invalid.kiln.fury.offline.FuryProfileStoreTest "$scratch/cases"

swiftc -parse-as-library -j 1 -module-cache-path "$scratch/cache" \
    ios/App/App/FuryProfileStore.swift tests/profile/swift/FuryProfileStoreTest.swift -o "$scratch/profile"
"$scratch/profile" "$scratch/cases"
