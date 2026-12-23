# Semáforo de corredores viales

Visor del estado de los corredores viales del Paraguay durante la emergencia
por lluvias e inundaciones de diciembre de 2026.

**Gabinete del Viceministerio de Obras Públicas y Comunicaciones
· Dirección de Planificación Vial**

## Qué muestra

Nueve corredores con su estado en tres cortes (21, 22 y 23 de diciembre de 2026)
y cuatro niveles de criticidad: Crítico, Alto, Precaución y Habilitado.

- **Mapa** — trazas, pasos fronterizos y zonas, con leyenda flotante, capas que
  se prenden y apagan una por una, rótulos que no se superponen y tres mapas
  base (callejero y humanitario de OpenStreetMap, satelital de Esri).
- **Tabla** — todos los datos, con copiado a CSV, GeoJSON y KML.
- **Administrador** — en `#admin`, sin enlace en la barra. Permite editar
  corredores, cargar geometría y agregar fechas.

## Cómo está hecho

Una página estática. Sin framework ni compilación: se abre `index.html` y anda.
La única dependencia externa es Leaflet, que se carga por CDN.

| Archivo | Para qué |
|---|---|
| `index.html` | Estructura de las tres vistas |
| `style.css` | Estilos, incluida la paleta del semáforo |
| `data.js` | Los datos: corredores, fechas, estados, geometría |
| `fondos.js` | Hidrografía y red vial nacional, de OpenStreetMap |
| `estado.js` | Estado de la aplicación y acceso a datos |
| `mapa.js` | Mapa, capas, rótulos y fichas |
| `tabla.js` | Vista de tabla |
| `admin.js` | Administrador |
| `exportar.js` | Armado de KML, GeoJSON y CSV |
| `app.js` | Navegación y tarjetas de resumen |

### Para regenerar los datos

```
python3 -I build_data.py     # arma data.js
python3 -I export_kml.py     # arma el KML y el GeoJSON
python3 -I sellar.py         # renueva el sello de versión de index.html
```

`sellar.py` hay que correrlo antes de cada publicación: sin eso el navegador
sigue mostrando el CSS y el JS viejos durante los minutos que GitHub Pages los
deja en caché, y la página se ve a medias.

`build_rios.py` y `build_caminos.py` rearman `fondos.js` a partir de descargas
de Overpass; sólo hace falta correrlos si cambia la cartografía de base.

### Sobre el administrador

En esta publicación estática el administrador **no guarda**: sirve para editar
y exportar, pero los cambios se pierden al recargar. Para que un cambio quede,
hay que editarlo en `build_data.py`, correr los dos scripts y subir el
resultado.

## Fuentes

- Estados de los corredores: Dirección de Planificación Vial, sobre informes
  publicados por el MOPC (`mopc.gov.py`).
- Pasos fronterizos: Dirección Nacional de Migraciones, 21/12/2026.
- Traza de la D068, hidrografía y red vial: OpenStreetMap, bajo ODbL.
- Límites departamentales: geoBoundaries, CC BY 4.0.
- Imágenes satelitales: Esri, Maxar, Earthstar Geographics.
