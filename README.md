# Spotify Mobile View 6.0

Extension para Orion que reordena open.spotify.com como una sola pieza de
movil, con cristal translucido. No cambia la musica ni recarga la pagina:
marca las piezas que Spotify ya dibuja y las coloca de otra forma.

## Que hace

- Barra superior de Spotify recortada: sin "Instalar aplicacion", sin campana
  y sin los enlaces de navegacion, al ancho del telefono.
- Contenido a todo el ancho, sin barra de playlists a la izquierda ni panel
  derecho. Se ocultan las barras de desplazamiento.
- Capsula flotante abajo con la cancion, los controles y el progreso, y
  debajo tres pestanas: Inicio, Buscar y Biblioteca.
- Biblioteca y cola se abren como cajon a pantalla completa.
- Ajustes (rueda dentada): vista app movil o clasica, cristal o solido y
  tamano del texto del 90% al 130%. Se guardan en el navegador.

## Instalar

1. Descarga los siete archivos de la extension (estan todos en la raiz, sin
   subcarpetas): `manifest.json`, `style.css`, `content.js`, `dom.js`,
   `layout.js`, `settings.js` y `ui.js`.
2. En Archivos, selecciona los siete y elige **Comprimir**.
3. En Orion, abre la pagina de extensiones y anade el zip.
4. Recarga open.spotify.com.

Antes de instalar esta version, quita la que tuvieras: si quedan dos activas
se pisan entre si.

## Archivos

- `manifest.json`: declaracion de la extension (Manifest V3).
- `style.css`: todo el aspecto (cuadricula, cristal, capsula, hojas).
- `dom.js`: utilidades y deteccion de las piezas por `data-testid` y por la
  forma de la cuadricula.
- `settings.js`: ajustes guardados.
- `ui.js`: hojas de ajustes, informe y reproductor completo.
- `layout.js`: marcado de las piezas, barra propia y sincronizacion con el
  reproductor de Spotify.
- `content.js`: arranque.

## Si algo se ve mal

En la capsula, toca la rueda dentada y luego **Informe**. El informe dice:

- si la hoja de estilo se cargo y si el CSS llego a aplicarse;
- si encontro el contenedor y cuantas columnas tiene de verdad;
- el tamano en pixeles de cada pieza (barra, contenido, biblioteca, panel
  derecho, reproductor);
- los `data-testid`, `aria-label` y controles que existen en esa pantalla.

Con ese texto se corrige la vista sin adivinar nombres.

## Limites conocidos

- El cristal es CSS (`backdrop-filter`), no el material de iOS.
- Spotify cambia su marcado sin avisar: los nombres de las piezas pueden
  dejar de existir y entonces la vista se queda como esta, sin romperse.
- Los botones de Inicio y Buscar pulsan los de Spotify por su etiqueta, asi
  que en un idioma distinto del castellano o del ingles pueden no responder.
