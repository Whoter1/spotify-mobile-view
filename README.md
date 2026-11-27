# Spotify Mobile View 8.0

Extension para Orion que le pone cristal liquido a Spotify y un reproductor
propio. Trabaja sobre la **version movil** de Spotify, que ya es una app de
telefono (barra arriba, contenido a todo el ancho y pestanas abajo), y la viste
sin reordenar nada. Si la pagina que llega es la de escritorio, la reordena como
antes.

## Que hace

En la version movil de Spotify:

- la barra de arriba y la barra de abajo pasan a cristal, con respeto al notch
  y a la barra de gestos;
- se quitan los carteles de "Abrir aplicacion" e "Instalar aplicacion", que en
  el telefono sobran;
- encima de las pestanas va una capsula de cristal con la cancion, los
  controles y el progreso;
- la rueda dentada abre los ajustes y el informe.

En la version de escritorio sigue haciendo lo de antes: barra recortada,
contenido a todo el ancho, sin barra de playlists ni panel derecho, y biblioteca
y cola como cajon. Las tres pestanas de la capsula son para esa version; en la
movil se ocultan porque la navegacion ya la pone Spotify.

## El cristal

No es un `rgba` con desenfoque. Cada pieza es una pila de capas:

- tinte sacado del color medio de la portada que suena, que cambia con la
  cancion y tiñe el fondo, la barra, la capsula y el reproductor completo;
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

1. Descarga los siete archivos de la extension (estan todos en la raiz, sin
   subcarpetas): `manifest.json`, `style.css`, `content.js`, `dom.js`,
   `layout.js`, `settings.js` y `ui.js`.
2. En Archivos, selecciona los siete y elige **Comprimir**.
3. En Orion, abre la pagina de extensiones y anade el zip.
4. Abre `open.spotify.com` **sin** pedir el sitio de escritorio: la version
   movil es la que se viste. Recarga la pagina.

Antes de instalar esta version, quita la que tuvieras: si quedan dos activas
se pisan entre si.

## Como reconoce la pagina

No se fia de un solo nombre. La version movil se reconoce por sus tres entradas
de abajo (Inicio, Buscar y Biblioteca): se buscan por etiqueta, se sube hasta el
contenedor comun y se comprueba que de verdad este en la mitad baja de la
pantalla. La barra de arriba se localiza por su cartel de "Abrir aplicacion".

Si no encuentra la barra inferior, no toca nada y deja Spotify como esta; el
informe dice si la encontro o no.

## Archivos

- `manifest.json`: declaracion de la extension (Manifest V3).
- `style.css`: todo el aspecto (cristal, capsula, lente, hojas).
- `dom.js`: utilidades, deteccion de las piezas de escritorio y de la barra
  inferior movil.
- `settings.js`: ajustes guardados.
- `ui.js`: hojas de ajustes, informe y reproductor completo.
- `layout.js`: marcado de lo que se viste, capsula, tinte de la portada y
  sincronizacion con el reproductor de Spotify.
- `content.js`: arranque.

## Si algo se ve mal

En la capsula, toca la rueda dentada y luego **Informe**. El informe dice:

- si la hoja de estilo se cargo y si el CSS llego a aplicarse;
- si la pagina se reconocio como movil o como escritorio;
- el ancho de la ventana y el de la pantalla;
- el tinte que tiene el cristal en ese momento;
- si encontro el contenedor y cuantas columnas tiene de verdad;
- los `data-testid`, `aria-label` y controles que existen en esa pantalla.

Con ese texto se corrige la vista sin adivinar nombres.

## Limites conocidos

- El cristal es CSS (`backdrop-filter`), no el material de iOS: no refracta de
  verdad lo que hay detras.
- Si la portada no deja leer sus pixeles por el origen de la imagen, el tinte
  se queda en el de fabrica.
- Spotify cambia su marcado sin avisar: los nombres de las piezas pueden
  dejar de existir y entonces la vista se queda como esta, sin romperse.
- Las entradas se reconocen por su etiqueta, asi que en un idioma distinto del
  castellano o del ingles pueden no encontrarse.
- En la version movil, si Spotify ya dibuja su propio reproductor pequeno,
  puede quedar junto al de la extension.
- No se toca el ancho de la pagina: forzarlo hace que Spotify sirva otra version
  y la vista se queda sin piezas.
