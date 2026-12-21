#!/bin/bash
# No physical-device readings. Run real observers against scripted status changes.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${JAVA_HOME:?Set JAVA_HOME to a JDK supporting Java 21}"
app=android/app/src/main/java/invalid/kiln/fury/offline
{
    cat tests/thermal/ThermalBridgeTest.java
    sed -E '/^(package|import) /d' "$app/FuryThermalPlugin.java"
} | "$JAVA_HOME/bin/java" --source 21 /dev/stdin

umask 077
scratch=$(mktemp -d "${TMPDIR:-/tmp}/fury-thermal.XXXXXXXX")
trap 'rm -r "$scratch"' EXIT
export TMPDIR="$scratch"
swiftc -swift-version 5 -module-cache-path "$scratch/modules" \
    ios/App/App/FuryThermal.swift tests/thermal/main.swift -o "$scratch/check"
"$scratch/check"
