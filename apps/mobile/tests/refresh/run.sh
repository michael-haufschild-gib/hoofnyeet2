#!/bin/sh
# With no argument, exercise the policy on the JDK alone. Never sign, install or run an APK.
set -eu
: "${JAVA_HOME:?Set JAVA_HOME to a JDK supporting --release 17}"
src=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
umask 077
tmp=$(mktemp -d "${TMPDIR:-/tmp}/fury-refresh.XXXXXXXX")
trap 'rm -r "$tmp"' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

"$JAVA_HOME/bin/javac" --release 17 -d "$tmp/check" "$src/Trial.java" "$src/TrialTest.java"
"$JAVA_HOME/bin/java" -cp "$tmp/check" invalid.kiln.refresh.TrialTest

if [ "$#" -eq 0 ]; then exit 0; fi
if [ "$#" -ne 1 ] || [ -e "$1" ] || [ -L "$1" ]; then
    echo "Pass one unused absolute output path for the unsigned test APK" >&2
    exit 1
fi
case "$1" in /*.apk) ;; *) echo 'Use an absolute .apk path' >&2; exit 1 ;; esac
: "${ANDROID_HOME:?Set ANDROID_HOME to a local SDK containing platform 37}"
BUILD_TOOLS=${BUILD_TOOLS:-"$ANDROID_HOME/build-tools/36.0.0"}
api="$ANDROID_HOME/platforms/android-37.0/android.jar"
if [ ! -r "$api" ]; then api="$ANDROID_HOME/platforms/android-37/android.jar"; fi
[ -r "$api" ] || { echo "Missing Android platform 37.0 or 37 in $ANDROID_HOME" >&2; exit 1; }
for tool in aapt2 d8 zipalign; do
    [ -x "$BUILD_TOOLS/$tool" ] || { echo "Missing tool: $BUILD_TOOLS/$tool" >&2; exit 1; }
done
mkdir "$tmp/dex"
"$JAVA_HOME/bin/javac" --release 17 -classpath "$api" -d "$tmp/classes" \
    "$src/Trial.java" "$src/RefreshProbe.java"
"$BUILD_TOOLS/d8" --min-api 31 --lib "$api" --output "$tmp/dex" \
    "$tmp/classes/invalid/kiln/refresh/"*.class
"$BUILD_TOOLS/aapt2" link -I "$api" --manifest "$src/AndroidManifest.xml" -o "$tmp/test.apk"
"$JAVA_HOME/bin/jar" uf "$tmp/test.apk" -C "$tmp/dex" classes.dex
"$BUILD_TOOLS/zipalign" 4 "$tmp/test.apk" "$1"
"$BUILD_TOOLS/zipalign" -c 4 "$1"
"$JAVA_HOME/bin/jar" tf "$1" | grep -qx 'classes[.]dex'
