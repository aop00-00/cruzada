#!/bin/bash
# Reconstruye el guante 3D completo: geometria -> texturas + sombras -> GLB comprimido.
set -e; cd "$(dirname "$0")/.."; PY=${PY:-/opt/blender-venv/bin/python}; T=${1:-/tmp/guante3d}; mkdir -p "$T"
$PY modelado/construir.py "$T" "${2:-.04}" "${3:-90000}" | grep -E "total|Error" 
$PY modelado/texturas.py "$T" > "$T/tex.log" & $PY modelado/exportar.py "$T" 2>&1 | grep -E "^AO|^glb|Error|line"; wait
npx gltf-transform meshopt "$T/guante.glb" public/moldes/agujeta/3d/guante.glb --level high --quantization-volume scene | grep -i "guante.glb"
