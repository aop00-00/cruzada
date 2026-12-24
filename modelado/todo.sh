#!/bin/bash
# Reconstruye el guante 3D completo: geometria -> texturas + sombras -> GLB comprimido.
# uso: todo.sh [carpeta] [paso] [triangulos]   |   todo.sh logos  (solo las texturas de los logos, menos de un minuto)
set -e; cd "$(dirname "$0")/.."; PY=${PY:-/opt/blender-venv/bin/python}
if [ "$1" = logos ]; then exec $PY modelado/texturas.py logos; fi
T=${1:-/tmp/guante3d}; mkdir -p "$T"
$PY modelado/construir.py "$T" "${2:-.04}" "${3:-90000}" | grep -E "total|Error" 
$PY modelado/texturas.py "$T" > "$T/tex.log" & $PY modelado/exportar.py "$T" 2>&1 | grep -E "^AO|^glb|Error|line"; wait $!
npx gltf-transform meshopt "$T/guante.glb" public/moldes/agujeta/3d/guante.glb --level high --quantization-volume scene | grep -i "guante.glb"
