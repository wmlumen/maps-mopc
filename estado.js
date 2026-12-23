/* Estado compartido por las tres vistas: datos, fecha activa, filtro y
   sincronización con la base. La base guarda la geometría como texto JSON
   porque no admite arreglos anidados. */
window.APP = (function () {
  'use strict';

  var base = window.DATA;
  var ORDEN = ['critico', 'alto', 'precaucion', 'habilitado'];

  var S = {
    fechas: base.fechas.map(function (f) { return { id: f.id, etiqueta: f.etiqueta }; }),
    corredores: base.corredores.map(clonar),
    estados: base.estados,
    clasePaso: base.clasePaso,
    fuentes: base.fuentes,
    actualizado: base.actualizado,
    deptos: base.deptos,
    ciudades: base.ciudades,
    origen: 'local',          // 'local' mientras no haya base; 'db' cuando sincroniza
    aviso: '',
    fecha: null,
    filtro: null,
    capas: { trazas: true, marcas: true, pasos: true, zonas: true, ciudades: true,
             rotulos: true, rios: false, caminos: false },
    fondo: 'calle',           // calle | humanitario | satelital
    ocultos: {},
    ocultosPt: {}
  };
  S.fecha = S.fechas[S.fechas.length - 1].id;

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- derivados ----------
  function estadoDe(c, fid) {
    return (c.estados || {})[fid || S.fecha] || 'critico';
  }

  function esRef(c, fid) { return !!(c.ref || {})[fid]; }

  function fechaPrevia() {
    var i = S.fechas.map(function (f) { return f.id; }).indexOf(S.fecha);
    return i > 0 ? S.fechas[i - 1].id : null;
  }

  function tendencia(c) {
    var prev = fechaPrevia();
    if (!prev) return { k: 'igual', cls: 'evo--igual', txt: 'Sin comparación' };
    var a = S.estados[estadoDe(c, prev)].rank, b = S.estados[estadoDe(c, S.fecha)].rank;
    if (b > a) return { k: 'peor', cls: 'evo--peor', txt: 'Empeora' };
    if (b < a) {
      return estadoDe(c) === 'habilitado'
        ? { k: 'habilitado', cls: 'evo--habilitado', txt: 'Habilitado' }
        : { k: 'avance', cls: 'evo--avance', txt: 'En avance' };
    }
    return { k: 'igual', cls: 'evo--igual', txt: 'Sin cambio' };
  }

  function tipoDe(c) {
    if (c.tramos && c.tramos.length) return 'Traza de ruta';
    if (c.area) return 'Zona';
    if (c.puntos && c.puntos.length > 1) return c.puntos.length + ' pasos';
    if (c.puntos && c.puntos.length === 1) return 'Punto';
    return 'Sin ubicar';
  }

  function tieneGeo(c) {
    return !!((c.tramos && c.tramos.length) || (c.puntos && c.puntos.length) || c.area);
  }

  function ordenados() {
    return S.corredores.slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); });
  }

  function porId(id) {
    return S.corredores.filter(function (c) { return c.id === id; })[0] || null;
  }

  function largoKm(tramos) {
    var R = 6371, t = Math.PI / 180, total = 0;
    (tramos || []).forEach(function (tr) {
      for (var i = 1; i < tr.length; i++) {
        var a = tr[i - 1], b = tr[i];
        var dla = (b[0] - a[0]) * t, dlo = (b[1] - a[1]) * t;
        var h = Math.pow(Math.sin(dla / 2), 2) +
                Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.pow(Math.sin(dlo / 2), 2);
        total += 2 * R * Math.asin(Math.sqrt(h));
      }
    });
    return total;
  }

  function puntoMedio(tramos) {
    if (!tramos || !tramos.length) return null;
    var largo = tramos.slice().sort(function (a, b) {
      return largoKm([b]) - largoKm([a]);
    })[0];
    var total = largoKm([largo]), acc = 0;
    for (var i = 1; i < largo.length; i++) {
      acc += largoKm([[largo[i - 1], largo[i]]]);
      if (acc >= total / 2) return largo[i];
    }
    return largo[Math.floor(largo.length / 2)];
  }

  // ---------- avisos a las vistas ----------
  var oyentes = [];
  function alCambiar(fn) { oyentes.push(fn); }
  function emitir(que) { oyentes.forEach(function (fn) { try { fn(que); } catch (e) {} }); }

  function setFecha(fid) { S.fecha = fid; emitir('fecha'); }
  function setFiltro(k) { S.filtro = k; emitir('filtro'); }

  function setCapa(k, v) { S.capas[k] = v; emitir('capas'); }

  // El fondo es un atajo: prende las capas de referencia que le corresponden.
  // Sólo dos fondos. Los ríos y los caminos son capas sueltas: se prenden
  // sobre cualquiera de los dos, así que el fondo no las toca.
  var FONDOS = { calle: 1, humanitario: 1, satelital: 1 };

  function setFondo(k) {
    if (!FONDOS[k]) return;
    S.fondo = k;
    emitir('fondo');
  }

  // 'vial' entra en el semáforo; 'ayuda' son puntos de asistencia y no se cuentan
  function esAyuda(c) { return c.clase === 'ayuda'; }
  function viales() { return ordenados().filter(function (c) { return !esAyuda(c); }); }
  function ayudas()  { return ordenados().filter(esAyuda); }

  function verCorredor(id, v) {
    if (v) delete S.ocultos[id]; else S.ocultos[id] = true;
    emitir('capas');
  }

  function verTodos(v) {
    S.ocultos = {};
    S.ocultosPt = {};
    if (!v) S.corredores.forEach(function (c) { S.ocultos[c.id] = true; });
    emitir('capas');
  }

  function visible(c) { return !S.ocultos[c.id]; }

  // Las URLs vienen de la base y del administrador: se admite sólo http y
  // https, para que una dirección guardada no pueda ejecutar nada.
  function urlSegura(u) {
    u = String(u || '').trim();
    if (!u) return '';
    try {
      var p = new URL(u, location.href);
      return (p.protocol === 'http:' || p.protocol === 'https:') ? p.href : '';
    } catch (e) { return ''; }
  }

  // visibilidad de un paso suelto, dentro de su corredor
  function clavePt(cid, i) { return cid + '#' + i; }
  function visiblePt(cid, i) { return !S.ocultosPt[clavePt(cid, i)]; }

  function verPunto(cid, i, v) {
    if (v) delete S.ocultosPt[clavePt(cid, i)];
    else S.ocultosPt[clavePt(cid, i)] = true;
    emitir('capas');
  }

  function verPuntos(cid, v) {
    var c = porId(cid);
    if (!c) return;
    (c.puntos || []).forEach(function (_, i) {
      if (v) delete S.ocultosPt[clavePt(cid, i)];
      else S.ocultosPt[clavePt(cid, i)] = true;
    });
    emitir('capas');
  }

  function algunPt(cid) {
    var c = porId(cid);
    return !!c && (c.puntos || []).some(function (_, i) { return visiblePt(cid, i); });
  }

  // ---------- base de datos ----------
  var db = null;

  function aDoc(c) {
    return {
      id: c.id, orden: c.orden || 0, nombre: c.nombre, zona: c.zona || '', nota: c.nota || '',
      enlace: c.enlace || '', foto: c.foto || '', clase: c.clase || 'vial',
      estados: c.estados || {}, ref: c.ref || {}, km: c.km === null ? 0 : (c.km || 0),
      geom: JSON.stringify({
        tramos: c.tramos || [], puntos: c.puntos || [],
        area: c.area || null, marcador: c.marcador || null, alterna: c.alterna || null
      })
    };
  }

  function deDoc(d) {
    var g = {};
    try { g = JSON.parse(d.geom || '{}'); } catch (e) { g = {}; }
    return {
      id: d.id, orden: d.orden || 0, nombre: d.nombre || d.id, zona: d.zona || '',
      nota: d.nota || '', enlace: d.enlace || '', foto: d.foto || '',
      clase: d.clase === 'ayuda' ? 'ayuda' : 'vial',
      estados: d.estados || {}, ref: d.ref || {},
      km: d.km ? d.km : null,
      tramos: g.tramos || [], puntos: g.puntos || [],
      area: g.area || null, marcador: g.marcador || null, alterna: g.alterna || null
    };
  }

  function conectar() {
    if (!(window.claude && window.claude.use)) { S.aviso = 'sin-base'; emitir('base'); return; }
    var reloj = setTimeout(function () {
      if (S.origen !== 'db') { S.aviso = 'demora'; emitir('base'); }
    }, 10000);

    window.claude.use('db').then(function (d) {
      if (!d) { clearTimeout(reloj); S.aviso = 'sin-base'; emitir('base'); return; }
      db = d;

      db.collection('corredores').onSnapshot(function (snap) {
        clearTimeout(reloj);
        if (!snap.docs.length) { S.origen = 'vacia'; S.aviso = ''; emitir('base'); return; }
        S.corredores = snap.docs.map(function (s) { return deDoc(s.data()); });
        S.origen = 'db'; S.aviso = '';
        emitir('datos');
      }, function () { clearTimeout(reloj); S.aviso = 'error'; emitir('base'); });

      db.doc('meta/config').onSnapshot(function (s) {
        if (!s.exists) return;
        var f = s.data().fechas;
        if (f && f.length) {
          S.fechas = f;
          if (!f.filter(function (x) { return x.id === S.fecha; }).length) S.fecha = f[f.length - 1].id;
          emitir('fechas');
        }
      }, function () {});
    }, function () { clearTimeout(reloj); S.aviso = 'error'; emitir('base'); });
  }

  function hayBase() { return !!db; }

  function guardarCorredor(c) {
    var i = S.corredores.map(function (x) { return x.id; }).indexOf(c.id);
    if (i >= 0) S.corredores[i] = c; else S.corredores.push(c);
    emitir('datos');
    if (!db) return Promise.reject(new Error('sin base'));
    return db.doc('corredores/' + c.id).set(aDoc(c));
  }

  function borrarCorredor(id) {
    S.corredores = S.corredores.filter(function (c) { return c.id !== id; });
    emitir('datos');
    if (!db) return Promise.reject(new Error('sin base'));
    return db.doc('corredores/' + id).delete();
  }

  function guardarFechas(lista) {
    S.fechas = lista;
    if (!lista.filter(function (x) { return x.id === S.fecha; }).length) S.fecha = lista[lista.length - 1].id;
    emitir('fechas');
    if (!db) return Promise.reject(new Error('sin base'));
    return db.doc('meta/config').set({ fechas: lista });
  }

  return {
    S: S, ORDEN: ORDEN,
    estadoDe: estadoDe, esRef: esRef, tendencia: tendencia, tipoDe: tipoDe, tieneGeo: tieneGeo,
    ordenados: ordenados, porId: porId, largoKm: largoKm, puntoMedio: puntoMedio,
    fechaPrevia: fechaPrevia, clonar: clonar,
    alCambiar: alCambiar, emitir: emitir, setFecha: setFecha, setFiltro: setFiltro,
    setCapa: setCapa, setFondo: setFondo, FONDOS: FONDOS,
    esAyuda: esAyuda, viales: viales, ayudas: ayudas,
    verCorredor: verCorredor, verTodos: verTodos, visible: visible,
    visiblePt: visiblePt, verPunto: verPunto, verPuntos: verPuntos, algunPt: algunPt,
    urlSegura: urlSegura,
    conectar: conectar, hayBase: hayBase,
    guardarCorredor: guardarCorredor, borrarCorredor: borrarCorredor, guardarFechas: guardarFechas,
    aDoc: aDoc, deDoc: deDoc
  };
})();
