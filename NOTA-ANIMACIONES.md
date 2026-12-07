# Nota de trabajo: animacion al tocar cualquier interfaz

> **Estado: hecho en 8.9.0.** Se implementaron las ideas 1 y 2 de esta nota: el
> destello de vidrio desde el dedo y el hundimiento con muelle. Lo que sigue es
> el plan original, por si hay que retomar el resto (la 5, la forma segun lo
> tocado, y las siguientes). Lo hecho esta en `layout.js` (seccion "Toque:
> destello de vidrio y hundimiento", `bindPress()`), en `style.css` (bloque
> "toque: el halo") y se apaga con el ajuste `motion`.

Esta nota es para el siguiente chat que haga el trabajo. No es parte de la
extension: el flujo del ZIP empaqueta solo los diez archivos de codigo, asi que
este `.md` no entra en el ZIP ni lo ve Orion.

## Lo que se pide

Que **cualquier toque o clic en la interfaz de Spotify tenga una animacion**,
propia de la extension y con el aire de cristal liquido, sin que Spotify se sienta
lento. Hoy solo se animan unas piezas sueltas (la capsula, la lente de las
pestanas, los botones redondos y las hojas).

La regla que manda sobre todas: **respuesta inmediata y corta (100-200 ms)** y el
espectaculo solo en los cambios grandes. Si todo hace un show, la interfaz se
siente lenta aunque no lo sea.

## Ideas, de la mas rentable a la mas decorativa

1. **Destello de vidrio desde el dedo.** Al tocar, un halo radial nace en el punto
   exacto del toque, con el tinte de la portada que suena, se expande y se apaga.
   Un solo listener delegado en el documento y un nodo que se borra solo. Anima
   solo `transform` y `opacity`.
2. **Hundimiento con muelle.** El elemento tocado baja 2 px y vuelve con rebote.
   Se puede casi todo con CSS (`:active` y `--spgem-spring`), que es lo que da la
   sensacion de app nativa.
3. **Reflejo que sigue al dedo.** Al tocar, un brillo especular se coloca en la
   posicion del dedo dentro de la tarjeta. Ojo: en PC se descarto escuchar el
   raton en cada movimiento; en un toque es **una sola posicion**, asi que aqui si
   es viable.
4. **Anillo de luz en el filo.** El borde del elemento se enciende un instante,
   como el foco de iOS.
5. **Forma segun lo tocado.** Fila de lista: la fila entera parpadea. Tarjeta: se
   eleva. Boton redondo: la esfera se hunde. Enlace: subrayado que se dibuja.
   Esto es lo que evita que todo se sienta igual.
6. **Lente de gelatina.** Al cambiar de pestana, la lente se estira y rebota en
   vez de deslizarse rigida.
7. **Halo al reproducir.** Al pulsar play, un pulso de luz sale de la esfera.
8. **Cambio de pagina.** Fundido corto del contenido con un leve escalado y un
   barrido de luz de arriba abajo.

Recomendacion: empezar por **1 + 2**, y luego la 5 por tipo de elemento. El
resto solo si no estorba.

## Reglas tecnicas que no se pueden saltar

- Animar **solo `transform` y `opacity`**. Animar desenfoque, sombras o tamano
  obliga al navegador a recalcular y en iPhone mata los fps.
- El nodo del destello va con `pointer-events: none` **siempre**, o se come el
  toque y el boton deja de responder.
- Nada de `preventDefault` en el listener de toque: un toque que no es gesto tiene
  que seguir siendo un toque normal de Spotify.
- El ajuste **Movimiento** que ya existe tiene que apagar todo esto. La clase es
  `spgem-still` en `<html>` (`settings.motion === false`) y en el CSS ya hay un
  bloque con `transition: none !important; animation: none !important;`. Buscalo
  por el texto `html.spgem.spgem-still`, no por numero de linea: con cada
  version se mueve. Las animaciones nuevas tienen que quedar dentro de esa regla
  y de la de `prefers-reduced-motion`.
- Cuidado con `will-change: transform` en los nodos animados: crea un backdrop
  root y apaga el `backdrop-filter` de lo que quede debajo. Con `transform` y
  `opacity` solos ya va por la tarjeta grafica.
- Sin dependencias nuevas y sin servicios externos.
- En la vista **Escritorio** (PC) todo cuelga de `html.spgem-desktop`; ahi el raton
  tambien tiene que sentir el toque, no solo el dedo.
- No cambiar la reproduccion ni pedir permisos nuevos.

## Donde va

- `layout.js`: el listener delegado (`pointerdown` o `touchstart`, en captura y
  pasivo) y el nodo del destello. En 8.9.0 se hizo como `bindPress()`, con
  `pointerdown` en captura y pasivo, un nodo `#spgem-press` reutilizado y la
  clase `spgem-pressed` para el hundimiento.
- `style.css`: el hundimiento, el anillo de luz y las variantes por tipo, dentro
  de `html.spgem:not(.spgem-classic)`. Recordar que en la vista clasica la
  pagina no se toca.
- `settings.js`: **no hace falta un ajuste nuevo**: ya existe `motion`. Si se
  agrega uno (por ejemplo `press`), hay que darlo de alta en `DEFAULTS`,
  `clean()` y en el panel (`panel.html`, `panel.js`) y en la rueda (`ui.js`), y
  explicarlo en README. Nada de ajustes sin efecto.

## Como se comprueba

1. Tocar un boton de la capsula, una pestana, una fila de lista, una tarjeta y un
   enlace: cada uno responde a la vista y ninguno deja de funcionar (la fila se
   abre, la card abre, play reproduce).
2. Apagar **Movimiento** en el panel: no queda ninguna animacion nueva.
3. Con `prefers-reduced-motion: reduce` en el sistema: tampoco.
4. En un telefono de verdad, bajar por una lista larga: no debe dar tirones.
5. La extension apagada o en vista clasica: Spotify igual que siempre.

## Limites que hay que decir sin adornos

- La extension no puede saber si Spotify acepto el toque (por ejemplo, si la lista
  se abrio): anima el toque, no su resultado.
- Si Spotify ya tiene su propio `:active`, el efecto nuevo se suma al suyo. Donde se
  vea doble, se deja solo el hundimiento.
- El destello necesita el punto del toque: en un clic de teclado no hay punto, asi
  que ahi va el hundimiento y nada mas.

## Al terminar

Revisar los cambios, decir que archivos se tocaron, que ajustes hay (si alguno) y
que no se pudo probar en Orion ni en un telefono. No afirmar que funciona en
Orion si no se probo alli. No hacer commit, push ni publicacion sin que lo pida.
