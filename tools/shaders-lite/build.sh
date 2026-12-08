#!/bin/sh
# Rebuilds vendor/shaders-lite.js: the Shaders engine (npm shaders@5.0.1) with only the effects this page uses and no telemetry.
# About half the size of the full CDN bundle (452 KB vs 882 KB gzipped). Add an effect: import it in entry.js and run this again.
set -e
cd "$(dirname "$0")"
OUT="$(pwd)/../../vendor/shaders-lite.js"
DIR=$(mktemp -d)
cp entry.js "$DIR/"
cd "$DIR"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund shaders@5.0.1 esbuild@0.25
# createShader without the registry of every effect and without telemetry; the effects come from entry.js instead.
python3 - <<'PY'
s = open('node_modules/shaders/dist/js/createShader.js').read()
s = s.replace('from "../core/index.js"', 'from "shaders/core"')
s = s.replace('import { getAllShaders } from "../core/registry.js";\n', '')
s = s.replace('import { isExternalUser, startTelemetry } from "../core/telemetry/index.js";\n', '')
s = s.replace(s[s.index('\tgetAllShaders().forEach'):s.index('\tfor (const custom of options?.components')], '')
s = s.replace('if (isExternalUser()) {', 'if (false) {')
s = s.replace('startTelemetry(renderer, "5.0.1", options?.disableTelemetry || false, false)', 'null')
open('createShader-lite.js', 'w').write(s)
PY
node_modules/.bin/esbuild entry.js --bundle --format=esm --minify --target=es2022 --outfile="$OUT"
echo "built $OUT"
