#!/bin/sh
# Rehace la careta completa desde las fotos de referencia y el logo original: public/moldes/careta. Tarda cerca de un minuto.
# Uso: modelado/careta/todo.sh [carpeta de trabajo]
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); M="$R/modelado/careta"; SAL="${1:-$(mktemp -d)}"; PY="${PY:-/opt/blender-venv/bin/python}"
mkdir -p "$SAL" "$R/public/moldes/careta/3d"; cd "$R"
"$PY" "$M/construir.py" "$SAL"                               # piezas.pkl
"$PY" "$M/molde.py" "$SAL"                                   # molde.json
"$PY" "$M/texturas.py" "$SAL"                                # relieves de la piel y logo de las cintas
"$PY" "$R/modelado/exportar.py" "$SAL" careta.glb ovalo      # sombras horneadas y GLB
npx gltf-transform meshopt "$SAL/careta.glb" "$R/public/moldes/careta/3d/careta.glb" --level high --quantization-volume scene
"$PY" "$M/verificar.py" "$SAL"                               # fidelidad.json contra las fotos
