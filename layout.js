/* Reorganiza Spotify como una sola pieza: barra arriba, contenido a todo el
 * ancho, reproductor y pestanas abajo. Aqui solo se marca y se ordena lo que
 * Spotify ya tiene; el aspecto lo pone style.css. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;
  const { el, icon } = Spgem;

  const CSS_FILE = 'style.css';
  const HTML = document.documentElement;

  const app = (Spgem.app = {
    ready: false,
    root: null,
    parts: {},
    refs: {},
    sheet: null,
    styleEl: null,
    cssText: '',
    cssError: '',
    cssFailed: false,
    timer: 0,
    track: { title: '', artist: '', cover: '', playing: false, pct: null, cur: null, dur: null },
    tintCover: '',
    tintCache: new Map(),
    mobile: false,
  });

  /* ------------------------------------------------------------------ */
  /* Hoja de estilo                                                     */
  /* ------------------------------------------------------------------ */

  const cssReady = () => !!getComputedStyle(HTML).getPropertyValue('--spgem-on').trim();

  async function injectStyle() {
    /* Si el manifiesto ya trajo style.css, no hay nada que buscar. */
    if (cssReady()) return true;
    try {
      if (!app.cssText) {
        const response = await fetch(chrome.runtime.getURL(CSS_FILE));
        if (!response.ok) throw new Error('no se pudo leer ' + CSS_FILE);
        app.cssText = await response.text();
      }
      if (window.CSSStyleSheet && 'adoptedStyleSheets' in Document.prototype) {
        if (!app.sheet) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(app.cssText);
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          app.sheet = sheet;
        }
      } else if (!app.styleEl) {
        const styleEl = document.createElement('style');
        styleEl.textContent = app.cssText;
        styleEl.setAttribute(Spgem.OWN, '1');
        (document.head || HTML).appendChild(styleEl);
        app.styleEl = styleEl;
      }
      return cssReady();
    } catch (error) {
      app.cssError = String((error && error.message) || error);
      console.warn('[spgem] estilo', error);
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Marcado de las piezas                                              */
  /* ------------------------------------------------------------------ */

  /* El hijo directo del contenedor que contiene una pieza: es el que
   * participa en la cuadricula. */
  function hostInRoot(node) {
    if (!node || !app.root) return null;
    let current = node;
    while (current && current.parentElement && current.parentElement !== app.root) {
      current = current.parentElement;
    }
    return current && current.parentElement === app.root ? current : null;
  }

  function mark(node, name, value) {
    if (node) node.setAttribute(name, value);
  }

  function markAreas() {
    if (!app.root) return;
    mark(app.root, 'data-spgem-root', '1');
    /* El contenido va primero: si alguna pieza comparte contenedor con el,
     * manda el contenido y las demas se quedan donde estan. */
    const order = ['main', 'banner', 'library', 'right', 'player', 'nav'];
    for (const key of order) {
      const host = hostInRoot(app.parts[key]);
      if (!host || host.hasAttribute('data-spgem-area')) continue;
      host.setAttribute('data-spgem-area', key);
    }
    /* Estas tres se ocultan o se abren como cajon alla donde Spotify las
     * ponga, aunque no cuelguen del contenedor por su cuenta. */
    for (const key of ['player', 'library', 'right']) {
      if (app.parts[key]) mark(app.parts[key], 'data-spgem-part', key);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Barra superior de Spotify                                          */
  /* ------------------------------------------------------------------ */

  const HIDE_TEXT = /(instalar|install|descargar|download|obtener la app|get the app)/;
  const BELL_TEXT = /(notificaci|notification|avisos)/;
  const NAV_TEXT = /^(inicio|home|buscar|search|tu biblioteca|your library)$/;

  function pruneTopBar() {
    const banner = app.parts.banner;
    if (!banner) return;
    for (const node of banner.querySelectorAll('button,a,[role="button"]')) {
      if (Spgem.isOwn(node) || node.hasAttribute('data-spgem-hide')) continue;
      const label = Spgem.norm(Spgem.labelOf(node));
      const text = Spgem.norm((node.textContent || '').trim());
      const all = (label + ' ' + text).trim();
      if (!all) continue;
      const isNav = (label && NAV_TEXT.test(label)) || (text && NAV_TEXT.test(text));
      if (isNav || HIDE_TEXT.test(all) || BELL_TEXT.test(all)) {
        node.setAttribute('data-spgem-hide', '1');
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Reproductor                                                        */
  /* ------------------------------------------------------------------ */

  /* En la version movil no hay barra de reproduccion: la cancion vive en el
   * reproductor pequeno, encima de la barra inferior. */
  function mobilePlayerScope() {
    if (!app.mobile) return null;
    const tabs = document.querySelector('[data-spgemm="tabs"]');
    const floor = tabs ? tabs.getBoundingClientRect().top : window.innerHeight;
    let best = null;
    let bestBottom = 0;
    for (const link of Spgem.scan('a[href*="/track/"]')) {
      if (Spgem.isOwn(link)) continue;
      let host = link.parentElement;
      for (let depth = 0; host && depth < 6; depth += 1) {
        const box = host.getBoundingClientRect();
        if (box.height > 30 && box.height < 130 && box.bottom <= floor + 28 && box.top > 0) break;
        host = host.parentElement;
      }
      if (!host || host === document.body) continue;
      const box = host.getBoundingClientRect();
      if (box.bottom > bestBottom) {
        best = host;
        bestBottom = box.bottom;
      }
    }
    return best;
  }

  const playerScope = () =>
    app.parts.player ||
    mobilePlayerScope() ||
    document.querySelector('[data-testid="now-playing-widget"]') ||
    null;

  /* El control de progreso, nunca el del volumen: en la barra de Spotify
   * los dos son deslizadores y el primero del DOM no siempre es el bueno. */
  function findRange() {
    const scope = playerScope();
    if (!scope) return null;
    const direct = scope.querySelector(
      '[data-testid="playback-progressbar"] input[type="range"],' +
        '[data-testid="playback-progressbar"] [role="slider"],' +
        '[data-testid="progress-bar"] input[type="range"],' +
        '[data-testid="progress-bar"] [role="slider"],' +
        '[data-testid*="progress"] input[type="range"],' +
        '[data-testid*="progress"] [role="slider"]'
    );
    if (direct) return direct;
    for (const node of scope.querySelectorAll('input[type="range"], [role="slider"]')) {
      const hint = Spgem.norm(
        (node.getAttribute('data-testid') || '') +
          ' ' +
          (node.getAttribute('aria-label') || '') +
          ' ' +
          (node.getAttribute('name') || '')
      );
      if (hint.indexOf('volumen') !== -1 || hint.indexOf('volume') !== -1) continue;
      return node;
    }
    return null;
  }

  function rangeValues(range) {
    if (!range) return null;
    const raw = (name, fallback) => {
      const value = range.getAttribute(name);
      if (value !== null && value !== '') return Number(value);
      return fallback;
    };
    let now = raw('aria-valuenow', Number(range.value));
    let max = raw('aria-valuemax', Number(range.max));
    if (!Number.isFinite(now) || !Number.isFinite(max) || max <= 0) return null;
    /* Spotify suele dar milisegundos en el control nativo. */
    if (max > 15000) {
      now /= 1000;
      max /= 1000;
    }
    return { now, max };
  }

  function readPlayer() {
    const scope = playerScope();
    const track = app.track;
    if (!scope) return;

    let cover = '';
    const image = scope.querySelector('img');
    if (image && (image.currentSrc || image.src)) cover = image.currentSrc || image.src;
    if (!cover) {
      for (const node of scope.querySelectorAll('[style*="background-image"]')) {
        const match = /url\(["']?([^"')]+)["']?\)/.exec(node.getAttribute('style') || '');
        if (match) {
          cover = match[1];
          break;
        }
      }
    }

    const titleNode = scope.querySelector(
      '[data-testid="context-item-link"],[data-testid="context-item-info-title"],' +
        '[data-testid="nowplaying-track-link"],a[href*="/track/"]'
    );
    const artistNode = scope.querySelector(
      '[data-testid="context-item-info-artist"],[data-testid="context-item-info-artists"],a[href*="/artist/"]'
    );
    const title = titleNode ? (titleNode.textContent || '').trim() : '';
    const artist = artistNode ? (artistNode.textContent || '').trim() : '';
    const playing = !!Spgem.findButton(['pausa', 'pausar', 'pause'], scope);

    let pct = null;
    let cur = null;
    let dur = null;
    const values = rangeValues(findRange());
    if (values) {
      pct = Math.max(0, Math.min(100, (values.now / values.max) * 100));
      cur = values.now;
      dur = values.max;
    }

    if (
      title !== track.title ||
      artist !== track.artist ||
      cover !== track.cover ||
      playing !== track.playing
    ) {
      track.title = title;
      track.artist = artist;
      track.cover = cover;
      track.playing = playing;
    }
    track.pct = pct;
    track.cur = cur;
    track.dur = dur;
  }

  /* Tinte del cristal: el color sale del promedio de la portada. Si la imagen
   * es de otro origen y no deja leer sus pixeles, se queda el de fabrica. */
  function applyTint(rgb) {
    HTML.style.setProperty('--spgem-tint', rgb);
  }

  function tintFor(url) {
    if (!url) return;
    const cached = app.tintCache.get(url);
    if (cached) {
      applyTint(cached);
      return;
    }
    if (app.tintCache.size > 40) app.tintCache.clear();

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.addEventListener('error', () => {
      /* sin permiso o sin red: el cristal se queda con el tinte de fabrica */
    });
    image.addEventListener('load', () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 20;
        canvas.height = 20;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.drawImage(image, 0, 0, 20, 20);
        const data = context.getImageData(0, 0, 20, 20).data;
        let red = 0;
        let green = 0;
        let blue = 0;
        let seen = 0;
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 48) continue;
          red += data[index];
          green += data[index + 1];
          blue += data[index + 2];
          seen += 1;
        }
        if (!seen) return;
        /* Se aclara: un tinte oscuro no se ve a traves del vidrio. */
        const rgb = [red, green, blue]
          .map((total) => Math.round(Math.min(255, (total / seen) * 0.8 + 64)))
          .join(', ');
        app.tintCache.set(url, rgb);
        if (app.track.cover === url) applyTint(rgb);
      } catch (error) {
        /* lienzo bloqueado por el origen de la imagen */
      }
    });
    image.src = url;
  }

  function paintTrack() {
    const refs = app.refs;
    const track = app.track;
    if (!refs.art || !refs.title || !refs.artist) return;

    if (track.cover) {
      if (refs.art.getAttribute('src') !== track.cover) refs.art.src = track.cover;
      refs.art.style.display = 'block';
    } else {
      refs.art.removeAttribute('src');
      refs.art.style.display = 'none';
    }

    if (track.cover && track.cover !== app.tintCover) {
      app.tintCover = track.cover;
      tintFor(track.cover);
    }

    const title = track.title || 'Spotify';
    if (refs.title.textContent !== title) refs.title.textContent = title;
    const artist = track.artist || '';
    if (refs.artist.textContent !== artist) refs.artist.textContent = artist;

    if (refs.play && refs.playing !== track.playing) {
      refs.playing = track.playing;
      refs.play.textContent = '';
      refs.play.appendChild(icon(track.playing ? 'pause' : 'play', 22));
    }

    if (refs.fill) {
      const pct = track.pct === null ? 0 : Math.max(0, Math.min(100, track.pct));
      refs.fill.style.width = pct + '%';
    }
  }

  function control(name) {
    const names = {
      play: ['pausar', 'pausa', 'pause', 'reproducir', 'play', 'reanudar', 'resume'],
      prev: ['anterior', 'retroceder', 'previous', 'prev'],
      next: ['siguiente', 'adelantar', 'next'],
    }[name];
    if (!names) return false;
    const scope = playerScope();
    const button = (scope && Spgem.findButton(names, scope)) || (name !== 'play' && Spgem.findButton(names));
    if (!button) return false;
    button.click();
    return true;
  }

  function seek(pct) {
    const range = findRange();
    if (!range || !(range instanceof HTMLInputElement)) return false;
    const max = Number(range.max || range.getAttribute('aria-valuemax'));
    if (!Number.isFinite(max) || max <= 0) return false;
    const value = (max * Math.max(0, Math.min(100, pct))) / 100;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (setter && setter.set) setter.set.call(range, String(value));
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Pestanas y paneles                                                 */
  /* ------------------------------------------------------------------ */

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  function setActiveTab(name) {
    if (!app.refs.tabs) return;
    for (const [key, button] of Object.entries(app.refs.tabs)) {
      button.classList.toggle('is-on', key === name);
    }
    moveLens();
  }

  /* La lente de vidrio se coloca midiendo el boton activo: no depende de
   * anchos fijos ni del tamano del texto. */
  function moveLens() {
    const refs = app.refs;
    if (!refs.lens || !refs.tabsEl) return;
    const active = Object.values(refs.tabs || {}).find((button) => button.classList.contains('is-on'));
    if (!active || refs.lens.offsetParent === null) {
      refs.lens.style.opacity = '0';
      return;
    }
    const box = refs.tabsEl.getBoundingClientRect();
    const spot = active.getBoundingClientRect();
    if (!box.width || !spot.width) return;
    refs.lens.style.width = spot.width + 'px';
    refs.lens.style.transform = 'translateX(' + (spot.left - box.left) + 'px)';
    refs.lens.style.opacity = '1';
  }

  async function goTab(name) {
    if (name === 'library') {
      await toggleLibrary();
      return;
    }
    HTML.removeAttribute('data-spgem-library');
    HTML.removeAttribute('data-spgem-right');
    const names = name === 'home' ? ['inicio', 'home'] : ['buscar', 'search'];
    const button = Spgem.findButton(names, app.parts.banner) || Spgem.findButton(names);
    if (button) button.click();
    setActiveTab(name);
  }

  async function toggleLibrary() {
    const library = app.parts.library;
    if (!library) return false;
    if (HTML.getAttribute('data-spgem-library') === 'open') {
      HTML.removeAttribute('data-spgem-library');
      setActiveTab('');
      return true;
    }
    HTML.setAttribute('data-spgem-library', 'open');
    HTML.removeAttribute('data-spgem-right');
    setActiveTab('library');
    /* Spotify dibuja la biblioteca en iconos hasta que se le pide abrirla. */
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await sleep(attempt === 0 ? 120 : 280);
      if (library.offsetWidth >= 160) break;
      const button =
        Spgem.findButton(['tu biblioteca', 'biblioteca', 'your library', 'library'], app.parts.banner) ||
        Spgem.findButton(['tu biblioteca', 'your library']);
      if (button) button.click();
    }
    return true;
  }

  function toggleRight() {
    if (!app.parts.right) return false;
    if (HTML.getAttribute('data-spgem-right') === 'open') {
      HTML.removeAttribute('data-spgem-right');
      return true;
    }
    HTML.setAttribute('data-spgem-right', 'open');
    HTML.removeAttribute('data-spgem-library');
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Piezas propias                                                     */
  /* ------------------------------------------------------------------ */

  function bottomButton(name, label, size) {
    const button = el('button', { type: 'button', class: 'spgem-icon-btn', 'aria-label': label, title: label }, [
      icon(name, size),
    ]);
    return button;
  }

  function buildPill() {
    if (app.refs.pill) return;

    const art = el('img', { id: 'spgem-art', alt: '' });
    const title = el('div', { id: 'spgem-title', class: 'spgem-title', text: 'Spotify' });
    const artist = el('div', { id: 'spgem-artist', class: 'spgem-artist', text: '' });
    const trackButton = el('button', { type: 'button', id: 'spgem-track', 'aria-label': 'Abrir reproductor' }, [
      art,
      el('div', { id: 'spgem-meta' }, [title, artist]),
    ]);
    trackButton.addEventListener('click', () => {
      if (Spgem.ui) Spgem.ui.openPlayer();
    });

    const prev = bottomButton('prev', 'Anterior', 20);
    const play = bottomButton('play', 'Reproducir o pausar', 22);
    const next = bottomButton('next', 'Siguiente', 20);
    const gear = bottomButton('gear', 'Ajustes', 20);
    play.classList.add('spgem-play');

    prev.addEventListener('click', () => control('prev'));
    play.addEventListener('click', () => control('play'));
    next.addEventListener('click', () => control('next'));
    gear.addEventListener('click', () => {
      if (Spgem.ui) Spgem.ui.openSettings();
    });

    const controls = el('div', { id: 'spgem-controls' }, [prev, play, next, gear]);

    const fill = el('div', { id: 'spgem-progress-fill' });
    const progress = el('div', { id: 'spgem-progress', role: 'button', 'aria-label': 'Progreso' }, [fill]);
    progress.addEventListener('click', (event) => {
      const rect = progress.getBoundingClientRect();
      if (!rect.width) return;
      seek(((event.clientX - rect.left) / rect.width) * 100);
    });

    const player = el('div', { id: 'spgem-player' }, [trackButton, controls, progress]);

    const tabs = el('nav', { id: 'spgem-tabs' });
    const lens = el('div', { id: 'spgem-lens', 'aria-hidden': 'true' });
    tabs.appendChild(lens);
    const tabButtons = {};
    for (const item of [
      { id: 'home', label: 'Inicio', icon: 'home' },
      { id: 'search', label: 'Buscar', icon: 'search' },
      { id: 'library', label: 'Biblioteca', icon: 'library' },
    ]) {
      const button = el('button', { type: 'button', class: 'spgem-tab', 'data-tab': item.id }, [
        icon(item.icon, 21),
        el('span', { text: item.label }),
      ]);
      button.addEventListener('click', () => goTab(item.id));
      tabButtons[item.id] = button;
      tabs.appendChild(button);
    }

    const pill = el('div', { id: 'spgem-pill' }, [player, tabs]);
    document.body.appendChild(pill);

    app.refs = {
      pill,
      art,
      title,
      artist,
      play,
      fill,
      tabs: tabButtons,
      tabsEl: tabs,
      lens,
      playing: false,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Ajustes, medida y ciclo                                            */
  /* ------------------------------------------------------------------ */

  const heights = { top: 0, bottom: 0, tabs: 0 };

  function updateHeights() {
    const pill = app.refs.pill;
    const bottom = pill ? Math.round(pill.offsetHeight) : 0;
    if (bottom > 0 && bottom !== heights.bottom) {
      heights.bottom = bottom;
      HTML.style.setProperty('--spgem-bottom-h', bottom + 'px');
    }
    if (app.mobile) {
      const tabs = document.querySelector('[data-spgemm="tabs"]');
      const tabsH = tabs ? Math.round(tabs.getBoundingClientRect().height) : 0;
      if (tabsH > 0 && tabsH !== heights.tabs) {
        heights.tabs = tabsH;
        HTML.style.setProperty('--spgemm-tabs-h', tabsH + 'px');
      }
    }
    const banner = app.parts.banner;
    const top = banner ? Math.round(banner.offsetHeight) : 0;
    if (top > 0 && top !== heights.top) {
      heights.top = top;
      HTML.style.setProperty('--spgem-top-h', top + 'px');
    }
    moveLens();
  }

  /* Si Spotify no rotula el contenido, se toma el hijo directo mas grande que
   * no sea una pieza conocida: ahi vive la vista principal. */
  function inferMain() {
    if (!app.root || app.parts.main) return;
    const skip = [app.parts.banner, app.parts.player, app.parts.library, app.parts.right];
    let biggest = null;
    let biggestArea = 0;
    for (const kid of app.root.children) {
      if (Spgem.isOwn(kid) || skip.includes(kid)) continue;
      const area = kid.offsetWidth * kid.offsetHeight;
      if (area > biggestArea) {
        biggest = kid;
        biggestArea = area;
      }
    }
    if (biggest) app.parts.main = biggest;
  }

  /* ------------------------------------------------------------------ */
  /* Version movil de Spotify                                           */
  /* ------------------------------------------------------------------ */

  const OPEN_APP_TEXT = /(abrir aplicaci|abrir la app|open app|open spotify|instalar aplicaci|install app|descargar la app|get the app)/;

  function clearMobile() {
    for (const node of document.querySelectorAll('[data-spgemm]')) node.removeAttribute('data-spgemm');
    HTML.classList.remove('spgemm');
  }

  function markMobile(shell) {
    clearMobile();
    HTML.classList.add('spgemm');
    shell.tabs.setAttribute('data-spgemm', 'tabs');
    const top = Spgem.mobileTop();
    if (top && !top.contains(shell.tabs)) top.setAttribute('data-spgemm', 'top');
    const box = shell.tabs.getBoundingClientRect();
    if (box.height) {
      heights.tabs = Math.round(box.height);
      HTML.style.setProperty('--spgemm-tabs-h', heights.tabs + 'px');
    }
  }

  /* En el telefono sobran los carteles de "abrir la app" y de instalarla. */
  function pruneMobilePromos() {
    if (!app.mobile) return;
    for (const node of Spgem.scan('a,button,[role="button"]')) {
      if (Spgem.isOwn(node) || node.hasAttribute('data-spgem-hide')) continue;
      const value = Spgem.norm(((node.textContent || '') + ' ' + Spgem.labelOf(node)).trim());
      if (!value || value.length > 60) continue;
      if (OPEN_APP_TEXT.test(value)) node.setAttribute('data-spgem-hide', '1');
    }
  }

  function refresh() {
    const detected = Spgem.detect();
    if (!detected.root) {
      /* Sin cuadricula de escritorio: puede ser la version movil de Spotify,
       * que ya es una app y solo necesita el cristal. */
      app.root = null;
      app.parts = {};
      const shell = Spgem.mobileShell();
      if (shell && Spgem.settings.value.mode === 'mobile') {
        app.mobile = true;
        markMobile(shell);
        return true;
      }
      if (app.mobile) clearMobile();
      app.mobile = false;
      return false;
    }
    if (app.mobile) {
      clearMobile();
      app.mobile = false;
    }
    /* Si Spotify sustituye el contenedor, el anterior deja de ser cuadricula. */
    if (app.root && app.root !== detected.root) app.root.removeAttribute('data-spgem-root');
    app.root = detected.root;
    app.parts = detected.parts;
    inferMain();
    markAreas();
    /* Sin ninguna pieza marcada no se toca el reparto de Spotify. */
    if (!app.root.querySelector(':scope > [data-spgem-area]')) {
      app.root.removeAttribute('data-spgem-root');
      return false;
    }
    pruneTopBar();
    return true;
  }

  function applySettings() {
    const settings = Spgem.settings.value;
    const mobile = settings.mode === 'mobile';
    HTML.classList.toggle('spgem', mobile);
    HTML.classList.toggle('spgem-solid', settings.style === 'solid');
    HTML.style.setProperty('--spgem-root', (16 * settings.textSize) / 100 + 'px');
    if (app.refs.pill) app.refs.pill.style.display = mobile ? 'flex' : 'none';
    if (!mobile) {
      clearMobile();
      HTML.removeAttribute('data-spgem-library');
      HTML.removeAttribute('data-spgem-right');
      if (Spgem.ui) Spgem.ui.closeAll();
    }
    refresh();
    updateHeights();
    moveLens();
  }

  function tick() {
    if (!app.ready) return;
    if (app.mobile) {
      /* Si Spotify repinta la barra al cambiar de pagina, se vuelve a marcar. */
      if (!document.querySelector('[data-spgemm="tabs"]')) refresh();
    } else if (!app.root || !app.root.isConnected) {
      refresh();
    } else if (app.parts.main && !app.parts.main.isConnected) {
      refresh();
    }
    pruneTopBar();
    pruneMobilePromos();
    readPlayer();
    paintTrack();
    updateHeights();
    const sheet = document.getElementById('spgem-sheet-player');
    if (sheet && sheet.style.display === 'flex' && Spgem.ui) Spgem.ui.paintPlayer();
  }

  function report() {
    const lines = [];
    const settings = Spgem.settings.value;
    lines.push('Spotify Mobile View 8.0');
    lines.push('Vista: ' + settings.mode + ' | cristal: ' + settings.style + ' | texto: ' + settings.textSize + '%');
    lines.push('Pagina: ' + (app.mobile ? 'version movil de Spotify' : 'version de escritorio'));
    lines.push('Hoja de estilo: ' + (cssReady() || app.sheet || app.styleEl ? 'cargada' : 'NO CARGADA') + (app.cssError ? ' (' + app.cssError + ')' : ''));
    lines.push('CSS aplicado: ' + (cssReady() ? 'si' : 'NO'));
    lines.push('Ventana: ' + window.innerWidth + 'x' + window.innerHeight + ' | pantalla: ' + screen.width + 'x' + screen.height);
    lines.push('Tinte: ' + getComputedStyle(HTML).getPropertyValue('--spgem-tint').trim());
    lines.push('Contenedor: ' + (app.root ? 'si, ' + app.root.children.length + ' hijos' : 'NO ENCONTRADO'));
    if (app.root) lines.push('Columnas: ' + getComputedStyle(app.root).gridTemplateColumns);

    const parts = Object.keys(app.parts).map((key) => {
      const node = app.parts[key];
      if (!node) return key + '=NO';
      return key + '=' + Math.round(node.offsetWidth) + 'x' + Math.round(node.offsetHeight) + (node.id ? '#' + node.id : '');
    });
    lines.push('Piezas: ' + parts.join(' '));

    const inv = Spgem.inventory();
    lines.push('');
    lines.push('-- data-testid --');
    for (const [id, count] of inv.testids) lines.push(id + ' x' + count);
    lines.push('');
    lines.push('-- aria-label --');
    for (const [label, count] of inv.labels) lines.push('"' + label + '" x' + count);
    lines.push('');
    lines.push('-- controles --');
    for (const line of inv.controls) lines.push(line);
    return lines.join('\n');
  }

  async function init() {
    if (app.ready) return;
    const styled = await injectStyle();
    if (!styled) {
      /* Sin estilo no se reordena nada: se deja Spotify como estaba y se
       * ofrece el informe para saber por que. */
      app.cssFailed = true;
      const warn = el('button', {
        type: 'button',
        id: 'spgem-warn',
        'aria-label': 'Abrir informe',
        text: 'SP!',
      });
      warn.style.cssText =
        'position:fixed;right:12px;bottom:12px;z-index:2147483000;padding:9px 13px;border:0;border-radius:14px;' +
        'background:#d33;color:#fff;font:600 12px/1 -apple-system,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4);';
      warn.addEventListener('click', () => {
        if (Spgem.ui) Spgem.ui.openSettings();
      });
      document.body.appendChild(warn);
      app.refs.warn = warn;
      app.ready = false;
      return;
    }

    buildPill();
    Spgem.settings.subscribe(applySettings);
    applySettings();
    app.ready = true;
    app.timer = window.setInterval(tick, 1000);
    tick();
  }

  Spgem.layout = {
    init,
    refresh,
    applySettings,
    report,
    control,
    seek,
    toggleRight,
    isReady: () => app.ready,
  };
})();
