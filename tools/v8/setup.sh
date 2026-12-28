#!/bin/bash
# setup.sh <work folder>: everything a fresh machine needs to render art and look at the game. About three minutes.
set -e
S=${1:?work folder}; mkdir -p "$S"; cd "$(dirname "$0")/../.."
( npm ci > "$S/npm.log" 2>&1 && npx vite build --outDir "$S/build" --emptyOutDir > "$S/build.log" 2>&1 ) & A=$!
( python3 -m venv "$S/bpyenv" && "$S/bpyenv/bin/pip" install -q bpy==5.3.1 pillow numpy > "$S/pip.log" 2>&1 ) & B=$!
( python3 -c 'import PIL' 2>/dev/null || pip install -q pillow > "$S/pil.log" 2>&1 ) & C=$!
wait $A; wait $B; wait $C
"$S/bpyenv/bin/python" -c 'import bpy; print("Blender", bpy.app.version_string)'
ls "$S/build/index.html"
