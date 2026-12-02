/* Ajustes de la extension: se guardan en el navegador y avisan a la vista. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;

  const KEY = 'spgem:ajustes:v6';
  const DEFAULTS = { enabled: true, mode: 'mobile', style: 'glass', textSize: 100, depth: 100, tint: 'cover' };
  const listeners = [];

  /* Una sola puerta para lo que llega de fuera: los ajustes se leen del
   * almacenamiento y tambien pueden llegar del panel del icono, asi que se
   * validan aqui y no en cada sitio que los escribe. */
  const clean = (patch, base) => {
    const out = Object.assign({}, base);
    if (!patch || typeof patch !== 'object') return out;
    if (typeof patch.enabled === 'boolean') out.enabled = patch.enabled;
    if (patch.mode === 'mobile' || patch.mode === 'classic') out.mode = patch.mode;
    if (patch.style === 'glass' || patch.style === 'lite' || patch.style === 'solid') {
      out.style = patch.style;
    }
    if (typeof patch.textSize === 'number' && patch.textSize >= 90 && patch.textSize <= 130) {
      out.textSize = Math.round(patch.textSize);
    }
    if (typeof patch.depth === 'number' && patch.depth >= 60 && patch.depth <= 140) {
      out.depth = Math.round(patch.depth);
    }
    if (patch.tint === 'cover' || patch.tint === 'fixed') out.tint = patch.tint;
    return out;
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      return clean(JSON.parse(raw), DEFAULTS);
    } catch (e) {
      /* sin ajustes guardados: se usan los de fabrica */
      return Object.assign({}, DEFAULTS);
    }
  };

  let value = load();

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
    } catch (e) {
      /* almacenamiento no disponible: los ajustes duran la sesion */
    }
  };

  const notify = () => {
    for (const listener of listeners) {
      try {
        listener(value);
      } catch (e) {
        console.error('[spgem] ajuste', e);
      }
    }
  };

  Spgem.settings = {
    get value() {
      return value;
    },
    set(patch) {
      value = clean(patch, value);
      save();
      notify();
    },
    reset() {
      value = Object.assign({}, DEFAULTS);
      save();
      notify();
    },
    subscribe(listener) {
      listeners.push(listener);
      return () => {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    defaults: DEFAULTS,
    /* El panel del icono pregunta el estado entero y manda cambios sueltos:
     * el mismo validador que usa set(), para que no haya dos criterios. */
    clean,
  };
})();
