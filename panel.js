/* Panel del icono: lee y escribe los ajustes de la extension hablando con la
 * pestana de Spotify. Los ajustes viven en un solo sitio, el localStorage de
 * la pagina (settings.js), asi que aqui no se guarda ninguna copia: se pide el
 * estado, se manda el cambio y la pagina lo aplica al momento. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const nodes = {
    state: $('state'),
    form: $('form'),
    power: $('power'),
    mode: $('mode'),
    style: $('style'),
    tint: $('tint'),
    depth: $('depth'),
    depthValue: $('depth-value'),
    text: $('text'),
    textValue: $('text-value'),
    version: $('version'),
  };

  let settings = null;
  let tabId = null;

  /* ------------------------------------------------------------------ */
  /* Puente con la pestana                                              */
  /* ------------------------------------------------------------------ */

  /* Orion y Safari pueden devolver promesa o pedir callback segun la version:
   * se admite la que llegue, con un tope de tiempo para no quedarse colgado
   * cuando no hay nadie al otro lado. */
  function call(fn, ...args) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        if (error) reject(error);
        else resolve(value);
      };
      const timer = window.setTimeout(() => finish(new Error('sin respuesta')), 3000);
      const done = (value, error) => {
        window.clearTimeout(timer);
        finish(error ? new Error(String((error && error.message) || error)) : null, value);
      };
      try {
        const maybe = fn(...args, (value) => {
          const error = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError;
          done(value, error);
        });
        if (maybe && typeof maybe.then === 'function') {
          maybe.then((value) => done(value), (error) => done(null, error));
        }
      } catch (error) {
        done(null, error);
      }
    });
  }

  /* Igual que call, pero con un tope corto: se usa para preguntar a pestanas
   * que puede que no tengan la extension, y ahi no conviene esperar tres
   * segundos por cada una. */
  function ask(fn, args) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        if (error) reject(error);
        else resolve(value);
      };
      const timer = window.setTimeout(() => finish(new Error('sin respuesta')), 900);
      try {
        const maybe = fn(...args, (value) => {
          window.clearTimeout(timer);
          const error = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError;
          finish(error ? new Error(String((error && error.message) || error)) : null, value);
        });
        if (maybe && typeof maybe.then === 'function') {
          maybe.then(
            (value) => {
              window.clearTimeout(timer);
              finish(null, value);
            },
            (error) => {
              window.clearTimeout(timer);
              finish(error);
            }
          );
        }
      } catch (error) {
        window.clearTimeout(timer);
        finish(error);
      }
    });
  }

  const hasTabs = () =>
    typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function';

  async function findTab() {
    /* Primero la pestana activa, que es la de Spotify cuando se toca el icono
     * encima de ella. Si no responde, se prueba el resto de pestanas: solo
     * contesta la que tiene la extension cargada, asi que no hace falta pedir
     * permiso para leer direcciones. */
    const candidates = [];
    for (const filter of [{ active: true, lastFocusedWindow: true }, { active: true, currentWindow: true }]) {
      try {
        const tabs = await ask(chrome.tabs.query.bind(chrome.tabs), [filter]);
        for (const tab of tabs || []) if (tab && typeof tab.id === 'number') candidates.push(tab.id);
      } catch (error) {
        /* se prueba la siguiente forma de preguntar */
      }
    }
    try {
      const all = await ask(chrome.tabs.query.bind(chrome.tabs), [{}]);
      for (const tab of all || []) if (tab && typeof tab.id === 'number' && !candidates.includes(tab.id)) {
        candidates.push(tab.id);
      }
    } catch (error) {
      /* sin lista completa: quedan las activas */
    }
    for (const id of candidates.slice(0, 8)) {
      try {
        const answer = await ask(chrome.tabs.sendMessage.bind(chrome.tabs), [
          id,
          { type: 'spgem:panel', action: 'get' },
        ]);
        if (answer && answer.ok === true) return { id, settings: answer.settings };
      } catch (error) {
        /* esta pestana no es de Spotify */
      }
    }
    return null;
  }

  function send(message) {
    if (tabId === null) return Promise.reject(new Error('sin pestana'));
    return call(chrome.tabs.sendMessage.bind(chrome.tabs), tabId, message).then((answer) => {
      if (!answer || answer.ok !== true) throw new Error((answer && answer.error) || 'sin respuesta');
      return answer;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Pintar                                                             */
  /* ------------------------------------------------------------------ */

  function show(text, bad) {
    if (!nodes.state) return;
    nodes.state.textContent = text;
    nodes.state.classList.toggle('is-bad', !!bad);
  }

  function segment(group, current) {
    if (!group) return;
    for (const button of group.querySelectorAll('button')) {
      button.classList.toggle('is-on', button.dataset.value === current);
    }
  }

  function render() {
    if (!settings) return;
    const on = settings.enabled !== false;
    if (nodes.power) nodes.power.setAttribute('aria-checked', on ? 'true' : 'false');
    segment(nodes.mode, settings.mode);
    segment(nodes.style, settings.style);
    segment(nodes.tint, settings.tint);
    if (nodes.depth) nodes.depth.value = String(settings.depth);
    if (nodes.depthValue) nodes.depthValue.textContent = settings.depth + '%';
    if (nodes.text) nodes.text.value = String(settings.textSize);
    if (nodes.textValue) nodes.textValue.textContent = settings.textSize + '%';
    if (nodes.form) nodes.form.classList.toggle('is-off', !on);
  }

  /* ------------------------------------------------------------------ */
  /* Mandar los cambios                                                 */
  /* ------------------------------------------------------------------ */

  let queued = null;
  let queueTimer = 0;

  async function flush() {
    const patch = queued;
    queued = null;
    queueTimer = 0;
    if (!patch) return;
    try {
      const answer = await send({ type: 'spgem:panel', action: 'set', patch });
      if (answer.settings) settings = answer.settings;
      render();
      show(answer.settings && answer.settings.enabled === false ? 'Apagada. Spotify se ve como siempre.' : 'Aplicado en Spotify.');
    } catch (error) {
      show('No se pudo aplicar. Recarga la pestana de Spotify y vuelve a tocar el icono.', true);
    }
  }

  /* Un cambio instantaneo y el resto agrupados: arrastrar un deslizador no debe
   * mandar veinte mensajes por segundo. */
  function push(patch, soon) {
    settings = Object.assign({}, settings, patch);
    render();
    queued = Object.assign({}, queued, patch);
    if (soon) {
      window.clearTimeout(queueTimer);
      queueTimer = window.setTimeout(flush, 140);
      return;
    }
    window.clearTimeout(queueTimer);
    queueTimer = window.setTimeout(flush, 0);
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                           */
  /* ------------------------------------------------------------------ */

  if (nodes.version) {
    let version = '';
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
        version = chrome.runtime.getManifest().version;
      }
    } catch (error) {
      /* sin version que mostrar */
    }
    nodes.version.textContent = version ? 'Version ' + version : 'Cristal liquido';
  }

  async function start() {
    if (!hasTabs()) {
      show('Este Orion no deja que el icono hable con la pagina. Abre los ajustes con la rueda dentro de Spotify.', true);
      if (nodes.form) nodes.form.classList.add('is-off');
      return;
    }
    let found = null;
    try {
      found = await findTab();
    } catch (error) {
      found = null;
    }
    if (!found) {
      show('Abre open.spotify.com en una pestana y vuelve a tocar el icono.', true);
      if (nodes.form) nodes.form.classList.add('is-off');
      return;
    }
    tabId = found.id;
    settings = found.settings;
    render();
    show(settings.enabled === false ? 'Apagada. Spotify se ve como siempre.' : 'Aplicado en Spotify.');
  }

  /* Cada control manda solo su campo, con el mismo nombre que los ajustes. */
  if (nodes.power) {
    nodes.power.addEventListener('click', () => {
      if (!settings) return;
      push({ enabled: !(settings.enabled !== false) });
    });
  }

  for (const [group, key] of [
    [nodes.mode, 'mode'],
    [nodes.style, 'style'],
    [nodes.tint, 'tint'],
  ]) {
    if (!group) continue;
    group.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button || !settings) return;
      if (button.dataset.value === settings[key]) return;
      push({ [key]: button.dataset.value });
    });
  }

  if (nodes.depth) {
    nodes.depth.addEventListener('input', () => {
      if (!settings) return;
      push({ depth: Number(nodes.depth.value) }, true);
    });
  }

  if (nodes.text) {
    nodes.text.addEventListener('input', () => {
      if (!settings) return;
      push({ textSize: Number(nodes.text.value) }, true);
    });
  }

  start();
})();
