# Spotify Mobile View 8.4.0

Extension para Orion que trabaja sobre la version de **escritorio** de Spotify
y la presenta como una app de telefono, con cristal liquido. No cambia la
musica ni recarga la pagina: marca las piezas que Spotify ya dibuja y las
coloca de otra forma.

## Que hace

- Barra superior de Spotify recortada: sin "Instalar aplicacion", sin campana,
  sin amigos ni actividad y sin los enlaces de navegacion (Inicio, Explorar,
  Novedades). El campo de busqueda de Spotify se queda, con su ancho.
- Contenido a todo el ancho, sin barra de playlists a la izquierda ni panel
  derecho. Se ocultan las barras de desplazamiento.
- Capsula flotante abajo con la cancion, los controles y el progreso. Los
  botones de anterior, reproducir y siguiente pulsan los de Spotify, asi que la
  musica sigue sonando por el reproductor de Spotify.
- Tres pestanas: Inicio, Buscar y Biblioteca, con una lente de vidrio que se
  desliza bajo la que esta activa.
- Biblioteca y cola se abren como cajon a pantalla completa. Si Spotify tiene
  la biblioteca en modo carril (solo iconos), la extension le pide abrirla para
  que se lean los nombres y tocar una lista la abra en vez de reproducirla. Al
  abrir una lista desde el cajon, el cajon se cierra solo y deja ver la pagina.
- La biblioteca se toma como la columna de la lista, nunca como la aplicacion
  entera: si la subida desde su pie llegara a un contenedor que ya envuelve al
  contenido o al reproductor, se queda en el nivel anterior.
- Spotify monta la pagina en varios pasos: la biblioteca y la barra del
  reproductor pueden aparecer despues de la primera mirada de la extension. Se
  vuelven a buscar solas, asi que en la primera entrada a la pagina no hay que
  recargar para que salgan la biblioteca y la caratula de la cancion.
- Buscar: la lupa abre o enfoca el campo de busqueda nativo de Spotify. Si el
  buscador esta plegado, lo despliega con su propio control antes de enfocarlo.
  El campo pasa a ser una pastilla de cristal y las tarjetas de resultados y
  genero llevan esquinas de cristal, filo de luz y muelle al tocar. Las fotos de
  artistas se quedan redondas.
- La pagina no se arrastra en horizontal: nada de huecos vacios al mover la
  interfaz. Lo que sobresale se recorta.
- Al bajar por los resultados la capsula se encoge para dejar sitio y vuelve al
  subir, como las barras de iOS 26.
- Ajustes (rueda dentada): extension encendida o apagada, vista app movil o
  clasica, cristal completo, ligero o solido, profundidad del vidrio del 60% al
  140%, tinte de la portada o fijo y tamano del texto del 90% al 130%. Se
  guardan en el navegador. En la vista clasica la capsula se oculta, pero queda
  una rueda de cristal suelta abajo a la derecha para volver a los ajustes.
- Panel del icono: en Orion, toca el icono de la extension y sale un panel con
  el interruptor de encendida/apagada y los mismos ajustes. Los cambios se
  aplican al momento en la pestana de Spotify, sin recargarla, y valen tambien
  para la rueda de dentro. Apagada, Spotify se queda como lo entrega Spotify y
  la extension deja de mirar la pagina.

## El cristal

Cada pieza es una pila de capas, no un `rgba` con desenfoque:

- tinte sacado del color medio de la portada que suena, que cambia con la
  cancion, o un tinte fijo si se prefiere;
- profundidad ajustable: mueve a la vez el desenfoque y lo opaco del vidrio;
- reflejo en el filo de arriba, luz que entra por la esquina y sombra que
  sube desde abajo;
- grano finisimo, contorno de un pixel y sombra de profundidad;
- boton de reproducir y deslizador como esferas;
- movimiento con muelle en pestanas, botones y hojas.

Si el navegador no tiene `backdrop-filter`, el fondo pasa a solido y el texto
sigue siendo legible. Con `prefers-reduced-transparency` o
`prefers-reduced-motion` el vidrio se vuelve opaco y las animaciones se apagan.

### Ligero

El desenfoque se queda en la capsula y en la lente: son las piezas pequenas y
las que dan el aire de la extension. La barra de arriba, las hojas, los cajones
y la rueda suelta pasan a vidrio tintado sin desenfoque, porque son las
superficies grandes y las que el navegador vuelve a desenfocar cada vez que el
contenido se mueve por detras. El vidrio compensa con un poco mas de opaco.
La profundidad sigue mandando en lo que queda.

## Instalar

1. Descarga los nueve archivos de la extension (estan todos en la raiz, sin
   subcarpetas): `manifest.json`, `style.css`, `content.js`, `dom.js`,
   `layout.js`, `settings.js`, `ui.js`, `panel.html` y `panel.js`.
2. En Archivos, selecciona los nueve y elige **Comprimir**.
3. En Orion, abre la pagina de extensiones y anade el zip.
4. Abre `open.spotify.com` pidiendo el **sitio de escritorio**: menu de la
   pagina, **Version de escritorio**. Recarga la pagina.

Antes de instalar esta version, quita la que tuvieras: si quedan dos activas
se pisan entre si.

## El panel del icono

Con Spotify abierto, toca el icono de Spotify Mobile View en la barra de Orion.
Sale el panel con:

- **Extension**: encendida o apagada.
- **Vista**: app movil o clasica.
- **Cristal**: completo, ligero o solido.
- **Profundidad**, **Tinte** y **Tamano del texto**.

Los cambios se aplican al momento en la pestana de Spotify, sin recargarla, y
se guardan en el navegador. El panel no tiene ajustes propios: lee y escribe los
mismos que la rueda de dentro de Spotify, asi que los dos caminos siempre
coinciden.

El panel necesita Orion iOS 1.5.6 o posterior para abrirse y para hablar con la
pestana. En versiones anteriores el icono no abre nada: usa la rueda que hay
dentro de Spotify, que tiene los mismos ajustes. Si no hay ninguna pestana de
Spotify abierta, el panel lo dice en vez de quedarse en blanco.

## Archivos

- `manifest.json`: declaracion de la extension (Manifest V3).
- `style.css`: todo el aspecto (cuadricula, cristal, capsula, lente, hojas).
- `dom.js`: utilidades y deteccion de las piezas por `data-testid`, por la
  forma de la cuadricula y por los botones del reproductor.
- `settings.js`: ajustes guardados.
- `ui.js`: hojas de ajustes, informe y reproductor completo.
- `panel.html` y `panel.js`: panel que abre el icono de Orion.
- `layout.js`: marcado de las piezas, barra propia, tinte de la portada y
  sincronizacion con el reproductor de Spotify.
- `content.js`: arranque y puente con el panel.

## Si algo se ve mal

En la capsula, toca la rueda dentada y luego **Informe**. El informe dice:

- si la hoja de estilo se cargo y si el CSS llego a aplicarse;
- el ancho de la ventana y el de la pantalla;
- si encontro el contenedor y cuantas columnas tiene de verdad;
- que piezas de Spotify faltan o cual fue reemplazada, y cuantas veces se
  volvieron a buscar;
- si encontro el boton de reproducir de Spotify;
- el tamano en pixeles de cada pieza;
- los `data-testid`, `aria-label` y controles que existen en esa pantalla.

Con ese texto se corrige la vista sin adivinar nombres.

## Limites conocidos

- La reproduccion no la pone la extension: depende de Spotify y del navegador.
  En iPhone, la pagina de escritorio puede negarse a sonar aunque los botones
  de la capsula pulsen los de Spotify.
- El cristal es CSS (`backdrop-filter`), no el material de iOS.
- Si la portada no deja leer sus pixeles por el origen de la imagen, el tinte
  se queda en el de fabrica.
- Spotify cambia su marcado sin avisar: si desaparecen sus nombres, la vista
  se queda como esta, sin romperse.
- Las etiquetas se comparan en castellano e ingles; en otro idioma los botones
  de Inicio y Buscar pueden no responder.
- El zoom de pagina de Orion cambia el ancho que ve la extension: al 200% la
  ventana de maquetacion baja a unos 490 px y Spotify pliega su buscador. La
  extension lo despliega, pero el resto de sus piezas tambien se estrechan.
- Con el sitio movil de Spotify (sin modo escritorio) la extension no tiene
  piezas que reordenar y no hace nada.
- El panel del icono necesita Orion iOS 1.5.6 o posterior. En versiones
  anteriores los ajustes se cambian con la rueda de dentro de Spotify, que
  tiene los mismos controles.
