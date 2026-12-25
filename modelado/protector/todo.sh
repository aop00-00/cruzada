#!/bin/sh
# Rehace el protector completo desde las fotos de referencia: public/moldes/protector. Tarda unos cinco minutos.
# Uso: modelado/protector/todo.sh [carpeta de trabajo]
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); M="$R/modelado/protector"; SAL="${1:-$(mktemp -d)}"; PY="${PY:-/opt/blender-venv/bin/python}"
mkdir -p "$SAL" "$R/public/moldes/protector/3d"; cd "$R"
"$PY" "$M/construir.py" "$SAL"                                  # piezas.pkl
"$PY" "$M/molde.py"                                             # molde.json
"$PY" "$M/texturas.py"                                          # relieves de la piel, resorte y correas
"$PY" "$R/modelado/exportar.py" "$SAL" protector.glb ovalo      # sombras horneadas y GLB
npx gltf-transform meshopt "$SAL/protector.glb" "$R/public/moldes/protector/3d/protector.glb" --level high --quantization-volume scene
"$PY" "$M/verificar.py" "$SAL"                                  # fidelidad.json contra las fotos
