# Handoff: Spotify Mobile View — contexto para el siguiente chat

## 8.14.7: credito de autoria
- El panel del icono muestra «Creada por Whoter» debajo del numero de version.
- La descripcion de los manifiestos movil y PC incluye la atribucion.
- Version alineada en `manifest.json`, `layout.js`, `style.css` y README.

## 8.14.6: por que «Siguiente» salia encima de «Tus me gusta» (sin verificar)
Quejas del usuario, en orden: las filas con «Siguiente» del explorador seguian
saliendo arriba de la cabecera de la lista aunque 8.14.4 quitara el
`position: sticky` y 8.14.5 lo pusiera antes de la lista.

- Causa 1: `playlist-tracklist` (lo que se tomaba por «la lista») **envuelve
  tambien la cabecera** con la caratula y el titulo. Poner el panel «antes de
  la lista» lo dejaba por encima de «Tus me gusta».
  Arreglo: `explorerHeader()` (caratula `cover-art-image` o el `h1`) y
  `explorerHeaderBlock()`, que sube hasta el bloque de la cabecera sin la
  lista dentro; el panel se inserta **detras** de ese bloque.
- Causa 2: la cabecera puede pintarse despues de la primera vuelta.
  Arreglo: `keepExplorerBelowHeader()` mide y, si el panel quedo arriba, lo
  vuelve a poner detras del bloque. Corre en cada latido y no toca nada si ya
  esta bien.
- Causa 3: al actualizar la extension sin recargar Spotify, la vuelta anterior
  sigue viva y su `syncExplorer` vuelve a poner **su** panel (encima). Con dos
  versiones en la misma pagina habia dos paneles: el viejo arriba, el nuevo
  abajo.
  Arreglo: `clearLeftovers()` al arrancar (capsula, rueda, panel y hojas) y
  `dropForeignExplorer()` en cada latido (quita el panel que no es de esta
  vuelta).
- Version 8.14.6 en manifiesto, `layout.js`, `style.css` y README.
- Sin verificar: hace falta una sesion real de Spotify en Orion para confirmar
  que «Siguiente» queda debajo de «Tus me gusta».

## 8.14.2: por que la hoja de cola salia vacia (sin verificar en Orion)
Revision del JavaScript real que sirve Spotify (no de la pagina con sesion):
- En escritorio la cola **no es una pagina**: es el panel derecho
  `aside#Desktop_PanelContainer_Id` (sin `data-testid`), con etiqueta
  accesible "Cola". El boton del reproductor si es
  `data-testid="control-button-queue"`.
- `queue-view` solo existe como clave de `localStorage`; `queue-page` y
  `queue-panel` no existen. Las filas del panel son compactas (`li` con
  portada y texto) y **no** llevan `data-testid="tracklist-row"`.
- Por eso `queueRoot()` devolvia `null` y la hoja decia que Spotify no
  exponia la cola, aunque el panel estuviera abierto detras.
- Arreglo: `queuePanel()` reconoce el `aside` por su id/etiqueta/titulo;
  `queueRows()` lee los hijos de sus listas; `queueData()` saca titulo,
  artista, portada y duracion de esas filas; `pinQueuePanel()` deja el panel
  montado fuera de la pantalla y con alto real mientras la hoja esta abierta,
  para que la lista virtual dibuje sus filas; `showQueueDrawer()` es el
  ultimo recurso ("Ver la cola en Spotify") y abre el panel como cajon.
- `dom.js` detecta el panel derecho por su id; antes solo conocia
  `data-testid="right-sidebar"`, que tampoco existe.
- El Informe tiene una linea `Cola: boton ... | panel ... | aside ...` para
  diagnosticar si el panel o el boton cambian de nombre.
- Version 8.14.2 en manifiesto, `layout.js`, `style.css` y README.

## 8.13.0: la cola a un toque desde la capsula (sin verificar en Orion)
Pedido del usuario: en la app del telefono la cola de Spotify no aparece por
ningun sitio comodo, mientras que en escritorio si. La cola ya existia en el
codigo (`toggleRight`, cajon `data-spgem-right`) pero solo se alcanzaba desde la
hoja del reproductor completo, dos toques y medio.

- `dom.js`: icono nuevo `queue` en `ICONS` (tres lineas + triangulo relleno; el
  triangulo va con `fill="currentColor" stroke="none"` porque a 20 px el
  contorno se cierra).
- `layout.js`: `paintQueueButton()` deja `aria-pressed` y la etiqueta al dia, y
  `toggleQueue()` abre o cierra. `openQueue()` pulsa antes el boton de cola de
  Spotify; si Spotify no lo dibujo, cae a `toggleRight()`, que abre el cajon
  derecho. El boton es `#spgem-queue` en `#spgem-controls`, entre *siguiente* y
  la rueda, y queda en `app.refs.queue`. `paintQueueButton()` tambien se llama
  desde `toggleRight`, `openQueue`, `closeDrawers` y el latido.
- `style.css`: bloque del disco de vidrio (36 px, desenfoque de 9 px, filo
  interior) y su estado encendido con `rgba(var(--spgem-tint), …)`, mas la
  variante AMOLED y el tamano reducido en horizontal.
- `icons/`: los SVG del icono (`cola-reposo`, `cola-abierta`, `cola-contador`
  y `cola-glifo`, este ultimo con `currentColor`). Nuevo flujo
  `iconos-png.yml`: convierte cada SVG a PNG de 512, 128 y 64 px con librsvg,
  revisa firma y tamano, y los commitea en `icons/png/` y los deja como
  artefacto de la ejecucion. No toca `extension-zip.yml` ni los ZIP.
- Version 8.13.0 en `manifest.json`, `layout.js`, `style.css` y `README.md`.

## El repositorio es privado, y eso no es un fallo
`Whoter1/spotify-mobile-view` es privado a proposito. Consecuencia que costo una
tarde entender: los enlaces de descarga
(`releases/download/latest/...`) contestan **404 sin sesion de GitHub**, no
"inicia sesion", porque GitHub oculta que el repositorio existe. Comprobado:
`curl` al ZIP sin sesion devuelve 404, y `github_repo list` lo lista como
`private`. Para bajar el ZIP hay que tener la sesion iniciada; la pagina de la
release (`releases/tag/latest`) si pide la sesion de forma visible. El README lo
explica en "El repositorio es privado" y el flujo deja el codigo HTTP en el
registro. No cambiar la visibilidad sin pedirlo.

## 8.10.2
Solo documentacion y el flujo: el aviso de sesion en el README y un paso que
registra el 404 esperado.


## 8.9.0: animacion al tocar cualquier interfaz (sin verificar)
Hecho lo que pedia `NOTA-ANIMACIONES.md`, ideas 1 y 2:
- `layout.js`: seccion nueva "Toque: destello de vidrio y hundimiento".
  `bindPress()` escucha `pointerdown` en captura y pasivo (nada de
  `preventDefault`), un solo nodo `#spgem-press` reutilizado con
  `element.animate()` (Web Animations) para el halo, y la clase `spgem-pressed`
  para el hundimiento. `pressAllowed()` respeta `motion` y
  `prefers-reduced-motion`. Se apaga con el ajuste **Movimiento**.
- `style.css`: bloque "toque: el halo" con el halo
  (`pointer-events: none !important`) y el hundimiento por tipo de pieza. **Sin
  `will-change`**: crea backdrop root y apagaria el vidrio de debajo.
  En `spgem-still` y en `prefers-reduced-motion` se anula solo el `transform`
  del hundimiento y el halo; el `:active` propio de cada pieza sigue vivo.
- El hundimiento no se aplica a los botones de Spotify (que ya tienen su
  `:active`): solo a piezas nuestras, filas de lista y tarjetas.
- Informe: linea nueva `Toque: activo/apagado | halo creado/sin crear |
  hundido <etiqueta>`.
- `NOTA-ANIMACIONES.md` actualizada con lo hecho y con la advertencia de
  `will-change`; queda pendiente el resto de ideas (la 5 en adelante).


Extension para Spotify Web con cristal liquido. Un solo codigo, **dos
publicaciones** en el mismo repositorio:

| Release | ZIP | Uso |
| --- | --- | --- |
| `latest` | `spotify-mobile-view.zip` | Celular: vista app movil |
| `pc` | `spotify-glass-pc.zip` | Computadora: vista escritorio |

- Celular: https://github.com/Whoter1/spotify-mobile-view/releases/download/latest/spotify-mobile-view.zip
- PC: https://github.com/Whoter1/spotify-mobile-view/releases/download/pc/spotify-glass-pc.zip

Los enlaces llevan la etiqueta: `releases/latest/...` NO, porque esa direccion
es el release mas nuevo por fecha (el de PC) y devuelve 404 al pedir el ZIP de
celular. Asi los dos enlaces funcionan siempre.

El flujo `.github/workflows/extension-zip.yml` empaqueta las dos en cada push a
`main`: la de PC es la misma copia con `BUILD_MODE = 'desktop'` en
`settings.js` y el nombre `Spotify Glass (PC)` en el manifiesto. La clave de
localStorage cambia con la publicacion (`spgem:ajustes:v6` / `spgem:ajustes:pc:v6`),
asi pueden convivir instaladas.

Archivos de la extension (todos en la raiz, sin subcarpetas): `manifest.json`,
`style.css`, `content.js`, `dom.js`, `settings.js`, `ui.js`, `layout.js`,
`panel.html`, `panel.js` e `icon.svg`.

## Que se estaba arreglando
Al entrar a `open.spotify.com` en modo escritorio desde Orion, la Biblioteca
no se mostraba o no se abria, y la caratula junto a la reproduccion no se
reflejaba. Recargar Spotify lo arreglaba. Ya aplicado en 8.3.8
(`layout.js`):
- Las 4 piezas (`main`, `banner`, `library`, `player`) se vuelven a buscar si
  faltan o si Spotify reemplaza el nodo; sonda barata por pieza, tope 30
  intentos (`watchParts`), mas `refresh()` en cada `toggleLibrary`.
- Se limpian marcas viejas de nodos reemplazados (`clearStale`), que abrian un
  segundo cajon vacio encima.
- La caratula se lee del reproductor vivo (`playerScope` + `playerFallback`), no
  del nodo viejo; acepta `cover-art-image`, `src`, `srcset` y fondo.
- Al cambiar de ruta dentro de Spotify se rehace la vista (`watchRoute`).
- El Informe dice que piezas faltan y cuentas de busquedas tardias.

Version actual en `manifest.json`, `style.css`, `layout.js` y `README.md`: 8.7.0
(pendiente de publicar: cambios sin confirmar en el arbol de trabajo).

## 8.7.0: la version de PC, mas abierta y mas de cristal (sin verificar)

### Hallazgos de fuera (con enlace y por que sirven)
1. **MDN, `backdrop-filter`** — https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter
   El desenfoque solo alcanza hasta el *backdrop root* mas cercano, y un
   ancestro con `opacity` < 1, `filter`, `mask`, `clip-path`, `mix-blend-mode`
   o `will-change` de esos se convierte en uno: el vidrio "no hace nada". Por
   eso el CSS de escritorio no pone `opacity` ni `filter` en ningun panel ni en
   sus padres, y el grano va dentro de la pila de `background` y no como capa
   encima. Tambien explica por que no se anima `backdrop-filter` (obligaria a
   repintar): se anima `transform` y color.
2. **Spicetify, temas de la comunidad** — https://github.com/spicetify/spicetify-themes y
   https://spicetify.app/docs/getting-started (`spicetify backup apply` tras cada
   actualizacion de Spotify)
   Los temas usan las clases `main-*` y `x-*`, y el foro documenta que hay que
   volver a aplicarlos en cada actualizacion de Spotify: el marcado cambia.
   Conclusion practica: no colgarse de nombres privados. Aqui solo se usan
   `data-testid` publicos mas generales (`tracklist-row`, `progress-bar`,
   `progress-bar-background`, `progress-bar-handle`, `progress-bar`), y cada
   regla va con `!important` sobre un elemento que, si falta, no rompe nada.
3. **Tema `Sleek`** — https://github.com/spicetify/spicetify-themes/blob/master/Sleek/user.css
   Confirma los nombres reales del reproductor (`x-progressBar-fillColor`,
   `progress-bar__slider`) y dos trucos que se copiaron: fila que responde al
   raton **y** a `:focus-within` (accesibilidad con teclado), y transicion corta
   en el relleno del progreso para que el salto por segundo no se note. Tambien
   avisa de que el progreso se repinta cada segundo: se le da transicion, no
   animacion por JS.
4. **Apple, Human Interface Guidelines: Materials** — https://developer.apple.com/design/human-interface-guidelines/materials
   (la pagina es JS; se uso lo que se sabe del material y lo de los articulos de
   WWDC). Ideas aplicadas: el vidrio se compone de capas (tinte, brillo
   especular arriba, sombra abajo, grano), no de un solo `rgba`; el tinte se
   adapta al contenido que hay detras, que aqui es el color medio de la portada;
   y hay que respetar el modo claro y el oscuro del sistema. Las tres estan en
   el CSS de escritorio (`--spgem-tint`, la pila de `background`, y el bloque
   `prefers-color-scheme: light`).

### Lo que no se pudo hacer solo con CSS
- **Refraccion real** (que el borde doble y deforme lo de detras como el vidrio
  de iOS): hace falta un mapa de desplazamiento y `backdrop-filter: url(...)`,
  que no es fiable en WebKit; se imita con filo de luz y grano, y se dice aqui
  en vez de fingirlo.
- **Especular que sigue al puntero**: pide JS escuchando `pointermove`. Se
  prefirio no añadir trabajo por evento a una pagina que ya cambia cada segundo.
- **Repintar el vidrio con cada cuadro del scroll**: en Mac son muchas capas
  grandes; se deja el desenfoque fijo y se mueve solo `transform`.

### Cambios
- `settings.js`: preset nuevo `desktop` ("Cristal PC"), que solo cambia el
  material (mas desenfoque, vidrio mas claro, tinte mas vivo).
- `layout.js` `applySettings`: `--spgem-desk-scrim` sale de la legibilidad; es
  lo que hace que ese control tenga efecto en PC sin tocar los colores de texto
  de Spotify.
- `style.css`: bloque de escritorio reescrito — fondo con luz de la portada en
  tres focos, modo claro, barra de scroll de vidrio, paneles con la pila
  completa (tinte + filo + sombra + grano + contorno), filas con hover y foco,
  tarjetas con muelle, menus flotantes, esfera del progreso, fundido al cambiar
  de pagina y muelle al pulsar; variantes solido, ligero, sin movimiento, menos
  transparencia y sin `backdrop-filter`.
- `panel.html` y `ui.js`: el preset nuevo aparece en el panel y en la hoja.
- El ZIP de celular cambia solo en que trae el preset nuevo; su vista no se toca.

- `settings.js`: `mode` acepta `desktop`; `BUILD_MODE` decide con cual arranca
  la publicacion; la clave de localStorage depende de esa publicacion.
- `layout.js`: `isDeskView()`, `markDesk()` y `clearMobileMarks()`. En
  escritorio no se toca el reparto de Spotify: solo se marcan las piezas con
  `data-spgem-desk` (banner, library, main, right, player). `refresh()` tiene su
  rama de escritorio, `tick()` evita la deteccion por cuadricula y `watchRoute()`
  tambien rehace la vista. `releasePage()` ahora incluye las marcas de escritorio.
- `style.css`: bloque de escritorio al final. Devuelve el scroll normal, pinta
  la barra de scroll, y viste banner, sidebar, contenido, panel derecho y barra
  de reproduccion con vidrio, esquinas y tinte. Variantes solido y ligero.
- `panel.html` / `ui.js`: la vista tiene ahora tres opciones (App movil,
  Escritorio, Clasica).
- Workflow: dos ZIP y dos releases en cada push.
- El Informe añade una linea `Escritorio: marcado/SIN MARCAR | piezas ...`.


## 8.5.0: logo, presets y ajustes nuevos (sin verificar en Orion)
- `icon.svg`: logo propio (dos capas de vidrio inclinadas + onda), sin marcas
  de Spotify. El workflow lo convierte a `icon-16..128.png` con ImageMagick y
  los mete en el manifiesto; si la conversion falla, el ZIP se genera igual
  sin iconos. El `manifest.json` del repositorio no declara `icons`: los pone
  el flujo al empaquetar.
- Ajustes nuevos en `settings.js` (misma clave `spgem:ajustes:v6`, los viejos
  siguen valiendo): `blur`, `alpha`, `tintStrength`, `legibility`, `motion`,
  `player`, `density` (compact/normal/roomy), `controls` (full/simple),
  `preset`. Presets: balanced, crystal, performance, accessible; tocar un
  valor suelto deja `preset: custom`.
- `layout.js` `applySettings`: clases `spgem-still`, `spgem-noplayer`,
  `spgem-dense`, `spgem-roomy`, `spgem-simple`; `--spgem-blur` y
  `--spgem-alpha` escalados por blur/alpha; `--spgem-ink-soft` por
  legibilidad; `tintCss()` aplica la fuerza del tinte sobre el color. Botones
  anterior/siguiente con id `spgem-prev` / `spgem-next` para poder ocultarlos.
- `style.css`: reglas de esas clases y de los controles nuevos de la hoja
  (`.spgem-switch`, `.spgem-section`, `.spgem-seg-wrap`).
- `ui.js`: la hoja de la rueda tiene ahora los mismos ajustes que el panel
  (helpers `slider`, `toggle`, `section`), con presets arriba.
- `panel.html` / `panel.js`: panel por secciones (Presets, Apariencia, Diseño,
  Accesibilidad), deslizadores declarados en tabla, presets y restablecer
  como ordenes (`preset:<nombre>`, `reset`) resueltas en `content.js` para no
  duplicar valores.
- Workflow: convierte el SVG, reescribe los `icons` del manifiesto solo si los
  PNG son validos y empaqueta diez archivos mas los iconos.


## 8.8.3: el panel seguia cortado; ahora los grupos se pliegan (sin verificar)
La 8.8.2 (una sola zona de desplazamiento con `height: 100dvh`) no basto: la
hoja de Orion recorta el panel en vez de darle un alto y dejar que baje. Con
todo el contenido abierto el panel era mas alto que la hoja, asi que la parte de
abajo (Diseno, Gestos, Movimiento, Restablecer) quedaba fuera y no habia forma
de llegar a ella.
- `panel.html`: los cuatro grupos son `<details class="group">` con
  `<summary class="section">`, **plegados de arranque**. El panel entra en la
  hoja sin desplazarse; al abrir un grupo, `.scroll` baja por dentro.
- El interruptor general sigue siempre visible arriba y **Restablecer todo**
  abajo, fuera de la lista.
- La regla de "apagada atenua los ajustes" pasa a `.card:not(.power)`: dentro de
  un `<details>`, la tarjeta es `:first-child` de su grupo y se libraba.
- El CSS del panel ya no depende del alto de la ventana para el reparto: usa
  columna con `min-height: 0` y deja que el unico limite sea la hoja.

## 8.8.2: el panel del icono salia cortado (sin verificar en Orion)
Foto del panel: se veian los presets, Extension, Apariencia y se cortaba en
Legibilidad; faltaban Diseno, Gestos, Movimiento y Restablecer.
Causa: dos zonas de desplazamiento a la vez. El documento bajaba y ademas
`.scroll` bajaba por su cuenta hasta un `max-height` fijo de 560 px, asi que en
una hoja de telefono (490x822) la lista quedaba cortada por la pantalla.
- `panel.html` ahora: `body` en columna con `height: 100dvh` y `min-height`
  320 px; encabezado, estado y pie sin encoger; **una sola** zona que baja
  (`.scroll` con `flex: 1 1 auto; min-height: 0`, sin alto fijo).
- **Restablecer todo** sale de la lista: ahora vive en `.actions`, siempre a la
  vista, y ya no se atenua cuando la extension esta apagada.
- El fondo tambien en `<html>`, para que en la hoja no quede una franja sin
  vestir al lado del panel.

## 8.8.1: el enlace de celular daba 404 (corregido en el flujo)
- El flujo publicaba bien los dos ZIP, pero el enlace de celular usaba
  `releases/latest/...`, y GitHub resuelve eso como "el release mas nuevo por
  fecha": el de PC, que no tiene ese archivo. Ahora los enlaces llevan la
  etiqueta (`download/latest`, `download/pc`).
- El flujo comprueba el contenido de los dos ZIP (los diez archivos, el nombre de
  PC y `BUILD_MODE`), y despues pregunta a GitHub por el tamano de cada archivo
  publicado: un ZIP incompleto o que no llego a la release para el flujo.
- Las dos releases actualizan titulo y notas con la version en cada push
  (`gh release edit`), porque `gh release upload --clobber` no las toca.

## 8.8.0: gestos y horizontal (sin verificar en Orion ni en un telefono de lado)
- `layout.js`: seccion "Gestos". Se escucha `touchstart`/`touchend` en captura y
  pasivo, solo cuando el dedo empieza en `#spgem-pill` o en `#spgem-sheet-player`.
  Umbral 26 px, 800 ms, y manda el eje que mas se movio (1.3 de proporcion).
  - a los lados: `cycleTab()` entre Inicio, Buscar y Biblioteca;
  - arriba: `Spgem.ui.openPlayer()`; abajo: cierra el reproductor o el cajon;
  - en la hoja del reproductor, bajar la cierra.
  Un gesto se traga el clic siguiente (500 ms, solo dentro de la capsula), para
  que deslizar sobre el boton de reproducir no lo pulse.
  NO se usan los bordes de la pantalla: en Orion el borde es la vuelta atras.
- `settings.js`: ajuste `gestures` (por defecto `true`) y en `clean`.
- `panel.html`/`panel.js`: interruptor **Gestos** en la parte Diseño.
- `style.css`: `@media (orientation: landscape) and (max-height: 560px)` pone la
  capsula en una fila (reproductor y pestanas en solo icono), encoge la caratula
  a 32 px, la esfera de reproducir a 38 px y la barra de arriba a 44 px. El alto
  real lo mide el observador de tamano, asi que el margen del contenido se
  ajusta solo.

## 8.7.1: iconos y presets del panel (sin verificar)
- Nueva seccion "Gestos" y preset Cristal PC documentados; version 8.8.0 en
  manifiesto, `layout.js`, `style.css` y README.

## 8.7.0: vista de escritorio con vidrio (sin verificar en un Mac)
- `layout.js`: `isDeskView()`, `refresh()` para escritorio, `markDesk()` marca
  `data-spgem-desk` sin tocar el reparto de Spotify, `clearMobileMarks()` al
  cambiar de vista.
- `style.css`: todo cuelga de `html.spgem-desktop`, con luz de la portada en el
  fondo, modo claro real y barra de scroll propia.
- Flujo `extension-zip.yml`: dos jobs (`desktop: true`), dos ZIP y dos releases:
  `latest` (celular) y `pc` (escritorio). La version de PC cambia `BUILD_MODE` a
  `'desktop'` y el nombre del manifiesto.

## 8.6.0: logo, presets y ajustes ampliados (sin verificar)
- `icon.svg` nuevo; el flujo lo convierte a PNG (librsvg, ImageMagick o Inkscape)
  y solo declara en el manifiesto los PNG que salieron bien.
- Ajustes nuevos: `blur`, `alpha`, `tintStrength`, `legibility`, `motion`,
  `player`, `density`, `controls` y `preset`.

## 8.4.0: panel del icono y encendido/apagado (sin verificar en Orion)
Segun la tabla oficial de Kagi (`help.kagi.com/orion/browser-extensions/webext-api-coverage.html`)
y las notas de Orion iOS:
- `action.setPopup` / `browserAction.setPopup`: Orion iOS <= 1.5.6. Se usa
  `"action": { "default_popup": "panel.html" }` en MV3.
- El popup en iOS abre como hoja sobre la pagina desde Orion iOS 1.5.7
  (hilo oficial #12009); antes ocupaba la pantalla entera.
- `tabs.query` y `tabs.sendMessage`: soportados en Orion iOS.
- `"host_permissions": ["https://open.spotify.com/*"]` para poder hablar con
  la pestana.

Archivos nuevos: `panel.html` y `panel.js` (pagina del popup). El workflow
`extension-zip.yml` los incluye: el ZIP ya tiene nueve archivos.

- `settings.js`: nuevo ajuste `enabled` (por defecto `true`) y una sola
  validacion, `clean(patch, base)`, usada por `load`, `set` y el panel. No hay
  preferencias duplicadas: el panel lee y escribe los mismos ajustes.
- `content.js`: escucha `spgem:panel` (get/set) y aplica/consulta
  `Spgem.settings`, porque el popup no puede leer el `localStorage` de Spotify.
- `layout.js`: `isEnabled()`; apagada = vista clasica + `releasePage()` + se
  para el latido (ni deteccion ni escaneo). La rueda `#spgem-gear` se queda
  visible para volver a encenderla desde dentro.
- `ui.js`: la hoja de la rueda tiene tambien Encendida/Apagada.
- `panel.html`/`panel.js`: interruptor, vista, cristal, profundidad, tinte y
  tamano del texto; buscar la pestana, aplicar al momento y avisar si no hay
  ninguna pestana de Spotify abierta.

## Fallo NUEVO, confirmado con foto + informe 8.3.8 (en curso)
Al abrir una playlist desde Inicio, la pagina de la playlist no muestra sus
canciones para seleccionarlas. Del informe pegado por el usuario:
- `Piezas: banner=474x34 library=490x822 player=0x0 main=474x0#main-view`
- `main=474x0` = el contenido existe pero con alto CERO: la playlist esta ahi
  (`playlist-page`, `track-list`, `tracklist-row x16` existen en el inventario)
  pero invisible.
- `-- biblioteca --` muestra que la pieza `library` es el contenedor entero
  (490x822 con >12 hijos) y dentro lleva la barra de navegacion, el nav de la
  biblioteca, el `topbar`, la pagina de playlist y el `now-playing-bar` con 0x0.
  O sea: la deteccion tomo el contenedor raiz como biblioteca y el area
  `library` tapo al area `main`.
- Ademas: `player=0x0` (barra de Spotify con `display:none` dentro del cajon
  por la regla `[data-spgem-part="player"] { display:none }` o altura cero) y
  `Buscador: campo 48px` (buscador plegado de Spotify a 490 px de ancho).
- `Desbordes: documento 800/490 | body 800/800`: algo desborda en horizontal
  (800 px contra 490 de ventana); el informe anterior de la sesion ya mostraba
  `Desbordes: documento 800/490`.
- Ajustes del usuario en ese informe: vista mobile, cristal solido,
  profundidad 70%, texto 100%, zoom 200% (ventana 490x822), ventana visual
  escala 0.80.

## Arreglo aplicado sobre 8.3.8 (8.3.9, sin publicar)
- `refresh()`: la subida desde el pie de la biblioteca se para antes de
  envolver al contenido, la barra o el reproductor; seguro final que suelta la
  biblioteca si envuelve a `main` (nunca se marca como cajon algo que tape la
  pagina).
- `markAreas()`: una pieza que envuelve a `main` no se marca como
  `data-spgem-part` (cajon) aunque sea la unica candidata.
- `clearStale()`: area y parte se limpian por separado para soltar el cajon
  viejo aunque el mismo nodo hoy sea el host de otra pieza.
- `watchRoute()` + `closeDrawers()`: al cambiar de ruta dentro de Spotify el
  cajon se cierra solo y la lente se apaga, para que la pagina abierta se vea.
- `refresh()` + `descendGrid()`: si el contenido y la barra caen en el mismo
  hijo de la cuadricula, la cuadricula estaba tomada un nivel por encima (esto
  era el `main=474x0` del informe: toda la app en una sola caja y el contenido
  sin alto) y se baja uno antes de marcar.
- Versionada a 8.3.9 en `manifest.json`, `layout.js`, `style.css`, `README.md`.
  README tambien documenta el cierre automatico del cajon.

## Diagnostico probable (no verificado en Orion)
1. `dom.js` `detect()` solo conoce `library: ['left-sidebar']`; en esta pagina
   no hay `left-sidebar`, solo `left-sidebar-footer`, asi que la biblioteca se
   resuelve subiendo desde el pie hasta la columna... pero el informe muestra
   que se quedo con un ancestro demasiado alto (el contenedor con la barra, la
   pagina y el reproductor dentro). El `foot -> columna` de `layout.js`
   `refresh()` sube hasta `app.root` y puede pasarse si el pie esta profundo.
2. `markAreas()` ordena `main` primero, pero si `library` es ancestro de `main`,
   el CSS esconde `main` igual: el area `library` (o `part`) con
   `display:flex; position:fixed` tapa el contenido aunque `main` tenga su area.
3. Conviene: a) no aceptar como biblioteca un nodo que contenga a `main`,
   `banner` o `player`; b) si el pie sube hasta un nodo que contiene al
   contenido, bajar un nivel (quedarse con el hijo que contiene al pie, no con
   el ancestro comun); c) en el informe ya hay arbol de biblioteca, usarlo.

## Como seguir
- Releer `dom.js` (funcion `detect`, `gridRoot`) y `layout.js` (`refresh`,
  `markAreas`, `hostInRoot`, `clearStale`, `toggleLibrary`, `watchParts`) y
  `style.css` (reglas de `data-spgem-area`/`data-spgem-part` y cajon).
- Reproducir con el informe pegado arriba: no hay Orion ni sesion de Spotify
  aqui, nada se ha verificado visualmente.
- Cambios minimos, sin dependencias nuevas. Al publicar: commit + push a `main`
  (el ZIP se regenera solo) y pasar el enlace de descarga al usuario.
- Responder en espanol, breve y directo.
