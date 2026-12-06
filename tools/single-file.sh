#!/usr/bin/env bash
# Packs the whole game into one file, TheFishFight.html, that opens straight from a computer's disk with no web server:
# the scripts are bundled into one, and the font is written into the page. Needs esbuild (npm install esbuild).
# Usage: ESBUILD=/path/to/esbuild tools/single-file.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ESBUILD="${ESBUILD:-npx esbuild}"
TMP="$(mktemp -d)"
$ESBUILD src/main.js --bundle --format=esm --minify --legal-comments=inline --alias:three=./vendor/three.module.min.js --outfile="$TMP/game.js" --log-level=warning
python3 - "$TMP/game.js" <<'PY'
import base64, sys
s = open('index.html').read()
js = open(sys.argv[1]).read().replace('</script', '<\\/script')
font = base64.b64encode(open('fonts/press-start-2p-latin-400-normal.woff2', 'rb').read()).decode()
old = 'url("fonts/press-start-2p-latin-400-normal.woff2")'
assert old in s
s = s.replace(old, 'url("data:font/woff2;base64,' + font + '")')
# the home-screen install tags and the separate script files are not needed in a single file
s = '\n'.join(l for l in s.split('\n') if not any(k in l for k in ('rel="manifest"', 'apple-touch-icon', 'rel="icon"', 'type="importmap"', 'src="./src/main.js"')))
import glob, re
for f in glob.glob('pets/*.jpg'):                    # pet pictures are written into the script as well
    js = js.replace(f, 'data:image/jpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode())
assert '</body>' in s
s = s.replace('</body>', '<script type="module">\n' + js + '\n</script>\n</body>')
open('TheFishFight.html', 'w').write(s)
print('TheFishFight.html', len(s) // 1024, 'KB')
PY
rm -rf "$TMP"
