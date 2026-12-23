# -*- coding: utf-8 -*-
"""Arma la capa de la red vial nacional: une los tramos de cada ruta PY y los
simplifica fuerte, porque es fondo de referencia, no dato medido."""
import json, math, sys
from collections import defaultdict
sys.setrecursionlimit(20000)

SCR = '/tmp/claude-1000/-home-hp-250-g10/e6eebf50-4e41-49f5-ba02-52ec90646484/scratchpad'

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

def encadenar(tramos):
    puntas = defaultdict(list)
    for i, t in enumerate(tramos):
        puntas[t[0]].append(i); puntas[t[-1]].append(i)
    usados, cadenas = set(), []
    for i in range(len(tramos)):
        if i in usados: continue
        usados.add(i); cad = list(tramos[i]); creciendo = True
        while creciendo:
            creciendo = False
            for extremo in (0, 1):
                p = cad[-1] if extremo else cad[0]
                for j in puntas.get(p, []):
                    if j in usados: continue
                    t = tramos[j]
                    if t[0] != p and t[-1] != p: continue
                    otro = t[1:] if t[0] == p else list(reversed(t))[1:]
                    usados.add(j)
                    if extremo: cad.extend(otro)
                    else: cad[:0] = list(reversed(otro))
                    creciendo = True
                    break
        cadenas.append(cad)
    return cadenas

d = json.load(open(SCR + '/caminos.json', encoding='utf-8'))
porRuta = defaultdict(list)
for e in d['elements']:
    ref = e['tags'].get('ref')
    pts = [(round(g['lat'], 4), round(g['lon'], 4)) for g in e.get('geometry', [])]
    if ref and len(pts) > 1: porRuta[ref].append(pts)

salida, v_ini, v_fin = [], 0, 0
for ref in sorted(porRuta, key=lambda r: int(r[2:])):
    buenas = []
    for c in encadenar(porRuta[ref]):
        v_ini += len(c)
        if largo(c) < 10: continue
        s = simplificar([list(p) for p in c], 0.008)
        v_fin += len(s)
        buenas.append([[round(p[0], 4), round(p[1], 4)] for p in s])
    if buenas:
        salida.append({'n': ref, 't': buenas})

json.dump(salida, open('_caminos.json', 'w', encoding='utf-8'), ensure_ascii=False,
          separators=(',', ':'))
print('rutas:', len(salida), '| vértices', v_ini, '->', v_fin,
      '| bytes', len(json.dumps(salida, ensure_ascii=False, separators=(',', ':'))))
print(' ', ', '.join('%s(%d)' % (r['n'], len(r['t'])) for r in salida))
