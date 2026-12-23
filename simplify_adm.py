import json, sys

def perp(p, a, b):
    (x, y), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx-ax, by-ay
    if dx == 0 and dy == 0:
        return ((x-ax)**2 + (y-ay)**2) ** .5
    t = max(0, min(1, ((x-ax)*dx + (y-ay)*dy) / (dx*dx + dy*dy)))
    return ((x - (ax+t*dx))**2 + (y - (ay+t*dy))**2) ** .5

def dp(pts, tol):
    if len(pts) < 3:
        return pts
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        d = perp(pts[i], pts[0], pts[-1])
        if d > dmax:
            dmax, idx = d, i
    if dmax > tol:
        return dp(pts[:idx+1], tol)[:-1] + dp(pts[idx:], tol)
    return [pts[0], pts[-1]]

sys.setrecursionlimit(20000)
TOL = float(sys.argv[2]) if len(sys.argv) > 2 else 0.012
src = json.load(open(sys.argv[1]))

out, total = [], 0
for f in src['features']:
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    rings = []
    for poly in polys:
        for ring in poly:
            pts = [[round(c[0], 3), round(c[1], 3)] for c in ring]
            s = dp(pts, TOL)
            # drop near-degenerate rings (slivers, tiny islands)
            if len(s) < 5:
                continue
            if s[0] != s[-1]:
                s.append(s[0])
            rings.append(s)
            total += len(s)
    if rings:
        out.append({'n': f['properties']['shapeName'].title(), 'r': rings})

json.dump(out, open('_adm1.json', 'w'), separators=(',', ':'))
print(f'tol={TOL}  deptos={len(out)}  vertices={total}  bytes={len(open("_adm1.json").read())}')
