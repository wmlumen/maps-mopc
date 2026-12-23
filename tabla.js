/* Vista de tabla: todos los campos de todos los corredores, una columna por
   fecha, y el detalle de los pasos fronterizos con sus coordenadas. */
window.TABLA = (function () {
  'use strict';

  var A = window.APP, S = A.S;
  var esc = window.MAPA.esc, ICONO = window.MAPA.ICONO;
  var orden = { col: 'orden', asc: true };

  function punto(e) { return '<span class="dot dot--' + e + '"></span>'; }

  function valor(c, col) {
    if (col === 'orden') return c.orden || 0;
    if (col === 'nombre') return c.nombre;
    if (col === 'zona') return c.zona || '';
    if (col === 'tipo') return A.tipoDe(c);
    if (col === 'km') return c.km || 0;
    if (col === 'evo') return A.tendencia(c).txt;
    if (col === 'nota') return c.nota || '';
    if (col.indexOf('f:') === 0) return S.estados[A.estadoDe(c, col.slice(2))].rank;
    return '';
  }

  function columnas() {
    return [{ k: 'nombre', t: 'Corredor' }, { k: 'zona', t: 'Zona' }]
      .concat(S.fechas.map(function (f) { return { k: 'f:' + f.id, t: f.etiqueta, c: true }; }))
      .concat([{ k: 'evo', t: 'Evolución' }, { k: 'tipo', t: 'Tipo' },
               { k: 'km', t: 'Long. km', n: true }, { k: 'nota', t: 'Nota' }]);
  }

  function dibujar() {
    var cols = columnas();

    var cab = document.getElementById('grid-cab');
    cab.innerHTML = cols.map(function (co) {
      var flecha = orden.col === co.k ? (orden.asc ? ' ▲' : ' ▼') : '';
      return '<th scope="col" class="' + (co.c ? 'c' : '') + (co.n ? ' num' : '') +
             (orden.col === co.k ? ' ordenada' : '') + '">' +
             '<button type="button" class="orden-btn" data-col="' + co.k + '">' +
             esc(co.t) + flecha + '</button></th>';
    }).join('');

    Array.prototype.forEach.call(cab.querySelectorAll('.orden-btn'), function (b) {
      b.addEventListener('click', function () {
        if (orden.col === b.dataset.col) orden.asc = !orden.asc;
        else { orden.col = b.dataset.col; orden.asc = true; }
        dibujar();
      });
    });

    var filas = A.viales().slice().sort(function (a, b) {
      var va = valor(a, orden.col), vb = valor(b, orden.col);
      var r = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es');
      return orden.asc ? r : -r;
    });

    var cuerpo = document.getElementById('grid-cuerpo');
    cuerpo.innerHTML = '';
    filas.forEach(function (c) {
      var t = A.tendencia(c);
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<th scope="row">' + esc(c.nombre) + '</th>' +
        '<td>' + esc(c.zona) + '</td>' +
        S.fechas.map(function (f) {
          var e = A.estadoDe(c, f.id);
          return '<td class="c" title="' + S.estados[e].nombre + '">' + punto(e) +
                 '<span class="est-txt">' + S.estados[e].nombre + '</span>' +
                 (A.esRef(c, f.id) ? '<span class="ast"> *</span>' : '') + '</td>';
        }).join('') +
        '<td><span class="evo ' + t.cls + '"><span class="evo-ico">' + ICONO[t.k] +
          '</span><span class="evo-txt">' + esc(t.txt) + '</span></span></td>' +
        '<td>' + esc(A.tipoDe(c)) + '</td>' +
        '<td class="num">' + (c.km ? c.km.toFixed(1).replace('.', ',') : '—') + '</td>' +
        '<td class="nota">' + esc(c.nota) + '</td>';
      cuerpo.appendChild(tr);
    });

    var viales = A.viales();
    var crit = viales.filter(function (c) { return A.estadoDe(c) === 'critico'; }).length;
    document.getElementById('tabla-sub').textContent =
      viales.length + ' corredores, ' + S.fechas.length + ' fecha' +
      (S.fechas.length === 1 ? '' : 's') + ' comparadas, ' + crit + ' en estado crítico hoy.';

    pasos();
  }

  function pasos() {
    var cuerpo = document.getElementById('pasos-cuerpo');
    cuerpo.innerHTML = '';
    var n = 0;
    A.ordenados().forEach(function (c) {
      (c.puntos || []).forEach(function (pt) {
        n++;
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<th scope="row">' + esc(pt[0]) + '</th>' +
          '<td>' + punto(A.estadoDe(c)) + ' ' + esc(c.nombre) + '</td>' +
          '<td>' + esc(S.clasePaso[pt[3]] || '—') + '</td>' +
          '<td class="num">' + pt[1].toFixed(4) + '</td>' +
          '<td class="num">' + pt[2].toFixed(4) + '</td>';
        cuerpo.appendChild(tr);
      });
      if (c.alterna) {
        n++;
        var tr2 = document.createElement('tr');
        tr2.innerHTML =
          '<th scope="row">' + esc(c.alterna[0]) + '</th>' +
          '<td>' + esc(c.nombre) + '</td>' +
          '<td>Desvío recomendado</td>' +
          '<td class="num">' + c.alterna[1].toFixed(4) + '</td>' +
          '<td class="num">' + c.alterna[2].toFixed(4) + '</td>';
        cuerpo.appendChild(tr2);
      }
    });
    document.getElementById('pasos-sub').textContent =
      n + ' puntos ubicados. Fuente: ' + S.fuentes.pasos + '.';
  }

  function copiar(que, boton) {
    var texto = que === 'csv' ? window.EXPORTAR.csv()
              : que === 'kml' ? window.EXPORTAR.kml()
              : window.EXPORTAR.geojson();
    var original = boton.textContent;
    navigator.clipboard.writeText(texto).then(function () {
      boton.textContent = 'Copiado';
      setTimeout(function () { boton.textContent = original; }, 1800);
    }, function () {
      boton.textContent = 'No se pudo copiar';
      setTimeout(function () { boton.textContent = original; }, 2400);
    });
  }

  function iniciar() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-copiar]'), function (b) {
      b.addEventListener('click', function () { copiar(b.dataset.copiar, b); });
    });
    dibujar();
  }

  return { iniciar: iniciar, refrescar: dibujar };
})();
