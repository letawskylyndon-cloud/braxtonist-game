#!/usr/bin/env bash
# Builds Braxtonist.apk: the web game packed into a small Android app that shows it full screen.
# Needs a JDK and the Android SDK (build-tools and a platform). Usage: ANDROID_SDK=/path/to/sdk android/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_SDK:?set ANDROID_SDK to the Android SDK folder}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
JAR="$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar"
KEY="${KEYSTORE:-android/braxtonist.keystore}"          # made on first run; keep it to be able to install updates over old copies
OUT=android/build
rm -rf "$OUT" && mkdir -p "$OUT/assets/www/fonts" "$OUT/classes" "$OUT/dex"

# the game itself, with the title font packed in so nothing is fetched from the internet
cp -r src vendor "$OUT/assets/www/"
cp android/fonts/*.woff2 "$OUT/assets/www/fonts/"
python3 - "$OUT/assets/www/index.html" <<'PY'
import sys
s = open('index.html').read()
link = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap">'
assert link in s
s = s.replace(link, '<style>@font-face { font-family: "Press Start 2P"; src: url("fonts/press-start-2p-latin-400-normal.woff2") format("woff2"); }</style>')
open(sys.argv[1], 'w').write(s)
PY

"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A "$OUT/assets" "$OUT/res.zip"
javac -source 8 -target 8 -nowarn -cp "$JAR" -d "$OUT/classes" $(find android/src -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j ../unsigned.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass braxtonist -keypass braxtonist -alias braxtonist -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Braxtonist"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:braxtonist --key-pass pass:braxtonist --out Braxtonist.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose Braxtonist.apk | head -6
ls -la Braxtonist.apk
