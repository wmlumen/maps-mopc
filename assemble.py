import json, collections, math
parts = collections.OrderedDict()
with open('_chunks.txt', encoding='utf-8') as f:
    for line in f:
        line = line.rstrip('\n')
        if not line: continue
        key, _, payload = line.partition('|')
        parts.setdefault(key, []).append(payload)

exp = {'L0P0':266,'L1P0':15,'L2P0':50,'L2P1':251,'L2P2':3,'L3P0':141,'L3P1':200,'L4P0':131}
out = {}
ok = True
for k, chunks in parts.items():
    s = ''.join(chunks)
    pts = [[float(x) for x in p.split(' ')] for p in s.split(';')]
    out[k] = pts
    status = 'OK' if len(pts) == exp[k] else 'MISMATCH'
    if status == 'MISMATCH': ok = False
    print(f'{k}: {len(pts)} (esperado {exp[k]}) {status}')

def hav(a, b):
    R = 6371.0; t = math.pi/180
    dlat = (b[1]-a[1])*t; dlon = (b[0]-a[0])*t
    h = math.sin(dlat/2)**2 + math.cos(a[1]*t)*math.cos(b[1]*t)*math.sin(dlon/2)**2
    return 2*R*math.asin(math.sqrt(h))

print('---')
for k, pts in out.items():
    L = sum(hav(pts[i-1], pts[i]) for i in range(1, len(pts)))
    print(f'{k}: {L:.1f} km')

json.dump(out, open('_parts.json','w'), separators=(',',':'))
print('ok' if ok else 'REVISAR')
