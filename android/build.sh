#!/usr/bin/env bash
# Builds TheFishFight.apk: the web game packed into a small Android app that shows it full screen.
# Needs a JDK and the Android SDK (build-tools and a platform). Usage: ANDROID_SDK=/path/to/sdk android/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_SDK:?set ANDROID_SDK to the Android SDK folder}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
JAR="$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar"
KEY="${KEYSTORE:-android/braxtonist.keystore}"          # made on first run; keep it to be able to install updates over old copies
OUT=android/build
rm -rf "$OUT" && mkdir -p "$OUT/assets/www" "$OUT/classes" "$OUT/dex"

# the game itself; the home-screen install bits of the web page are left out
cp -r src vendor fonts pets "$OUT/assets/www/"
grep -v -e 'rel="manifest"' -e 'apple-touch-icon' -e 'rel="icon"' index.html > "$OUT/assets/www/index.html"

"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A "$OUT/assets" "$OUT/res.zip"
javac -source 8 -target 8 -nowarn -cp "$JAR" -d "$OUT/classes" $(find android/src -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j ../unsigned.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass braxtonist -keypass braxtonist -alias braxtonist -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Braxtonist"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:braxtonist --key-pass pass:braxtonist --out TheFishFight.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose TheFishFight.apk | head -6
ls -la TheFishFight.apk
