/* Vista de mapa: Leaflet sin tiles, el fondo son los departamentos embebidos.
   Todo el color se aplica por clase para que siga al tema claro/oscuro. */
window.MAPA = (function () {
  'use strict';

  var A = window.APP, S = A.S;
  var map, capaDeptos, capaCiudades, capaZonas, capaCasing, capaRutas, capaPuntos;
  var dibujados = [];
  var listo = false;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/[&<>"]/g, function (m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m];
      });
  }

  function punto(estado, extra) {
    return '<span class="dot dot--' + estado + '"' + (extra || '') + '></span>';
  }

  var ICONO = {
    habilitado: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' +
      '<path d="M2.6 7.4 5.6 10.4 11.4 3.9" fill="none" stroke="currentColor" ' +
      'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    avance: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' +
      '<path d="M3 10.5 10.5 3M10.5 3H5.6M10.5 3v4.9" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    igual: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' +
      '<path d="M2.5 7h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    peor: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' +
      '<path d="M3 3.5 10.5 11M10.5 11H5.6M10.5 11V6.1" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  // ------------------------------------------------------------- arranque
  function iniciar() {
    if (listo) return;
    listo = true;

    map = L.map('map', {
      attributionControl: false,
      renderer: L.svg({ padding: 0.3 }),
      zoomSnap: 0.25, minZoom: 5, maxZoom: 13
    });
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

    map.createPane('tierra');
    map.getPane('tierra').style.zIndex = 190;
    map.createPane('fondo');
    map.getPane('fondo').style.zIndex = 250;
    capaDeptos   = L.layerGroup().addTo(map);
    capaZonas    = L.layerGroup().addTo(map);
    capaCasing   = L.layerGroup().addTo(map);
    capaRutas    = L.layerGroup().addTo(map);
    capaPuntos   = L.layerGroup().addTo(map);
    capaCiudades = L.layerGroup().addTo(map);
    capaRotulos  = L.layerGroup().addTo(map);

    fondoHidro();
    fondoCaminos();
    fondoSatelital();

    S.deptos.forEach(function (d) {
      L.polygon(d.r, { pane: 'tierra', className: 'depto', weight: 1,
                       interactive: false }).addTo(capaDeptos);
    });

    S.ciudades.forEach(function (c) {
      L.circleMarker([c[1], c[2]], { radius: 2.6, weight: 1, className: 'city-dot', interactive: false })
        .addTo(capaCiudades);
      // la capital gana cualquier choque: es la referencia principal
      rotular([c[1], c[2]], c[0], 'rot--ciudad', c[0] === 'Asunción' ? 0 : 2,
              0, null, null, [-5, 7]);
    });

    map.on('popupopen', function (ev) {
      var img = ev.popup.getElement().querySelector('.pop-foto');
      if (img) {
        img.addEventListener('error', function () {
          img.remove();
          var l = ev.popup.getElement().querySelector('.pop-link--foto');
          if (l) l.classList.add('es-sola');
          ev.popup.update();
        });
      }
      var reg = dibujados.filter(function (r) {
        return r.lineas.indexOf(ev.popup._source) >= 0 || r.puntos.indexOf(ev.popup._source) >= 0 ||
               r.marca === ev.popup._source || r.area === ev.popup._source;
      })[0];
      if (!reg) return;
      var f = document.querySelector('tr[data-id="' + reg.c.id + '"]');
      if (f) { f.classList.add('is-hot'); f.scrollIntoView({ block: 'nearest' }); }
    });

    map.on('popupclose', function () {
      Array.prototype.forEach.call(document.querySelectorAll('tr.is-hot'), function (f) {
        f.classList.remove('is-hot');
      });
    });

    notaMapa();

    map.on('zoomend moveend', acomodar);
    encuadrarPais();   // fija la vista: sin ella Leaflet no crea los <path>
    redibujar();
    setTimeout(acomodar, 250);
  }

  // ---------------------------------------------------------- geometrías
  function redibujar() {
    [capaZonas, capaCasing, capaRutas, capaPuntos].forEach(function (g) { g.clearLayers(); });
    limpiarRotulos();
    dibujados = [];

    A.ordenados().forEach(function (c) {
      var reg = { c: c, casings: [], lineas: [], puntos: [], area: null, marca: null, alterna: null };

      (c.tramos || []).forEach(function (t) {
        reg.casings.push(L.polyline(t, {
          className: 'casing', weight: 8, lineCap: 'round', lineJoin: 'round', interactive: false
        }).addTo(capaCasing));
        reg.lineas.push(L.polyline(t, {
          className: 'ruta', weight: 4.5, lineCap: 'round', lineJoin: 'round'
        }).addTo(capaRutas));
      });

      if (c.area) {
        reg.area = L.circle([c.area[0], c.area[1]], {
          radius: c.area[2] * 1000, className: 'zona', weight: 2, fillOpacity: .12
        }).addTo(capaZonas).bindPopup(function () { return ficha(c); }, { maxWidth: 320 });
      }

      if (c.marcador) {
        reg.marca = L.circleMarker(c.marcador, {
          radius: 7, weight: 2.5, className: 'marca', fillOpacity: 1
        }).addTo(capaPuntos)
          .bindPopup(function () { return ficha(c); }, { maxWidth: 320 });
        rotular(c.marcador, c.nombre, 'rot--corredor rot--' + A.estadoDe(c), 1, 0, c.id, null);
      }

      (c.puntos || []).forEach(function (pt, i) {
        reg.puntos.push(L.marker([pt[1], pt[2]], {
          keyboard: false,
          icon: L.divIcon({
            className: 'paso-ico', html: '<i class="paso"></i>',
            iconSize: [15, 15], iconAnchor: [7, 7], popupAnchor: [0, -7]
          })
        }).addTo(capaPuntos).bindPopup(function () { return ficha(c, pt); }, { maxWidth: 320 }));
        rotular([pt[1], pt[2]], pt[0], 'rot--paso', 3, 9, c.id, i);
      });

      if (c.alterna) {
        reg.alterna = L.circleMarker([c.alterna[1], c.alterna[2]], {
          radius: 5, weight: 2, className: 'alterna', fillOpacity: 1
        }).addTo(capaPuntos).bindPopup(
          '<p class="pop-title">' + esc(c.alterna[0]) + '</p>' +
          '<p class="pop-note">Paso recomendado por las autoridades para el tránsito ' +
          'que no puede cruzar por Puerto Falcón.</p>', { maxWidth: 290 });
      }

      if (!reg.lineas.length && !reg.puntos.length && !reg.area && !reg.marca && !reg.alterna) return;
      dibujados.push(reg);

      reg.lineas.forEach(function (ln) {
        ln.bindPopup(function () { return ficha(c); }, { maxWidth: 320 });
        ln.on('mouseover', function () { resaltar(c.id, true); });
        ln.on('mouseout',  function () { resaltar(c.id, false); });
      });
      [reg.marca].concat(reg.puntos).forEach(function (m) {
        if (!m) return;
        m.on('mouseover', function () { resaltar(c.id, true); });
        m.on('mouseout',  function () { resaltar(c.id, false); });
      });
    });

    pintar();
    acomodar();
  }

  // ------------------------------------------------------------- la ficha
  function fila(k, v, activa) {
    return '<tr' + (activa ? ' class="es-activa"' : '') + '><th>' + k + '</th><td>' + v + '</td></tr>';
  }

  function ficha(c, pt) {
    var t = A.tendencia(c), f = '';
    if (pt) {
      f += fila('Paso', esc(pt[0]));
      f += fila('Situación', esc(S.clasePaso[pt[3]] || '—'));
    }
    f += fila('Zona', esc(c.zona));
    S.fechas.forEach(function (fe) {
      var e = A.estadoDe(c, fe.id);
      f += fila(fe.etiqueta, punto(e) + ' ' + S.estados[e].nombre +
                (A.esRef(c, fe.id) ? ' <span class="ast" title="Referencial">*</span>' : ''),
                S.fecha === fe.id);
    });
    f += fila('Evolución', '<span class="evo ' + t.cls + '"><span class="evo-ico">' + ICONO[t.k] +
              '</span><span class="evo-txt">' + t.txt + '</span></span>');
    if (c.km) f += fila('Traza', c.km.toFixed(1).replace('.', ',') + ' km');
    if (c.area) f += fila('Alcance', 'zona de unos ' + c.area[2] + ' km de radio');
    if (!pt && c.puntos && c.puntos.length > 1) f += fila('Pasos', c.puntos.length + ' ubicados');

    var foto = A.urlSegura(c.foto), enlace = A.urlSegura(c.enlace);

    return (foto ? '<img class="pop-foto" src="' + esc(foto) + '" alt="Foto de ' +
                   esc(c.nombre) + '">' : '') +
      '<p class="pop-title">' + esc(c.nombre) + '</p>' +
      '<table class="pop-tbl">' + f + '</table>' +
      '<p class="pop-note">' + esc(c.nota) + '</p>' +
      (enlace ? '<p class="pop-link"><a href="' + esc(enlace) +
                '" target="_blank" rel="noopener noreferrer">Ver la información del MOPC</a></p>' : '') +
      (foto ? '<p class="pop-link pop-link--foto"><a href="' + esc(foto) +
              '" target="_blank" rel="noopener noreferrer">Abrir la foto</a></p>' : '') +
      '<p class="pop-km">' + esc(pt ? S.fuentes.pasos : S.fuentes.datos) + '</p>';
  }

  // -------------------------------------------------------------- pintado
  function pintar() {
    var cap = S.capas;
    dibujados.forEach(function (r) {
      var e = A.estadoDe(r.c);
      var apagado = !!S.filtro && S.filtro !== e;
      var vis = A.visible(r.c);
      var ocultar = function (base, capa) {
        return base + (apagado ? ' is-off' : '') + ((vis && capa) ? '' : ' is-hidden');
      };

      r.lineas.forEach(function (ln) {
        var el = ln.getElement();
        if (el) el.setAttribute('class', ocultar('ruta ruta--' + e, cap.trazas));
        ln.setStyle({ weight: apagado ? 3 : 4.5 });
      });
      r.casings.forEach(function (ln) {
        var el = ln.getElement();
        if (el) el.setAttribute('class', ocultar('casing', cap.trazas));
      });
      r.puntos.forEach(function (m, idx) {
        // marcador con divIcon: la clase va en el rombo interno, no en el
        // contenedor, que Leaflet usa para posicionar.
        var el = m.getElement(), i = el && el.firstChild;
        if (!i) return;
        i.setAttribute('class', ocultar('paso paso--' + e,
          cap.pasos && A.visiblePt(r.c.id, idx)));
      });
      if (r.area) {
        var ez = r.area.getElement();
        if (ez) ez.setAttribute('class', ocultar('zona zona--' + e, cap.zonas));
      }
      if (r.marca) {
        var em = r.marca.getElement();
        if (em) em.setAttribute('class', ocultar('marca marca--' + e, cap.marcas));
      }
      if (r.alterna) {
        var ea = r.alterna.getElement();
        if (ea) ea.setAttribute('class', ocultar('alterna', cap.pasos));
      }
    });

    if (cap.ciudades && !map.hasLayer(capaCiudades)) capaCiudades.addTo(map);
    if (!cap.ciudades && map.hasLayer(capaCiudades)) map.removeLayer(capaCiudades);

    Object.keys(TESELAS).forEach(function (k) {
      alternar(TESELAS[k].capa, S.fondo === k);
    });
    alternar(capaRios, cap.rios);
    alternar(capaCaminos, cap.caminos);
    var t = TESELAS[S.fondo];
    document.body.classList.toggle('sobre-satelital', S.fondo === 'satelital' && !t.falla);
    notaMapa();
    avisoTeselas();

    acomodar();
  }

  function resaltar(id, on) {
    dibujados.forEach(function (r) {
      if (r.c.id !== id) return;
      var apagado = !!S.filtro && S.filtro !== A.estadoDe(r.c);
      r.lineas.forEach(function (ln) { ln.setStyle({ weight: on ? 7 : (apagado ? 3 : 4.5) }); });
      if (r.marca) r.marca.setStyle({ radius: on ? 9 : 7 });
    });
    var f = document.querySelector('tr[data-id="' + id + '"]');
    if (f) f.classList.toggle('is-hot', on);
  }

  function encuadrar(id) {
    var caps = [];
    dibujados.forEach(function (r) {
      if (r.c.id !== id) return;
      caps = caps.concat(r.lineas, r.puntos);
      if (r.area) caps.push(r.area);
      if (r.marca) caps.push(r.marca);
    });
    if (!caps.length) { encuadrarPais(); return; }
    map.fitBounds(L.featureGroup(caps).getBounds(), { padding: [50, 50], maxZoom: 11 });
  }

  function encuadrarPais() {
    if (!map) return;
    map.fitBounds(L.featureGroup(capaDeptos.getLayers()).getBounds(), { padding: [16, 16] });
  }

  // ------------------------------------------------------------- leyenda
  function leyenda() {
    var cont = document.getElementById('legend-rows');
    cont.innerHTML = '';
    A.ORDEN.forEach(function (k) {
      var info = S.estados[k];
      var n = A.viales().filter(function (c) { return A.estadoDe(c) === k; }).length;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lg-row' + (n === 0 ? ' is-empty' : '');
      b.setAttribute('aria-pressed', S.filtro === k ? 'true' : 'false');
      b.innerHTML = '<span class="lg-dot dot--' + k + '"></span>' +
        '<span><span class="lg-name">' + info.nombre + '</span>' +
        '<span class="lg-desc">' + info.desc + '</span></span>' +
        '<span class="lg-count">' + n + '</span>';
      b.addEventListener('click', function () { A.setFiltro(S.filtro === k ? null : k); });
      cont.appendChild(b);
    });
    capas();
    selectorFondo();
  }

  var CAPAS = [
    { k: 'trazas',   ico: 'sim-line', t: 'trazas' },
    { k: 'marcas',   ico: 'sim-mark', t: 'corredores' },
    { k: 'pasos',    ico: 'sim-rombo', t: 'pasos' },
    { k: 'zonas',    ico: 'sim-zone', t: 'zonas' },
    { k: 'ciudades', ico: 'sim-city', t: 'ciudades' },
    { k: 'rotulos',  ico: 'sim-rot',  t: 'nombres' },
    { k: 'rios',     ico: 'sim-rio',  t: 'ríos' },
    { k: 'caminos',  ico: 'sim-cam',  t: 'caminos' }
  ];

  var FONDOS_UI = [
    { k: 'calle',       t: 'Callejero' },
    { k: 'humanitario', t: 'Humanitario' },
    { k: 'satelital',   t: 'Satelital' }
  ];

  // --- miniaturas: cada fondo se muestra como un mapita del país ---
  var MINI_W = 62, MINI_H = 64, caja = null;

  function marcoPais() {
    if (caja) return caja;
    var mila = 90, mala = -90, milo = 180, malo = -180;
    S.deptos.forEach(function (d) {
      d.r.forEach(function (anillo) {
        anillo.forEach(function (p) {
          if (p[0] < mila) mila = p[0];
          if (p[0] > mala) mala = p[0];
          if (p[1] < milo) milo = p[1];
          if (p[1] > malo) malo = p[1];
        });
      });
    });
    // la longitud se encoge con el coseno de la latitud, como en el mapa real
    var k = Math.cos((mila + mala) / 2 * Math.PI / 180);
    var anchoGr = (malo - milo) * k, altoGr = mala - mila;
    var esc = Math.min((MINI_W - 4) / anchoGr, (MINI_H - 4) / altoGr);
    caja = {
      x: function (lo) { return (MINI_W - anchoGr * esc) / 2 + (lo - milo) * k * esc; },
      y: function (la) { return (MINI_H - altoGr * esc) / 2 + (mala - la) * esc; }
    };
    return caja;
  }

  // un punto cada 'salto' alcanza: a 50 px no se nota la diferencia
  function trazo(pts, salto) {
    var c = marcoPais(), d = '';
    for (var i = 0; i < pts.length; i += salto) {
      d += (i ? 'L' : 'M') + c.x(pts[i][1]).toFixed(1) + ' ' + c.y(pts[i][0]).toFixed(1);
    }
    return d;
  }

  function miniMapa(tipo) {
    var tierra = S.deptos.map(function (d) {
      return d.r.map(function (a) { return trazo(a, 3) + 'Z'; }).join('');
    }).join('');

    // la miniatura refleja lo que está prendido, para que se vea qué cambia
    var encima = '', F = window.FONDOS;
    if (F && S.capas.caminos) {
      encima += '<path class="mini-cam" d="' +
        F.caminos.map(function (r) {
          return r.t.map(function (t) { return trazo(t, 1); }).join('');
        }).join('') + '"/>';
    }
    if (F && S.capas.rios) {
      encima += '<path class="mini-rio" d="' +
        F.rios.filter(function (r) { return r.z === 1; }).map(function (r) {
          return r.t.map(function (t) { return trazo(t, 2); }).join('');
        }).join('') + '"/>';
    }

    // sobre callejero y humanitario la miniatura insinúa su trama de calles
    var trama = '';
    if (tipo !== 'satelital') {
      trama = '<path class="mini-trama" d="' +
        (window.FONDOS ? window.FONDOS.caminos.map(function (r) {
          return r.t.map(function (t) { return trazo(t, 1); }).join('');
        }).join('') : '') + '"/>';
    }

    return '<svg class="mini mini--' + tipo + '" viewBox="0 0 ' + MINI_W + ' ' + MINI_H +
      '" aria-hidden="true">' +
      (tipo === 'satelital' ? '<defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#5c6b3f"/><stop offset=".5" stop-color="#3f5430"/>' +
        '<stop offset="1" stop-color="#6b6340"/></linearGradient></defs>' : '') +
      '<path class="mini-tierra" d="' + tierra + '"/>' + trama + encima + '</svg>';
  }

  function selectorFondo() {
    var cont = document.getElementById('fondo-sel');
    if (!cont) return;
    cont.innerHTML = '<span class="fondo-rotulo">Fondo del mapa</span>';
    var grilla = document.createElement('div');
    grilla.className = 'fondo-grilla';
    FONDOS_UI.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fondo-btn' + (S.fondo === f.k ? ' is-on' : '');
      b.setAttribute('aria-pressed', S.fondo === f.k ? 'true' : 'false');
      b.innerHTML = miniMapa(f.k) + '<span class="fondo-txt">' + esc(f.t) + '</span>';
      b.addEventListener('click', function () { A.setFondo(f.k); });
      grilla.appendChild(b);
    });
    cont.appendChild(grilla);
  }

  function capas() {
    var pie = document.getElementById('legend-foot');
    pie.innerHTML = '';
    CAPAS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sim sim-btn' + (S.capas[c.k] ? ' is-on' : '');
      b.setAttribute('aria-pressed', S.capas[c.k] ? 'true' : 'false');
      b.title = (S.capas[c.k] ? 'Ocultar ' : 'Mostrar ') + c.t;
      b.innerHTML = '<i class="' + c.ico + '"></i>' + c.t;
      b.addEventListener('click', function () { A.setCapa(c.k, !S.capas[c.k]); });
      pie.appendChild(b);
    });
  }

  // ------------------------------------------------- tabla lateral breve
  function lateral() {
    var prev = A.fechaPrevia();
    var cols = (prev ? [prev] : []).concat([S.fecha]);
    var etiq = function (fid) {
      return S.fechas.filter(function (f) { return f.id === fid; })[0].etiqueta;
    };

    document.getElementById('cols-lateral').innerHTML =
      '<col class="c-ojo"><col class="c-name">' +
      cols.map(function () { return '<col class="c-dot">'; }).join('') + '<col class="c-evo">';

    var todos = A.viales().every(function (c) { return A.visible(c); });
    document.getElementById('cab-lateral').innerHTML =
      '<th scope="col" class="c-ojo-th"><button type="button" id="ojo-todos" class="ojo" ' +
      'aria-pressed="' + todos + '" title="' + (todos ? 'Ocultar todos' : 'Mostrar todos') + '">' +
      ojoSVG(todos) + '<span class="sr">Mostrar u ocultar todos</span></button></th>' +
      '<th scope="col">Corredor / zona</th>' +
      cols.map(function (fid) {
        return '<th scope="col" class="c' + (fid === S.fecha ? ' is-active' : '') + '">' +
               etiq(fid) + '</th>';
      }).join('') +
      '<th scope="col">Evolución</th>';

    var tb = document.getElementById('tbody');
    tb.innerHTML = '';
    A.viales().forEach(function (c) {
      var t = A.tendencia(c);
      var apagado = !!S.filtro && S.filtro !== A.estadoDe(c);
      var tr = document.createElement('tr');
      tr.dataset.id = c.id;
      if (apagado) tr.classList.add('is-dim');
      if (A.tieneGeo(c)) tr.classList.add('has-geo');
      var vis = A.visible(c);
      if (!vis) tr.classList.add('es-oculta');
      tr.innerHTML =
        '<td class="cell-ojo"><button type="button" class="ojo" data-ver="' + c.id + '" ' +
        'aria-pressed="' + vis + '" title="' + (vis ? 'Ocultar en el mapa' : 'Mostrar en el mapa') + '">' +
        ojoSVG(vis) + '<span class="sr">' + (vis ? 'Ocultar ' : 'Mostrar ') + esc(c.nombre) + '</span></button></td>' +
        '<td>' + ((c.puntos || []).length > 1
          ? '<button type="button" class="abrir" data-abrir="' + c.id + '" aria-expanded="' +
            (!!abiertos[c.id]) + '" title="' + (abiertos[c.id] ? 'Plegar' : 'Ver cada paso') + '">' +
            caret(!!abiertos[c.id]) + '</button>' : '') +
        '<span class="cor-name">' + esc(c.nombre) + etiquetaGeo(c) + '</span>' +
        '<span class="cor-zone">' + esc(c.zona) + '</span></td>' +
        cols.map(function (fid) {
          var e = A.estadoDe(c, fid);
          return '<td class="cell-dot">' + punto(e, ' title="' + S.estados[e].nombre + '"') +
                 (A.esRef(c, fid) ? '<span class="ast"> *</span>' : '') + '</td>';
        }).join('') +
        '<td><span class="evo ' + t.cls + '"><span class="evo-ico" title="' + t.txt + '">' +
        ICONO[t.k] + '</span><span class="evo-txt">' + esc(c.nota) + '</span></span></td>';

      tr.addEventListener('mouseenter', function () { resaltar(c.id, true); });
      tr.addEventListener('mouseleave', function () { resaltar(c.id, false); });
      tr.addEventListener('click', function (ev) {
        if (ev.target.closest('.ojo') || ev.target.closest('.abrir')) return;
        if (A.tieneGeo(c)) encuadrar(c.id);
      });
      tb.appendChild(tr);

      if ((c.puntos || []).length > 1) filasPaso(tb, c, cols.length + 2);
    });

    Array.prototype.forEach.call(tb.querySelectorAll('.ojo[data-ver]'), function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        A.verCorredor(b.dataset.ver, b.getAttribute('aria-pressed') !== 'true');
      });
    });
    Array.prototype.forEach.call(tb.querySelectorAll('.ojo[data-pt]'), function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        A.verPunto(b.dataset.pt, +b.dataset.i, b.getAttribute('aria-pressed') !== 'true');
      });
    });
    Array.prototype.forEach.call(tb.querySelectorAll('.abrir'), function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        abiertos[b.dataset.abrir] = !abiertos[b.dataset.abrir];
        lateral();
      });
    });
    var bt = document.getElementById('ojo-todos');
    if (bt) bt.addEventListener('click', function () {
      A.verTodos(bt.getAttribute('aria-pressed') !== 'true');
    });

    var viales = A.viales();
    var n = viales.filter(function (c) { return A.estadoDe(c) === 'critico'; }).length;
    document.getElementById('panel-sub').textContent =
      n + ' de ' + viales.length + ' corredores en estado crítico al ' + etiq(S.fecha) + '.';
  }

  function ojoSVG(abierto) {
    return abierto
      ? '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M1.4 8S3.8 3.8 8 3.8 14.6 8 14.6 8 12.2 12.2 8 12.2 1.4 8 1.4 8Z" ' +
        'fill="none" stroke="currentColor" stroke-width="1.3"/>' +
        '<circle cx="8" cy="8" r="2.1" fill="currentColor"/></svg>'
      : '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M1.4 8S3.8 3.8 8 3.8c1 0 1.9.24 2.7.62M14.6 8s-1.1 1.95-3.1 3.08' +
        'c-.9.5-2 .84-3.5.84-1 0-1.9-.24-2.7-.62" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
        '<path d="M2.6 2.6l10.8 10.8" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  }

  var rotulos = [];   // { m, pri, minZ, cid, idx }
  var capaRotulos, capaRios, capaCaminos;

  // --- hidrografía: viene de fondos.js, en dos niveles de importancia ---
  function fondoHidro() {
    capaRios = L.layerGroup();
    var F = window.FONDOS;
    if (!F || !F.rios) return;
    F.rios.forEach(function (r) {
      r.t.forEach(function (tr) {
        L.polyline(tr, {
          pane: 'fondo', className: 'rio rio--n' + r.z, interactive: false,
          weight: r.z === 1 ? 2.6 : 1.5
        }).addTo(capaRios);
      });
      // el rótulo va a mitad del tramo más largo
      var mayor = r.t.slice().sort(function (a, b) { return b.length - a.length; })[0];
      if (mayor) rotular(mayor[Math.floor(mayor.length / 2)], r.n,
                         'rot--rio', r.z === 1 ? 4 : 5, r.z === 1 ? 6 : 8, null, null);
    });
  }

  function fondoCaminos() {
    capaCaminos = L.layerGroup();
    var F = window.FONDOS;
    if (!F || !F.caminos) return;
    F.caminos.forEach(function (r) {
      r.t.forEach(function (tr) {
        L.polyline(tr, { pane: 'fondo', className: 'camino', interactive: false, weight: 1.6 })
          .addTo(capaCaminos);
      });
    });
  }

  // El fondo satelital son imágenes externas: dentro de claude.ai la política
  // de seguridad las bloquea, así que avisamos en vez de dejar el mapa en gris.
  var TESELAS = {
    calle: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      opc: { maxZoom: 18, attribution: 'OpenStreetMap' },
      cred: 'Mapa base: OpenStreetMap.'
    },
    humanitario: {
      url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
      opc: { maxZoom: 18, subdomains: 'ab', attribution: 'OpenStreetMap, HOT' },
      cred: 'Mapa base: estilo humanitario de OpenStreetMap (HOT).'
    },
    satelital: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/' +
           'MapServer/tile/{z}/{y}/{x}',
      opc: { maxZoom: 17, attribution: 'Esri, Maxar, Earthstar Geographics' },
      cred: 'Imágenes satelitales: Esri, Maxar, Earthstar Geographics.'
    }
  };

  function fondoSatelital() {
    Object.keys(TESELAS).forEach(function (k) {
      var t = TESELAS[k];
      t.capa = L.tileLayer(t.url, t.opc);
      t.capa.on('tileerror', function () {
        if (t.falla) return;
        t.falla = true;
        if (S.fondo === k) avisoTeselas();
      });
    });
  }

  // Los departamentos quedan debajo de las teselas: si éstas no cargan,
  // aparecen solos y el mapa sigue siendo legible.
  function avisoTeselas() {
    var t = TESELAS[S.fondo];
    avisoFondo(t && t.falla
      ? 'El mapa base no carga acá: las imágenes externas están bloqueadas. ' +
        'Abajo quedan los límites departamentales. Funciona al publicar la ' +
        'página en un servidor propio.'
      : '');
  }

  // El pie del mapa cambia con el fondo: no es lo mismo citar los límites
  // departamentales que las imágenes satelitales.
  function notaMapa() {
    var e = document.getElementById('map-note');
    if (!e) return;
    var t = TESELAS[S.fondo];
    var base = t.falla
      ? 'Sin mapa base: el fondo son los límites departamentales.'
      : t.cred;
    e.innerHTML = base + '<br>' +
      'Trazas del mapa de origen y de ' + esc(S.fuentes.trazas_osm) + '. ' +
      'Pasos fronterizos: ' + esc(S.fuentes.pasos) + '.';
  }

  function avisoFondo(txt) {
    var e = document.getElementById('aviso-fondo');
    if (!e) return;
    e.textContent = txt || '';
    e.hidden = !txt;
  }

  // Un rótulo es un divIcon sin interacción; acomodar() decide cuáles se ven.
  function rotular(latlng, texto, clase, pri, minZ, cid, idx, ancla) {
    var m = L.marker(latlng, {
      interactive: false, keyboard: false,
      icon: L.divIcon({
        className: 'rot ' + clase, html: '<span>' + esc(texto) + '</span>',
        iconSize: null, iconAnchor: ancla || [-7, 8]
      })
    }).addTo(capaRotulos);
    rotulos.push({ m: m, pri: pri, minZ: minZ, cid: cid || null,
                   idx: typeof idx === 'number' ? idx : null });
    return m;
  }

  // Los nombres de ciudad se arman una vez; los de corredores y pasos se
  // rehacen en cada redibujo, así que hay que sacar los viejos antes.
  function limpiarRotulos() {
    rotulos = rotulos.filter(function (r) {
      if (!r.cid) return true;
      capaRotulos.removeLayer(r.m);
      return false;
    });
  }

  function alternar(capa, prender) {
    if (!capa) return;
    if (prender && !map.hasLayer(capa)) capa.addTo(map);
    if (!prender && map.hasLayer(capa)) map.removeLayer(capa);
  }

  function chocan(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  }

  // Muestra los rótulos que entran: primero los de mayor prioridad, y descarta
  // los que pisarían a uno ya colocado. Se recalcula al mover o hacer zoom.
  function acomodar() {
    if (!map || !rotulos.length) return;
    var z = map.getZoom();
    var marco = map.getContainer().getBoundingClientRect();
    if (marco.width < 20 || marco.height < 20) return;

    var lista = rotulos.slice().sort(function (a, b) { return a.pri - b.pri; });

    lista.forEach(function (r) {
      var el = r.m.getElement();
      if (!el) return;
      el.style.display = (S.capas.rotulos && z >= r.minZ && visibleRot(r)) ? '' : 'none';
    });

    var puestos = [];
    lista.forEach(function (r) {
      var el = r.m.getElement();
      if (!el || el.style.display === 'none') return;
      var b = el.getBoundingClientRect();
      if (b.right < marco.left || b.left > marco.right ||
          b.bottom < marco.top || b.top > marco.bottom) { el.style.display = 'none'; return; }
      var caja = { left: b.left - 3, right: b.right + 3, top: b.top - 2, bottom: b.bottom + 2 };
      if (puestos.some(function (p) { return chocan(caja, p); })) el.style.display = 'none';
      else puestos.push(caja);
    });
  }

  function visibleRot(r) {
    if (!r.cid) return S.capas.rotulos && (r.pri >= 4 ? (S.capas.rios || r.pri > 5)
                                                     : S.capas.ciudades);
    if (!A.visible(A.porId(r.cid))) return false;     // corredor apagado
    if (r.idx === null) return S.capas.marcas;        // nombre de corredor
    return S.capas.pasos && A.visiblePt(r.cid, r.idx);
  }

  var abiertos = {};

  function caret(abierto) {
    return '<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" class="caret' +
      (abierto ? ' es-abierto' : '') + '"><path d="M3 1.5 L7 5 L3 8.5" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  }

  // una fila por paso, para prenderlos y apagarlos de a uno
  function filasPaso(tb, c, ancho) {
    var abierto = !!abiertos[c.id];
    if (!abierto) return;
    c.puntos.forEach(function (pt, i) {
      var v = A.visiblePt(c.id, i);
      var tr = document.createElement('tr');
      tr.className = 'fila-pt' + (v ? '' : ' es-oculta');
      tr.innerHTML =
        '<td class="cell-ojo"><button type="button" class="ojo" data-pt="' + c.id + '" ' +
        'data-i="' + i + '" aria-pressed="' + v + '" title="' +
        (v ? 'Ocultar este paso' : 'Mostrar este paso') + '">' + ojoSVG(v) +
        '<span class="sr">' + (v ? 'Ocultar ' : 'Mostrar ') + esc(pt[0]) + '</span></button></td>' +
        '<td colspan="' + (ancho - 1) + '"><span class="pt-nombre">' + esc(pt[0]) + '</span>' +
        '<span class="pt-sit">' + esc(S.clasePaso[pt[3]] || '') + '</span></td>';
      tr.addEventListener('click', function (ev) {
        if (ev.target.closest('.ojo')) return;
        map.setView([pt[1], pt[2]], 11);
      });
      tb.appendChild(tr);
    });
  }

  function etiquetaGeo(c) {
    if (c.tramos && c.tramos.length) return '';
    if (c.area) return '<span class="no-geo">zona</span>';
    if (c.puntos && c.puntos.length > 1) return '<span class="no-geo">' + c.puntos.length + ' pasos</span>';
    if (c.puntos && c.puntos.length === 1) return '<span class="no-geo">punto</span>';
    return '<span class="no-geo">sin ubicar</span>';
  }

  function refrescar(que) {
    if (!listo) return;
    if (que === 'datos' || que === 'fechas') redibujar();
    leyenda();
    lateral();
    pintar();
  }

  function medir() {
    if (map) map.invalidateSize();
    setTimeout(acomodar, 60);
  }

  return {
    iniciar: iniciar, refrescar: refrescar, medir: medir,
    encuadrarPais: encuadrarPais, leyenda: leyenda, lateral: lateral, ICONO: ICONO, esc: esc, ojoSVG: ojoSVG
  };
})();
