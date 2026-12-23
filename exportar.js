/* Genera KML y GeoJSON desde los datos que hay en pantalla, para importar en
   Google My Maps o abrir en QGIS. El KML sale en capas por nivel del semáforo. */
window.EXPORTAR = (function () {
  'use strict';

  var HEX = { critico: 'd85467', alto: 'f08d65', precaucion: 'e5c06a', habilitado: '6ed69f' };

  function abgr(h) { return 'ff' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); }

  function x(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function coords(pts) {
    return pts.map(function (p) { return p[1] + ',' + p[0] + ',0'; }).join(' ');
  }

  function campos(c, tipo, extra) {
    var A = window.APP, S = A.S, d = { Corredor: c.nombre, Zona: c.zona };
    S.fechas.forEach(function (f) {
      d['Estado_' + f.etiqueta.replace('/', '_')] =
        S.estados[A.estadoDe(c, f.id)].nombre + (A.esRef(c, f.id) ? ' (referencial)' : '');
    });
    d.Evolucion = A.tendencia(c).txt;
    d.Nota = c.nota;
    d.Tipo = tipo;
    if (c.km) d.Longitud_km = c.km.toFixed(1).replace('.', ',');
    if (extra) Object.keys(extra).forEach(function (k) { d[k] = extra[k]; });
    return d;
  }

  function placemark(nombre, estilo, datos, geom) {
    var filas = Object.keys(datos).map(function (k) {
      return '<Data name="' + x(k) + '"><value>' + x(datos[k]) + '</value></Data>';
    }).join('');
    var cuerpo = Object.keys(datos).map(function (k) {
      return '<b>' + x(k) + ':</b> ' + x(datos[k]);
    }).join('<br>');
    return '<Placemark><name>' + x(nombre) + '</name>' +
      '<description><![CDATA[' + cuerpo + ']]></description>' +
      '<styleUrl>#' + estilo + '</styleUrl>' +
      '<ExtendedData>' + filas + '</ExtendedData>' + geom + '</Placemark>';
  }

  function kml() {
    var A = window.APP, S = A.S;
    var hoy = S.fechas[S.fechas.length - 1].etiqueta;
    var K = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<kml xmlns="http://www.opengis.net/kml/2.2">', '<Document>',
             '<name>Semáforo de corredores viales — ' + x(hoy) + '</name>',
             '<description><![CDATA[Capas por nivel del semáforo. Datos viales: ' +
             x(S.fuentes.datos) + '. Pasos fronterizos: ' + x(S.fuentes.pasos) + '.]]></description>'];

    A.ORDEN.forEach(function (k) {
      K.push('<Style id="l-' + k + '"><LineStyle><color>' + abgr(HEX[k]) +
             '</color><width>5</width></LineStyle><PolyStyle><color>40' +
             abgr(HEX[k]).slice(2) + '</color></PolyStyle></Style>');
      K.push('<Style id="p-' + k + '"><IconStyle><color>' + abgr(HEX[k]) +
             '</color><scale>1.1</scale><Icon><href>' +
             'https://maps.google.com/mapfiles/kml/shapes/road_shield3.png</href></Icon></IconStyle></Style>');
    });

    A.ORDEN.forEach(function (k) {
      var grupo = A.ordenados().filter(function (c) { return A.estadoDe(c) === k && A.tieneGeo(c); });
      if (!grupo.length) return;
      K.push('<Folder><name>' + x(S.estados[k].nombre) + ' — ' + x(S.estados[k].desc) + '</name>');
      grupo.forEach(function (c) {
        if (c.tramos && c.tramos.length) {
          K.push(placemark(c.nombre, 'l-' + k, campos(c, 'Traza de ruta'),
            '<MultiGeometry>' + c.tramos.map(function (t) {
              return '<LineString><tessellate>1</tessellate><coordinates>' +
                     coords(t) + '</coordinates></LineString>';
            }).join('') + '</MultiGeometry>'));
          if (c.marcador) {
            K.push(placemark(c.nombre, 'p-' + k, campos(c, 'Marcador del corredor'),
              '<Point><coordinates>' + c.marcador[1] + ',' + c.marcador[0] + ',0</coordinates></Point>'));
          }
        }
        (c.puntos || []).forEach(function (pt) {
          K.push(placemark(pt[0], 'p-' + k,
            campos(c, 'Paso fronterizo', { Paso: pt[0], Situacion: S.clasePaso[pt[3]] || '' }),
            '<Point><coordinates>' + pt[2] + ',' + pt[1] + ',0</coordinates></Point>'));
        });
        if (c.area) {
          K.push(placemark(c.nombre, 'l-' + k, campos(c, 'Zona aproximada', { Radio_km: c.area[2] }),
            '<Polygon><outerBoundaryIs><LinearRing><tessellate>1</tessellate><coordinates>' +
            coords(anillo(c.area[0], c.area[1], c.area[2])) +
            '</coordinates></LinearRing></outerBoundaryIs></Polygon>'));
        }
        if (c.alterna) {
          K.push(placemark(c.alterna[0], 'p-habilitado',
            { Paso: c.alterna[0], Tipo: 'Desvío recomendado' },
            '<Point><coordinates>' + c.alterna[2] + ',' + c.alterna[1] + ',0</coordinates></Point>'));
        }
      });
      K.push('</Folder>');
    });

    K.push('</Document>', '</kml>');
    return K.join('\n');
  }

  function anillo(lat, lon, km, n) {
    n = n || 72;
    var R = 6371, out = [];
    for (var i = 0; i <= n; i++) {
      var a = 2 * Math.PI * i / n;
      var dlat = (km / R) * Math.cos(a);
      var dlon = (km / R) * Math.sin(a) / Math.cos(lat * Math.PI / 180);
      out.push([lat + dlat * 180 / Math.PI, lon + dlon * 180 / Math.PI]);
    }
    return out;
  }

  function geojson() {
    var A = window.APP, S = A.S, fs = [];
    A.ordenados().forEach(function (c) {
      var est = S.estados[A.estadoDe(c)].nombre;
      if (c.tramos && c.tramos.length) {
        fs.push({ type: 'Feature',
          properties: prop(campos(c, 'Traza de ruta'), est),
          geometry: { type: 'MultiLineString',
            coordinates: c.tramos.map(function (t) {
              return t.map(function (p) { return [p[1], p[0]]; });
            }) } });
        if (c.marcador) {
          fs.push({ type: 'Feature', properties: prop(campos(c, 'Marcador del corredor'), est),
            geometry: { type: 'Point', coordinates: [c.marcador[1], c.marcador[0]] } });
        }
      }
      (c.puntos || []).forEach(function (pt) {
        fs.push({ type: 'Feature',
          properties: prop(campos(c, 'Paso fronterizo',
            { Paso: pt[0], Situacion: S.clasePaso[pt[3]] || '' }), est),
          geometry: { type: 'Point', coordinates: [pt[2], pt[1]] } });
      });
      if (c.area) {
        fs.push({ type: 'Feature',
          properties: prop(campos(c, 'Zona aproximada', { Radio_km: c.area[2] }), est),
          geometry: { type: 'Polygon',
            coordinates: [anillo(c.area[0], c.area[1], c.area[2]).map(function (p) { return [p[1], p[0]]; })] } });
      }
      if (c.alterna) {
        fs.push({ type: 'Feature',
          properties: { Paso: c.alterna[0], Tipo: 'Desvío recomendado' },
          geometry: { type: 'Point', coordinates: [c.alterna[2], c.alterna[1]] } });
      }
    });
    return JSON.stringify({ type: 'FeatureCollection', features: fs }, null, 1);
  }

  function prop(d, estado) { d.Estado = estado; return d; }

  function csv() {
    var A = window.APP, S = A.S;
    var cab = ['Corredor', 'Zona'].concat(S.fechas.map(function (f) { return f.etiqueta; }))
      .concat(['Evolución', 'Tipo', 'Longitud_km', 'Nota']);
    var filas = A.ordenados().map(function (c) {
      return ['"' + c.nombre + '"', '"' + c.zona + '"']
        .concat(S.fechas.map(function (f) {
          return '"' + S.estados[A.estadoDe(c, f.id)].nombre + (A.esRef(c, f.id) ? ' *' : '') + '"';
        }))
        .concat(['"' + A.tendencia(c).txt + '"', '"' + A.tipoDe(c) + '"',
                 c.km ? c.km.toFixed(1) : '', '"' + String(c.nota).replace(/"/g, "'") + '"']).join(',');
    });
    return [cab.join(',')].concat(filas).join('\n');
  }

  return { kml: kml, geojson: geojson, csv: csv, anillo: anillo };
})();
