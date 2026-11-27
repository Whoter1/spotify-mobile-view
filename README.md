# Spotify Mobile View 7.0

Extension para Orion que coge la version de **escritorio** de Spotify en el
telefono y la rehace como una sola pieza de movil, con cristal liquido. No
cambia la musica ni recarga la pagina: marca las piezas que Spotify ya dibuja y
las coloca de otra forma.

## Por que el modo ordenador

En el movil, Spotify con el sitio de escritorio es justo lo que la extension
necesita: es la pagina que trae la barra de arriba, el contenido, la biblioteca
a la izquierda, el panel derecho y el reproductor de abajo. Sobre esa pagina se
trabaja.

El problema es que, al pedir el sitio de escritorio, el telefono deja que
Spotify piense en un lienzo de mil pixeles y luego lo encoge: se ve todo grande
y diminuto a la vez. `viewport.js` fija el ancho al del dispositivo antes de
que la pagina pinte, asi que lo de escritorio se dibuja al tamano de la
pantalla y la vista de movil tiene sentido. El servidor sigue sirviendo el
escritorio: no se cambia de pagina ni de identificador.

## Que hace

- Ancho de telefono de verdad, con respeto al notch y a la barra de gestos.
- Barra superior de Spotify recortada: sin "Instalar aplicacion", sin campana
  y sin los enlaces de navegacion.
- Contenido a todo el ancho, sin barra de playlists a la izquierda ni panel
  derecho. Se ocultan las barras de desplazamiento.
- Capsula flotante abajo con la cancion, los controles y el progreso.
- Tres pestanas: Inicio, Buscar y Biblioteca, con una lente de vidrio que se
  desliza bajo la que esta activa.
- Biblioteca y cola se abren como cajon a pantalla completa.
- Ajustes (rueda dentada): vista app movil o clasica, cristal o solido y
  tamano del texto del 90% al 130%. Se guardan en el navegador.

## El cristal

No es un `rgba` con desenfoque. Cada pieza es una pila de capas:

- tinte sacado del color medio de la portada que suena, que cambia con la
  cancion y tiñe el fondo, la capsula, la barra y el reproductor completo;
- reflejo en el filo de arriba, luz que entra por la esquina y sombra que
  sube desde abajo;
- grano finisimo para que el vidrio tenga cuerpo;
- contorno de un pixel y sombra de profundidad;
- boton de reproducir y deslizador como esferas, no como circulos planos;
- movimiento con muelle en pestanas, botones y hojas.

Si el telefono pide menos transparencia (`prefers-reduced-transparency`) o
menos movimiento, el vidrio se vuelve opaco y las animaciones se apagan. Si el
navegador no tiene `backdrop-filter`, el fondo pasa a solido y el texto sigue
siendo legible.

## Instalar

1. Descarga los ocho archivos de la extension (estan todos en la raiz, sin
   subcarpetas): `manifest.json`, `style.css`, `content.js`, `dom.js`,
   `layout.js`, `settings.js`, `ui.js` y `viewport.js`.
2. En Archivos, selecciona los ocho y elige **Comprimir**.
3. En Orion, abre la pagina de extensiones y anade el zip.
4. Abre `open.spotify.com` pidiendo el **sitio de escritorio**: menu de la
   pagina, **Version de escritorio**. Si ya lo tienes en escritorio, recarga.

Antes de instalar esta version, quita la que tuvieras: si quedan dos activas
se pisan entre si.

## Archivos

- `manifest.json`: declaracion de la extension (Manifest V3).
- `viewport.js`: fija el ancho de la pagina al del telefono en modo ordenador.
- `style.css`: todo el aspecto (cuadricula, cristal, capsula, lente, hojas).
- `dom.js`: utilidades y deteccion de las piezas por `data-testid` y por la
  forma de la cuadricula.
- `settings.js`: ajustes guardados.
- `ui.js`: hojas de ajustes, informe y reproductor completo.
- `layout.js`: marcado de las piezas, barra propia, tinte de la portada y
  sincronizacion con el reproductor de Spotify.
- `content.js`: arranque.

## Si algo se ve mal

En la capsula, toca la rueda dentada y luego **Informe**. El informe dice:

- si la hoja de estilo se cargo y si el CSS llego a aplicarse;
- el ancho de la ventana, el de la pantalla y la etiqueta `viewport` que quedo;
- el tinte que tiene el cristal en ese momento;
- si encontro el contenedor y cuantas columnas tiene de verdad;
- el tamano en pixeles de cada pieza (barra, contenido, biblioteca, panel
  derecho, reproductor);
- los `data-testid`, `aria-label` y controles que existen en esa pantalla.

Con ese texto se corrige la vista sin adivinar nombres.

## Limites conocidos

- El cristal es CSS (`backdrop-filter`), no el material de iOS: no refracta de
  verdad lo que hay detras.
- Si la portada no deja leer sus pixeles por el origen de la imagen, el tinte
  se queda en el de fabrica.
- Spotify cambia su marcado sin avisar: los nombres de las piezas pueden
  dejar de existir y entonces la vista se queda como esta, sin romperse.
- Los botones de Inicio y Buscar pulsan los de Spotify por su etiqueta, asi
  que en un idioma distinto del castellano o del ingles pueden no responder.
- Con el sitio movil de Spotify (sin modo escritorio) la extension no tiene
  piezas que reordenar y no hace nada.
