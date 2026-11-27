/* Modo ordenador en el telefono.
 * En el iPhone, Orion con "sitio de escritorio" deja que Spotify mande su
 * pagina grande y el telefono la encoge con un lienzo de unos mil pixeles.
 * Aqui se fija el ancho al del dispositivo antes de que la pagina pinte, para
 * que lo de escritorio se dibuje al tamano de la pantalla. No pide otra pagina
 * ni otro agente: el servidor sigue sirviendo el escritorio. */
(() => {
  'use strict';
  const CONTENT = 'width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover';

  const head = () => document.head || null;

  function pin() {
    const target = head();
    if (!target) return false;
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      target.appendChild(meta);
    }
    if (meta.getAttribute('content') !== CONTENT) meta.setAttribute('content', CONTENT);
    return true;
  }

  if (!pin()) {
    /* En document_start <head> puede no existir todavia. */
    const observer = new MutationObserver(() => {
      if (pin()) observer.disconnect();
    });
    try {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      /* sin observador: queda el repaso del temporizador */
    }
  }

  /* Spotify vuelve a escribir la etiqueta al montar la vista y al cambiar de
   * pagina; se repasa un rato y se deja. */
  let checks = 0;
  const timer = window.setInterval(() => {
    checks += 1;
    pin();
    if (checks >= 15) window.clearInterval(timer);
  }, 600);
})();
