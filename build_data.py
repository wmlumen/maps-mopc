import json

partes = json.load(open('_parts.json'))
adm1   = json.load(open('_adm1.json'))
d068   = json.load(open('_d068.json'))   # tramos de la D068 tomados de OpenStreetMap


def _perp(p, a, b):
    (x, y), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return ((x - ax) ** 2 + (y - ay) ** 2) ** .5
    t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return ((x - (ax + t * dx)) ** 2 + (y - (ay + t * dy)) ** 2) ** .5


def simplificar(pts, tol=0.00004):
    if len(pts) < 3:
        return pts
    dmax, idx = 0, 0
    for i in range(1, len(pts) - 1):
        d = _perp(pts[i], pts[0], pts[-1])
        if d > dmax:
            dmax, idx = d, i
    if dmax > tol:
        return simplificar(pts[:idx + 1], tol)[:-1] + simplificar(pts[idx:], tol)
    return [pts[0], pts[-1]]


# Pasos con Argentina, con la clasificacion de Migraciones del 21/12/2026.
# El estado del semaforo sigue siendo el de la tabla; esto es el detalle de cada paso.
PASOS_AR = [
    ('Pilar – Puerto Cano / Puerto Bermejo',   -26.8583, -58.3034, 'clausurado'),
    ('Alberdi – Puerto Formosa',               -26.1854, -58.1425, 'clausurado'),
    ('Gral. Bruguez – Gral. Belgrano',         -24.7508, -58.8232, 'clausurado'),
    ('Itá Enramada – Puerto Pilcomayo',        -25.3613, -57.6470, 'balsa'),
    ('Itá Corá – Puerto Itatí',                -27.2343, -58.2131, 'balsa'),
    ('Pdte. Franco – Puerto Iguazú',           -25.5652, -54.6156, 'balsa'),
    ('Bella Vista Sur – Corpus Christi',       -27.0422, -55.5771, 'balsa'),
    ('Puerto Triunfo – Puerto Rico',           -26.7821, -55.0382, 'balsa'),
    ('Capitán Meza – Jardín América',          -26.8303, -55.3387, 'balsa'),
    ('Mayor Otaño – Puerto Eldorado',          -26.3534, -54.7215, 'balsa'),
    ('Puerto Ape Aime – Montecarlo',           -26.5626, -54.8102, 'balsa'),
    ('Puerto 7 de Agosto – Puerto Piray',      -26.4028, -54.8061, 'balsa'),
    ('Nanawa – Clorinda',                      -25.2803, -57.7030, 'dificultad'),
    ('Paso de Patria – Paso de la Patria',     -27.2427, -58.5417, 'dificultad'),
    ('Puerto Cerrito – Yahapé',                -27.3394, -57.6398, 'dificultad'),
    ('Panchito López – Itá Ibaté',             -27.3876, -57.2871, 'dificultad'),
]

CORREDORES = [
    # 'e' lleva un estado por fecha, en el orden de FECHAS; 'ref' marca las
    # fechas cuyo informe no detallaba ese corredor y se arrastra el anterior.
    dict(id='D032',   nombre='D032 – Liberación–Choré',   zona='San Pedro',
         e=['critico', 'habilitado', 'habilitado'], ref=[],
         nota='Camino auxiliar sobre el arroyo Mbói en uso.', partes=['L1P0']),
    dict(id='D068',   nombre='D068 – San Antonio',        zona='Central',
         e=['alto', 'habilitado', 'habilitado'], ref=[1],
         nota='Puente sobre el arroyo Guasú reparado y habilitado.', partes=[], osm='d068',
         puntos=[('Puente sobre el arroyo Guasú', -25.4051, -57.5720, 'puente_ok')]),
    dict(id='PY08',   nombre='PY08 – San Pedro',          zona='San Pedro',
         e=['critico', 'alto', 'precaucion'], ref=[],
         nota='Paso sobre el río Jejuí rehabilitado en condiciones provisorias.',
         partes=['L0P0']),
    dict(id='PY05',   nombre='PY05 – Yby Yaú',            zona='Concepción / Amambay',
         e=['critico', 'alto', 'alto'], ref=[0, 2],
         nota="Paso auxiliar sobre el arroyo Ñe'ã: un carril alternado.", partes=['L4P0']),
    dict(id='PY22',   nombre='PY22 – Concepción',         zona='Concepción',
         e=['critico', 'critico', 'critico'], ref=[1, 2],
         nota='Persisten cierres y restricciones.', partes=['L2P1', 'L2P2', 'L2P0']),
    dict(id='PY04',   nombre='PY04 – Ñeembucú',           zona='Ñeembucú',
         e=['critico', 'critico', 'critico'], ref=[0, 1, 2],
         nota='Cortes controlados por inundaciones.', partes=['L3P0', 'L3P1']),
    dict(id='FALCON', nombre='Puerto Falcón–Clorinda',    zona='Pdte. Hayes / frontera AR',
         e=['critico', 'critico', 'critico'], ref=[],
         nota='Cerrado desde el 21/12 a las 00:00, sin fecha de reapertura.', partes=[],
         puntos=[('Puente Internacional San Ignacio de Loyola', -25.2643, -57.7243, 'cerrado')]),
    dict(id='ARG',    nombre='Otros pasos con Argentina', zona='Frontera AR',
         e=['critico', 'critico', 'critico'], ref=[1, 2],
         nota='Sin habilitaciones reportadas.', partes=[], puntos=PASOS_AR,
         alterna=('Encarnación – Posadas (desvío recomendado)', -27.3683, -55.8595)),
    dict(id='ASU',    nombre='Accesos de Asunción',       zona='Asunción / Central',
         e=['alto', 'alto', 'alto'], ref=[0, 1, 2],
         nota='Persisten desvíos y restricciones.', partes=[],
         area=(-25.2900, -57.5400, 22)),
]

# adjuntar geometría (lat,lng para Leaflet) y longitud en km
import math
def hav(a, b):
    R, t = 6371.0, math.pi / 180
    dlat, dlon = (b[1]-a[1])*t, (b[0]-a[0])*t
    h = math.sin(dlat/2)**2 + math.cos(a[1]*t)*math.cos(b[1]*t)*math.sin(dlon/2)**2
    return 2 * R * math.asin(math.sqrt(h))

for c in CORREDORES:
    tramos, km = [], 0.0
    for key in c['partes']:
        pts = partes[key]
        km += sum(hav(pts[i-1], pts[i]) for i in range(1, len(pts)))
        tramos.append([[round(p[1], 5), round(p[0], 5)] for p in pts])

    if c.get('osm') == 'd068':
        for cadena in d068:
            largo = sum(hav(cadena[i-1], cadena[i]) for i in range(1, len(cadena)))
            if largo < 0.3:
                continue
            km += largo
            s2 = simplificar(cadena)
            tramos.append([[round(p[1], 5), round(p[0], 5)] for p in s2])

    c['tramos'] = tramos
    c['km'] = round(km, 1) if tramos else None

    # marcador del corredor: el vertice que cae en la mitad del recorrido
    c['marcador'] = None
    if tramos:
        largo = max(tramos, key=lambda t: sum(hav([q[1], q[0]], [r[1], r[0]])
                                              for q, r in zip(t, t[1:])))
        total = sum(hav([q[1], q[0]], [r[1], r[0]]) for q, r in zip(largo, largo[1:]))
        acc = 0.0
        c['marcador'] = largo[len(largo) // 2]
        for q, r in zip(largo, largo[1:]):
            acc += hav([q[1], q[0]], [r[1], r[0]])
            if acc >= total / 2:
                c['marcador'] = r
                break
    c['puntos'] = [list(x) for x in c.get('puntos', [])]
    c['area'] = list(c['area']) if c.get('area') else None
    c['alterna'] = list(c['alterna']) if c.get('alterna') else None
    c.pop('partes', None)
    c.pop('osm', None)

CIUDADES = [
    ['Asunción',             -25.264, -57.576],
    ['Concepción',           -23.406, -57.434],
    ['Pedro Juan Caballero', -22.547, -55.728],
    ['San Pedro',            -24.094, -57.084],
    ['Coronel Oviedo',       -25.447, -56.440],
    ['Ciudad del Este',      -25.516, -54.611],
    ['Encarnación',          -27.331, -55.867],
    ['Pilar',                -26.862, -58.303],
    ['Filadelfia',           -22.350, -60.550],
]

FECHAS = [
    {'id': '2026-12-21', 'etiqueta': '21/12'},
    {'id': '2026-12-22', 'etiqueta': '22/12'},
    {'id': '2026-12-23', 'etiqueta': '23/12'},
]

ESTADOS = {
    'critico':    {'nombre': 'Crítico',    'desc': 'Tránsito interrumpido o corredor cerrado.',             'rank': 3},
    'alto':       {'nombre': 'Alto',       'desc': 'Restricciones importantes o trabajos de recuperación.', 'rank': 2},
    'precaucion': {'nombre': 'Precaución', 'desc': 'Circulación habilitada con controles.',                 'rank': 1},
    'habilitado': {'nombre': 'Habilitado', 'desc': 'Tránsito restablecido.',                                'rank': 0},
}

# Notas del MOPC del 22 y 23/12/2026 que tratan cada corredor (mopc.gov.py).
ENLACES = {
    'D032': 'https://mopc.gov.py/habilitado-el-paso-auxiliar-sobre-el-arroyo-mboi-'
            'en-la-ruta-d032-liberacion-chore/',
    'PY05': 'https://mopc.gov.py/restablecida-la-conectividad-entre-cruce-bella-vista-'
            'yby-yau-sobre-la-ruta-py05/',
    'PY08': 'https://mopc.gov.py/mopc-restablece-el-paso-vehicular-sobre-el-rio-jejui-'
            'en-la-ruta-py08/',
    'PY22': 'https://mopc.gov.py/mopc-asiste-a-familias-afectadas-por-las-inundaciones-'
            'en-concepcion/',
}

for i, c in enumerate(CORREDORES):
    c['orden'] = i
    estados_c = c.pop('e')
    assert len(estados_c) == len(FECHAS), c['id']
    c['estados'] = {f['id']: estados_c[j] for j, f in enumerate(FECHAS)}
    c['ref'] = {FECHAS[j]['id']: True for j in c.pop('ref')}
    c.setdefault('clase', 'vial')
    c['enlace'] = ENLACES.get(c['id'], '')   # nota del MOPC sobre ese corredor
    c.setdefault('foto', '')     # URL de una foto del tramo

payload = {
    'actualizado': '2026-12-23',
    'fechas': FECHAS,
    'estados': ESTADOS,
    'corredores': CORREDORES,
    'deptos': [{'n': d['n'], 'r': [[[round(p[1], 3), round(p[0], 3)] for p in ring] for ring in d['r']]} for d in adm1],
    'ciudades': CIUDADES,
    'fuentes': {
        'datos': 'Dirección de Planificación Vial — Gabinete del Viceministerio de Obras Públicas y Comunicaciones',
        'pasos': 'Dirección Nacional de Migraciones, 21/12/2026',
        'trazas_osm': 'OpenStreetMap (D068)',
        'limites': 'geoBoundaries, CC BY 4.0',
        'sitio': 'https://www.mopc.gov.py/',
        'organismo': 'Ministerio de Obras Públicas y Comunicaciones',
        'unidad': 'Dirección de Planificación Vial',
        'gabinete': 'Gabinete del Viceministerio de Obras Públicas y Comunicaciones',
        'documento': 'Semáforo comparativo de criticidad'
    },
    'clasePaso': {
        'puente_ok':  'Puente reparado y habilitado',
        'cerrado':    'Puesto cerrado',
        'clausurado': 'Clausurado temporalmente',
        'balsa':      'Balsa o lancha suspendida',
        'dificultad': 'Opera con dificultades de acceso'
    }
}

with open('data.js', 'w', encoding='utf-8') as f:
    f.write('// Generado por build_data.py — no editar a mano.\n')
    f.write('window.DATA = ')
    json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')

import os
print('data.js', os.path.getsize('data.js'), 'bytes')
for c in CORREDORES:
    print(f"  {c['id']:7s} tramos={len(c['tramos']):>2} km={str(c['km']):>6} "
          f"puntos={len(c['puntos'])} area={'sí' if c['area'] else 'no'} "
          f"marcador={'sí' if c['marcador'] else 'no'}")
