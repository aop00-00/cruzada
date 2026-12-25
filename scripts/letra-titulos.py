"""
Saca de Fraunces (OFL) la única letra que usan los títulos: seminegrita y suave (SOFT 100). Pesa 17 KB en vez de 59, y
se ve igual en la ficha: ahí se dibuja en un lienzo, que no entiende `font-variation-settings`.
Uso: pip install fonttools brotli && python3 scripts/letra-titulos.py
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

RAIZ = Path(__file__).resolve().parent.parent
DE = RAIZ / 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-soft-normal.woff2'
A = RAIZ / 'src/marca/letras/fraunces-titulos.woff2'

letra = instancer.instantiateVariableFont(TTFont(DE), {'SOFT': 100, 'wght': 600})
opciones = subset.Options(layout_features=['kern', 'liga', 'ccmp', 'locl'])
recorte = subset.Subsetter(opciones)
# Sin los acentos sueltos: una letra que no viene (ń, ź) sale entonces completa de la letra de respaldo, y no con el acento corrido.
recorte.populate(unicodes=[u for u in letra.getBestCmap() if not 0x300 <= u <= 0x36F])
recorte.subset(letra)
letra.flavor = 'woff2'
A.parent.mkdir(parents=True, exist_ok=True)
letra.save(A)
print(A, A.stat().st_size)
