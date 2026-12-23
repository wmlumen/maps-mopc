/* Cáscara: navegación entre vistas por hash, control de fechas y arranque. */
(function () {
  'use strict';

  var A = window.APP, S = A.S;
  var VISTAS = ['mapa', 'tabla', 'admin'];
  var iniciada = { mapa: false, tabla: false, admin: false };
  var actual = null;

  function mostrar(v) {
    if (VISTAS.indexOf(v) < 0) v = 'mapa';
    actual = v;
    VISTAS.forEach(function (x) {
      document.getElementById('v-' + x).hidden = (x !== v);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.vista-btn'), function (b) {
      var on = b.dataset.vista === v;
      b.classList.toggle('is-on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    document.getElementById('btn-encuadrar').hidden = (v !== 'mapa');
    document.getElementById('seg-fechas').hidden = (v === 'admin');

    if (v === 'mapa') {
      if (!iniciada.mapa) { window.MAPA.iniciar(); iniciada.mapa = true; }
      window.MAPA.leyenda();
      window.MAPA.lateral();
      window.MAPA.medir();
    }
    if (v === 'tabla') {
      if (!iniciada.tabla) { window.TABLA.iniciar(); iniciada.tabla = true; }
      else window.TABLA.refrescar();
    }
    if (v === 'admin') {
      if (!iniciada.admin) { window.ADMIN.iniciar(); iniciada.admin = true; }
      else window.ADMIN.refrescar();
    }
  }

  function segFechas() {
    var cont = document.getElementById('seg-fechas');
    cont.innerHTML = '';
    S.fechas.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn' + (f.id === S.fecha ? ' is-on' : '');
      b.textContent = f.etiqueta;
      b.setAttribute('aria-pressed', f.id === S.fecha ? 'true' : 'false');
      b.addEventListener('click', function () { A.setFecha(f.id); });
      cont.appendChild(b);
    });
  }

  A.alCambiar(function (que) {
    if (que === 'fechas' || que === 'datos') segFechas();
    if (que === 'fecha') segFechas();
    if (iniciada.mapa) window.MAPA.refrescar(que);
    if (iniciada.tabla && actual === 'tabla') window.TABLA.refrescar();
    if (iniciada.admin) window.ADMIN.refrescar(que);
    if (que === 'datos' || que === 'fechas') { creditos(); fichaInforme(); }
    tarjetas();
  });

  var ORDEN = ['critico', 'alto', 'precaucion', 'habilitado'];

  function dmy(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : (iso || '—');
  }

  // Tarjetas compactas: un conteo por estado, más kilómetros y pasos afectados.
  function tarjetas() {
    var cont = document.getElementById('tarjetas');
    var cuenta = {}, km = 0, pasos = 0, conGeo = 0;

    A.viales().forEach(function (c) {
      var e = A.estadoDe(c);
      cuenta[e] = (cuenta[e] || 0) + 1;
      if ((e === 'critico' || e === 'alto') && c.km) km += c.km;
      if (A.tieneGeo(c)) conGeo++;
      (c.puntos || []).forEach(function (pt) {
        if (pt[3] === 'cerrado' || pt[3] === 'clausurado' || pt[3] === 'balsa') pasos++;
      });
    });

    var fichas = ORDEN.map(function (k) {
      return { k: k, n: cuenta[k] || 0, t: S.estados[k].nombre, cls: 'tj--' + k };
    }).concat([
      { k: 'km', n: Math.round(km), t: 'km comprometidos', cls: 'tj--dato' },
      { k: 'pasos', n: pasos, t: 'pasos sin servicio', cls: 'tj--dato' }
    ]);

    cont.innerHTML = fichas.map(function (f) {
      var apagada = f.n === 0 ? ' es-cero' : '';
      var activa = S.filtro === f.k ? ' es-activa' : '';
      var clicable = ORDEN.indexOf(f.k) >= 0;
      return '<' + (clicable ? 'button type="button" data-filtro="' + f.k + '"' : 'div') +
        ' class="tj ' + f.cls + apagada + activa + '">' +
        '<span class="tj-n">' + f.n + '</span>' +
        '<span class="tj-t">' + f.t + '</span>' +
        '</' + (clicable ? 'button' : 'div') + '>';
    }).join('');

    Array.prototype.forEach.call(cont.querySelectorAll('[data-filtro]'), function (b) {
      b.addEventListener('click', function () {
        A.setFiltro(S.filtro === b.dataset.filtro ? null : b.dataset.filtro);
      });
    });
  }

  function fichaInforme() {
    var f = S.fuentes;
    document.getElementById('ficha-doc').textContent = f.documento || '—';
    document.getElementById('ficha-corte').textContent = dmy(S.actualizado);
    document.getElementById('ficha-comp').textContent =
      S.fechas.map(function (x) { return x.etiqueta; }).join(' y ');
    document.getElementById('ficha-alc').textContent =
      A.viales().length + ' corredores · ' + S.fechas.length + ' fechas';
    var a = document.getElementById('membrete-sitio');
    var u = A.urlSegura(f.sitio);
    if (u) { a.href = u; a.hidden = false; } else { a.hidden = true; }
  }

  function creditos() {
    document.getElementById('credito').textContent =
      'Datos viales: ' + S.fuentes.datos + '. ' +
      'Pasos fronterizos: ' + S.fuentes.pasos + '. Traza D068: ' + S.fuentes.trazas_osm +
      '. Límites departamentales: ' + S.fuentes.limites + '.';
  }

  function porHash() {
    mostrar((location.hash || '#mapa').replace('#', ''));
  }

  // --- mostrar u ocultar el comparativo ---
  function verPanel(ver) {
    document.body.classList.toggle('sin-panel', !ver);
    var cerrar = document.getElementById('btn-panel-cerrar');
    var abrir = document.getElementById('btn-panel-abrir');
    if (cerrar) cerrar.setAttribute('aria-expanded', ver ? 'true' : 'false');
    if (abrir) {
      abrir.hidden = ver;
      abrir.setAttribute('aria-expanded', ver ? 'true' : 'false');
    }
    // Leaflet necesita que le avisen que cambió el ancho del contenedor
    if (iniciada.mapa) window.MAPA.medir();
    ajustarLuego();
  }

  (function () {
    var cerrar = document.getElementById('btn-panel-cerrar');
    var abrir = document.getElementById('btn-panel-abrir');
    if (cerrar) cerrar.addEventListener('click', function () { verPanel(false); });
    if (abrir) abrir.addEventListener('click', function () { verPanel(true); });
  })();

  // --- el comparativo tiene que entrar entero: si no, se comprimen las filas ---
  function ajustarFilas() {
    var sc = document.querySelector('.table-scroll');
    if (!sc || !sc.clientHeight) return;
    var r = document.documentElement;
    var pasos = [4, 3, 2, 1];
    for (var i = 0; i < pasos.length; i++) {
      r.style.setProperty('--fila-y', pasos[i] + 'px');
      if (sc.scrollHeight <= sc.clientHeight + 1) return;   // ya entra
    }
    // ni comprimido entra: se vuelve al alto legible y se deja el scroll
    r.style.setProperty('--fila-y', '4px');
  }

  var reloj;
  function ajustarLuego() { clearTimeout(reloj); reloj = setTimeout(ajustarFilas, 60); }
  window.addEventListener('resize', ajustarLuego);
  A.alCambiar(ajustarLuego);
  setTimeout(ajustarFilas, 300);

  creditos();
  fichaInforme();
  tarjetas();
  segFechas();
  porHash();
  window.addEventListener('hashchange', porHash);
  document.getElementById('btn-encuadrar').addEventListener('click', window.MAPA.encuadrarPais);
  window.addEventListener('resize', function () { if (iniciada.mapa) window.MAPA.medir(); });

  A.conectar();
})();
