#!/usr/bin/env python3
"""Pone un sello de versión en los enlaces propios de index.html.

Sin esto, el navegador sigue usando el CSS y el JS viejos durante los
minutos que GitHub Pages los deja en caché, y la página se ve a medias.
Correr antes de cada commit:  python3 -I sellar.py
"""
import re
import time

SELLO = time.strftime('%Y%m%d%H%M')
PROPIOS = r'(style\.css|data\.js|fondos\.js|estado\.js|mapa\.js|tabla\.js|admin\.js|exportar\.js|app\.js)'

html = open('index.html', encoding='utf-8').read()
nuevo, n = re.subn(
    r'((?:href|src)=")' + PROPIOS + r'(?:\?v=\d+)?(")',
    lambda m: m.group(1) + m.group(2) + '?v=' + SELLO + m.group(3),
    html)

if n:
    open('index.html', 'w', encoding='utf-8').write(nuevo)
print('sello %s en %d enlaces' % (SELLO, n))
