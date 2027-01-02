/* Ajustes de la extension: se guardan en el navegador y avisan a la vista.
 * Una sola fuente para el panel del icono y para la rueda de dentro de Spotify:
 * los dos leen y escriben este mismo objeto. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;

  /* Vista con la que arranca esta publicacion. El flujo de GitHub genera el ZIP
   * de PC cambiando esta linea por 'desktop'; el resto es el mismo codigo. */
  const BUILD_MODE = 'mobile';

  /* La clave lleva la publicacion: si alguien tiene instaladas la de celular y
   * la de PC a la vez, cada una guarda lo suyo en vez de pisarse. */
  const KEY = BUILD_MODE === 'desktop' ? 'spgem:ajustes:pc:v6' : 'spgem:ajustes:v6';

  const DEFAULTS = {
    enabled: true,
    mode: BUILD_MODE,
    style: 'glass',
    textSize: 100,
    depth: 100,
    tint: 'cover',
    /* Afinado fino del cristal sobre la profundidad, que es la que manda. */
    blur: 100,
    alpha: 100,
    tintStrength: 100,
    legibility: 100,
    motion: true,
    player: true,
    density: 'normal',
    controls: 'full',
    /* Gestos en la capsula: deslizar a los lados cambia de pestana, arriba abre
     * el reproductor y abajo lo cierra. Apagados, todo se toca como antes. */
    gestures: true,
    /* Las tres que pide la comunidad: sin podcasts ni audiolibros, el corazon
     * clasico en vez del icono de "anadir", y atajos de teclado. */
    music: false,
    heart: false,
    keys: true,
    keymap: { play: 'p', prev: 'b', next: 'n', like: 'l', shuffle: 's', repeat: 'r', queue: 'q', mute: 'm' },
    amoled: false,
    preset: 'balanced',
    customPresets: [],
  };

  /* Presets: cada uno es un paquete de valores que la extension puede aplicar
   * de verdad. Tocar un ajuste suelto deja el preset en "custom". */
  const PRESETS = {
    balanced: {
      style: 'glass',
      depth: 100,
      blur: 100,
      alpha: 100,
      tintStrength: 100,
      legibility: 100,
      motion: true,
      player: true,
      density: 'normal',
      controls: 'full',
      textSize: 100,
    },
    crystal: {
      style: 'glass',
      depth: 125,
      blur: 132,
      alpha: 78,
      tintStrength: 128,
      legibility: 104,
      motion: true,
      player: true,
      density: 'roomy',
      controls: 'full',
      textSize: 100,
    },
    performance: {
      style: 'lite',
      depth: 85,
      blur: 55,
      alpha: 118,
      tintStrength: 88,
      legibility: 106,
      motion: false,
      player: true,
      density: 'compact',
      controls: 'simple',
      textSize: 100,
    },
    accessible: {
      style: 'solid',
      depth: 100,
      blur: 60,
      alpha: 140,
      tintStrength: 70,
      legibility: 146,
      motion: false,
      player: true,
      density: 'roomy',
      controls: 'full',
      textSize: 115,
    },
    /* Pensado para la vista de escritorio: mas desenfoque, vidrio mas claro y
     * el tinte de la portada mas vivo. No cambia la vista, solo el material. */
    desktop: {
      style: 'glass',
      depth: 126,
      blur: 136,
      alpha: 74,
      tintStrength: 126,
      legibility: 112,
      motion: true,
      player: true,
      density: 'normal',
      controls: 'full',
      textSize: 100,
    },
  };

  const PRESET_NAMES = Object.keys(PRESETS);
  const listeners = [];

  /* Presets propios: solo el aspecto, nunca la vista ni los atajos. Se guardan
   * en esta misma entrada de almacenamiento y no tocan los de fabrica. */
  const CUSTOM_FIELDS = ['style', 'tint', 'tintStrength', 'amoled', 'depth', 'blur', 'alpha', 'legibility', 'density', 'textSize', 'motion'];
  const CUSTOM_LIMIT = 20;
  const NAME_LIMIT = 32;

  const presetName = (name) => {
    if (typeof name !== 'string') return '';
    return name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT);
  };

  const nameKey = (name) => presetName(name).toLocaleLowerCase();

  function cleanCustomPresets(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const name = presetName(entry.name);
      if (!name) continue;
      const key = nameKey(name);
      if (seen.has(key)) continue;
      const safe = clean(entry, DEFAULTS);
      const pack = { name };
      for (const field of CUSTOM_FIELDS) pack[field] = safe[field];
      out.push(pack);
      seen.add(key);
      if (out.length >= CUSTOM_LIMIT) break;
    }
    return out;
  }

  const sameAppearance = (current, pack) => CUSTOM_FIELDS.every((field) => current[field] === pack[field]);

  const customPresetByName = (name, list) => {
    const key = nameKey(name);
    if (!key) return null;
    return (list || []).find((entry) => nameKey(entry.name) === key) || null;
  };

  const inRange = (value, min, max) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

  /* Una sola puerta para lo que llega de fuera: los ajustes se leen del
   * almacenamiento y tambien pueden llegar del panel del icono, asi que se
   * validan aqui y no en cada sitio que los escribe. */
  const clean = (patch, base) => {
    const out = Object.assign({}, base);
    if (!patch || typeof patch !== 'object') return out;
    if (typeof patch.enabled === 'boolean') out.enabled = patch.enabled;
    if (patch.mode === 'mobile' || patch.mode === 'desktop' || patch.mode === 'classic') {
      out.mode = patch.mode;
    }
    if (patch.style === 'glass' || patch.style === 'lite' || patch.style === 'solid') {
      out.style = patch.style;
    }
    if (inRange(patch.textSize, 90, 130)) out.textSize = Math.round(patch.textSize);
    if (inRange(patch.depth, 60, 140)) out.depth = Math.round(patch.depth);
    if (patch.tint === 'cover' || patch.tint === 'fixed') out.tint = patch.tint;
    if (inRange(patch.blur, 0, 140)) out.blur = Math.round(patch.blur);
    if (inRange(patch.alpha, 60, 140)) out.alpha = Math.round(patch.alpha);
    if (inRange(patch.tintStrength, 0, 140)) out.tintStrength = Math.round(patch.tintStrength);
    if (inRange(patch.legibility, 100, 160)) out.legibility = Math.round(patch.legibility);
    if (typeof patch.motion === 'boolean') out.motion = patch.motion;
    if (typeof patch.player === 'boolean') out.player = patch.player;
    if (typeof patch.gestures === 'boolean') out.gestures = patch.gestures;
    if (typeof patch.music === 'boolean') out.music = patch.music;
    if (typeof patch.heart === 'boolean') out.heart = patch.heart;
    if (typeof patch.keys === 'boolean') out.keys = patch.keys;
    if (typeof patch.amoled === 'boolean') out.amoled = patch.amoled;
    if (patch.keymap && typeof patch.keymap === 'object') {
      const map = Object.assign({}, base.keymap || DEFAULTS.keymap);
      for (const action of Object.keys(DEFAULTS.keymap)) {
        const key = patch.keymap[action];
        if (typeof key === 'string' && /^[a-z0-9]$/.test(key.toLowerCase())) map[action] = key.toLowerCase();
      }
      if (new Set(Object.values(map)).size === Object.keys(map).length) out.keymap = map;
    }
    if (patch.density === 'compact' || patch.density === 'normal' || patch.density === 'roomy') {
      out.density = patch.density;
    }
    if (patch.controls === 'full' || patch.controls === 'simple') out.controls = patch.controls;
    if (patch.preset === 'custom' || PRESET_NAMES.indexOf(patch.preset) !== -1 || (typeof patch.preset === 'string' && patch.preset.startsWith('user:'))) {
      out.preset = patch.preset;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'customPresets')) {
      out.customPresets = cleanCustomPresets(patch.customPresets);
    }
    return out;
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      const saved = JSON.parse(raw);
      const out = clean(saved, DEFAULTS);
      /* Los ajustes guardados por una version anterior no traen preset. Si sus
       * valores ya no son los de fabrica, el preset se queda en personalizado
       * en vez de decir "Equilibrado" sobre otra cosa. */
      const hasActiveCustom = typeof saved.preset === 'string' && saved.preset.startsWith('user:') &&
        !!customPresetByName(saved.preset.slice(5), out.customPresets);
      if (!saved || (saved.preset !== 'custom' && PRESET_NAMES.indexOf(saved.preset) === -1 && !hasActiveCustom)) {
        const same = Object.keys(DEFAULTS).every(
          (key) => key === 'preset' || (key === 'keymap' ? JSON.stringify(out[key]) === JSON.stringify(DEFAULTS[key]) : out[key] === DEFAULTS[key])
        );
        out.preset = same ? 'balanced' : 'custom';
      }
      return out;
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
      const next = clean(patch, value);
      /* Un ajuste de apariencia deja de ser un preset: el panel lo muestra asi.
       * Encender o apagar no cuenta como cambiar el aspecto. */
      const keys = patch ? Object.keys(patch) : [];
      const onlyPower = keys.every((key) => key === 'enabled' || key === 'preset');
      if (!keys.length || (!onlyPower && patch.preset === undefined)) next.preset = 'custom';
      value = next;
      save();
      notify();
    },
    /* Un preset escribe sus valores de una vez y se recuerda como activo. */
    applyPreset(name) {
      const pack = PRESETS[name];
      if (pack) {
        value = clean(Object.assign({}, pack, { preset: name }), value);
      } else {
        const custom = customPresetByName(name, value.customPresets);
        if (!custom) return false;
        const patch = {};
        for (const field of CUSTOM_FIELDS) patch[field] = custom[field];
        value = clean(Object.assign({}, patch, { preset: 'user:' + nameKey(custom.name) }), value);
      }
      save();
      notify();
      return true;
    },
    saveCustomPreset(name) {
      const safeName = presetName(name);
      if (!safeName) return { ok: false, message: 'Escribe un nombre para el preset.' };
      if (PRESET_NAMES.some((builtIn) => nameKey(builtIn) === nameKey(safeName))) {
        return { ok: false, message: 'Ese nombre está reservado para un preset de fábrica.' };
      }
      const key = nameKey(safeName);
      const existing = customPresetByName(safeName, value.customPresets);
      if (!existing && value.customPresets.length >= CUSTOM_LIMIT) {
        return { ok: false, message: 'Has alcanzado el máximo de ' + CUSTOM_LIMIT + ' presets propios.' };
      }
      const pack = { name: safeName };
      for (const field of CUSTOM_FIELDS) pack[field] = value[field];
      const customPresets = value.customPresets.filter((entry) => nameKey(entry.name) !== key);
      customPresets.push(pack);
      value = clean({ customPresets, preset: 'user:' + key }, value);
      save();
      notify();
      return { ok: true, name: safeName };
    },
    deleteCustomPreset(name) {
      const key = nameKey(name);
      const customPresets = value.customPresets.filter((entry) => nameKey(entry.name) !== key);
      if (customPresets.length === value.customPresets.length) return false;
      const active = value.preset === 'user:' + key;
      value = clean({ customPresets, preset: active ? 'custom' : value.preset }, value);
      save();
      notify();
      return true;
    },
    importData(data) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
      const required = Object.keys(DEFAULTS);
      if (required.some((key) => !Object.prototype.hasOwnProperty.call(data, key)) || Object.keys(data).some((key) => !required.includes(key))) return false;
      const valid = clean(data, DEFAULTS);
      for (const key of required) {
        if (key === 'customPresets') {
          if (!Array.isArray(data[key]) || data[key].length !== valid[key].length) return false;
          for (let index = 0; index < data[key].length; index += 1) {
            const source = data[key][index];
            const cleaned = valid[key][index];
            const allowed = new Set(['name', ...CUSTOM_FIELDS]);
            if (!source || typeof source !== 'object' || Array.isArray(source) || Object.keys(source).some((field) => !allowed.has(field)) ||
                typeof source.name !== 'string' || source.name !== cleaned.name ||
                CUSTOM_FIELDS.some((field) => typeof source[field] !== typeof cleaned[field] || source[field] !== cleaned[field])) return false;
          }
        } else if (key === 'keymap') {
          if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key]) ||
              Object.keys(data[key]).length !== Object.keys(DEFAULTS.keymap).length ||
              Object.keys(DEFAULTS.keymap).some((action) => typeof data[key][action] !== 'string' || valid[key][action] !== data[key][action].toLowerCase())) return false;
        } else if (key === 'customPresets') {
          continue;
        } else if (typeof data[key] !== typeof DEFAULTS[key] ||
            (typeof data[key] === 'number' && valid[key] !== data[key]) ||
            (typeof data[key] === 'string' && valid[key] !== data[key]) ||
            (typeof data[key] === 'boolean' && valid[key] !== data[key])) return false;
      }
      value = valid;
      save();
      notify();
      return true;
    },
    reset() {
      value = clean(Object.assign({}, DEFAULTS, { customPresets: value.customPresets }), DEFAULTS);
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
    presets: PRESETS,
    presetNames: PRESET_NAMES,
    /* El panel del icono pregunta el estado entero y manda cambios sueltos:
     * el mismo validador que usa set(), para que no haya dos criterios. */
    clean,
  };
})();
