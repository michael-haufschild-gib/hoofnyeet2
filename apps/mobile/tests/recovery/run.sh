#!/bin/bash
# JAVA_HOME=/path/to/jdk bash apps/mobile/tests/recovery/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ -z "${JAVA_HOME:-}" || ! -x "$JAVA_HOME/bin/java" ]]; then
    echo 'Set JAVA_HOME to a JDK supporting Java 21.' >&2
    exit 1
fi
sdk=node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor
app=android/app/src/main/java/invalid/kiln/fury/offline

# Compile the activity body and installed callback contract against local device fakes.
# Source-file mode keeps the compilation in memory even without an Android SDK.
{
    cat tests/recovery/RecoveryTest.java
    sed -E '/^(package|import) /d' "$sdk/WebViewListener.java" "$app/MainActivity.java"
} | "$JAVA_HOME/bin/java" --source 21 /dev/stdin
require() {
    grep -Fq "$2" "$1" || { echo "Missing $2 in $1" >&2; exit 1; }
}
require "$sdk/BridgeActivity.java" 'protected final Bridge.Builder bridgeBuilder'
require "$sdk/BridgeActivity.java" 'protected int activityDepth'
require "$sdk/Bridge.java" 'public Builder addWebViewListener(WebViewListener'
require android/app/build.gradle 'targetSdk = rootProject.ext.targetSdkVersion'
for name in app_name renderer_lost reopen_game close_game; do
    require android/app/src/main/res/values/strings.xml "name=\"$name\""
done
