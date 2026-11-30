/* Ajustes de la extension: se guardan en el navegador y avisan a la vista. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;

  const KEY = 'spgem:ajustes:v6';
  const DEFAULTS = { mode: 'mobile', style: 'glass', textSize: 100, depth: 100, tint: 'cover' };
  const listeners = [];

  const load = () => {
    const out = Object.assign({}, DEFAULTS);
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return out;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return out;
      if (saved.mode === 'mobile' || saved.mode === 'classic') out.mode = saved.mode;
      if (saved.style === 'glass' || saved.style === 'lite' || saved.style === 'solid') {
        out.style = saved.style;
      }
      if (typeof saved.textSize === 'number' && saved.textSize >= 90 && saved.textSize <= 130) {
        out.textSize = Math.round(saved.textSize);
      }
      if (typeof saved.depth === 'number' && saved.depth >= 60 && saved.depth <= 140) {
        out.depth = Math.round(saved.depth);
      }
      if (saved.tint === 'cover' || saved.tint === 'fixed') out.tint = saved.tint;
    } catch (e) {
      /* sin ajustes guardados: se usan los de fabrica */
    }
    return out;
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
      value = Object.assign({}, value, patch);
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
  };
})();
