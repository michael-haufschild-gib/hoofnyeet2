#!/bin/bash
# Run the plugin against a fake motor without changing OS settings or generating a pulse.
set -euo pipefail
cd "$(dirname "$0")/../.."
app=android/app/src/main/java/invalid/kiln/fury/offline
{
    cat tests/haptics/HapticsBridgeTest.java
    sed -E '/^(package|import) /d' "$app/FuryHapticsPlugin.java"
} | "${JAVA_HOME:?Set JAVA_HOME to a JDK supporting Java 21}/bin/java" --source 21 /dev/stdin
