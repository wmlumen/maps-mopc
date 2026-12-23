# -*- coding: utf-8 -*-
"""Arma la capa hidrográfica: toma los ríos nombrados de OSM, los recorta a
Paraguay con los polígonos departamentales, une los tramos en cadenas y los
simplifica. Produce _rios.json."""
import json, math, unicodedata
from collections import defaultdict

SCR = '/tmp/claude-1000/-home-hp-250-g10/e6eebf50-4e41-49f5-ba02-52ec90646484/scratchpad'

def norm(t):
    t = unicodedata.normalize('NFD', (t or '').lower())
    return ''.join(c for c in t if unicodedata.category(c) != 'Mn')

# nivel 1: los tres grandes, siempre visibles; nivel 2: el resto
NIVEL1 = ['rio paraguay', 'rio parana', 'rio pilcomayo']
NIVEL2 = ['rio apa', 'rio aquidaban', 'rio ypane', 'rio jejui', 'rio jejui guazu',
          'rio jejuimi', 'rio tebicuary', 'rio tebicuary mi', 'rio tebicuary-mi',
          'rio monday', 'rio acaray', 'rio verde', 'rio confuso', 'rio montelindo',
          'rio negro', 'rio salado', 'rio piribebuy', 'rio yguazu', 'rio nacunday',
          'rio itambey', 'rio carapa', 'rio capiibary', 'rio aguaray guazu']

NOMBRES = {
    'rio paraguay': 'Río Paraguay', 'rio parana': 'Río Paraná',
    'rio pilcomayo': 'Río Pilcomayo', 'rio apa': 'Río Apa',
    'rio aquidaban': 'Río Aquidabán', 'rio ypane': 'Río Ypané',
    'rio jejui': 'Río Jejuí', 'rio jejui guazu': 'Río Jejuí Guazú',
    'rio jejuimi': 'Río Jejuí Mí', 'rio tebicuary': 'Río Tebicuary',
    'rio tebicuary mi': 'Río Tebicuary Mí', 'rio tebicuary-mi': 'Río Tebicuary Mí',
    'rio monday': 'Río Monday', 'rio acaray': 'Río Acaray',
    'rio verde': 'Río Verde', 'rio confuso': 'Río Confuso',
    'rio montelindo': 'Río Montelindo', 'rio negro': 'Río Negro',
    'rio salado': 'Río Salado', 'rio piribebuy': 'Río Piribebuy',
    'rio yguazu': 'Río Yguazú', 'rio nacunday': 'Río Ñacunday',
    'rio itambey': 'Río Itambey', 'rio carapa': 'Río Carapá',
    'rio capiibary': 'Río Capiibary', 'rio aguaray guazu': 'Río Aguaray Guazú',
}

def nivel(nombre):
    n = norm(nombre).replace('  ', ' ').strip()
    n = n.split(' / ')[0].split(' (')[0].split(' - ')[0].strip()
    if n in NIVEL1: return 1, n
    if n in NIVEL2: return 2, n
    return 0, n

# ---- Paraguay según los polígonos departamentales ya simplificados ----
# los departamentos vienen de data.js, ya en [lat, lon]; 'r' es lista de anillos
import re as _re
_D = json.loads(_re.sub(r'^.*?window\.DATA = ', '',
                        open('data.js', encoding='utf-8').read(),
                        flags=_re.S).rstrip().rstrip(';'))
POLIS = []
for d in _D['deptos']:
    for anillo in d['r']:
        la = [p[0] for p in anillo]; lo = [p[1] for p in anillo]
        POLIS.append((min(la), max(la), min(lo), max(lo), anillo))
PLA = (min(p[0] for p in POLIS), max(p[1] for p in POLIS))
PLO = (min(p[2] for p in POLIS), max(p[3] for p in POLIS))

def dentro_anillo(la, lo, anillo):
    adentro = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        ai, aj = anillo[i], anillo[j]
        if (ai[1] > lo) != (aj[1] > lo):
            x = (aj[0] - ai[0]) * (lo - ai[1]) / (aj[1] - ai[1]) + ai[0]
            if la < x: adentro = not adentro
        j = i
    return adentro

M = 0.12   # margen: deja pasar los ríos que hacen de frontera
def en_paraguay(la, lo):
    if not (PLA[0] - M <= la <= PLA[1] + M and PLO[0] - M <= lo <= PLO[1] + M):
        return False
    for mila, mala, milo, malo, anillo in POLIS:
        if mila - M <= la <= mala + M and milo - M <= lo <= malo + M:
            if dentro_anillo(la, lo, anillo): return True
            # cerca del borde cuenta: los ríos limítrofes corren justo por fuera
            if (mila - 0.04 <= la <= mala + 0.04 and milo - 0.04 <= lo <= malo + 0.04):
                return True
    return False

# ---- cargar y filtrar ----
d = json.load(open(SCR + '/rios.json', encoding='utf-8'))
porRio = defaultdict(list)
for e in d['elements']:
    niv, clave = nivel(e['tags'].get('name'))
    if not niv: continue
    pts = [(round(g['lat'], 4), round(g['lon'], 4)) for g in e.get('geometry', [])]
    if len(pts) < 2: continue
    if not any(en_paraguay(la, lo) for la, lo in pts[::max(1, len(pts)//6)]): continue
    porRio[(niv, clave)].append(pts)

# ---- unir tramos extremo con extremo ----
def encadenar(tramos):
    puntas = defaultdict(list)
    for i, t in enumerate(tramos):
        puntas[t[0]].append(i); puntas[t[-1]].append(i)
    usados, cadenas = set(), []
    for i in range(len(tramos)):
        if i in usados: continue
        usados.add(i)
        cad = list(tramos[i])
        creciendo = True
        while creciendo:
            creciendo = False
            for extremo in (0, 1):
                p = cad[-1] if extremo else cad[0]
                for j in puntas.get(p, []):
                    if j in usados: continue
                    t = tramos[j]
                    otro = t[1:] if t[0] == p else list(reversed(t))[1:]
                    if t[0] != p and t[-1] != p: continue
                    usados.add(j)
                    if extremo: cad.extend(otro)
                    else: cad[:0] = list(reversed(otro))
                    creciendo = True
                    break
        cadenas.append(cad)
    return cadenas

def perp(p, a, b):
    if a == b: return math.hypot(p[0]-a[0], p[1]-a[1])
    dy, dx = b[0]-a[0], b[1]-a[1]
    return abs(dy*(a[1]-p[1]) - (a[0]-p[0])*dx) / math.hypot(dy, dx)

def simplificar(pts, tol):
    if len(pts) < 3: return pts
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        d = perp(pts[i], pts[0], pts[-1])
        if d > dmax: dmax, idx = d, i
    if dmax > tol:
        return simplificar(pts[:idx+1], tol)[:-1] + simplificar(pts[idx:], tol)
    return [pts[0], pts[-1]]

def hav(a, b):
    R = 6371.0088
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp, dl = p2-p1, math.radians(b[1]-a[1])
    h = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(h))

def largo(pts):
    return sum(hav(pts[i], pts[i+1]) for i in range(len(pts)-1))

salida, v_ini, v_fin = [], 0, 0
import sys
sys.setrecursionlimit(20000)
for (niv, clave), tramos in sorted(porRio.items()):
    cadenas = encadenar(tramos)
    tol = 0.004 if niv == 1 else 0.006
    buenas = []
    for c in cadenas:
        v_ini += len(c)
        if largo(c) < (8 if niv == 1 else 15): continue
        s = simplificar([list(p) for p in c], tol)
        v_fin += len(s)
        buenas.append([[round(p[0], 4), round(p[1], 4)] for p in s])
    if not buenas: continue
    nombre = NOMBRES.get(clave, clave.title())
    salida.append({'n': nombre, 'z': niv, 't': buenas})

salida.sort(key=lambda r: (r['z'], r['n']))
json.dump(salida, open('_rios.json', 'w', encoding='utf-8'), ensure_ascii=False,
          separators=(',', ':'))
print('ríos:', len(salida), '| vértices', v_ini, '->', v_fin,
      '| bytes', len(json.dumps(salida, ensure_ascii=False, separators=(',', ':'))))
for r in salida:
    print('  nivel %d  %-26s %2d tramos  %6.0f km' %
          (r['z'], r['n'], len(r['t']), sum(largo([tuple(p) for p in t]) for t in r['t'])))
