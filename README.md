# Spotify Mobile View 8.15.0

Extension para Orion que trabaja sobre la version de **escritorio** de Spotify
y la presenta como una app de telefono, con cristal liquido. No cambia la
musica ni recarga la pagina: marca las piezas que Spotify ya dibuja y las
coloca de otra forma.

## Dos publicaciones

El mismo codigo sale como dos extensiones separadas, para poder elegir la que
corresponde a cada aparato:

| Publicacion | Para que | Como se ve |
| --- | --- | --- |
| **Spotify Mobile View** (esta) | Celular y tablet | App de telefono: contenido a todo el ancho, capsula abajo y tres pestanas |
| **Spotify Glass (PC)** | Computadora | Spotify tal cual, con su barra lateral, su contenido y su barra de reproduccion; solo cambia el material a cristal |

Las dos se pueden tener instaladas a la vez: llevan nombre distinto y cada una
guarda sus propios ajustes.

### Descargas

El repositorio es público. Cada edición tiene su propio ZIP y su propia release.

| Publicacion | ZIP | Enlace directo | Pagina de la release |
| --- | --- | --- | --- |
| Celular | `spotify-mobile-view.zip` | `releases/download/latest/spotify-mobile-view.zip` | `releases/tag/latest` |
| PC | `spotify-glass-pc.zip` | `releases/download/pc/spotify-glass-pc.zip` | `releases/tag/pc` |

Los enlaces completos, que son los de la tabla:

- Celular: https://github.com/Whoter1/spotify-mobile-view/releases/download/latest/spotify-mobile-view.zip
- PC: https://github.com/Whoter1/spotify-mobile-view/releases/download/pc/spotify-glass-pc.zip

Paginas de las releases:

- Celular: https://github.com/Whoter1/spotify-mobile-view/releases/tag/latest
- PC: https://github.com/Whoter1/spotify-mobile-view/releases/tag/pc

Como descargarlo, para las dos igual:

1. Abre el enlace del ZIP de la publicacion que quieras.
2. Guarda el ZIP y anadelo en Orion (menu **•••** → **Extensiones** → **+**).

Si el enlace directo falla, entra por la pagina de la release correspondiente.

Los dos enlaces llevan la etiqueta en medio (`download/latest`, `download/pc`).
No uses `releases/latest/…`: esa direccion es "el release mas nuevo por
fecha", y como el de PC se publica despues, lleva al ZIP equivocado y da 404.

Las dos salen del mismo repositorio, asi que lo que se arregla en una esta en
la otra. La de PC es esta misma con la vista **Escritorio** por defecto.

## Que hace

- Barra superior de Spotify recortada: sin "Instalar aplicacion", sin campana,
  sin amigos ni actividad y sin los enlaces de navegacion (Inicio, Explorar,
  Novedades). El campo de busqueda de Spotify se queda, con su ancho.
- Contenido a todo el ancho, sin barra de playlists a la izquierda ni panel
  derecho. Se ocultan las barras de desplazamiento.
- Capsula flotante abajo con la cancion, los controles y el progreso. Los
  botones de anterior, reproducir y siguiente pulsan los de Spotify, asi que la
  musica sigue sonando por el reproductor de Spotify.
- **Cola a un toque**: el disco de vidrio entre *siguiente* y la rueda abre
  una hoja de lectura con la cola de Spotify. La hoja lee el panel derecho de
  Spotify (que se mantiene montado fuera de la pantalla) y muestra *Sonando
  ahora* y *A continuación* en el cristal de la extension, sin pasar por el
  reproductor completo. Se enciende con el tinte de la portada mientras la cola
  esta abierta, y el mismo boton la cierra. Es el sitio donde la app del
  telefono la esconde.
- Tres pestanas: Inicio, Buscar y Biblioteca, con una lente de vidrio que se
  desliza bajo la que esta activa.
- Gestos en la capsula: deslizarla a los lados cambia de pestana, hacia arriba
  abre el reproductor completo y hacia abajo lo cierra (o cierra el cajon). En la
  hoja del reproductor, bajar la cierra. Se apagan desde el panel. Solo cuentan
  los gestos que empiezan en la capsula o en la hoja, no en los carruseles de
  Spotify ni en el borde de la pantalla, que en Orion es la vuelta atras.
- Reproductor completo: se abre al tocar la portada de la capsula o la caratula
  del reproductor nativo en PC. Muestra la portada grande, un fondo tenido por
  el album y controles sincronizados con Spotify. En pantallas anchas la portada
  y los controles van en paralelo; en movil se apilan. La barra de progreso
  permite buscar un punto de la cancion y, al volver, se conserva el
  desplazamiento de la vista anterior.
- Horizontal: con el telefono de lado la capsula se pone en una fila con el
  reproductor y las pestanas en solo iconos, para no comerse el poco alto.
  Tambien se recorta la barra de arriba.
- La biblioteca se abre como cajon a pantalla completa; la cola, en la hoja de
  lectura del boton de cola. Si Spotify tiene la biblioteca en modo carril (solo
  iconos), la extension le pide abrirla para que se lean los nombres y tocar una
  lista la abra en vez de reproducirla. Al abrir una lista desde el cajon, el
  cajon se cierra solo y deja ver la pagina.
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
  interfaz. Lo que sobresale se recorta. Spotify pone un ancho minimo de
  escritorio en algun contenedor de arriba (el `body` llegaba a 800 px en una
  ventana de 490); la extension le suelta ese minimo y lo vuelve a soltar si
  Spotify lo reimpone.
- Al bajar por los resultados la capsula se encoge para dejar sitio y vuelve al
  subir, como las barras de iOS 26.
- Toque: cada clic o toque hace nacer un halo de vidrio en el punto exacto del
  dedo, con el tinte de la portada, y hunde un poco la pieza. Solo se animan
  `transform` y `opacity`, asi que no cuesta fluidez. Se apaga con **Movimiento**
  o con la preferencia de menos movimiento del sistema.
- Ajustes en dos sitios con los mismos valores: el panel del icono en Orion y
  la rueda dentada de dentro de Spotify. Vista app movil o clasica, cristal
  completo, ligero o solido, profundidad del vidrio, desenfoque, opacidad,
  tinte de la portada o fijo con su fuerza, tamano del texto, legibilidad,
  capsula del reproductor, densidad, controles, movimiento y presets.
- Presets: **Equilibrado**, **Cristal**, **Cristal PC**, **Rendimiento** y
  **Accesible** cambian varios valores de una vez. Tocar un ajuste suelto deja
  el preset en personalizado, para no engañar sobre lo que esta puesto.
  **Cristal PC** es el que saca mas partido a la vista de escritorio.
- **Solo música**: oculta podcasts, audiolibros, vídeos y las tarjetas de
  episodios, además de los filtros de Inicio que dejan de tener sentido. La
  música que suena no se toca y no se pierde nada: se apaga cuando quieras.
- **Corazón clásico**: cambia el dibujo del botón de guardar por el corazón de
  antes. El clic sigue siendo el botón de Spotify.
- **Atajos de teclado**: combinaciones Alt + Mayús configurables desde la rueda
  de ajustes; las flechas y los atajos normales quedan libres para Spotify.
- **AMOLED**: elimina el degradado detrás de la cabecera y la lista de canciones
  para dejar un fondo negro puro en móvil y escritorio. Las portadas mantienen
  su color y el reproductor conserva un reflejo de cristal más tenue.
- **Temporizador**: pausa tras 15, 30 o 60 minutos, cerca del final de la
  canción actual o al final de la cola cuando Spotify expone un recuento completo
  y verificable, y la última canción es inequívoca. El temporizador de cola
  requiere dejarla abierta y se cancela si cambia o deja de estar visible. Si
  cambias de canción durante el temporizador de canción, se cancela. La vista de
  cola muestra su estado y permite cancelarlo. Mantén Spotify abierto y la
  extensión activada; al suspender la pestaña, el navegador puede retrasar la
  pausa.
- **Cola**: se abre como panel lateral en PC y como hoja en móvil, con la canción
  actual y las siguientes canciones que Spotify ya cargó. La canción actual queda
  siempre visible. El buscador filtra las canciones siguientes por título o
  artista sin cambiar su orden ni sus acciones nativas, muestra cuántas coinciden
  y permite limpiar el filtro; si Spotify solo cargó parte de la cola, lo indica.
  Cada siguiente ofrece
  «Reproducir a continuación» mediante el menú nativo de Spotify; si solo permite
  añadir al final, la extensión lo indica. El modo fin de cola solo se activa si
  se identifica la última canción y su recuento completo.
- **Presets propios**: guarda la combinación actual de cristal, color, texto y
  densidad con un nombre, aplícala desde la lista de Apariencia o elimínala. Se
  conservan localmente en esta edición y permanecen separados de los presets de
  fábrica.
- **Explorador de canciones**: en playlists y **Tus me gusta**, con cabecera
  compacta al desplazarse, busca por título o artista y filtra por duración
  mínima y máxima. Muestra cuántas canciones cargadas coinciden y su duración
  total, y permite limpiar todos los filtros de una vez. Al desplazarte por
  Spotify, se actualiza con las filas que Spotify vaya cargando. No reordena ni
  oculta la lista original. Cada resultado puede llevarse al siguiente puesto
  mediante el menú nativo de Spotify; si Spotify solo ofrece añadir al final, la
  extensión lo indica.
- **Anti-repetición local**: opcional; recuerda hasta 500 canciones observadas
  desde que se activa y salta las que vuelvan a sonar dentro del intervalo
  elegido (de 1 hora a 30 días). Para evitar bucles, limita a tres los saltos
  consecutivos; no modifica la cola de Spotify.
- **Snooze local**: silencia la canción o el artista actual durante 24 horas y
  permite deshacerlo desde ajustes. Se solicita el salto en la pestaña activa.
- **Accesos fijados**: guarda enlaces a playlists y artistas desde su página.
- **Mini Wrapped local**: cuenta canciones y artistas después de 30 segundos observados de
  reproducción en la pestaña; no recupera el historial anterior ni cuenta álbumes.
  Estos datos se guardan localmente y no se sincronizan con Spotify.
- **Mi semana**: pantalla accesible desde Reproducción con el total de escuchas de
  los últimos siete días, una fila por día con barras comparables, los artistas
  principales de la semana y un botón para borrar el historial local. Cuando no
  hay datos explica que el registro empieza desde hoy.
- El logo de la extension (`icon.svg`) es propio: dos capas de vidrio
  inclinadas y una onda de sonido. No usa ninguna marca de Spotify.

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

1. Descarga el ZIP de la release: es el camino corto y ya trae el logo y los
   iconos que pide el manifiesto. Para PC, el de la release `pc`.
2. En Orion, abre la pagina de extensiones y anade el zip.
3. Abre `open.spotify.com` pidiendo el **sitio de escritorio**: menu de la
   pagina, **Version de escritorio**. Recarga la pagina.

Si prefieres armarlo a mano, los diez archivos estan en la raiz sin
subcarpetas: `manifest.json`, `style.css`, `content.js`, `dom.js`, `layout.js`,
`settings.js`, `ui.js`, `panel.html`, `panel.js` e `icon.svg`. El flujo de
GitHub añade ademas `icon-16.png` a `icon-128.png`, convertidos del SVG: son
los que dan el icono en Orion. Sin ellos la extension funciona igual, con el
icono de fabrica.

Antes de instalar la misma version, quita la que tuvieras: si quedan dos
iguales activas se pisan entre si. La de celular y la de PC si conviven.

## Las dos vistas

- **App movil**: la vista de siempre, pensada para el telefono. Contenido a
  todo el ancho, capsula flotante abajo y tres pestanas.
- **Escritorio**: deja Spotify como esta y solo lo viste de cristal. La barra
  lateral, el contenido, el panel derecho y la barra de reproduccion se quedan
  en su sitio, con vidrio por capas: luz de la portada de fondo, tinte, filo de
  luz arriba, sombra que sube desde abajo, grano finisimo y contorno de un
  pixel. Las filas de lista responden al raton y al teclado, las tarjetas
  suben dos pixeles al pasar por encima, el progreso lleva su esfera de vidrio
  y los menus flotan con su propio desenfoque. Respeta el modo claro del
  sistema. El scroll funciona como en Spotify, con su barra. Como no mueve nada
  de sitio, no puede descolocar la maquetacion.
- **Clasica**: Spotify sin tocar, como lo entrega.

En la de PC la vista de arranque es **Escritorio**; en la de celular, **App
movil**. El interruptor de encendida/apagada, el panel del icono y el resto de
ajustes son iguales en las dos.

## La hoja de la rueda (dentro de Spotify)

La rueda dentada de la capsula abre esta hoja. Es una columna con la cabecera
(**Personalizacion** y la X de cerrar) **fija arriba**, una **vista previa** del
cristal y la densidad que cambia al momento, y el cuerpo de ajustes que baja por
dentro, con un alto que siempre cabe en la pantalla. Los ajustes estan agrupados
en tres pestanas: **Apariencia**, **Navegacion** y **Reproduccion**. La pestana
se puede cambiar con el teclado usando las flechas, Inicio y Fin.

En **Reproduccion** aparece el estado del bloqueo de repeticiones, su intervalo
ajustable (de 1 hora a 30 dias), el historial reciente y el limite de tres saltos
seguidos. Los ajustes e historial locales se conservan por publicacion al
actualizar la extension.

## El panel del icono

Con Spotify abierto, toca el icono de Spotify Mobile View en la barra de Orion.
Sale el panel, agrupado en cuatro partes:

- **Presets**: Equilibrado, Cristal, **Cristal PC**, Rendimiento y Accesible.
- **Apariencia**: vista (app movil, escritorio o clasica), cristal, profundidad,
  desenfoque, opacidad del vidrio, tinte (portada o fijo) con su fuerza, tamano
  del texto y legibilidad.
- **Diseño**: capsula del reproductor, densidad, controles de la capsula y
  gestos.
- **Solo música**: el interruptor de solo música y el corazón clásico.
- **Atajos de teclado**: el interruptor de los atajos.
- **Accesibilidad y rendimiento**: movimiento, y el boton **Restablecer todo**.

Que hace cada ajuste, en corto:

| Ajuste | Que cambia |
| --- | --- |
| Profundidad | Mueve a la vez el desenfoque y lo opaco del vidrio |
| Desenfoque | Afina solo el desenfoque; al 0% el vidrio queda sin blur |
| Opacidad del vidrio | Cuanto tapa lo que hay detras |
| Fuerza del tinte | Acerca el color al gris (bajo) o lo aviva (alto) |
| Legibilidad | Aclara el texto secundario; en escritorio espesa el velo de los paneles |
| Capsula del reproductor | Apagada quedan solo las pestanas |
| Densidad | Compacta, normal o espaciada: margenes de la capsula |
| Controles | Minimos deja solo reproducir y la rueda |
| Gestos | Apagados, la capsula solo se toca: sin deslizar entre pestanas ni abrir el reproductor |
| Solo música | Oculta podcasts, audiolibros, vídeos y tarjetas de episodios |
| Corazón clásico | El botón de guardar vuelve a dibujarse como un corazón |
| Atajos | Espacio/K, ←/→, L, S, R, Q, M; se apaga entero |
| Movimiento | Apagado quita muelles, transiciones y el destello del toque |

Los cambios se aplican al momento en la pestana de Spotify, sin recargarla, y
se guardan en el navegador. El panel no tiene ajustes propios: lee y escribe los
mismos que la rueda de dentro de Spotify, asi que los dos caminos siempre
coinciden.

El panel necesita Orion iOS 1.5.6 o posterior para abrirse y para hablar con la
pestana. En versiones anteriores el icono no abre nada: usa la rueda que hay
dentro de Spotify, que tiene los mismos ajustes. Si no hay ninguna pestana de
Spotify abierta, el panel lo dice en vez de quedarse en blanco.

El panel se ajusta solo: no tiene alto fijo ni una caja con su propio
desplazamiento. Baja el documento entero, que es lo unico que conoce el alto
real de la hoja que abre Orion. Antes fijaba `100dvh` y la lista tenia su propio
scroll: como la hoja es mas baja que la ventana, el final de la lista quedaba por
debajo del borde y **no habia forma de llegar** a Legibilidad ni a los ajustes
siguientes. Los cuatro grupos (**Presets**, **Apariencia**, **Diseno**,
**Accesibilidad y rendimiento**) siguen plegados y se abren al tocarlos.

## Archivos

- `manifest.json`: declaracion de la extension (Manifest V3).
- `style.css`: todo el aspecto (cuadricula, cristal, capsula, lente, hojas).
- `dom.js`: utilidades y deteccion de las piezas por `data-testid`, por la
  forma de la cuadricula y por los botones del reproductor.
- `settings.js`: ajustes guardados y presets.
- `ui.js`: hojas de ajustes, informe y reproductor completo.
- `panel.html` y `panel.js`: panel que abre el icono de Orion.
- `icon.svg`: el logo, dibujado a mano; el flujo lo convierte a PNG.
- `icons/`: el icono de la cola en sus tres estados, en SVG. El flujo
  `iconos-png.yml` saca de cada uno PNG de 512, 128 y 64 px en `icons/png/`.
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
- El icono de Orion sale de los PNG que el flujo convierte del SVG. Si esa
  conversion falla en una version, se instala igual y se queda el icono de
  fabrica: la extension no depende de ellos.
- Los presets son combinaciones de los mismos ajustes que se pueden tocar a
  mano; no cambian nada que no este en la lista del panel.
- Los gestos solo se leen cuando empiezan en la capsula. Los bordes de la
  pantalla no se usan a proposito: en Orion el gesto de borde es la vuelta atras
  y sacaria de Spotify. Deslizar sobre un carrusel de Spotify tampoco hace nada.
- En horizontal el reparto nuevo no esta probado en un telefono de verdad: la
  capsula mide unos 60 px en teoria, pero el alto real lo pone la medida de la
  propia capsula. Si algo se ve apretado, el Informe lo dice.
- La vista de escritorio necesita que Spotify conserve sus nombres de prueba.
  Si cambian, esa pieza se queda sin vestir, pero la pagina sigue funcionando:
  no hay nada recolocado que pueda romperse.
- La refraccion real del vidrio de iOS (que el borde deforme lo de detras) no
  se puede hacer de forma fiable con `backdrop-filter: url(...)` en WebKit: se
  imita con filo de luz y grano. El brillo que sigue al puntero tampoco esta:
  pediria escuchar el raton en cada movimiento.
- El destello del toque anima el toque, no su resultado: la extension no puede
  saber si Spotify abrio la lista o acepto el clic. Donde Spotify ya tiene su
  propio `:active` se deja solo el suyo, para no verlo doble. Con teclado no hay
  punto de toque, asi que ahi solo va el hundimiento.
- Solo música oculta lo que Spotify marca como podcast, audiolibro o vídeo. Si
  Spotify deja de marcarlo (o lo cambia de nombre), esa pieza vuelve a salir: no
  hay una lista de episodios que la extensión pueda consultar.
- El corazón clásico cambia el dibujo, no el comportamiento: sigue siendo el
  mismo botón de guardar de Spotify, con su estado real.
