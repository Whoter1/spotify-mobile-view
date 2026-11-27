/* Arranque: espera a que Spotify pinte la cuadricula y monta la vista. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem || !Spgem.layout) return;

  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    if (!document.body) return;
    let detected = { root: null };
    try {
      detected = Spgem.detect();
    } catch (e) {
      /* la pagina aun se esta construyendo */
    }
    let mobile = false;
    try {
      mobile = !!(Spgem.mobileShell && Spgem.mobileShell());
    } catch (e) {
      /* la pagina aun se esta construyendo */
    }
    if (detected.root || mobile || tries >= 14) {
      window.clearInterval(timer);
      try {
        const start = Spgem.layout.init();
        if (start && typeof start.catch === 'function') {
          start.catch((error) => console.error('[spgem] arranque', error));
        }
      } catch (error) {
        console.error('[spgem] arranque', error);
      }
    }
  }, 400);
})();
