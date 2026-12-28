#!/usr/bin/env bash
# Build APK KaraokeKu tanpa unduhan dependensi Gradle (aplikasi tanpa AndroidX).
# Membutuhkan JDK 17 + Android SDK platform 34/build-tools 34.
# JAVA_HOME dan ANDROID_HOME bisa diatur dari lingkungan.
set -euo pipefail
cd "$(dirname "$0")"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
export JAVA_HOME ANDROID_HOME
export PATH="$JAVA_HOME/bin:$PATH"
BT="$ANDROID_HOME/build-tools/34.0.0"
AJAR="$ANDROID_HOME/platforms/android-34/android.jar"
OUT="app/build/manual"
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/res.zip"
sed 's|<manifest |<manifest package="com.anqqasa.karaokeku" |' \
  app/src/main/AndroidManifest.xml > "$OUT/AndroidManifest.xml"
"$BT/aapt2" link -I "$AJAR" --manifest "$OUT/AndroidManifest.xml" \
  -A app/src/main/assets --java "$OUT/gen" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code 10 --version-name 0.1.9 \
  -o "$OUT/unsigned.apk" "$OUT/res.zip"

find app/src/main/java "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 11 -target 11 -cp "$AJAR" \
  -d "$OUT/classes" @"$OUT/sources.txt"

"$BT/d8" --lib "$AJAR" --min-api 26 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/unsigned.apk" "$OUT/with-dex.apk"
(cd "$OUT/dex" && zip -q ../with-dex.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/with-dex.apk" "$OUT/aligned.apk"

if [ ! -f karaokeku-debug.keystore ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore karaokeku-debug.keystore \
    -storepass karaokeku -keypass karaokeku -alias karaokeku \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=KaraokeKu, O=Anqqasa, C=ID" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks karaokeku-debug.keystore --ks-pass pass:karaokeku \
  --key-pass pass:karaokeku --out "$OUT/KaraokeKu.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/KaraokeKu.apk" | head -4
"$BT/aapt2" dump badging "$OUT/KaraokeKu.apk" | head -6
ls -lh "$OUT/KaraokeKu.apk"
sha256sum "$OUT/KaraokeKu.apk"
