# -*- coding: utf-8 -*-
"""Genera el KML y el GeoJSON a partir de data.js, para subirlos a Google My Maps.

Lee el mismo modelo que usa el visor (N fechas), así que no hay que tocar este
archivo cuando se agrega una fecha o un corredor.
"""
import json, re, html

D = json.loads(re.sub(r'^.*?window\.DATA = ', '', open('data.js', encoding='utf-8').read(),
                      flags=re.S).rstrip().rstrip(';'))

FECHAS, ESTADOS, CLASE = D['fechas'], D['estados'], D['clasePaso']
HOY = FECHAS[-1]['id']
CREDITO = D['fuentes']['datos']

COLOR = {  # KML: aabbggrr
    'critico':    'ff6754d8',
    'alto':       'ff658df0',
    'precaucion': 'ff6ac0e5',
    'habilitado': 'ff9fd66e',
}

def e(t):
    return html.escape(str(t), quote=False)

def estado(c, fid=HOY):
    return c['estados'].get(fid, 'critico')

def descripcion(c, pt=None):
    f = ['<b>%s</b>' % e(pt[0] if pt else c['nombre'])]
    if pt:
        f.append('Corredor: %s' % e(c['nombre']))
        f.append('Situación: %s' % e(CLASE.get(pt[3], '—')))
    if c['zona']:
        f.append('Zona: %s' % e(c['zona']))
    for fe in FECHAS:
        marca = ' (referencial)' if c['ref'].get(fe['id']) else ''
        f.append('%s: %s%s' % (e(fe['etiqueta']), e(ESTADOS[estado(c, fe['id'])]['nombre']), marca))
    if c['km']:
        f.append('Longitud: %s km' % ('%.1f' % c['km']).replace('.', ','))
    if c['nota']:
        f.append(e(c['nota']))
    f.append('Fuente: %s' % e(CREDITO))
    return '<br/>'.join(f)

def datos(c):
    filas = ''.join(
        '<Data name="%s"><value>%s</value></Data>' % (e(f['etiqueta']), e(ESTADOS[estado(c, f['id'])]['nombre']))
        for f in FECHAS)
    return ('<ExtendedData>%s'
            '<Data name="Zona"><value>%s</value></Data>'
            '<Data name="Longitud_km"><value>%s</value></Data>'
            '<Data name="Nota"><value>%s</value></Data>'
            '<Data name="Fuente"><value>%s</value></Data></ExtendedData>'
            % (filas, e(c['zona']), ('%.1f' % c['km']) if c['km'] else '', e(c['nota']), e(CREDITO)))

# ------------------------------------------------------------------- KML
estilos = []
for k, col in COLOR.items():
    estilos.append('<Style id="l-%s"><LineStyle><color>%s</color><width>5</width></LineStyle>'
                   '<PolyStyle><color>59%s</color></PolyStyle></Style>' % (k, col, col[2:]))
    estilos.append('<Style id="p-%s"><IconStyle><color>%s</color><scale>1.1</scale>'
                   '<Icon><href>https://maps.google.com/mapfiles/kml/shapes/placemark_circle.png'
                   '</href></Icon></IconStyle></Style>' % (k, col))

carpetas, n_feat = [], 0
for k in ['critico', 'alto', 'precaucion', 'habilitado']:
    pms = []
    for c in D['corredores']:
        if estado(c) != k:
            continue
        if c['tramos']:
            geo = '<MultiGeometry>%s</MultiGeometry>' % ''.join(
                '<LineString><tessellate>1</tessellate><coordinates>%s</coordinates></LineString>'
                % ' '.join('%.5f,%.5f,0' % (p[1], p[0]) for p in t) for t in c['tramos'])
            pms.append('<Placemark><name>%s</name><description><![CDATA[%s]]></description>'
                       '<styleUrl>#l-%s</styleUrl>%s%s</Placemark>'
                       % (e(c['nombre']), descripcion(c), k, datos(c), geo))
            n_feat += 1
        for pt in c['puntos']:
            pms.append('<Placemark><name>%s</name><description><![CDATA[%s]]></description>'
                       '<styleUrl>#p-%s</styleUrl>%s'
                       '<Point><coordinates>%.5f,%.5f,0</coordinates></Point></Placemark>'
                       % (e(pt[0]), descripcion(c, pt), k, datos(c), pt[2], pt[1]))
            n_feat += 1
        if c['area']:
            la, lo, r = c['area']
            import math
            anillo = [(la + (r / 110.574) * math.cos(math.radians(a)),
                       lo + (r / (111.320 * math.cos(math.radians(la)))) * math.sin(math.radians(a)))
                      for a in range(0, 361, 10)]
            pms.append('<Placemark><name>%s</name><description><![CDATA[%s]]></description>'
                       '<styleUrl>#l-%s</styleUrl>%s<Polygon><outerBoundaryIs><LinearRing>'
                       '<coordinates>%s</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>'
                       % (e(c['nombre']), descripcion(c), k, datos(c),
                          ' '.join('%.5f,%.5f,0' % (p[1], p[0]) for p in anillo)))
            n_feat += 1
        if c.get('alterna'):
            a = c['alterna']
            pms.append('<Placemark><name>%s</name><description><![CDATA[%s]]></description>'
                       '<styleUrl>#p-habilitado</styleUrl>'
                       '<Point><coordinates>%.5f,%.5f,0</coordinates></Point></Placemark>'
                       % (e(a[0]), 'Desvío recomendado para el tránsito que no puede cruzar por '
                          'Puerto Falcón.<br/>Fuente: %s' % e(CREDITO), a[2], a[1]))
            n_feat += 1
    if pms:
        carpetas.append('<Folder><name>%s</name><description>%s</description>%s</Folder>'
                        % (e(ESTADOS[k]['nombre']), e(ESTADOS[k]['desc']), ''.join(pms)))

kml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
       '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>'
       '<name>Semáforo de corredores viales — %s</name>'
       '<description><![CDATA[Comparativo de criticidad al %s. Elaborado por la %s. '
       'Pasos fronterizos: %s. Traza D068: %s. ]]></description>%s%s</Document></kml>'
       % (e(FECHAS[-1]['etiqueta']), e(FECHAS[-1]['etiqueta']), e(CREDITO),
          e(D['fuentes']['pasos']), e(D['fuentes']['trazas_osm']),
          ''.join(estilos), ''.join(carpetas)))
open('semaforo_corredores.kml', 'w', encoding='utf-8').write(kml)

# --------------------------------------------------------------- GeoJSON
feats = []
def props(c, extra=None):
    p = {'nombre': c['nombre'], 'zona': c['zona'], 'nota': c['nota'],
         'longitud_km': c['km'], 'fuente': CREDITO}
    for f in FECHAS:
        p[f['etiqueta']] = ESTADOS[estado(c, f['id'])]['nombre']
    p['estado'] = estado(c)
    if extra:
        p.update(extra)
    return p

for c in D['corredores']:
    if c['tramos']:
        feats.append({'type': 'Feature', 'properties': props(c), 'geometry': {
            'type': 'MultiLineString',
            'coordinates': [[[round(p[1], 5), round(p[0], 5)] for p in t] for t in c['tramos']]}})
    for pt in c['puntos']:
        feats.append({'type': 'Feature',
                      'properties': props(c, {'paso': pt[0], 'situacion': CLASE.get(pt[3], '')}),
                      'geometry': {'type': 'Point', 'coordinates': [round(pt[2], 5), round(pt[1], 5)]}})
    if c.get('alterna'):
        a = c['alterna']
        feats.append({'type': 'Feature',
                      'properties': props(c, {'paso': a[0], 'situacion': 'Desvío recomendado'}),
                      'geometry': {'type': 'Point', 'coordinates': [round(a[2], 5), round(a[1], 5)]}})

gj = {'type': 'FeatureCollection',
      'name': 'Semáforo de corredores viales — %s' % FECHAS[-1]['etiqueta'],
      'features': feats}
open('semaforo_corredores.geojson', 'w', encoding='utf-8').write(
    json.dumps(gj, ensure_ascii=False, indent=1))

print('KML      %7d bytes, %d elementos, %d carpetas' % (len(kml), n_feat, len(carpetas)))
print('GeoJSON  %7d bytes, %d elementos' % (len(json.dumps(gj)), len(feats)))
