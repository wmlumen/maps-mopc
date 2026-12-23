/* Administrador: alta, edición y baja de corredores, carga de geometría y
   manejo de las fechas del comparativo. Escribe en la base cuando hay sesión;
   si no, los cambios quedan en esta pantalla y se pueden exportar. */
window.ADMIN = (function () {
  'use strict';

  var A = window.APP, S = A.S;
  var esc = window.MAPA.esc, ojoSVG = window.MAPA.ojoSVG;
  var editando = null;      // id en edición, o null si es alta
  var abiertos = {};        // corredores desplegados en la lista
  var geom = vacia();

  function vacia() {
    return { tramos: [], puntos: [], area: null, marcador: null, alterna: null };
  }

  function $(id) { return document.getElementById(id); }

  // ------------------------------------------------------ lectura de geometría
  function deTexto(txt) {
    txt = (txt || '').trim();
    if (!txt) return null;
    if (txt.charAt(0) === '{' || txt.charAt(0) === '[') return deGeoJSON(txt);
    if (txt.indexOf('<') === 0 || txt.indexOf('<kml') >= 0 || txt.indexOf('<Placemark') >= 0) return deKML(txt);
    return deListaCoords(txt);
  }

  function deGeoJSON(txt) {
    var o;
    try { o = JSON.parse(txt); } catch (e) { throw new Error('El GeoJSON no se pudo leer: ' + e.message); }
    var g = vacia();
    var feats = o.type === 'FeatureCollection' ? o.features
              : o.type === 'Feature' ? [o]
              : [{ geometry: o, properties: {} }];
    feats.forEach(function (f) {
      var gm = f.geometry;
      if (!gm) return;
      if (gm.type === 'LineString') g.tramos.push(aLatLon(gm.coordinates));
      else if (gm.type === 'MultiLineString') gm.coordinates.forEach(function (t) { g.tramos.push(aLatLon(t)); });
      else if (gm.type === 'Point') {
        var p = gm.coordinates;
        g.puntos.push([(f.properties && (f.properties.Paso || f.properties.name)) || 'Punto', p[1], p[0], '']);
      } else if (gm.type === 'Polygon') {
        g.tramos.push(aLatLon(gm.coordinates[0]));
      }
    });
    return g;
  }

  function deKML(txt) {
    var doc = new DOMParser().parseFromString(txt, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('El KML no se pudo leer.');
    var g = vacia();
    var pms = doc.getElementsByTagName('Placemark');
    var fuentes = pms.length ? pms : [doc];
    Array.prototype.forEach.call(fuentes, function (pm) {
      var nombre = (pm.getElementsByTagName('name')[0] || {}).textContent || 'Punto';
      Array.prototype.forEach.call(pm.getElementsByTagName('LineString'), function (ls) {
        var c = (ls.getElementsByTagName('coordinates')[0] || {}).textContent || '';
        var pts = leerCoords(c);
        if (pts.length > 1) g.tramos.push(pts);
      });
      Array.prototype.forEach.call(pm.getElementsByTagName('Point'), function (po) {
        var c = (po.getElementsByTagName('coordinates')[0] || {}).textContent || '';
        var pts = leerCoords(c);
        if (pts.length) g.puntos.push([nombre.trim(), pts[0][0], pts[0][1], '']);
      });
    });
    return g;
  }

  function leerCoords(txt) {
    return txt.trim().split(/\s+/).map(function (s) {
      var p = s.split(',');
      return [parseFloat(p[1]), parseFloat(p[0])];
    }).filter(function (p) { return isFinite(p[0]) && isFinite(p[1]); });
  }

  function aLatLon(arr) {
    return arr.map(function (p) { return [+(+p[1]).toFixed(5), +(+p[0]).toFixed(5)]; });
  }

  function deListaCoords(txt) {
    var pts = txt.split(/[\n;]+/).map(function (l) {
      var p = l.trim().split(/[,\s]+/).map(Number);
      return [p[0], p[1]];
    }).filter(function (p) {
      return isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
    });
    if (!pts.length) throw new Error('No se reconoció ninguna coordenada. Usá "latitud, longitud" por línea.');
    var g = vacia();
    if (pts.length === 1) g.puntos.push(['Punto', pts[0][0], pts[0][1], '']);
    else g.tramos.push(pts);
    return g;
  }

  function resumenGeom() {
    var p = [];
    if (geom.tramos.length) {
      var v = geom.tramos.reduce(function (a, t) { return a + t.length; }, 0);
      p.push(geom.tramos.length + ' tramo' + (geom.tramos.length === 1 ? '' : 's') +
             ', ' + v + ' vértices, ' + A.largoKm(geom.tramos).toFixed(1).replace('.', ',') + ' km');
    }
    if (geom.puntos.length) p.push(geom.puntos.length + ' punto' + (geom.puntos.length === 1 ? '' : 's'));
    if (geom.area) p.push('zona de ' + geom.area[2] + ' km de radio');
    $('geom-resumen').textContent = p.length ? p.join(' · ') : 'Sin geometría cargada.';
  }

  // ------------------------------------------------------------- formulario
  function camposEstado() {
    var cont = $('f-estados');
    cont.innerHTML = S.fechas.map(function (f) {
      return '<div class="estado-fila">' +
        '<label for="e-' + f.id + '">' + esc(f.etiqueta) + '</label>' +
        '<select id="e-' + f.id + '" data-fecha="' + f.id + '">' +
        A.ORDEN.map(function (k) {
          return '<option value="' + k + '">' + esc(S.estados[k].nombre) + '</option>';
        }).join('') + '</select>' +
        '<label class="chk"><input type="checkbox" id="r-' + f.id + '" data-ref="' + f.id + '"> ' +
        'referencial</label></div>';
    }).join('');
  }

  function cargar(id) {
    editando = id;
    var c = id ? A.porId(id) : null;
    $('form-titulo').textContent = c ? 'Editar corredor' : 'Agregar corredor';
    $('f-id').value = c ? c.id : '';
    $('f-id').disabled = !!c;
    $('f-nombre').value = c ? c.nombre : '';
    $('f-zona').value = c ? c.zona : '';
    $('f-nota').value = c ? c.nota : '';
    $('f-enlace').value = c ? (c.enlace || '') : '';
    $('f-foto').value = c ? (c.foto || '') : '';
    $('f-geom').value = '';
    geom = c ? {
      tramos: A.clonar(c.tramos || []), puntos: A.clonar(c.puntos || []),
      area: c.area ? A.clonar(c.area) : null,
      marcador: c.marcador ? A.clonar(c.marcador) : null,
      alterna: c.alterna ? A.clonar(c.alterna) : null
    } : vacia();

    camposEstado();
    S.fechas.forEach(function (f) {
      var sel = $('e-' + f.id), chk = $('r-' + f.id);
      if (sel) sel.value = c ? A.estadoDe(c, f.id) : 'critico';
      if (chk) chk.checked = c ? A.esRef(c, f.id) : false;
    });

    $('btn-borrar').hidden = !c;
    $('estado-form').textContent = '';
    resumenGeom();
    lista();
  }

  function recoger() {
    var id = $('f-id').value.trim();
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('El identificador solo admite letras, números, guion y guion bajo.');
    if (!editando && A.porId(id)) throw new Error('Ya existe un corredor con el identificador ' + id + '.');

    var estados = {}, ref = {};
    S.fechas.forEach(function (f) {
      var sel = $('e-' + f.id), chk = $('r-' + f.id);
      estados[f.id] = sel ? sel.value : 'critico';
      if (chk && chk.checked) ref[f.id] = true;
    });

    var previo = A.porId(id);
    var km = geom.tramos.length ? +A.largoKm(geom.tramos).toFixed(1) : null;
    return {
      id: id,
      orden: previo ? previo.orden : S.corredores.length,
      nombre: $('f-nombre').value.trim() || id,
      zona: $('f-zona').value.trim(),
      nota: $('f-nota').value.trim(),
      enlace: urlDeCampo('f-enlace', 'El enlace'),
      foto: urlDeCampo('f-foto', 'La dirección de la foto'),
      estados: estados, ref: ref, km: km,
      tramos: geom.tramos, puntos: geom.puntos, area: geom.area,
      marcador: geom.tramos.length ? A.puntoMedio(geom.tramos) : geom.marcador,
      alterna: geom.alterna
    };
  }

  // Sólo http y https: una dirección guardada no debe poder ejecutar nada.
  function urlDeCampo(id, rotulo) {
    var v = $(id).value.trim();
    if (!v) return '';
    var u = A.urlSegura(v);
    if (!u) throw new Error(rotulo + ' tiene que empezar con http:// o https://.');
    return u;
  }

  function decir(txt, mal) {
    var e = $('estado-form');
    e.textContent = txt;
    e.className = 'estado-form' + (mal ? ' mal' : ' bien');
  }

  // ------------------------------------------------------------------ listas
  function botonVerTodos() {
    var b = $('btn-ver-todos');
    if (!b) return;
    var todos = A.ordenados().every(function (c) { return A.visible(c); });
    b.textContent = todos ? 'Ocultar todos del mapa' : 'Mostrar todos en el mapa';
  }

  function lista() {
    var ul = $('admin-lista');
    ul.innerHTML = '';
    A.ordenados().forEach(function (c) {
      var vis = A.visible(c);
      var li = document.createElement('li');
      li.className = 'lista-item' + (editando === c.id ? ' es-activa' : '') +
                     (vis ? '' : ' es-oculta');
      li.innerHTML =
        '<button type="button" class="ojo" data-ver="' + c.id + '" aria-pressed="' + vis + '" ' +
        'title="' + (vis ? 'Ocultar en el mapa' : 'Mostrar en el mapa') + '">' + ojoSVG(vis) +
        '<span class="sr">' + (vis ? 'Ocultar ' : 'Mostrar ') + esc(c.nombre) + '</span></button>' +
        '<button type="button" class="lista-btn">' +
        '<span class="dot dot--' + A.estadoDe(c) + '"></span>' +
        '<span class="lista-nom">' + esc(c.nombre) + '</span>' +
        '<span class="lista-tipo">' + esc(A.tipoDe(c)) + '</span></button>';
      li.querySelector('.lista-btn').addEventListener('click', function () { cargar(c.id); });
      li.querySelector('.ojo').addEventListener('click', function () {
        A.verCorredor(c.id, !vis);
      });
      ul.appendChild(li);

      // los corredores con varios pasos se despliegan para prender y apagar cada uno
      if ((c.puntos || []).length > 1) {
        var abierto = !!abiertos[c.id];
        var bAbrir = document.createElement('button');
        bAbrir.type = 'button';
        bAbrir.className = 'sub-abrir';
        bAbrir.setAttribute('aria-expanded', abierto);
        bAbrir.textContent = (abierto ? 'Plegar los ' : 'Ver los ') + c.puntos.length + ' pasos';
        bAbrir.addEventListener('click', function () {
          abiertos[c.id] = !abiertos[c.id];
          lista();
        });
        var liA = document.createElement('li');
        liA.className = 'lista-item lista-abrir';
        liA.appendChild(bAbrir);
        ul.appendChild(liA);

        if (abierto) c.puntos.forEach(function (pt, i) {
          var v = A.visiblePt(c.id, i);
          var sub = document.createElement('li');
          sub.className = 'lista-item lista-sub' + (v ? '' : ' es-oculta');
          sub.innerHTML =
            '<button type="button" class="ojo" aria-pressed="' + v + '" title="' +
            (v ? 'Ocultar este paso' : 'Mostrar este paso') + '">' + ojoSVG(v) +
            '<span class="sr">' + (v ? 'Ocultar ' : 'Mostrar ') + esc(pt[0]) + '</span></button>' +
            '<span class="lista-nom">' + esc(pt[0]) + '</span>' +
            '<span class="lista-tipo">' + esc(S.clasePaso[pt[3]] || '') + '</span>';
          sub.querySelector('.ojo').addEventListener('click', function () {
            A.verPunto(c.id, i, !v);
          });
          ul.appendChild(sub);
        });
      }
    });
  }

  function listaFechas() {
    var ul = $('admin-fechas');
    ul.innerHTML = '';
    S.fechas.forEach(function (f, i) {
      var li = document.createElement('li');
      li.className = 'lista-item';
      li.innerHTML = '<span class="lista-nom">' + esc(f.etiqueta) + '</span>' +
        '<span class="lista-tipo">' + esc(f.id) + '</span>';
      if (S.fechas.length > 1) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-chico peligro';
        b.textContent = 'Quitar';
        b.addEventListener('click', function () { quitarFecha(i); });
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
  }

  function quitarFecha(i) {
    var f = S.fechas[i];
    var nuevas = S.fechas.filter(function (_, j) { return j !== i; });
    S.corredores.forEach(function (c) {
      delete c.estados[f.id];
      delete c.ref[f.id];
    });
    A.guardarFechas(nuevas).then(guardarTodos).then(function () {
      decirAdmin('Fecha ' + f.etiqueta + ' quitada.');
    }, function () { decirAdmin('Fecha quitada solo en esta pantalla: no se pudo guardar.', true); });
  }

  function agregarFecha(iso) {
    if (S.fechas.filter(function (f) { return f.id === iso; }).length) {
      decirAdmin('Esa fecha ya está en el comparativo.', true); return;
    }
    var p = iso.split('-');
    var etiqueta = p[2] + '/' + p[1];
    var previa = S.fechas[S.fechas.length - 1];
    var nuevas = S.fechas.concat([{ id: iso, etiqueta: etiqueta }]).sort(function (a, b) {
      return a.id < b.id ? -1 : 1;
    });
    S.corredores.forEach(function (c) {
      c.estados[iso] = A.estadoDe(c, previa.id);
    });
    A.guardarFechas(nuevas).then(guardarTodos).then(function () {
      decirAdmin('Fecha ' + etiqueta + ' agregada, copiando el estado del ' + previa.etiqueta + '.');
    }, function () { decirAdmin('Fecha agregada solo en esta pantalla: no se pudo guardar.', true); });
  }

  function guardarTodos() {
    if (!A.hayBase()) return Promise.reject(new Error('sin base'));
    return Promise.all(S.corredores.map(function (c) { return A.guardarCorredor(c); }));
  }

  function decirAdmin(txt, mal) {
    var e = $('admin-aviso');
    e.hidden = false;
    e.textContent = txt;
    e.className = 'aviso' + (mal ? ' mal' : '');
  }

  function estadoConexion() {
    var sub = $('admin-sub');
    if (A.hayBase()) {
      sub.textContent = S.origen === 'db'
        ? 'Conectado a la base. Los cambios se guardan y los ven todos los que abran la página.'
        : 'Conectado a la base, todavía sin registros guardados. Lo que guardes queda como base.';
    } else if (S.aviso === 'sin-base') {
      sub.textContent = 'Sin conexión con la base: podés editar y exportar, pero los cambios se pierden al recargar.';
    } else if (S.aviso === 'error' || S.aviso === 'demora') {
      sub.textContent = 'La base no respondió. Podés editar y exportar; los cambios no se guardan.';
    } else {
      sub.textContent = 'Comprobando la conexión con la base…';
    }
  }

  // ------------------------------------------------------------------ inicio
  function iniciar() {
    camposEstado();
    lista();
    botonVerTodos();
    listaFechas();
    estadoConexion();
    cargar(S.corredores.length ? A.ordenados()[0].id : null);

    $('btn-nuevo').addEventListener('click', function () { cargar(null); $('f-id').focus(); });
    $('btn-ver-todos').addEventListener('click', function () {
      A.verTodos(!A.ordenados().every(function (c) { return A.visible(c); }));
    });
    $('btn-cancelar').addEventListener('click', function () {
      cargar(editando || (S.corredores.length ? A.ordenados()[0].id : null));
    });

    $('btn-leer-geom').addEventListener('click', function () {
      try {
        var g = deTexto($('f-geom').value);
        if (!g) { decir('No pegaste nada.', true); return; }
        geom = g; resumenGeom();
        decir('Geometría leída. Acordate de guardar.');
      } catch (e) { decir(e.message, true); }
    });

    $('btn-borrar-geom').addEventListener('click', function () {
      geom = vacia(); resumenGeom(); decir('Geometría quitada. Acordate de guardar.');
    });

    $('f-archivo').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          geom = deTexto(String(fr.result));
          resumenGeom();
          decir('Leído ' + f.name + '. Acordate de guardar.');
        } catch (e) { decir(e.message, true); }
      };
      fr.onerror = function () { decir('No se pudo leer el archivo.', true); };
      fr.readAsText(f);
      ev.target.value = '';
    });

    $('form-corredor').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var c;
      try { c = recoger(); } catch (e) { decir(e.message, true); return; }
      editando = c.id;
      A.guardarCorredor(c).then(function () {
        decir('Guardado en la base.');
        lista();
      }, function () {
        decir('Guardado solo en esta pantalla: no hay conexión con la base.', true);
        lista();
      });
    });

    $('btn-borrar').addEventListener('click', function () {
      if (!editando) return;
      var c = A.porId(editando);
      if (!c) return;
      decir('');
      var id = editando;
      A.borrarCorredor(id).then(function () {
        decirAdmin('Corredor ' + c.nombre + ' eliminado.');
        cargar(S.corredores.length ? A.ordenados()[0].id : null);
      }, function () {
        decirAdmin('Eliminado solo en esta pantalla: no se pudo guardar.', true);
        cargar(S.corredores.length ? A.ordenados()[0].id : null);
      });
    });

    $('form-fecha').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = $('f-fecha-nueva').value;
      if (v) agregarFecha(v);
    });
  }

  function refrescar(que) {
    if (que === 'capas') { lista(); botonVerTodos(); return; }
    estadoConexion();
    listaFechas();
    lista();
    botonVerTodos();
    if (que === 'fechas') {
      var c = editando ? A.porId(editando) : null;
      camposEstado();
      S.fechas.forEach(function (f) {
        var sel = $('e-' + f.id), chk = $('r-' + f.id);
        if (sel) sel.value = c ? A.estadoDe(c, f.id) : 'critico';
        if (chk) chk.checked = c ? A.esRef(c, f.id) : false;
      });
    }
  }

  return { iniciar: iniciar, refrescar: refrescar };
})();
