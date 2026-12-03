/* Arranque: espera a que Spotify pinte la cuadricula y monta la vista. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem || !Spgem.layout) return;

  /* ------------------------------------------------------------------ */
  /* Panel del icono                                                    */
  /* ------------------------------------------------------------------ */

  /* El panel vive en otra pagina de la extension y no puede leer el
   * localStorage de Spotify: pide el estado aqui y manda los cambios aqui.
   * Un solo origen de los ajustes, los de settings.js. Los presets y el
   * restablecer se resuelven tambien aqui, con la tabla de settings.js, para
   * que el panel no guarde una segunda copia de los valores. */
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.type !== 'spgem:panel') return undefined;
      const answer = (extra) => {
        const out = { ok: true, settings: Object.assign({}, Spgem.settings.value) };
        if (extra) Object.assign(out, extra);
        return out;
      };
      try {
        if (message.action === 'get') {
          sendResponse(answer());
          return undefined;
        }
        if (message.action === 'set' && message.patch) {
          Spgem.settings.set(message.patch);
          sendResponse(answer());
          return undefined;
        }
        if (message.action === 'reset') {
          Spgem.settings.reset();
          sendResponse(answer());
          return undefined;
        }
        /* Un preset llega como "preset:crystal". */
        if (typeof message.action === 'string' && message.action.indexOf('preset:') === 0) {
          Spgem.settings.applyPreset(message.action.slice(7));
          sendResponse(answer());
          return undefined;
        }
        sendResponse({ ok: false, error: 'accion desconocida' });
      } catch (error) {
        sendResponse({ ok: false, error: String((error && error.message) || error) });
      }
      return undefined;
    });
  }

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
    if (detected.root || tries >= 14) {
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
