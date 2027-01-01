/* Reorganiza Spotify como una sola pieza: barra arriba, contenido a todo el
 * ancho, reproductor y pestanas abajo. Aqui solo se marca y se ordena lo que
 * Spotify ya tiene; el aspecto lo pone style.css. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;
  const { el, icon } = Spgem;

  const CSS_FILE = 'style.css';
  const VERSION = '8.15.0';
  /* Nombre de esta publicacion: la de PC se llama distinto en su manifiesto y
   * el informe debe decirlo, para no confundir los dos ZIP. */
  const EXT_NAME = (() => {
    try {
      return (chrome.runtime.getManifest() || {}).name || 'Spotify Mobile View';
    } catch (error) {
      return 'Spotify Mobile View';
    }
  })();
  const HTML = document.documentElement;
  const TINT_FIXED = '118, 96, 214';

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
    track: { id: '', title: '', artist: '', cover: '', playing: false, pct: null, cur: null, dur: null, sampleAt: 0 },
    tintCover: '',
    tintRgb: '',
    tintCache: new Map(),
    tintPending: new Set(),
    tintFailed: new Set(),
    mode: '',
    on: true,
    deskMarked: false,
    gesturesBound: false,
    pressBound: false,
    keysBound: false,
    playerOpenerBound: false,
    queueOpenerBound: false,
    nativeQueueOpenedByUs: false,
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

  /* Spotify sustituye una pieza sin cambiar el contenedor. El nodo viejo puede
   * quedarse con la marca de la vuelta anterior y abrir un segundo cajon vacio
   * encima del nuevo, que era una de las formas de "la biblioteca no se ve".
   * Se quitan las marcas que no son de las piezas de esta vuelta. */
  function clearStale() {
    for (const key of ['main', 'banner', 'library', 'right', 'player', 'nav']) {
      const part = app.parts[key];
      /* Sin pieza nueva no se toca la marca vieja: quitarla dejaria al
       * descubierto una barra de Spotify. Solo se limpia lo que Spotify ya
       * reemplazo. */
      if (!part) continue;
      const host = hostInRoot(part);
      /* Cada marca se limpia por su cuenta: un nodo que fue el cajon entero en
       * la vuelta anterior tiene que soltarlo aunque hoy resulte ser la zona
       * del contenido. Antes se conservaba por ser el host de la pieza nueva y
       * se quedaba tapando la pagina. */
      if (host) {
        for (const node of document.querySelectorAll('[data-spgem-area="' + key + '"]')) {
          if (node !== host) node.removeAttribute('data-spgem-area');
        }
      }
      for (const node of document.querySelectorAll('[data-spgem-part="' + key + '"]')) {
        if (node !== part) node.removeAttribute('data-spgem-part');
      }
    }
  }

  function markAreas() {
    if (!app.root) return;
    mark(app.root, 'data-spgem-root', '1');
    clearStale();
    relaxAncestors();
    /* El contenido va primero: si alguna pieza comparte contenedor con el,
     * manda el contenido y las demas se quedan donde estan. */
    const order = ['main', 'banner', 'library', 'right', 'player', 'nav'];
    for (const key of order) {
      const host = hostInRoot(app.parts[key]);
      if (!host || host.hasAttribute('data-spgem-area')) continue;
      host.setAttribute('data-spgem-area', key);
    }
    /* Estas tres se ocultan o se abren como cajon alla donde Spotify las
     * ponga. Si la pieza ya es la zona con sitio propio no se marca otra vez:
     * dos cajas fijas con la misma geometria se tapaban entre si. */
    for (const key of ['player', 'library', 'right']) {
      const node = app.parts[key];
      if (!node) continue;
      /* Una pieza que envuelve al contenido no se abre como cajon: taparia la
       * pagina entera. Paso justo cuando la biblioteca se resolvio al
       * contenedor de la aplicacion y no a la columna de la lista. */
      if (app.parts.main && node !== app.parts.main && node.contains(app.parts.main)) continue;
      const host = hostInRoot(node);
      if (host && host.getAttribute('data-spgem-area') === key) continue;
      mark(node, 'data-spgem-part', key);
    }
  }

  /* Spotify se prepara para un monitor y pone un ancho minimo de escritorio
   * (800 px) en algun contenedor de arriba. En un telefono eso ensancha el
   * `body` y deja la pagina mas ancha que la ventana: el informe lo delataba con
   * `body 800/800`. Se suelta ese minimo en la cadena de padres de la
   * cuadricula, que es la unica que la extension conoce. */
  const relaxed = [];

  function relaxAncestors() {
    if (!app.root || !app.root.parentElement) return;
    let node = app.root.parentElement;
    while (node && node !== document.documentElement) {
      /* `min-width` en linea solo se toca una vez: se deja el estilo que traia
       * Spotify para los demas y se apunta el valor para devolverlo. */
      if (node !== document.body && !node.getAttribute(Spgem.OWN) && node.style.minWidth === '') {
        relaxed.push({ node, before: node.style.minWidth });
        node.style.setProperty('min-width', '0', 'important');
      }
      node = node.parentElement;
    }
  }

  function unrelax() {
    for (const item of relaxed) {
      if (!item.node) continue;
      item.node.style.removeProperty('min-width');
      if (item.before) item.node.style.setProperty('min-width', item.before);
    }
    relaxed.length = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Barra superior de Spotify                                          */
  /* ------------------------------------------------------------------ */

  const HIDE_TEXT = /(instalar|install|descargar|download|obtener la app|get the app)/;
  const BELL_TEXT = /(notificaci|notification|avisos|amigos|friends|actividad)/;
  const NAV_TEXT = /^(inicio|home|buscar|search|tu biblioteca|your library|explorar|browse|novedades|whats new)$/;

  /* Cada boton se mira una sola vez: leer la etiqueta y el texto de todos los
   * botones de la pagina en cada latido era el gasto mas grande. */
  let pruneHistory = new WeakSet();
  let pruneFullAt = 0;

  function pruneNode(node, inBanner) {
    if (pruneHistory.has(node) || Spgem.isOwn(node)) return;
    /* El buscador no se oculta nunca: es la puerta al campo de Spotify. */
    const own = node.getAttribute ? node.getAttribute('data-testid') || '' : '';
    if (own === 'search-icon' || own === 'search-input' || own === 'clear-button') return;
    const label = Spgem.norm(Spgem.labelOf(node));
    const text = Spgem.norm((node.textContent || '').trim());
    const all = (label + ' ' + text).trim();
    if (!all) return;
    pruneHistory.add(node);
    const isNav = (label && NAV_TEXT.test(label)) || (text && NAV_TEXT.test(text));
    if (!isNav && !HIDE_TEXT.test(all) && !BELL_TEXT.test(all)) return;
    /* "Buscar" o "Inicio" tambien existen en el contenido: fuera de la barra
     * solo se quitan pegados al borde de arriba. La medida va despues de la
     * prueba de texto, que es la que casi siempre descarta el nodo. */
    if (!inBanner && node.getBoundingClientRect().top > 120) return;
    node.setAttribute('data-spgem-hide', '1');
  }

  function pruneTopBar() {
    if (!isMobileView()) return;
    Spgem.stats.prune += 1;
    /* Sin la barra marcada por Spotify, se buscan los mismos botones solo en
     * la franja de arriba de la pantalla. */
    const banner = app.parts.banner;
    if (banner) {
      for (const node of banner.querySelectorAll('button,a,[role="button"]')) pruneNode(node, true);
      return;
    }
    const now = Date.now();
    if (now - pruneFullAt < 2500) return;
    pruneFullAt = now;
    const scope = app.root || document;
    for (const node of scope.querySelectorAll('button,a,[role="button"]')) pruneNode(node, false);
  }

  /* ------------------------------------------------------------------ */
  /* Reproductor                                                        */
  /* ------------------------------------------------------------------ */

  /* La barra del reproductor tambien cambia de nodo con la pagina ya montada.
   * La pieza marcada solo se usa si sigue en el documento; si no, se busca la
   * barra viva. Sin esto la caratula de la capsula se quedaba vacia hasta
   * recargar: se leia la imagen de un nodo que Spotify ya habia tirado. */
  let playerFallback = null;

  const playerScope = () => {
    const part = app.parts.player;
    if (part && part.isConnected) return part;
    if (playerFallback && playerFallback.isConnected) return playerFallback;
    playerFallback = null;
    for (const node of Spgem.scan('[data-testid="now-playing-bar"],[data-testid="now-playing-widget"]')) {
      if (Spgem.isOwn(node)) continue;
      playerFallback = node;
      break;
    }
    return playerFallback;
  };

  /* Direccion de imagen utilizable: Spotify deja a veces solo el srcset, y un
   * src vacio devuelve la direccion de la pagina. */
  function coverUrl(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    if (/^(data:|blob:)/.test(text)) return text;
    if (!/^(https?:)?\/\//.test(text) && text.charAt(0) !== '/') return '';
    try {
      return new URL(text, window.location.href).href;
    } catch (error) {
      return '';
    }
  }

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
    /* Primero la caratula por su nombre de prueba: la barra de Spotify puede
     * traer otro icono antes que ella. */
    const image =
      scope.querySelector('[data-testid="cover-art-image"] img, img[data-testid="cover-art-image"]') ||
      scope.querySelector('img');
    if (image) cover = coverUrl(image.currentSrc) || coverUrl(image.getAttribute('src'));
    /* En la primera carga Spotify puede dejar solo el srcset: se toma su
     * primera direccion. */
    if (!cover && image) {
      const set = (image.getAttribute('srcset') || '').trim();
      if (set) cover = coverUrl(set.split(',')[0].trim().split(/\s+/)[0]);
    }
    if (!cover) {
      for (const node of scope.querySelectorAll('[style*="background-image"]')) {
        const match = /url\(["']?([^"')]+)["']?\)/.exec(node.getAttribute('style') || '');
        if (!match) continue;
        cover = coverUrl(match[1]);
        if (cover) break;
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
    let id = '';
    const trackLink = scope.querySelector('a[href*="/track/"]') || (titleNode && titleNode.href ? titleNode : null);
    if (trackLink && trackLink.href) {
      try {
        const match = new URL(trackLink.href, window.location.href).pathname.match(/\/track\/([^/]+)/);
        id = match ? match[1] : '';
      } catch (error) { id = ''; }
    }
    const playing = /pausa|pause/.test(Spgem.norm(Spgem.labelOf(Spgem.playButton())));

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
      id !== track.id ||
      cover !== track.cover ||
      playing !== track.playing
    ) {
      track.title = title;
      track.artist = artist;
      track.id = id;
      track.cover = cover;
      track.playing = playing;
    }
    track.pct = pct;
    track.cur = cur;
    track.dur = dur;
    track.sampleAt = cur !== null && dur !== null ? performance.now() : 0;
  }

  let progressFrame = 0;

  function progressPercent() {
    const track = app.track;
    if (Number.isFinite(track.cur) && Number.isFinite(track.dur) && track.dur > 0) {
      const elapsed = track.playing && track.sampleAt
        ? Math.min(2.4, Math.max(0, (performance.now() - track.sampleAt) / 1000))
        : 0;
      return Math.max(0, Math.min(100, ((track.cur + elapsed) / track.dur) * 100));
    }
    return Number.isFinite(track.pct) ? Math.max(0, Math.min(100, track.pct)) : 0;
  }

  function shouldAnimateProgress() {
    if ((!isMobileView() && !playerOpen()) || !app.track.playing || !app.track.sampleAt) return false;
    if (Spgem.settings.value.motion === false) return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function paintProgressFrame() {
    const scale = progressPercent() / 100;
    const value = 'scaleX(' + scale + ')';
    if (app.refs.fill && app.refs.fill.style.transform !== value) app.refs.fill.style.transform = value;
    if (Spgem.ui && Spgem.ui.paintPlayerProgress) Spgem.ui.paintPlayerProgress();
  }

  function animateProgress() {
    progressFrame = 0;
    paintProgressFrame();
    if (shouldAnimateProgress()) progressFrame = window.requestAnimationFrame(animateProgress);
  }

  function paintProgress() {
    paintProgressFrame();
    if (!shouldAnimateProgress()) {
      if (progressFrame) window.cancelAnimationFrame(progressFrame);
      progressFrame = 0;
    } else if (!progressFrame) {
      progressFrame = window.requestAnimationFrame(animateProgress);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Explorador local de canciones                                       */
  /* ------------------------------------------------------------------ */

  const explorer = { wrap: null, toggle: null, body: null, search: null, min: null, max: null, summary: null, results: null, actionStatus: null, title: null, hint: null, clear: null, rows: [], signature: '', short: '', playlistName: '', held: false, heldTop: 0, scrollEl: null, onScroll: null };
  const explorerRowIds = new WeakMap();
  let explorerRowId = 0;

  function explorerPage() {
    const path = window.location.pathname.replace(/\/+$/, '');
    return /^\/playlist\/[a-zA-Z0-9]+$/.test(path) || path === '/collection/tracks';
  }

  function findScrollable(root) {
    if (!root) return null;
    const known = root.matches && root.matches('.main-view-container__scroll-node, [data-overflow-y="true"]')
      ? root
      : root.querySelector && root.querySelector('.main-view-container__scroll-node, [data-overflow-y="true"], [data-testid="main-view-container"]');
    if (known && known.isConnected && known.scrollHeight > known.clientHeight + 2) return known;
    if (root.scrollHeight > root.clientHeight + 2) return root;
    const stack = Array.from(root.children || []);
    let seen = 0;
    while (stack.length && seen < 90) {
      const node = stack.shift();
      seen += 1;
      if (!node || Spgem.isOwn(node)) continue;
      const style = getComputedStyle(node);
      if (/(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2) return node;
      for (const child of Array.from(node.children).slice(0, 8)) stack.push(child);
    }
    return known || root;
  }

  function mainScroller() {
    if (!app.root) return findScrollable(app.parts.main);
    const area = app.root.querySelector(':scope > [data-spgem-area="main"]');
    return area && (area.firstElementChild || area);
  }

  function explorerPlaylistTitle() {
    const main = app.parts.main;
    if (!main) return '';
    const heading = main.querySelector(
      '[data-testid="entity-header"] h1, [data-testid="playlist-page"] h1, [data-testid="collection-tracks-page"] h1, h1'
    );
    return heading ? (heading.textContent || '').trim() : '';
  }

  function explorerTracklist(main) {
    if (!main) return null;
    return main.querySelector(
      '[data-testid="playlist-tracklist"], [data-testid="collection-tracklist"], [data-testid="tracklist"]'
    );
  }

  function disconnectExplorerScroll() {
    if (explorer.scrollEl && explorer.onScroll) {
      explorer.scrollEl.removeEventListener('scroll', explorer.onScroll);
    }
    explorer.scrollEl = null;
    explorer.onScroll = null;
  }

  function bindExplorerScroll(scroller) {
    if (explorer.scrollEl === scroller) return;
    if (explorer.scrollEl && explorer.onScroll) {
      explorer.scrollEl.removeEventListener('scroll', explorer.onScroll);
    }
    explorer.scrollEl = scroller || null;
    explorer.onScroll = null;
    if (!scroller) return;
    explorer.onScroll = () => updateExplorerCompact();
    scroller.addEventListener('scroll', explorer.onScroll, { passive: true });
  }

  function setExplorerCompact(compact) {
    if (!explorer.wrap) return;
    explorer.wrap.classList.toggle('is-compact', compact);
    if (explorer.toggle && explorer.body) {
      explorer.toggle.setAttribute('aria-expanded', !compact && !explorer.body.hidden ? 'true' : 'false');
    }
    updateExplorerHeader();
  }

  function updateExplorerHeader() {
    if (!explorer.wrap || !explorer.title || !explorer.hint) return;
    const compact = explorer.wrap.classList.contains('is-compact');
    const name = explorer.playlistName;
    const title = compact && name ? name : 'Explorar canciones';
    if (explorer.title.textContent !== title) explorer.title.textContent = title;
    const hint = compact ? explorer.short || 'Solo canciones cargadas' : 'Solo canciones cargadas';
    if (explorer.hint.textContent !== hint) explorer.hint.textContent = hint;
  }

  function updateExplorerCompact() {
    if (!explorer.wrap || !explorer.scrollEl) return;
    const top = explorer.scrollEl.scrollTop;
    if (top <= 72) {
      explorer.held = false;
      setExplorerCompact(false);
      return;
    }
    const active = document.activeElement;
    const typing = active === explorer.search || active === explorer.min || active === explorer.max;
    if (typing) {
      setExplorerCompact(false);
      return;
    }
    if (explorer.body && explorer.body.contains(active)) {
      try { explorer.toggle.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
    }
    if (explorer.held) {
      if (Math.abs(top - explorer.heldTop) < 18) {
        setExplorerCompact(false);
        return;
      }
      explorer.held = false;
    }
    setExplorerCompact(true);
  }

  function durationSeconds(text) {
    const match = /(\d{1,3}:\d{2}(?::\d{2})?)/.exec(String(text || ''));
    if (!match) return null;
    const parts = match[1].split(':').map(Number);
    if (parts[parts.length - 1] >= 60 || (parts.length === 3 && parts[1] >= 60)) return null;
    return parts.reduce((total, part) => total * 60 + part, 0);
  }

  function rowTrackData(row) {
    const titleLink = row.querySelector('a[href*="/track/"]');
    const titleNode = titleLink || row.querySelector('[data-testid*="tracklist-row-title" i]');
    const title = titleNode ? (titleNode.textContent || '').trim() : '';
    const artists = Array.from(row.querySelectorAll('a[href*="/artist/"]'))
      .map((node) => (node.textContent || '').trim())
      .filter(Boolean);
    const artistNode = row.querySelector('[data-testid*="tracklist-row-artist" i]');
    const artist = artists.length ? Array.from(new Set(artists)).join(', ') : artistNode ? (artistNode.textContent || '').trim() : '';
    let seconds = null;
    for (const node of row.querySelectorAll(
      '[data-testid*="duration" i], [aria-label*="duration" i], [aria-label*="duración" i]'
    )) {
      seconds = durationSeconds((node.getAttribute('aria-label') || '') + ' ' + (node.textContent || ''));
      if (seconds !== null) break;
    }
    if (seconds === null) {
      const cells = Array.from(row.querySelectorAll('[role="gridcell"]'));
      for (let index = cells.length - 1; index >= 0; index -= 1) {
        const value = (cells[index].textContent || '').trim();
        if (!/^\d{1,3}:\d{2}(?::\d{2})?$/.test(value)) continue;
        seconds = durationSeconds(value);
        if (seconds !== null) break;
      }
    }
    let id = '';
    if (titleLink) {
      try {
        const match = new URL(titleLink.href, window.location.href).pathname.match(/\/track\/([^/]+)/);
        id = match ? match[1] : '';
      } catch (error) { id = ''; }
    }
    let token = explorerRowIds.get(row);
    if (!token) { token = ++explorerRowId; explorerRowIds.set(row, token); }
    let cover = '';
    const image = row.querySelector('img');
    if (image) {
      cover = coverUrl(image.currentSrc) || coverUrl(image.getAttribute('src')) || '';
      if (!cover) {
        const set = (image.getAttribute('srcset') || '').trim();
        if (set) cover = coverUrl(set.split(',')[0].trim().split(/\s+/)[0]);
      }
    }
    return { row, id, token, title, artist, seconds, cover, key: title + '\n' + artist };
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '—';
    const total = Math.round(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const rest = total % 60;
    const pad = (value) => String(value).padStart(2, '0');
    return hours ? hours + ':' + pad(minutes) + ':' + pad(rest) : minutes + ':' + pad(rest);
  }

  function buildExplorer() {
    if (explorer.wrap) return;
    const title = el('span', { class: 'spgem-explorer-title', text: 'Explorar canciones' });
    const hint = el('span', { class: 'spgem-explorer-hint', text: 'Solo canciones cargadas' });
    const heading = el('span', { class: 'spgem-explorer-heading' }, [title, hint]);
    const count = el('span', { class: 'spgem-explorer-count', text: '0' });
    const toggle = el('button', { type: 'button', class: 'spgem-explorer-toggle', 'aria-expanded': 'false' }, [
      icon('search', 18), heading, count,
    ]);
    const search = el('input', { type: 'search', class: 'spgem-explorer-search', placeholder: 'Buscar por título o artista', 'aria-label': 'Buscar por título o artista' });
    const min = el('input', { type: 'number', class: 'spgem-explorer-duration', min: '0', step: '0.5', inputmode: 'decimal', placeholder: 'Sin mín.', 'aria-label': 'Duración mínima en minutos' });
    const max = el('input', { type: 'number', class: 'spgem-explorer-duration', min: '0', step: '0.5', inputmode: 'decimal', placeholder: 'Sin máx.', 'aria-label': 'Duración máxima en minutos' });
    const filters = el('div', { class: 'spgem-explorer-filters' }, [
      el('label', { class: 'spgem-explorer-bound' }, [el('span', { text: 'Mín. min' }), min]),
      el('label', { class: 'spgem-explorer-bound' }, [el('span', { text: 'Máx. min' }), max]),
    ]);
    const summary = el('div', { class: 'spgem-explorer-summary', 'aria-live': 'polite' });
    const clear = el('button', { type: 'button', class: 'spgem-explorer-clear', text: 'Limpiar filtros', 'aria-label': 'Limpiar búsqueda y límites de duración' });
    clear.disabled = true;
    const toolbar = el('div', { class: 'spgem-explorer-toolbar' }, [summary, clear]);
    const scope = el('div', { class: 'spgem-explorer-scope', text: 'Solo se incluyen las canciones que Spotify ya cargó. Desplázate por la lista para cargar más.' });
    const results = el('div', { class: 'spgem-explorer-results' });
    const actionStatus = el('div', { class: 'spgem-explorer-status', 'aria-live': 'polite' });
    const body = el('div', { class: 'spgem-explorer-body', hidden: true }, [search, filters, toolbar, scope, results, actionStatus]);
    const wrap = el('section', { id: 'spgem-explorer', class: 'spgem-explorer', 'aria-label': 'Explorador de canciones de la lista' }, [toggle, body]);

    const setOpen = (open, hold) => {
      explorer.body.hidden = !open;
      explorer.wrap.classList.toggle('is-open', open);
      if (open) {
        explorer.held = !!hold;
        explorer.heldTop = explorer.scrollEl ? explorer.scrollEl.scrollTop : 0;
      } else {
        explorer.held = false;
      }
      setExplorerCompact(false);
      if (explorer.scrollEl) updateExplorerCompact();
    };
    toggle.addEventListener('click', () => {
      const open = explorer.body.hidden || explorer.wrap.classList.contains('is-compact');
      setOpen(open, open);
    });
    for (const input of [search, min, max]) input.addEventListener('input', refreshExplorerRows);
    clear.addEventListener('click', () => {
      explorer.search.value = '';
      explorer.min.value = '';
      explorer.max.value = '';
      explorer.signature = '';
      refreshExplorerRows();
      if (!explorer.body.hidden) {
        try { explorer.search.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
      }
    });

    explorer.wrap = wrap;
    explorer.toggle = toggle;
    explorer.body = body;
    explorer.search = search;
    explorer.min = min;
    explorer.max = max;
    explorer.summary = summary;
    explorer.results = results;
    explorer.actionStatus = actionStatus;
    explorer.title = title;
    explorer.hint = hint;
    explorer.clear = clear;
  }

  function visibleMenuItem(kind) {
    const candidates = Spgem.scan('[role="menuitem"]');
    const menus = Spgem.scan('[role="menu"], [data-testid*="context-menu" i]');
    for (const menu of menus) {
      if (!Spgem.isOwn(menu)) candidates.push(...menu.querySelectorAll('[role="menuitem"], [role="button"], button'));
    }
    for (const node of new Set(candidates)) {
      if (Spgem.isOwn(node) || !node.isConnected || !node.getClientRects().length) continue;
      const menu = node.closest('[role="menu"], [data-testid*="context-menu" i]');
      if (!menu && node.getAttribute('role') !== 'menuitem') continue;
      const label = Spgem.norm(Spgem.labelOf(node) + ' ' + (node.textContent || ''));
      if (kind === 'next' && /(reproducir a continuacion|play next|put next)/.test(label)) return node;
      if (kind === 'queue' && /(anadir a la cola|add to queue)/.test(label)) return node;
    }
    return null;
  }

  async function playNextFromRow(item) {
    if (!item || !item.row || !item.row.isConnected) return 'La canción ya no está cargada en la lista.';
    const trigger = item.row.querySelector(
      '[data-testid="more-button"], [data-testid*="context-menu-button" i], button[aria-label*="opciones" i], button[aria-label*="options" i]'
    );
    if (!trigger) return 'Spotify no expone el menú de opciones de esta canción.';
    trigger.click();
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const nextItem = visibleMenuItem('next');
      if (nextItem) {
        nextItem.click();
        return 'Spotify aceptó «Reproducir a continuación» para ' + item.title + '.';
      }
      await new Promise((resolve) => window.setTimeout(resolve, 75));
    }
    const queueItem = visibleMenuItem('queue');
    if (queueItem) {
      queueItem.click();
      return 'Spotify solo ofreció «Añadir a la cola»: ' + item.title + ' se añadió al final, no como siguiente.';
    }
    return 'Spotify no mostró «Reproducir a continuación» ni «Añadir a la cola».';
  }

  function selectExplorerRow(item) {
    if (!item.row || !item.row.isConnected) {
      explorer.actionStatus.textContent = 'La canción dejó de estar cargada; desplázate por la lista para volver a cargarla.';
      return;
    }
    for (const row of app.parts.main.querySelectorAll('[data-spgem-explorer-highlight]')) row.removeAttribute('data-spgem-explorer-highlight');
    item.row.setAttribute('data-spgem-explorer-highlight', '1');
    const reduced = Spgem.settings.value.motion === false || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    item.row.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    window.setTimeout(() => item.row && item.row.removeAttribute('data-spgem-explorer-highlight'), 1800);
  }

  function durationBound(input) {
    const raw = String(input.value || '').trim();
    if (!raw) return null;
    const minutes = Number(raw);
    if (!Number.isFinite(minutes) || minutes < 0) return null;
    return minutes * 60;
  }

  function refreshExplorerRows() {
    if (!explorer.wrap) return;
    explorer.playlistName = explorerPlaylistTitle();
    const main = app.parts.main;
    const rows = main && main.isConnected ? Array.from(main.querySelectorAll('[data-testid="tracklist-row"]')) : [];
    const items = rows.map(rowTrackData).filter((item) => item.title);
    explorer.rows = items;
    const query = Spgem.norm(explorer.search.value.trim());
    const min = durationBound(explorer.min);
    const max = durationBound(explorer.max);
    const hasFilters = !!(query || explorer.min.value.trim() !== '' || explorer.max.value.trim() !== '');
    if (explorer.clear) explorer.clear.disabled = !hasFilters;
    const matches = items.filter((item) => {
      if (query && Spgem.norm(item.title + ' ' + item.artist).indexOf(query) === -1) return false;
      if ((min !== null || max !== null) && item.seconds === null) return false;
      if (min !== null && item.seconds < min) return false;
      if (max !== null && item.seconds > max) return false;
      return true;
    });
    let seconds = 0;
    let timed = 0;
    for (const item of matches) if (item.seconds !== null) { seconds += item.seconds; timed += 1; }
    const count = String(matches.length);
    const countNode = explorer.toggle.querySelector('.spgem-explorer-count');
    if (countNode.textContent !== count) countNode.textContent = count;
    let summary;
    if (!items.length) {
      summary = 'Spotify todavía no ha cargado canciones de esta lista.';
    } else if (!matches.length) {
      summary = '0 resultados de ' + items.length + (items.length === 1 ? ' canción cargada.' : ' canciones cargadas.');
    } else {
      summary = matches.length + (matches.length === 1 ? ' resultado' : ' resultados') +
        ' de ' + items.length + (items.length === 1 ? ' canción cargada' : ' canciones cargadas') + ' · ';
      if (timed) {
        summary += formatDuration(seconds) + ' en total';
        if (timed < matches.length) summary += ' · duración calculada en ' + timed + ' de ' + matches.length;
      } else {
        summary += 'duración no disponible';
      }
    }
    if (explorer.summary.textContent !== summary) explorer.summary.textContent = summary;
    if (!items.length) {
      explorer.short = 'Sin canciones cargadas';
    } else if (!matches.length) {
      explorer.short = 'Sin resultados';
    } else {
      explorer.short = matches.length + (matches.length === 1 ? ' resultado' : ' resultados') +
        (hasFilters ? ' con filtros' : '') + (timed ? ' · ' + formatDuration(seconds) : '');
    }
    updateExplorerHeader();

    const signature = matches.map((item) => item.token + ':' + item.id + ':' + item.title + ':' + item.artist + ':' + item.seconds).join('|');
    if (signature === explorer.signature) return;
    explorer.signature = signature;
    explorer.results.textContent = '';
    if (!matches.length) {
      const emptyText = items.length
        ? (hasFilters ? 'Ninguna canción cargada coincide con los filtros.' : 'No hay canciones cargadas que mostrar.')
        : 'Spotify todavía no ha cargado canciones de esta lista.';
      explorer.results.appendChild(el('div', { class: 'spgem-explorer-empty', text: emptyText }));
      return;
    }
    const shown = matches.slice(0, 120);
    if (matches.length > shown.length) {
      explorer.results.appendChild(el('div', { class: 'spgem-explorer-empty', text: 'Mostrando las primeras ' + shown.length + ' de ' + matches.length + ' coincidencias; afina la búsqueda para reducir la lista.' }));
    }
    for (const item of shown) {
      const open = el('button', { type: 'button', class: 'spgem-explorer-track', 'aria-label': 'Ir a ' + item.title + (item.artist ? ' de ' + item.artist : '') }, [
        el('span', { class: 'spgem-explorer-track-title', text: item.title }),
        el('span', { class: 'spgem-explorer-track-meta', text: item.artist || 'Artista desconocido' }),
      ]);
      open.addEventListener('click', () => selectExplorerRow(item));
      const time = el('span', { class: 'spgem-explorer-track-time', text: formatDuration(item.seconds) });
      const next = el('button', { type: 'button', class: 'spgem-explorer-next', text: 'Siguiente', 'aria-label': 'Reproducir ' + item.title + ' a continuación' });
      next.addEventListener('click', async () => {
        explorer.actionStatus.textContent = 'Consultando las opciones nativas de Spotify…';
        try { explorer.actionStatus.textContent = await playNextFromRow(item); }
        catch (error) { explorer.actionStatus.textContent = 'No se pudo usar el menú de Spotify para esta canción.'; }
      });
      explorer.results.appendChild(el('div', { class: 'spgem-explorer-result' }, [open, time, next]));
    }
  }

  function placeExplorer(main, scroller) {
    const tracklist = explorerTracklist(main);
    if (tracklist && tracklist.parentElement && !Spgem.isOwn(tracklist)) {
      const follows = explorer.wrap.parentElement === tracklist.parentElement &&
        (explorer.wrap.compareDocumentPosition(tracklist) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (!follows) tracklist.parentElement.insertBefore(explorer.wrap, tracklist);
      return;
    }
    const header = main.querySelector('[data-testid="entity-header"], .main-entityHeader-headerContainer');
    if (header && header.parentElement) {
      const follows = explorer.wrap.parentElement === header.parentElement &&
        (header.compareDocumentPosition(explorer.wrap) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (!follows) header.parentElement.insertBefore(explorer.wrap, header.nextSibling);
      return;
    }
    if (explorer.wrap.parentElement !== scroller) scroller.insertBefore(explorer.wrap, scroller.firstChild);
  }

  /* La cabecera de la lista: la caratula y el titulo grande («Tus me gusta»).
   * Se busca por su nombre de prueba y, si Spotify lo cambia, por el `h1` que
   * dibuja en la misma zona. */
  function explorerHeader(scroller) {
    const cover = scroller.querySelector('[data-testid="cover-art-image"]');
    if (cover) return cover;
    return scroller.querySelector('h1');
  }

  /* El bloque entero de la cabecera: el ancestro mas alto que ya no lleva
   * dentro la lista de canciones. Con la cabecera al lado de la lista, el
   * bloque es ella y el panel queda entre las dos. Con la lista DENTRO de la
   * seccion de la cabecera (`playlist-tracklist` envuelve la caratula y el
   * titulo), el bloque se para justo antes de las filas. Antes se ponia
   * siempre antes de esa seccion, asi que las filas con «Siguiente» salian
   * encima de «Tus me gusta»: era el fallo que seguia saliendo. */
  function explorerHeaderBlock(header, scroller, tracklist) {
    let block = header;
    while (block.parentElement && block.parentElement !== scroller) {
      const parent = block.parentElement;
      if (parent === tracklist) break;
      if (tracklist && parent.contains(tracklist)) break;
      block = parent;
    }
    return block;
  }

  function explorerPlacement(scroller) {
    const tracklist = scroller.querySelector('[data-testid="playlist-tracklist"], [data-testid="tracklist"]');
    /* Primero se ancla en la cabecera: el explorador va detras de ella, nunca
     * antes. La barra de acciones sirve de ancla igual, porque vive en la
     * misma cabecera. */
    const header = explorerHeader(scroller) ||
      scroller.querySelector('[data-testid="playlist-toolbar"], [data-testid="action-bar-row"]');
    if (header) {
      const block = explorerHeaderBlock(header, scroller, tracklist);
      if (block && block.parentElement) return { parent: block.parentElement, before: block.nextElementSibling };
    }
    if (tracklist && tracklist.parentElement) return { parent: tracklist.parentElement, before: tracklist };
    return { parent: scroller, before: null };
  }

  /* Comprobacion medida: la cabecera siempre queda arriba del explorador. Si
   * Spotify dibuja la cabecera despues de la primera vuelta y el panel queda
   * encima, se vuelve a colocar detras de ella. Solo actua cuando la medida
   * dice que esta mal, asi que no mueve nada cuando ya esta bien. */
  function keepExplorerBelowHeader(scroller) {
    if (!explorer.wrap || !explorer.wrap.parentElement) return;
    const header = explorerHeader(scroller);
    if (!header || !header.isConnected) return;
    const head = header.getBoundingClientRect();
    const panel = explorer.wrap.getBoundingClientRect();
    if (head.height <= 0 || panel.height <= 0) return;
    if (panel.top >= head.bottom - 1) return;
    const tracklist = scroller.querySelector('[data-testid="playlist-tracklist"], [data-testid="tracklist"]');
    const block = explorerHeaderBlock(header, scroller, tracklist);
    if (!block || !block.parentElement) return;
    /* Si el panel quedo DENTRO del bloque de la cabecera tambien se saca: se
     * vuelve a insertar detras. Lo unico que no se toca es el bloque mismo. */
    if (block === explorer.wrap) return;
    if (block.nextElementSibling === explorer.wrap) return;
    block.parentElement.insertBefore(explorer.wrap, block.nextElementSibling);
  }

  /* Al actualizar la extension sin recargar Spotify, la vuelta anterior se
   * queda viva en la misma pagina: su capsula se apila bajo esta y su panel se
   * sigue poniendo encima de la lista aunque esta version lo ponga bien. El
   * arranque se lleva sus piezas y en cada latido se quita el panel que no sea
   * de esta vuelta. */
  function clearLeftovers() {
    for (const node of document.querySelectorAll('#spgem-pill, #spgem-gear, #spgem-warn, #spgem-explorer, .spgem-sheet')) {
      if (node.parentElement) node.remove();
    }
  }

  function dropForeignExplorer() {
    for (const node of document.querySelectorAll('#spgem-explorer')) {
      if (node !== explorer.wrap && node.parentElement) node.remove();
    }
  }

  function syncExplorer() {
    if ((!isMobileView() && !isDeskView()) || !explorerPage()) {
      if (explorer.wrap && explorer.wrap.parentElement) explorer.wrap.remove();
      HTML.removeAttribute('data-spgem-playlist');
      disconnectExplorerScroll();
      explorer.held = false;
      if (explorer.wrap) setExplorerCompact(false);
      return;
    }
    buildExplorer();
    dropForeignExplorer();
    HTML.setAttribute(
      'data-spgem-playlist',
      window.location.pathname.replace(/\/+$/, '') === '/collection/tracks' ? 'liked' : 'playlist'
    );
    const main = app.parts.main;
    if (!main || !main.isConnected) return;
    const scroller = mainScroller() || main;
    const placement = explorerPlacement(scroller);
    const { parent, before } = placement;
    const placed = explorer.wrap.parentElement === parent &&
      (before === explorer.wrap || (before ? explorer.wrap.nextElementSibling === before : parent.lastElementChild === explorer.wrap));
    if (parent && !placed) parent.insertBefore(explorer.wrap, before);
    /* La cabecera manda: se comprueba con la medida de la pagina, no con el
     * marcado, por si Spotify la pinta despues de la primera vuelta. */
    keepExplorerBelowHeader(scroller);
    bindExplorerScroll(scroller);
    refreshExplorerRows();
    updateExplorerCompact();
  }

  /* La cola de Spotify en esta version no es una pagina con nombre de prueba:
   * es el panel derecho (`aside#Desktop_PanelContainer_Id`) y sus filas son
   * compactas, sin `data-testid`. Antes se buscaba `queue-page`/`queue-view`,
   * que no existen, asi que la hoja siempre decia que no podia leerla. El
   * panel se reconoce por su etiqueta accesible ("Cola") y sus filas se leen
   * de las listas que hay dentro. */
  const QUEUE_LABELS = /^(cola|queue|fila(?: de reproduccion)?|file d.?attente|warteschlange|wachtrij|coda|kolejka|очередь|队列|キュー|대기열|playback queue)$/i;
  let queueRootCache = null;
  let queueRootCachePath = '';
  let queueRootMissAt = 0;
  let pinnedQueue = null;
  let pinnedQueueHost = null;
  let pinnedQueueStyle = null;
  const queueRowIds = new WeakMap();
  let queueRowId = 0;

  function textOf(node) {
    return (node && node.textContent || '').trim().replace(/\s+/g, ' ');
  }

  function isQueuePanel(node) {
    if (!node || Spgem.isOwn(node)) return false;
    if (QUEUE_LABELS.test(Spgem.norm(node.getAttribute('aria-label') || ''))) return true;
    /* La etiqueta del panel puede seguir siendo la de "Estas escuchando" con
     * la cola abierta dentro; en ese caso manda el titulo de la seccion. */
    for (const title of node.querySelectorAll('[data-encore-id="text"], h1, h2, [role="heading"]')) {
      if (QUEUE_LABELS.test(Spgem.norm(title.textContent))) return true;
    }
    return false;
  }

  function queuePanel() {
    const byId = document.getElementById('Desktop_PanelContainer_Id');
    if (isQueuePanel(byId)) return byId;
    for (const node of Spgem.scan('aside[data-testid="right-sidebar"], [data-testid="right-sidebar"]')) {
      if (node !== byId && isQueuePanel(node)) return node;
    }
    return null;
  }

  function hasCover(node) {
    return !!(node && node.querySelector('img, [data-encore-id="image"], [data-testid*="cover" i], [style*="background-image"]'));
  }

  function queueRows(root) {
    if (!root) return [];
    const rows = [];
    const seen = new Set();
    const add = (node) => {
      if (!node || node.nodeType !== 1 || seen.has(node) || Spgem.isOwn(node)) return;
      seen.add(node);
      rows.push(node);
    };
    for (const selector of ['[data-testid="tracklist-row"]', '[data-testid="track-row"]']) {
      for (const node of Spgem.scan(selector, root)) add(node);
    }
    /* Las filas del panel son hijos directos de una lista y no llevan nombre
     * de prueba, pero si portada y texto. Si ya hay filas de lista, no se
     * baja a las listas: dentro de una fila puede haber menus con listas. */
    if (!rows.length) {
      const listRows = [];
      for (const list of Spgem.scan('ul', root)) {
        for (const child of [...list.children]) {
          if (hasCover(child) && textOf(child)) listRows.push(child);
        }
      }
      if (listRows.length) {
        for (const row of listRows) add(row);
      } else {
        for (const node of Spgem.scan('[role="row"], [role="listitem"]', root)) {
          if (hasCover(node)) add(node);
        }
      }
    }
    /* Si una fila contiene a otra, manda la de dentro: la de fuera suele ser
     * el contenedor de una seccion y no una cancion. */
    const kept = rows.filter((row) => !rows.some((other) => other !== row && row.contains(other)));
    kept.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
    return kept;
  }

  function isDurationText(value) {
    return /^\d{1,3}:\d{2}(?::\d{2})?$/.test(value);
  }

  /* Datos de una fila de la cola: vale para las filas de lista de siempre y
   * para las compactas del panel, que no tienen enlace en el titulo. */
  function queueData(row) {
    const base = rowTrackData(row);
    let title = base.title;
    let artist = base.artist;
    const links = [...row.querySelectorAll('a[href*="/artist/"]')].map(textOf).filter(Boolean);
    if (links.length) artist = [...new Set(links)].join(', ');
    if (!title) {
      const node = row.querySelector('[dir="auto"]');
      if (node) title = textOf(node);
    }
    if (!title) {
      const leaves = [];
      for (const node of row.querySelectorAll('span, div, p')) {
        if (node.querySelector('span, div, p, img, a, button, svg')) continue;
        if (node.closest('a[href*="/artist/"]') || node.closest('button')) continue;
        const value = textOf(node);
        if (!value || value.length < 2 || value.length > 120) continue;
        if (isDurationText(value) || /^(e|x|explicit|explícito|•|\+|\d{1,4})$/i.test(value)) continue;
        leaves.push(value);
      }
      if (leaves.length) {
        title = leaves[0];
        if (!artist && leaves.length > 1) artist = leaves[1];
      }
    }
    if (!title) return { row, id: '', token: 0, title: '', artist, seconds: null, key: '' };
    let seconds = base.seconds;
    if (seconds === null) {
      const found = (row.textContent || '').match(/\b\d{1,3}:\d{2}(?::\d{2})?\b/g);
      if (found && found.length) seconds = durationSeconds(found[found.length - 1]);
    }
    let id = base.id;
    if (!id) {
      const match = /(?:spotify:track:|\/track\/)([A-Za-z0-9]+)/.exec(
        [row.id, row.getAttribute('data-uri'), row.getAttribute('data-testid')].filter(Boolean).join(' ')
      );
      if (match) id = match[1];
    }
    let token = queueRowIds.get(row);
    if (!token) { token = ++queueRowId; queueRowIds.set(row, token); }
    return { row, id, token, title, artist, seconds, key: title + '\n' + artist };
  }

  function queueRoot() {
    const path = window.location.pathname;
    if (queueRootCache && queueRootCachePath === path && queueRootCache.isConnected && isQueuePanel(queueRootCache)) return queueRootCache;
    if (queueRootCachePath === path && Date.now() - queueRootMissAt < 1500) return null;
    queueRootCache = null;
    queueRootCachePath = path;
    queueRootMissAt = Date.now();

    const panel = queuePanel();
    if (panel) {
      queueRootCache = panel;
      return panel;
    }
    /* En la version movil la cola si es una pagina: /queue o
     * /nowplaying/queue, con filas `track-row`. */
    if (/(?:^|\/)(?:nowplaying\/)?queue\/?$/.test(path)) {
      const rows = queueRows(document);
      if (rows.length) {
        queueRootCache = document.body || document.documentElement;
        return queueRootCache;
      }
    }
    return null;
  }

  function prepareQueue() {
    const panel = queuePanel();
    if (panel) return true;
    const button = extraControl('queue');
    if (!button) return false;
    if (button.getAttribute('aria-pressed') !== 'true') {
      queueClickInternal = true;
      button.click();
      queueClickInternal = false;
      app.nativeQueueOpenedByUs = true;
    }
    return true;
  }

  /* El panel de Spotify cuelga de varios envoltorios y el que la extension
   * oculta es el hijo directo de la cuadricula, no el `aside`. Se muestra ese
   * envoltorio fuera de la pantalla y con alto real: si solo se mostrara el
   * `aside`, seguiria dentro de un padre con `display:none` y no dibujaria sus
   * filas. */
  function pinQueuePanel(node) {
    const host = (hostInRoot(node) || node);
    if (!node || (pinnedQueue === node && pinnedQueueHost === host)) return;
    unpinQueuePanel();
    pinnedQueue = node;
    pinnedQueueHost = host;
    pinnedQueueStyle = host.getAttribute('style');
    const set = (name, value) => host.style.setProperty(name, value, 'important');
    set('display', 'flex');
    set('position', 'fixed');
    set('left', '-20000px');
    set('top', '0');
    set('width', '392px');
    set('height', '100vh');
    set('max-height', 'none');
    set('opacity', '0');
    set('pointer-events', 'none');
    set('visibility', 'visible');
    set('z-index', '0');
    set('overflow', 'visible');
  }

  function unpinQueuePanel() {
    if (!pinnedQueueHost) return;
    if (pinnedQueueStyle === null) pinnedQueueHost.removeAttribute('style');
    else pinnedQueueHost.setAttribute('style', pinnedQueueStyle);
    pinnedQueue = null;
    pinnedQueueHost = null;
    pinnedQueueStyle = null;
  }

  /* Lista de la cola tal como la tiene Spotify, o null si no se puede leer. */
  function queueItems() {
    const root = queueRoot();
    if (!root || !root.isConnected) return null;
    return queueRows(root)
      .map((row) => {
        const data = queueData(row);
        const art = row.querySelector('img, [data-encore-id="image"], [data-testid*="cover" i], [style*="background-image"]');
        let cover = '';
        if (art) {
          if (art.tagName === 'IMG') cover = art.currentSrc || art.src || '';
          else {
            const match = /url\(["']?(.*?)["']?\)/.exec(art.getAttribute('style') || '');
            cover = match ? match[1] : art.getAttribute('src') || '';
          }
        }
        return Object.assign({}, data, { cover });
      })
      .filter((item) => item.title);
  }

  function queueVisible() {
    const root = queueRoot();
    if (!root || !root.isConnected) return false;
    if (HTML.getAttribute('data-spgem-queue') === 'open' || HTML.getAttribute('data-spgem-right') === 'open') return true;
    return !!(root.getClientRects && root.getClientRects().length);
  }

  function queueEndInfo() {
    const root = queueRoot();
    if (!root || !root.isConnected) return { ok: false, message: 'Abre la cola de Spotify antes de activar este temporizador.' };
    const rows = queueRows(root);
    if (!rows.length) return { ok: false, message: 'Spotify no muestra canciones para comprobar el final de la cola.' };
    const rowCountNodes = [root, ...Spgem.scan('[aria-rowcount]', root)];
    const totals = rowCountNodes.map((node) => Number(node.getAttribute('aria-rowcount'))).filter((value) => Number.isInteger(value) && value > 0);
    if (!totals.includes(rows.length)) return { ok: false, message: 'No se puede confirmar el final: Spotify no expone la cola completa y su recuento total.' };
    const items = rows.map(queueData);
    const last = items[items.length - 1];
    if (!last.title || !last.id) return { ok: false, message: 'No se pudo identificar de forma inequívoca la última canción de la cola.' };
    if (items.slice(0, -1).some((item) => item.id === last.id)) {
      return { ok: false, message: 'La última canción aparece repetida en la cola y no se puede confirmar qué reproducción es la final.' };
    }
    if (!app.track.id) return { ok: false, message: 'Spotify no expone el identificador de la canción actual para confirmar el final.' };
    return {
      ok: true,
      count: rows.length,
      lastKey: last.key,
      lastId: last.id,
      lastTitle: last.title,
      lastArtist: last.artist,
      signature: JSON.stringify(items.map((item) => [item.id, item.key])),
      visible: queueVisible(),
    };
  }

  function queueSnapshot() {
    const items = queueItems();
    if (!items) {
      return { ok: false, visible: false, count: 0, total: 0, partial: false, items: [], message: 'Spotify no muestra la cola en esta vista.' };
    }
    const visible = queueVisible();
    if (!items.length) {
      return {
        ok: true,
        visible,
        count: 0,
        total: 0,
        partial: false,
        items: [],
        message: visible ? 'Spotify no ha cargado canciones siguientes en la cola.' : 'Abre la cola de Spotify para leer las canciones.',
      };
    }
    const root = queueRoot();
    const rowCountNodes = root ? [root, ...Spgem.scan('[aria-rowcount]', root)] : [];
    const totals = rowCountNodes
      .map((node) => Number(node.getAttribute('aria-rowcount')))
      .filter((value) => Number.isInteger(value) && value > 0);
    const declared = totals.length ? Math.max(...totals) : items.length;
    const partial = declared > items.length;
    const track = app.track || {};
    const first = items[0];
    const firstIsCurrent = !!first && (
      (track.id && first.id && first.id === track.id) ||
      (track.title && Spgem.norm(first.title) === Spgem.norm(track.title) &&
        (!first.artist || !track.artist || Spgem.norm(first.artist) === Spgem.norm(track.artist)))
    );
    const upcoming = firstIsCurrent ? items.slice(1) : items;
    return {
      ok: true,
      visible,
      count: items.length,
      total: declared,
      partial,
      items: upcoming,
      message: upcoming.length ? '' : 'No hay más canciones después de la actual.',
    };
  }

  /* Tinte del cristal: el color sale del promedio de la portada. Si la imagen
   * es de otro origen y no deja leer sus pixeles, se queda el de fabrica. */
  function applyTint(rgb) {
    app.tintRgb = rgb;
    paintTint();
  }

  /* Pinta el tinte con la fuerza puesta ahora mismo. El color base es el de la
   * portada si se esta usando, o el fijo. */
  function paintTint() {
    const settings = Spgem.settings.value;
    const base = settings.tint === 'fixed' ? TINT_FIXED : app.tintRgb || TINT_FIXED;
    HTML.style.setProperty('--spgem-tint', tintCss(base));
  }

  /* Fuerza del tinte: 100 deja el color tal cual, por debajo lo acerca al gris
   * (el cristal pierde color) y por encima lo separa del gris (mas vivo). Es un
   * cambio real del color, no un valor decorativo. */
  function tintCss(rgb) {
    const strength = (Spgem.settings.value.tintStrength || 100) / 100;
    const parts = String(rgb || '')
      .split(',')
      .map((piece) => Number(piece.trim()));
    if (parts.length !== 3 || parts.some((value) => !Number.isFinite(value))) return rgb;
    const mixed = parts.map((value) => {
      const away = 128 + (value - 128) * strength;
      return Math.max(0, Math.min(255, Math.round(away)));
    });
    return mixed.join(', ');
  }

  function tintFor(url) {
    if (!url) return;
    const cached = app.tintCache.get(url);
    if (cached) {
      applyTint(cached);
      return;
    }
    if (app.tintPending.has(url) || app.tintFailed.has(url)) return;
    if (app.tintCache.size > 40) {
      app.tintCache.clear();
      app.tintFailed.clear();
    }
    app.tintPending.add(url);

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.addEventListener('error', () => {
      app.tintPending.delete(url);
      app.tintFailed.add(url);
      /* sin permiso o sin red: el cristal se queda con el tinte de fabrica */
    });
    image.addEventListener('load', () => {
      app.tintPending.delete(url);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 20;
        canvas.height = 20;
        const context = canvas.getContext('2d');
        if (!context) {
          app.tintFailed.add(url);
          return;
        }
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
        if (!seen) {
          app.tintFailed.add(url);
          return;
        }
        /* Se aclara: un tinte oscuro no se ve a traves del vidrio. */
        const rgb = [red, green, blue]
          .map((total) => Math.round(Math.min(255, (total / seen) * 0.8 + 64)))
          .join(', ');
        app.tintCache.set(url, rgb);
        if (app.track.cover === url) {
          applyTint(rgb);
          if (Spgem.ui && Spgem.ui.paintPlayer) {
            const sheet = document.getElementById('spgem-sheet-player');
            if (sheet && sheet.style.display === 'flex') Spgem.ui.paintPlayer();
          }
        }
      } catch (error) {
        /* lienzo bloqueado por el origen de la imagen */
        app.tintFailed.add(url);
      }
    });
    image.src = url;
  }

  /* Color de la portada para el reproductor. No depende del ajuste de tinte
   * de la capsula: el fondo de la vista de escucha siempre sigue al album. */
  function coverTint(url) {
    if (!url) return '';
    const cached = app.tintCache.get(url);
    if (cached) return cached;
    tintFor(url);
    return '';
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

    if (Spgem.settings.value.tint === 'cover' && track.cover && track.cover !== app.tintCover) {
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

    paintProgress();
  }

  /* Lectura inmediata tras un control: evita que el reproductor completo
   * espere hasta el siguiente latido para cambiar de pista o de icono. */
  function syncTrack() {
    if (!app.ready) return;
    readPlayer();
    paintTrack();
  }

  /* Los botones de la barra de Spotify se buscan por su atributo de prueba;
   * si Spotify lo cambia, se busca por su etiqueta. La barra puede estar
   * oculta: el clic llega igual. */
  const CONTROL_IDS = {
    play: 'control-button-playpause',
    prev: 'control-button-skip-back',
    next: 'control-button-skip-forward',
  };
  const CONTROL_NAMES = {
    prev: ['anterior', 'retroceder', 'previous', 'prev'],
    next: ['siguiente', 'adelantar', 'next'],
  };

  function control(name) {
    if (!CONTROL_IDS[name]) return false;
    let button = document.querySelector('[data-testid="' + CONTROL_IDS[name] + '"]');
    if (!button || Spgem.isOwn(button)) {
      button = name === 'play' ? Spgem.playButton() : Spgem.findButton(CONTROL_NAMES[name]);
    }
    if (!button) return false;
    button.click();
    return true;
  }

  function canSeek() {
    const range = findRange();
    if (!range) return false;
    if (range instanceof HTMLInputElement) {
      const max = Number(range.max || range.getAttribute('aria-valuemax'));
      return Number.isFinite(max) && max > 0 && !range.disabled;
    }
    const box = range.getBoundingClientRect();
    return !!rangeValues(range) && box.width > 1 && box.height > 1;
  }

  function seek(pct) {
    const range = findRange();
    if (!range) return false;
    const clamped = Math.max(0, Math.min(100, pct));
    if (range instanceof HTMLInputElement) {
      const max = Number(range.max || range.getAttribute('aria-valuemax'));
      if (!Number.isFinite(max) || max <= 0) return false;
      const value = (max * clamped) / 100;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      if (setter && setter.set) setter.set.call(range, String(value));
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    /* Algunas versiones de Spotify dibujan el progreso como role=slider.
     * Se pulsa en el punto exacto de esa barra, igual que haria el dedo. */
    const values = rangeValues(range);
    const box = range.getBoundingClientRect();
    if (!values || box.width < 2 || box.height < 2) return false;
    const x = box.left + (box.width * clamped) / 100;
    const y = box.top + box.height / 2;
    const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window, button: 0 };
    try {
      if (typeof PointerEvent === 'function') {
        range.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
        range.dispatchEvent(new PointerEvent('pointermove', { ...init, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
        range.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      } else {
        range.dispatchEvent(new MouseEvent('mousedown', { ...init, buttons: 1 }));
        range.dispatchEvent(new MouseEvent('mouseup', { ...init, buttons: 0 }));
      }
      range.dispatchEvent(new MouseEvent('click', { ...init, buttons: 0 }));
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pestanas y paneles                                                 */
  /* ------------------------------------------------------------------ */

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  let navigation = 0;

  function routeTab() {
    if (HTML.getAttribute('data-spgem-library') === 'open') return 'library';
    if (inSearchPath()) return 'search';
    return /^\/(?:intl-[\w-]+\/?)?$/.test(location.pathname) ? 'home' : '';
  }

  function setActiveTab(name) {
    if (!app.refs.tabs) return;
    for (const [key, button] of Object.entries(app.refs.tabs)) {
      button.classList.toggle('is-on', key === name);
      if (key === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
      if (key === 'library') button.setAttribute('aria-expanded', String(name === key));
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

  /* ------------------------------------------------------------------ */
  /* Buscar: siempre el campo de Spotify, nunca uno propio              */
  /* ------------------------------------------------------------------ */

  /* Una sola busqueda por llamada, con el nombre de prueba de Spotify y con la
   * forma del campo por si lo cambia. */
  const SEARCH_SELECTOR =
    '[data-testid="search-input"],input[data-testid*="search" i],' +
    'input[type="search"],input[role="searchbox"]';

  /* Por debajo de este ancho el campo es el buscador plegado de Spotify. */
  const SEARCH_MIN_WIDTH = 150;

  function searchInput() {
    for (const node of Spgem.scan(SEARCH_SELECTOR)) {
      if (!node || Spgem.isOwn(node)) continue;
      /* Solo campos de escritura: un contenedor con el mismo nombre no se
       * puede enfocar y haria creer que la busqueda quedo lista. */
      if (node.tagName !== 'INPUT' && node.tagName !== 'TEXTAREA') continue;
      if (node.disabled || node.readOnly) continue;
      if (!node.getClientRects().length) continue;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      return node;
    }
    return null;
  }

  /* El foco tiene que ocurrir dentro del toque: en iPhone es lo unico que hace
   * que el teclado aparezca. */
  function focusSearch(node) {
    if (!node || typeof node.focus !== 'function') return false;
    try {
      node.focus({ preventScroll: true });
      return true;
    } catch (error) {
      try {
        node.focus();
        return true;
      } catch (inner) {
        return false;
      }
    }
  }

  const inSearchPath = () =>
    /(?:^|\/)search(\/|$)/.test(window.location.pathname.replace(/\/+$/, ''));

  /* El enlace de Spotify a la vista de busqueda, por su destino y no por el
   * texto: un boton llamado "Buscar" puede estar en el contenido. */
  function searchLink() {
    const selector =
      'a[href="/search"],a[href$="/search"],a[aria-label="Buscar" i],a[aria-label="Search" i]';
    for (const node of Spgem.scan(selector)) {
      if (Spgem.isOwn(node)) continue;
      try {
        const path = new URL(node.href, window.location.href).pathname.replace(/\/+$/, '');
        if (/(?:^|\/)search$/.test(path)) return node;
      } catch (error) {
        /* enlace sin destino legible */
      }
    }
    return null;
  }

  /* La entrada que abre el campo: el icono de la barra, el enlace a /search o,
   * en ultimo lugar, la entrada de navegacion. */
  function searchEntry() {
    const icon = document.querySelector('[data-testid="search-icon"]');
    if (icon && !Spgem.isOwn(icon)) return icon;
    return searchLink() || Spgem.findButton(['buscar', 'search'], app.parts.banner);
  }

  /* Spotify pinta el campo despues del clic. Se espera a que exista y, si no
   * llega, la pestana no se enciende: nada de marcar algo que no paso. */
  function awaitSearchInput(onDone, attempt = 0, request = navigation) {
    if (request !== navigation || !isMobileView()) return;
    const node = searchInput();
    if (node) {
      focusSearch(node);
      onDone(true);
      return;
    }
    if (attempt >= 40 || !isMobileView()) {
      onDone(false);
      return;
    }
    window.setTimeout(() => awaitSearchInput(onDone, attempt + 1, request), 100);
  }

  function openSearch() {
    /* 1. El campo ya esta desplegado (o ya tiene el foco): se enfoca dentro del
     * toque, que es lo unico que hace que iPhone abra el teclado. Si ya estaba
     * enfocado no se toca el control de Spotify, que lo plegaria. */
    const node = searchInput();
    if (node && (node === document.activeElement || node.getBoundingClientRect().width >= SEARCH_MIN_WIDTH)) {
      if (focusSearch(node)) {
        setActiveTab('search');
        return true;
      }
    }

    /* 2. Un campo mas estrecho es el buscador plegado de Spotify: hay que
     * abrirlo con su propio control, no basta con enfocarlo. */
    const entry = searchEntry();
    if (entry) entry.click();

    if (focusSearch(searchInput())) {
      setActiveTab('search');
      return true;
    }
    if (!entry) {
      /* 3. Sin campo y sin puerta conocida: la pagina queda como esta y la
       * lupa no se enciende. */
      return false;
    }
    awaitSearchInput((found) => {
      if (found) setActiveTab('search');
    });
    return true;
  }

  async function goTab(name) {
    navigation += 1;
    if (name === 'library') {
      await toggleLibrary();
      return;
    }
    HTML.removeAttribute('data-spgem-library');
    HTML.removeAttribute('data-spgem-right');
    if (name === 'search') {
      /* openSearch enciende la pestana cuando el campo esta listo de verdad. */
      openSearch();
      return;
    }
    const button = Spgem.findButton(['inicio', 'home'], app.parts.banner) || Spgem.findButton(['inicio', 'home']);
    if (button) button.click();
    setActiveTab(routeTab());
  }

  /* Una biblioteca plegada solo dibuja iconos; la abierta escribe los nombres
   * de las listas. Se pide texto y ancho a la vez, porque el modo carril puede
   * dejar texto oculto dentro del boton. */
  function libraryExpanded() {
    const library = livePart('library');
    if (!library) return false;
    let seen = 0;
    for (const node of library.querySelectorAll('button,a,[role="button"]')) {
      if (Spgem.isOwn(node)) continue;
      seen += 1;
      if (seen > 40) break;
      const text = (node.textContent || '').trim();
      if (text.length >= 8 && node.offsetWidth >= 120) return true;
    }
    return false;
  }

  async function toggleLibrary() {
    if (HTML.getAttribute('data-spgem-library') === 'open') {
      HTML.removeAttribute('data-spgem-library');
      setActiveTab(routeTab());
      return true;
    }
    /* Si Spotify todavia no dibujo la biblioteca, se busca ahora mismo: la
     * marca queda puesta y el cajon aparece en cuanto la pieza exista. Antes
     * la pestana no hacia nada en la primera entrada de la pagina y habia que
     * recargar para que todo saliera. */
    if (!livePart('library')) refresh();
    HTML.setAttribute('data-spgem-library', 'open');
    HTML.removeAttribute('data-spgem-right');
    setActiveTab('library');
    if (!livePart('library')) return true;
    /* Spotify dibuja la biblioteca en iconos hasta que se le pide abrirla. Con
     * el carril puesto, tocar una lista solo pulsa su boton de reproducir. */
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await sleep(attempt === 0 ? 120 : 300);
      if (!isMobileView() || HTML.getAttribute('data-spgem-library') !== 'open' || libraryExpanded()) break;
      const names = ['tu biblioteca', 'biblioteca', 'your library', 'library', 'abre tu biblioteca', 'open your library'];
      const button = Spgem.findButton(names, app.parts.banner) || Spgem.findButton(names);
      if (!button) break;
      button.click();
    }
    return true;
  }

  function toggleNativeRight() {
    /* La cola no se marca al arrancar: se busca solo cuando se pide. */
    if (!livePart('right')) refresh();
    if (!livePart('right')) return false;
    if (HTML.getAttribute('data-spgem-right') === 'open') {
      HTML.removeAttribute('data-spgem-right');
      paintQueueButton();
      return true;
    }
    HTML.setAttribute('data-spgem-right', 'open');
    HTML.removeAttribute('data-spgem-library');
    paintQueueButton();
    return true;
  }

  /* Abrir y cerrar la cola deja marca en su boton: el icono de la capsula se
   * enciende mientras la cola esta a la vista, para no tener que adivinar si
   * esta abierta. */
  function queueShown() {
    return HTML.getAttribute('data-spgem-right') === 'open' ||
      HTML.getAttribute('data-spgem-queue') === 'open' ||
      (!!Spgem.ui && Spgem.ui.queueOpen());
  }

  function paintQueueButton() {
    const button = app.refs.queue;
    if (!button) return;
    const open = queueShown();
    /* El latido pasa por aqui cada segundo: solo se escribe cuando cambia,
     * que si no cada latido obliga a recalcular el estilo del boton. */
    const pressed = open ? 'true' : 'false';
    if (button.getAttribute('aria-pressed') === pressed) return;
    button.setAttribute('aria-pressed', pressed);
    const label = open ? 'Cerrar la cola' : 'Abrir la cola';
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  /* El boton de la capsula abre la cola en su propia hoja, que se ve en el
   * telefono. Si ya esta abierta, la cierra. */
  function toggleQueue() {
    if (queueShown()) {
      HTML.removeAttribute('data-spgem-right');
      HTML.removeAttribute('data-spgem-queue');
      if (Spgem.ui) Spgem.ui.closeQueue();
      paintQueueButton();
      return false;
    }
    HTML.removeAttribute('data-spgem-library');
    if (Spgem.ui) Spgem.ui.openQueue();
    paintQueueButton();
    return true;
  }

  function toggleRight() {
    if (Spgem.ui && Spgem.ui.toggleQueue) return Spgem.ui.toggleQueue();
    return toggleNativeRight();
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
    const queue = bottomButton('queue', 'Abrir la cola', 20);
    const gear = bottomButton('gear', 'Ajustes', 20);
    play.classList.add('spgem-play');
    prev.id = 'spgem-prev';
    next.id = 'spgem-next';
    /* La cola va pegada al pulgar, antes de la rueda: es la pieza que mas se
     * busca y antes solo estaba dentro de la hoja del reproductor. */
    queue.id = 'spgem-queue';
    queue.setAttribute('aria-pressed', 'false');

    prev.addEventListener('click', () => control('prev'));
    play.addEventListener('click', () => control('play'));
    next.addEventListener('click', () => control('next'));
    queue.addEventListener('click', () => toggleQueue());
    gear.addEventListener('click', () => {
      if (Spgem.ui) Spgem.ui.openSettings();
    });

    const controls = el('div', { id: 'spgem-controls' }, [prev, play, next, queue, gear]);

    const fill = el('div', { id: 'spgem-progress-fill' });
    const progress = el('div', { id: 'spgem-progress', role: 'button', 'aria-label': 'Progreso' }, [fill]);
    progress.addEventListener('click', (event) => {
      const rect = progress.getBoundingClientRect();
      if (!rect.width) return;
      seek(((event.clientX - rect.left) / rect.width) * 100);
    });

    const player = el('div', { id: 'spgem-player' }, [trackButton, controls, progress]);

    const tabs = el('nav', { id: 'spgem-tabs', 'aria-label': 'Navegación principal' });
    const lens = el('div', { id: 'spgem-lens', 'aria-hidden': 'true' });
    tabs.appendChild(lens);
    const tabButtons = {};
    for (const item of [
      { id: 'home', label: 'Inicio', icon: 'home' },
      { id: 'search', label: 'Buscar', icon: 'search' },
      { id: 'library', label: 'Biblioteca', icon: 'library' },
    ]) {
      const button = el('button', { type: 'button', class: 'spgem-tab', 'data-tab': item.id, 'aria-label': item.label }, [
        icon(item.icon, 21),
        el('span', { text: item.label }),
      ]);
      button.addEventListener('click', () => goTab(item.id));
      tabButtons[item.id] = button;
      tabs.appendChild(button);
    }

    const pill = el('div', { id: 'spgem-pill' }, [player, tabs]);
    document.body.appendChild(pill);
    if (sizes) {
      sizes.observe(pill);
      sizes.observe(tabs);
    }

    /* Rueda suelta para la vista clasica, cuando la capsula esta oculta. */
    const looseGear = el('button', { type: 'button', id: 'spgem-gear', class: 'spgem-icon-btn', 'aria-label': 'Ajustes de Liquid Glass', title: 'Ajustes de Liquid Glass' }, [
      icon('gear', 22),
    ]);
    looseGear.style.display = 'none';
    looseGear.addEventListener('click', () => {
      if (Spgem.ui) Spgem.ui.openSettings();
    });
    document.body.appendChild(looseGear);

    app.refs = {
      pill,
      gear: looseGear,
      art,
      title,
      artist,
      play,
      fill,
      queue,
      tabs: tabButtons,
      tabsEl: tabs,
      lens,
      player,
      playing: false,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Ajustes, medida y ciclo                                            */
  /* ------------------------------------------------------------------ */

  const heights = { top: 0, bottom: 0 };
  /* Latidos seguidos sin encontrar la cuadricula: sirve para no barrer la
   * pagina entera en cada latido cuando la vista no esta. */
  let misses = 0;

  /* Las medidas (alto de la capsula y de la barra) solo se leen cuando algo
   * cambia de tamano: antes se median cuatro veces por segundo y cada medida
   * obliga al navegador a recalcular la pagina. */
  let measureQueued = false;

  function measure() {
    if (measureQueued) return;
    measureQueued = true;
    window.requestAnimationFrame(() => {
      measureQueued = false;
      updateHeights();
    });
  }

  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;

  function updateHeights() {
    const pill = app.refs.pill;
    const bottom = pill ? Math.round(pill.offsetHeight) : 0;
    if (bottom > 0 && bottom !== heights.bottom) {
      heights.bottom = bottom;
      HTML.style.setProperty('--spgem-bottom-h', bottom + 'px');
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
  /* Desplazamiento: la capsula se encoge al bajar y vuelve al subir     */
  /* ------------------------------------------------------------------ */

  const watched = new WeakSet();
  let lastScroll = 0;
  let scrollQueued = false;

  function onScroll(event) {
    const node = event.currentTarget;
    if (!node || scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      scrollQueued = false;
      if (!app.refs.pill) return;
      const top = node.scrollTop;
      const wentDown = top > lastScroll + 6;
      const wentUp = top < lastScroll - 6;
      lastScroll = top;
      if (!wentDown && !wentUp) return;
      app.refs.pill.classList.toggle('spgem-compact', wentDown && top > 60);
    });
  }

  function bindScroll() {
    if (!app.root) return;
    const area = app.root.querySelector(':scope > [data-spgem-area="main"]');
    const scroller = area && area.firstElementChild;
    if (!scroller || watched.has(scroller)) return;
    watched.add(scroller);
    lastScroll = scroller.scrollTop;
    scroller.addEventListener('scroll', onScroll, { passive: true });
  }

  /* Si el contenido y la barra caen dentro del MISMO hijo de la cuadricula, la
   * cuadricula esta tomada un nivel por encima: en el informe eso salio como la
   * biblioteca midiendo la pantalla entera y `main` con alto cero. En un reparto
   * de verdad cada pieza vive en su propio hijo, asi que se baja uno. */
  function descendGrid() {
    if (!app.root) return false;
    const mainHost = hostInRoot(app.parts.main);
    const bannerHost = hostInRoot(app.parts.banner);
    if (!mainHost || !bannerHost || mainHost !== bannerHost) return false;
    const next = mainHost;
    if (next === app.root || next.children.length < 3) return false;
    app.root.removeAttribute('data-spgem-root');
    app.root = next;
    return true;
  }

  function refresh() {
    /* Vista de escritorio: mismo reparto de Spotify, solo se marcan las piezas
     * para vestirlas. No hay cuadricula que recolocar, asi que no hay nada que
     * pueda romperse. */
    if (isDeskView()) {
      app.root = null;
      /* Si venia de la vista movil, hay que soltar la cuadricula clavada. */
      clearMobileMarks();
      const detected = Spgem.detect();
      app.parts = detected.parts || {};
      /* La columna lateral tampoco lleva nombre en escritorio: se llega a ella
       * por su pie. Se sube mientras el padre no envuelva al contenido. */
      const deskFoot = app.parts.library;
      if (deskFoot && /-footer$/.test(deskFoot.getAttribute('data-testid') || '')) {
        const main = app.parts.main;
        let node = deskFoot;
        while (node.parentElement && node.parentElement !== document.body) {
          const parent = node.parentElement;
          if (main && parent !== main && parent.contains(main)) break;
          node = parent;
        }
        if (node && node !== document.body) app.parts.library = node;
      }
      markDesk();
      if (sizes && app.parts.banner) sizes.observe(app.parts.banner);
      misses = 0;
      return app.deskMarked;
    }
    if (!isMobileView()) {
      app.root = null;
      app.parts = {};
      return false;
    }
    /* Si venia de escritorio, sus marcas sobran: el CSS de alli no se aplica,
     * pero dejarlas puestas ensucia el informe. */
    for (const node of document.querySelectorAll('[data-spgem-desk]')) {
      node.removeAttribute('data-spgem-desk');
    }
    app.deskMarked = false;
    const detected = Spgem.detect();
    if (!detected.root) {
      app.root = null;
      app.parts = {};
      return false;
    }
    /* Si Spotify sustituye el contenedor, el anterior deja de ser cuadricula. */
    if (app.root && app.root !== detected.root) app.root.removeAttribute('data-spgem-root');
    app.root = detected.root;
    app.parts = detected.parts;
    /* En esta version la barra lateral no lleva nombre propio: se llega a ella
     * por su pie, que si lo lleva, y se sube hasta la columna que tiene la
     * lista. Antes se tomaba el pie por la biblioteca entera, media 0 de alto y
     * por eso nunca se pedia abrirla. La subida se para en cuanto el padre ya
     * envuelve al contenido, a la barra o al reproductor: eso ya no es la
     * biblioteca sino la aplicacion entera, y abrirla como cajon tapaba la
     * pagina que se acababa de abrir. */
    inferMain();
    descendGrid();
    const foot = app.parts.library;
    if (foot && /-footer$/.test(foot.getAttribute('data-testid') || '')) {
      const others = [app.parts.main, app.parts.banner, app.parts.player].filter(Boolean);
      let node = foot;
      while (node.parentElement && node.parentElement !== app.root) {
        const parent = node.parentElement;
        if (others.some((part) => part !== parent && parent.contains(part))) break;
        node = parent;
      }
      if (node && node !== app.root) app.parts.library = node;
    }
    /* Ultimo seguro: si el nodo que quedo como biblioteca envuelve al contenido
     * o es el contenedor, no sirve como cajon; se suelta antes que tapar la
     * pagina entera. */
    const candidate = app.parts.library;
    if (candidate && candidate !== app.parts.main && app.parts.main && candidate.contains(app.parts.main)) {
      app.parts.library = null;
    }
    markAreas();
    /* Sin ninguna pieza marcada no se toca el reparto de Spotify. */
    if (!app.root.querySelector(':scope > [data-spgem-area]')) {
      app.root.removeAttribute('data-spgem-root');
      unrelax();
      return false;
    }
    pruneTopBar();
    bindScroll();
    if (sizes && app.parts.banner) sizes.observe(app.parts.banner);
    measure();
    misses = 0;
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Piezas que llegan tarde                                            */
  /* ------------------------------------------------------------------ */

  /* Spotify monta la pagina en varios pasos: en la primera entrada la
   * biblioteca y la barra del reproductor pueden no existir cuando la extension
   * mira, y antes se quedaban sin marcar hasta recargar. Estas cuatro se
   * vigilan: mientras falte alguna, se vuelve a mirar. */
  const NEEDED = ['main', 'banner', 'library', 'player'];
  /* Tope de busquedas de una pieza que no aparece: si Spotify cambia de nombre
   * sus piezas no se barre la pagina para siempre. */
  const LOOK_MAX = 30;
  let lookWaits = 0;
  let lookTries = 0;
  let lastPath = window.location.pathname;

  const livePart = (key) => {
    const node = app.parts[key];
    return node && node.isConnected ? node : null;
  };

  /* Estado real de la biblioteca para el informe: tener el nodo no es tener el
   * cajon. Antes decia "marcada" solo porque el nodo existia, y eso despistaba
   * cuando Spotify la tenia con `display:none`. */
  function libraryMark() {
    const node = livePart('library');
    if (!node) return 'sin nodo';
    const area = node.getAttribute('data-spgem-area');
    const part = node.getAttribute('data-spgem-part');
    const host = hostInRoot(node);
    const hostArea = host ? host.getAttribute('data-spgem-area') : '';
    if (area === 'library') return 'area library';
    if (part === 'library') return 'part library';
    if (hostArea === 'library') return 'area del padre';
    if (!host) return 'sin caja (no cuelga de la raiz)';
    return 'sin marcar (padre: ' + (hostArea || 'ninguna') + ')';
  }

  /* Sonda barata: dice si Spotify ya dibujo la pieza que falta, por su nombre
   * de prueba. Es una consulta por pieza, no una vuelta por la pagina. */
  const PROBES = {
    main: '[data-testid="main-view"],[data-testid^="main-view-"],#main-view',
    banner: '[data-testid="top-banner"],[data-testid="top-bar"],[data-testid="global-nav-bar"]',
    library: '[data-testid="left-sidebar"],[data-testid^="left-sidebar-"]',
    player: '[data-testid="now-playing-bar"],[data-testid="now-playing-widget"]',
  };

  const appears = (key) => !!PROBES[key] && !!document.querySelector(PROBES[key]);

  function watchParts() {
    let detached = 0;
    const absent = [];
    for (const key of NEEDED) {
      const node = app.parts[key];
      if (!node) absent.push(key);
      else if (!node.isConnected) detached += 1;
    }
    if (!absent.length && !detached) {
      lookTries = 0;
      lookWaits = 0;
      return false;
    }
    /* Una pieza que estaba y ya no: Spotify rehizo la vista, se vuelve a
     * repartir ya. */
    if (detached) {
      refresh();
      return true;
    }
    /* Una pieza que nunca aparecio: la pagina no se reparte por reloj, solo
     * cuando su sonda la ve. Un latido de por medio y un tope de intentos. */
    if (lookTries >= LOOK_MAX || !absent.some(appears)) return false;
    if (lookWaits > 0) {
      lookWaits -= 1;
      return false;
    }
    lookWaits = 1;
    lookTries += 1;
    refresh();
    return true;
  }

  /* Al cambiar de pagina dentro de Spotify se vuelve a mirar: la vista se
   * rehace y la extension se quedaba con las piezas anteriores. El cajon se
   * cierra solo: al tocar una lista de la biblioteca Spotify navega a ella y el
   * cajon se quedaba encima, sin dejar ver ni tocar las canciones. */
  function watchRoute() {
    const path = window.location.pathname;
    if (path === lastPath) return;
    lastPath = path;
    lookTries = 0;
    lookWaits = 0;
    misses = 0;
    closeDrawers();
    if (!inSearchPath()) navigation += 1;
    syncNavigation();
    if (app.root || isDeskView()) refresh();
  }

  function syncNavigation() {
    const page = inSearchPath() ? 'search' : /^\/(?:intl-[\w-]+\/?)?$/.test(location.pathname) ? 'home' : '';
    if (page && (isMobileView() || isDeskView())) HTML.setAttribute('data-spgem-browse', page);
    else HTML.removeAttribute('data-spgem-browse');
    if (isMobileView()) setActiveTab(routeTab());
  }

  /* Cierra biblioteca y cola y apaga la lente: se usa al cambiar de pagina. */
  function closeDrawers() {
    if (Spgem.ui && Spgem.ui.closeQueue) Spgem.ui.closeQueue();
    const libraryOpen = HTML.getAttribute('data-spgem-library') === 'open';
    const rightOpen = HTML.getAttribute('data-spgem-right') === 'open';
    if (!libraryOpen && !rightOpen) return;
    HTML.removeAttribute('data-spgem-library');
    HTML.removeAttribute('data-spgem-right');
    setActiveTab(routeTab());
    paintQueueButton();
  }

  const isEnabled = () => Spgem.settings.value.enabled !== false;

  /* Apagada se comporta como la vista clasica: la pagina vuelve a como la
   * entrega Spotify. La diferencia es que ademas no se trabaja en ella: ni
   * latido, ni deteccion, ni barrido de la barra. */
  const isMobileView = () => isEnabled() && Spgem.settings.value.mode === 'mobile';

  /* Vista de escritorio: mismo cristal, pero Spotify conserva su reparto (barra
   * lateral, contenido y panel derecho). Aqui no se recoloca nada: solo se
   * marcan las piezas para vestirlas, asi que no puede romper la maquetacion. */
  const isDeskView = () => isEnabled() && Spgem.settings.value.mode === 'desktop';

  /* Quita las marcas de la vista movil. Se usa al llegar a escritorio: si
   * quedara una cuadricula clavada, la pagina seguiria sin poder desplazarse. */
  function clearMobileMarks() {
    HTML.removeAttribute('data-spgem-library');
    HTML.removeAttribute('data-spgem-right');
    for (const node of document.querySelectorAll(
      '[data-spgem-root],[data-spgem-area],[data-spgem-part],[data-spgem-hide]'
    )) {
      node.removeAttribute('data-spgem-root');
      node.removeAttribute('data-spgem-area');
      node.removeAttribute('data-spgem-part');
      node.removeAttribute('data-spgem-hide');
    }
    app.root = null;
    unrelax();
    pruneHistory = new WeakSet();
    pruneFullAt = 0;
  }

  /* Vista clasica: Spotify se queda como lo entrega, sin ninguna marca. */
  function releasePage() {
    clearMobileMarks();
    for (const node of document.querySelectorAll('[data-spgem-desk]')) {
      node.removeAttribute('data-spgem-desk');
    }
    app.parts = {};
    app.deskMarked = false;
  }

  /* Marca las piezas de Spotify para vestirlas, sin tocar su reparto. Se usan
   * atributos propios y no `data-spgem-root`, para que ninguna regla de la
   * vista movil (cuadricula clavada, cajones) llegue a aplicarse. */
  function markDesk() {
    for (const node of document.querySelectorAll('[data-spgem-desk]')) {
      node.removeAttribute('data-spgem-desk');
    }
    let marked = 0;
    for (const key of ['banner', 'library', 'main', 'right', 'player']) {
      const node = app.parts[key];
      if (!node || !node.isConnected) continue;
      node.setAttribute('data-spgem-desk', key);
      marked += 1;
    }
    app.deskMarked = marked > 0;
    return app.deskMarked;
  }

  function applySettings() {
    const settings = Spgem.settings.value;
    const on = settings.enabled !== false;
    const mobile = on && settings.mode === 'mobile';
    const desk = on && settings.mode === 'desktop';
    const lite = settings.style === 'lite';
    /* La clase spgem se queda siempre: la rueda y las hojas dependen de ella,
     * tambien cuando la extension esta apagada y son la unica forma de volver
     * a encenderla desde dentro de Spotify. Lo que suelta la pagina es
     * spgem-classic, que se pone al apagar igual que en la vista clasica. */
    HTML.classList.add('spgem');
    HTML.classList.toggle('spgem-classic', !mobile && !desk);
    HTML.classList.toggle('spgem-desktop', desk);
    HTML.classList.toggle('spgem-solid', settings.style === 'solid');
    HTML.classList.toggle('spgem-lite', lite);
    /* Ajustes que cambian la pieza sin tocar nada de Spotify: se hacen con una
     * clase en <html> y el CSS decide que hacer. */
    HTML.classList.toggle('spgem-still', settings.motion === false);
    HTML.classList.toggle('spgem-noplayer', settings.player === false);
    HTML.classList.toggle('spgem-dense', settings.density === 'compact');
    HTML.classList.toggle('spgem-roomy', settings.density === 'roomy');
    HTML.classList.toggle('spgem-simple', settings.controls === 'simple');
    HTML.classList.toggle('spgem-music', settings.music === true);
    HTML.classList.toggle('spgem-heart', settings.heart === true);
    HTML.classList.toggle('spgem-amoled', on && (mobile || desk) && settings.amoled === true);
    HTML.style.setProperty('--spgem-root', (16 * settings.textSize) / 100 + 'px');
    /* El texto secundario se aclara con la legibilidad: es el que cuesta leer
     * sobre el vidrio. */
    const soft = Math.min(1, (0.62 * settings.legibility) / 100).toFixed(3);
    HTML.style.setProperty('--spgem-ink-soft', 'rgba(255, 255, 255, ' + soft + ')');
    /* En escritorio la legibilidad no puede tocar el texto de Spotify, que trae
     * sus propios colores: lo que hace es espesar el velo de los paneles, para
     * que su texto se lea sobre el vidrio. Es un cambio real, no un adorno. */
    HTML.style.setProperty(
      '--spgem-desk-scrim',
      String(Math.min(0.88, (0.32 * settings.legibility) / 100).toFixed(3))
    );
    /* Profundidad del cristal: mueve el desenfoque y lo opaco del vidrio. En
     * ligero el desenfoque arranca mas corto (solo lo llevan la capsula y la
     * lente) y el vidrio es algo mas opaco para compensar. El desenfoque y la
     * transparencia afinan encima, sin cambiar la profundidad. */
    const depth = settings.depth;
    const blurScale = settings.blur / 100;
    const alphaScale = settings.alpha / 100;
    HTML.style.setProperty('--spgem-blur', (((lite ? 22 : 30) * depth) / 100) * blurScale + 'px');
    HTML.style.setProperty(
      '--spgem-alpha',
      String(Math.min(1, ((lite ? 0.6 : 0.44) * depth * alphaScale) / 100).toFixed(3))
    );
    HTML.style.setProperty(
      '--spgem-alpha-hard',
      String(Math.min(1, ((lite ? 0.9 : 0.84) * depth * alphaScale) / 100).toFixed(3))
    );
    /* Tinte: el de la portada que suena o uno fijo. La fuerza del tinte se
     * aplica al color, asi que hay que volver a pintarlo cuando cambia. */
    if (settings.tint === 'fixed') app.tintCover = '';
    paintTint();
    /* La capsula es de la vista movil: en escritorio manda la barra de Spotify,
     * que se queda donde esta. */
    if (app.refs.pill) {
      app.refs.pill.style.display = mobile ? 'flex' : 'none';
      if (!mobile) app.refs.pill.classList.remove('spgem-compact');
    }
    syncNavigation();
    /* Sin la capsula la rueda no desaparece: es la unica puerta a los ajustes
     * desde dentro de Spotify, y tambien cuando la extension esta apagada. */
    if (app.refs.gear) app.refs.gear.style.display = mobile ? 'none' : 'inline-flex';
    if (!mobile && !desk) {
      /* Vista clasica o extension apagada: la pagina vuelve a ser de Spotify. */
      releasePage();
      /* La hoja de ajustes se queda abierta: se esta usando para cambiar esto. */
      if (Spgem.ui) Spgem.ui.closePlayer();
    }
    /* Encendida late; apagada no se hace ni un escaneo. */
    if (on && !app.timer) app.timer = window.setInterval(tick, 1000);
    if (!on && app.timer) {
      window.clearInterval(app.timer);
      app.timer = 0;
    }
    /* Solo se vuelve a mirar la pagina si cambio la vista, se encendio o falta
     * por marcar: los deslizadores no deben barrerla en cada tiron. En
     * escritorio no hay cuadricula, asi que se pregunta por sus marcas. */
    const changed = app.mode !== settings.mode || app.on !== on;
    app.mode = settings.mode;
    app.on = on;
    const needed = desk ? !app.deskMarked : !app.root;
    if (on && (changed || needed)) refresh();
    syncExplorer();
    paintProgress();
    measure();
    /* Si la pagina vuelve a medir mas que la ventana, algo de Spotify reimpuso
     * su ancho minimo: se suelta otra vez sin esperar a la siguiente vista. */
    if (mobile) {
      window.requestAnimationFrame(() => {
        if (document.body.scrollWidth > window.innerWidth + 2) relaxAncestors();
      });
    }
  }

  function tick() {
    if (!app.ready) return;
    /* Apagada no se trabaja: la pagina es de Spotify y de nadie mas. */
    if (!isEnabled()) return;
    Spgem.stats.tick += 1;
    watchRoute();
    /* En escritorio no hay cuadricula: basta con volver a marcar las piezas
     * cuando Spotify sustituye una, y eso se ve en un solo nodo. */
    if (isDeskView()) {
      const gone = ['main', 'banner', 'player'].some((key) => {
        const node = app.parts[key];
        return !node || !node.isConnected;
      });
      if (gone) {
        misses += 1;
        if (misses < 8 || misses % 4 === 0) refresh();
      }
      /* La capsula esta oculta, pero leer la pista mantiene la portada y el
       * reproductor completo al dia. */
      readPlayer();
      paintTrack();
      syncExplorer();
      if (Spgem.ui) { Spgem.ui.checkSleep(); Spgem.ui.checkLocalFeatures(); }
      const playerSheet = document.getElementById('spgem-sheet-player');
      if (playerSheet && playerSheet.style.display === 'flex' && Spgem.ui) Spgem.ui.paintPlayer();
      if (Spgem.ui && Spgem.ui.paintQueue) Spgem.ui.paintQueue();
      const settingsSheet = document.getElementById('spgem-sheet-settings');
      if (settingsSheet && settingsSheet.style.display === 'flex' && Spgem.ui) Spgem.ui.paintExtras();
      return;
    }
    if (!app.root || !app.root.isConnected) {
      misses += 1;
      /* Al principio se mira cada latido: es justo cuando Spotify esta montando
       * la pagina. Despues se espacia para no repartirla sin motivo. */
      if (misses < 8 || misses % 4 === 0) refresh();
    } else if (app.parts.main && !app.parts.main.isConnected) refresh();
    /* Biblioteca y reproductor que llegan tarde: se buscan de nuevo en la
     * primera entrada de la pagina, sin tener que recargar. */
    else watchParts();
    pruneTopBar();
    readPlayer();
    paintTrack();
    paintQueueButton();
    syncExplorer();
    if (Spgem.ui) { Spgem.ui.checkSleep(); Spgem.ui.checkLocalFeatures(); }
    /* Sin observador de tamano, la medida vuelve al latido pero espaciada. */
    if (!sizes && Spgem.stats.tick % 4 === 0) updateHeights();
    const sheet = document.getElementById('spgem-sheet-player');
    if (sheet && sheet.style.display === 'flex' && Spgem.ui) Spgem.ui.paintPlayer();
    if (Spgem.ui && Spgem.ui.paintQueue) Spgem.ui.paintQueue();
    const settingsSheet = document.getElementById('spgem-sheet-settings');
    if (settingsSheet && settingsSheet.style.display === 'flex' && Spgem.ui) Spgem.ui.paintExtras();
  }

  function report() {
    const lines = [];
    const settings = Spgem.settings.value;
    const styleNames = { glass: 'completo', lite: 'ligero', solid: 'solido' };
    lines.push(EXT_NAME + ' ' + VERSION);
    lines.push(
      'Extension: ' + (settings.enabled === false ? 'APAGADA | ' : 'encendida | ') +
        'preset: ' + settings.preset +
        ' | vista: ' + settings.mode +
        ' | cristal: ' + (styleNames[settings.style] || settings.style) +
        ' | profundidad: ' + settings.depth + '% | texto: ' + settings.textSize + '%'
    );
    lines.push(
      'Cristal: desenfoque ' + settings.blur + '% | opacidad ' + settings.alpha +
        '% | tinte ' + settings.tint + ' al ' + settings.tintStrength +
        '% | legibilidad ' + settings.legibility + '%'
    );
    lines.push(
      'Capsula: ' + (settings.player === false ? 'sin reproductor' : 'con reproductor') +
        ' | densidad ' + settings.density +
        ' | controles ' + settings.controls +
        ' | gestos ' + (settings.gestures === false ? 'apagados' : 'encendidos') +
        ' | movimiento ' + (settings.motion === false ? 'apagado' : 'encendido')
    );
    if (isDeskView()) {
      const deskParts = ['banner', 'library', 'main', 'right', 'player']
        .map((key) => key + (livePart(key) ? '' : '=NO'))
        .join(' ');
      lines.push('Escritorio: ' + (app.deskMarked ? 'marcado' : 'SIN MARCAR') + ' | piezas ' + deskParts);
    }
    lines.push('Hoja de estilo: ' + (cssReady() || app.sheet || app.styleEl ? 'cargada' : 'NO CARGADA') + (app.cssError ? ' (' + app.cssError + ')' : ''));
    lines.push('CSS aplicado: ' + (cssReady() ? 'si' : 'NO'));
    lines.push('Ventana: ' + window.innerWidth + 'x' + window.innerHeight + ' | pantalla: ' + screen.width + 'x' + screen.height);
    /* La capsula de lado solo se pone con la pantalla horizontal y baja: aqui
     * se ve si esa regla esta entrando. */
    const flat = !!(window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
    lines.push(
      'Horizontal: ' + (flat ? 'si' : 'no') +
        ' | regla ' + (flat && window.innerHeight <= 560 ? 'aplicada' : 'no aplica')
    );
    /* Si la vista se puede arrastrar en horizontal, aqui sale quien desborda. */
    const scroller = document.scrollingElement || HTML;
    lines.push(
      'Desbordes: documento ' + scroller.scrollWidth + '/' + scroller.clientWidth +
        ' | body ' + document.body.scrollWidth + '/' + document.body.clientWidth +
        ' | raiz ' + (app.root ? app.root.scrollWidth + '/' + app.root.clientWidth : '-')
    );
    if (window.visualViewport) {
      const view = window.visualViewport;
      lines.push(
        'Vista visual: ' + Math.round(view.width) + 'x' + Math.round(view.height) +
          ' | escala ' + view.scale.toFixed(2) +
          ' | desplazada ' + Math.round(view.offsetLeft) + ',' + Math.round(view.offsetTop)
      );
    }
    lines.push('Tinte: ' + getComputedStyle(HTML).getPropertyValue('--spgem-tint').trim());
    lines.push('Boton de reproducir: ' + (Spgem.playButton() ? 'encontrado' : 'NO ENCONTRADO'));
    const queueButton = extraControl('queue');
    const queueRootNode = queuePanel();
    const queueSide = document.getElementById('Desktop_PanelContainer_Id');
    lines.push(
      'Cola: boton ' + (queueButton ? 'si' : 'NO') +
        (queueButton ? ' (pulsado ' + (queueButton.getAttribute('aria-pressed') === 'true' ? 'si' : 'no') + ')' : '') +
        ' | panel ' + (queueRootNode ? (queueRootNode.getAttribute('aria-label') || 'sin etiqueta') + ', ' + queueRows(queueRootNode).length + ' filas' : 'NO') +
        ' | aside ' + (queueSide ? (queueSide.getAttribute('aria-label') || 'sin etiqueta') : 'NO')
    );
    const field = searchInput();
    lines.push(
      'Buscador: campo ' +
        (field ? Math.round(field.getBoundingClientRect().width) + 'px' : 'NO ENCONTRADO') +
        ' | enlace ' + (searchLink() ? 'si' : 'no') +
        ' | ruta ' + (inSearchPath() ? 'de busqueda' : 'otra')
    );
    lines.push('Contenedor: ' + (app.root ? 'si, ' + app.root.children.length + ' hijos' : 'NO ENCONTRADO'));
    if (app.root) lines.push('Columnas: ' + getComputedStyle(app.root).gridTemplateColumns);
    lines.push('Medidas: ' + (sizes ? 'observador de tamano' : 'cada 4 latidos'));
    lines.push(
      'Trabajo: ' + Spgem.stats.tick + ' latidos, ' + Spgem.stats.detect + ' detecciones, ' +
        Spgem.stats.prune + ' barridos de la barra, ' + Spgem.stats.scan + ' escaneos'
    );
    lines.push('Tintes en memoria: ' + app.tintCache.size);
    lines.push(
      'Toque: ' + (pressAllowed() ? 'activo' : 'apagado') +
        ' | halo ' + (pressNode && pressNode.isConnected ? 'creado' : 'sin crear') +
        ' | hundido ' + (sinkNode ? sinkNode.tagName.toLowerCase() : 'no')
    );
    lines.push(
      'Comunidad: solo musica ' + (settings.music ? 'si' : 'no') +
        ' | corazon ' + (settings.heart ? 'si' : 'no') +
        ' | atajos ' + (settings.keys === false ? 'apagados' : 'encendidos') +
        ' | gestos ' + (settings.gestures === false ? 'apagados' : 'encendidos')
    );

    const parts = Object.keys(app.parts).map((key) => {
      const node = app.parts[key];
      if (!node) return key + '=NO';
      return (
        key + '=' + Math.round(node.offsetWidth) + 'x' + Math.round(node.offsetHeight) +
        (node.isConnected ? '' : '(fuera)') +
        (node.id ? '#' + node.id : '')
      );
    });
    /* Si falta alguna de las cuatro vigiladas, el informe lo dice: es lo que
     * hacia que hubiera que recargar la pagina. */
    const missing = NEEDED.filter((key) => !livePart(key));
    lines.push('Piezas: ' + parts.join(' ') + (missing.length ? ' | faltan: ' + missing.join(', ') : ''));
    lines.push('Repaso de piezas: ' + lookTries + ' de ' + LOOK_MAX + ' busquedas hechas');
    lines.push(
      'Cajon: ' + (HTML.getAttribute('data-spgem-library') === 'open' ? 'biblioteca abierta' : 'cerrado') +
        ' | biblioteca ' + libraryMark()
    );

    /* Quien mide mas que la ventana: el `body` y sus hijos, que es donde Spotify
     * pone el ancho minimo de escritorio. Los nombres ayudan a saber cual hay
     * que soltar sin adivinar. */
    const wide = [];
    for (const node of [document.body, ...document.body.children]) {
      if (!node || node.getAttribute(Spgem.OWN)) continue;
      const style = getComputedStyle(node);
      const width = Math.round(node.getBoundingClientRect().width);
      const min = style.minWidth;
      const looksWide = min && min !== '0px' && min !== 'auto';
      if (width <= window.innerWidth + 1 && !looksWide) continue;
      wide.push(
        node.tagName.toLowerCase() +
          (node.id ? '#' + node.id : '') +
          ' ' + width + 'px minW ' + min
      );
    }
    if (wide.length) lines.push('Anchos de mas: ' + wide.join(' | '));

    /* Arbol de la biblioteca: dice como esta montada por dentro, que es lo que
     * hace falta para colocarla como cajon sin adivinar. */
    if (app.parts.library) {
      lines.push('');
      lines.push('-- biblioteca --');
      const describe = (node, depth) => {
        if (!node || depth > 3 || lines.length > 470) return;
        const testid = node.getAttribute('data-testid');
        const style = getComputedStyle(node);
        lines.push(
          new Array(depth + 1).join('  ') +
            node.tagName.toLowerCase() +
            (testid ? '[' + testid + ']' : '') +
            ' ' + Math.round(node.offsetWidth) + 'x' + Math.round(node.offsetHeight) +
            ' ' + style.display + '/' + style.overflowY +
            (node.children.length ? ' >' + node.children.length : '')
        );
        for (const kid of [...node.children].slice(0, 6)) describe(kid, depth + 1);
      };
      describe(app.parts.library, 0);
    }

    const inv = Spgem.inventory();
    lines.push('Elementos con data-testid: ' + Spgem.scan('[data-testid]').length);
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

  /* ------------------------------------------------------------------ */
  /* Gestos                                                              */
  /* ------------------------------------------------------------------ */

  /* Solo se leen los gestos que empiezan en la capsula, que es nuestra: asi no
   * se pisa el arrastre de los carruseles de Spotify ni la vuelta atras del
   * borde de Orion. Un toque normal sigue siendo un toque: el gesto solo se
   * dispara si el dedo recorre distancia y en una direccion clara. */
  const SWIPE_MIN = 26;
  const SWIPE_TIME = 800;
  let touchStart = null;
  let swallowUntil = 0;

  const TAB_ORDER = ['home', 'search', 'library'];

  function activeTab() {
    const refs = app.refs.tabs || {};
    for (const key of TAB_ORDER) {
      if (refs[key] && refs[key].classList.contains('is-on')) return key;
    }
    if (HTML.getAttribute('data-spgem-library') === 'open') return 'library';
    if (inSearchPath()) return 'search';
    return 'home';
  }

  function cycleTab(step) {
    const index = TAB_ORDER.indexOf(activeTab());
    const next = TAB_ORDER[(index + step + TAB_ORDER.length) % TAB_ORDER.length];
    goTab(next);
  }

  /* La hoja del reproductor: se abre con el gesto de arriba. */
  const playerOpen = () => {
    const sheet = document.getElementById('spgem-sheet-player');
    return !!sheet && sheet.style.display === 'flex';
  };

  /* Tras un gesto, el clic que el navegador suelta al levantar el dedo se
   * traga: si no, deslizar sobre el boton de reproducir lo pulsaba. */
  function swallowNextClick() {
    swallowUntil = Date.now() + 500;
  }

  function onTouchStart(event) {
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    /* Dos sitios propios donde empezar un gesto: la capsula y la hoja del
     * reproductor, que es la que tapa la capsula cuando esta abierta. */
    const inPill = !!app.refs.pill && app.refs.pill.contains(event.target);
    const sheet = document.getElementById('spgem-sheet-player');
    const inSheet = !inPill && !!sheet && sheet.style.display === 'flex' && sheet.contains(event.target);
    if (!inPill && !inSheet) {
      touchStart = null;
      return;
    }
    touchStart = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      zone: inPill ? 'pill' : 'sheet',
    };
  }

  function onTouchEnd(event) {
    const start = touchStart;
    touchStart = null;
    if (!start || !isMobileView()) return;
    if (Spgem.settings.value.gestures === false) return;
    const touch = event.changedTouches && event.changedTouches[0];
    if (!touch) return;
    if (Date.now() - start.time > SWIPE_TIME) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const across = Math.abs(dx);
    const down = Math.abs(dy);
    if (Math.max(across, down) < SWIPE_MIN) return;
    /* En la hoja del reproductor solo cuenta bajar: es lo que la cierra. */
    if (start.zone === 'sheet') {
      if (dy > 0 && down > across * 1.3 && Spgem.ui) {
        swallowNextClick();
        Spgem.ui.closePlayer();
      }
      return;
    }
    /* Un gesto claro: manda el eje que mas se movio. */
    if (across > down * 1.3) {
      swallowNextClick();
      cycleTab(dx < 0 ? 1 : -1);
      return;
    }
    if (down > across * 1.3) {
      swallowNextClick();
      if (dy < 0) {
        if (Spgem.ui) Spgem.ui.openPlayer();
      } else if (playerOpen()) {
        if (Spgem.ui) Spgem.ui.closePlayer();
      } else {
        closeDrawers();
      }
    }
  }

  /* Se escucha una sola vez, en captura y sin bloquear el desplazamiento: un
   * toque que no es gesto sigue igual. Los gestos se apagan desde el panel. */
  function bindGestures() {
    if (app.gesturesBound) return;
    app.gesturesBound = true;
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    document.addEventListener(
      'click',
      (event) => {
        if (Date.now() > swallowUntil) return;
        if (!app.refs.pill || !app.refs.pill.contains(event.target)) return;
        event.stopPropagation();
        event.preventDefault();
      },
      true
    );
    /* Al cerrar el reproductor completo con el boton de la hoja, no queda
     * ningun clic que tragarse. */
    document.addEventListener(
      'touchcancel',
      () => {
        touchStart = null;
      },
      { passive: true, capture: true }
    );
  }

  /* En escritorio el reproductor nativo hace de minirreproductor: tocar su
   * portada abre nuestra vista de escucha, igual que en la capsula del movil. */
  function bindPlayerOpener() {
    if (app.playerOpenerBound) return;
    app.playerOpenerBound = true;
    document.addEventListener(
      'click',
      (event) => {
        if (!isDeskView() || event.defaultPrevented) return;
        const target = event.target;
        if (!(target instanceof Element) || Spgem.isOwn(target)) return;
        const scope = playerScope();
        if (!scope || !scope.contains(target)) return;
        const opener = target.closest('[data-testid="cover-art-button"],[data-testid="cover-art-image"],img');
        if (!opener || !scope.contains(opener)) return;
        event.preventDefault();
        event.stopPropagation();
        if (Spgem.ui) Spgem.ui.openPlayer();
      },
      true
    );
  }

  /* En escritorio, el boton de cola de Spotify abre nuestro panel lateral.
   * El clic interno de openNativeQueue se deja pasar para que Spotify abra la
   * fuente de datos sin volver a entrar en la interfaz. */
  function bindQueueOpener() {
    if (app.queueOpenerBound) return;
    app.queueOpenerBound = true;
    document.addEventListener(
      'click',
      (event) => {
        if (!isDeskView() || queueClickInternal || event.defaultPrevented) return;
        const target = event.target;
        if (!(target instanceof Element) || Spgem.isOwn(target)) return;
        let button = target.closest('[data-testid="control-button-queue"]');
        if (!button) {
          const candidate = target.closest('button,[role="button"]');
          const scope = playerScope();
          if (candidate && scope && scope.contains(candidate)) {
            const label = Spgem.norm(Spgem.labelOf(candidate) + ' ' + (candidate.getAttribute('data-testid') || ''));
            if (/(^|\s)(cola|queue)(\s|$)/.test(label)) button = candidate;
          }
        }
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        if (Spgem.ui && Spgem.ui.toggleQueue) Spgem.ui.toggleQueue();
        else toggleNativeRight();
      },
      true
    );
  }

  /* ------------------------------------------------------------------ */
  /* Toque: destello de vidrio y hundimiento                             */
  /* ------------------------------------------------------------------ */

  /* Un solo listener delegado para toda la pagina. Cada toque hace nacer un
   * halo en el punto exacto del dedo y hunde un poco la pieza; nada mas. Se
   * animan solo `transform` y `opacity`, que mueve la tarjeta grafica: ni
   * desenfoque ni sombras, que obligarian a recalcular. */
  const PRESS_SELECTOR =
    'button,a,[role="button"],[role="menuitem"],[role="tab"],[role="switch"],[data-testid="tracklist-row"]';

  /* Donde el hundimiento no pisa el `:active` propio de Spotify: nuestras
   * piezas, las filas y las tarjetas. Los botones de Spotify se quedan con su
   * propio efecto, que ya tienen, para no verlo doble. */
  const SINK_SELECTOR =
    '#spgem-pill button:not(.spgem-play),#spgem-pill .spgem-tab,.spgem-sheet button,.spgem-sheet .spgem-tab,' +
    '.spgem-btn,.spgem-seg-item,[data-testid="tracklist-row"],' +
    '[data-encore-id="card"],[data-testid*="card" i]';

  /* El halo mide lo mismo siempre: es un brillo, no un velo sobre la pieza. */
  const PRESS_SIZE = 132;
  const PRESS_MS = 420;

  let pressNode = null;
  let sinkNode = null;
  let sinkTimer = 0;

  /* Con el movimiento apagado no hay destello ni hundimiento: manda el ajuste
   * del panel y tambien la preferencia del sistema. La vista clasica y la
   * extension apagada no se tocan. */
  function pressAllowed() {
    if (!isMobileView() && !isDeskView()) return false;
    if (Spgem.settings.value.motion === false) return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Un solo nodo, reutilizado: no se crea y se tira un elemento por toque. */
  function pressLayer() {
    if (pressNode && pressNode.isConnected) return pressNode;
    pressNode = el('div', { id: 'spgem-press', 'aria-hidden': 'true' });
    document.body.appendChild(pressNode);
    return pressNode;
  }

  function flashPress(x, y) {
    const node = pressLayer();
    const half = PRESS_SIZE / 2;
    node.style.left = Math.round(x - half) + 'px';
    node.style.top = Math.round(y - half) + 'px';
    if (typeof node.animate !== 'function') return;
    try {
      node.animate(
        [
          { transform: 'scale(.32)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1, offset: 0.3 },
          { transform: 'scale(1.72)', opacity: 0 },
        ],
        { duration: PRESS_MS, easing: 'cubic-bezier(.2, .72, .3, 1)' }
      );
    } catch (error) {
      /* sin Web Animations el toque se queda sin destello, y nada mas */
    }
  }

  function sinkUp() {
    window.clearTimeout(sinkTimer);
    sinkTimer = 0;
    if (!sinkNode) return;
    sinkNode.classList.remove('spgem-pressed');
    sinkNode = null;
  }

  function sinkDown(node) {
    if (!node || sinkNode === node) return;
    sinkUp();
    sinkNode = node;
    node.classList.add('spgem-pressed');
    /* Un dedo que se queda apoyado no deja la pieza hundida para siempre. */
    sinkTimer = window.setTimeout(sinkUp, 700);
  }

  function onPress(event) {
    if (!pressAllowed()) return;
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const hit = target.closest(PRESS_SELECTOR);
    /* El destello necesita un punto: con teclado no hay, y ahi solo va el
     * hundimiento. */
    if (hit && typeof event.clientX === 'number' && (event.clientX || event.clientY)) {
      flashPress(event.clientX, event.clientY);
    }
    /* El cajon de la biblioteca y la hoja del reproductor tambien son nuestros
     * y van dentro del selector de hundimiento. */
    const sink = target.closest(SINK_SELECTOR);
    if (sink) sinkDown(sink);
  }

  /* En captura y pasivo: un toque sigue siendo un toque de Spotify. Nada de
   * `preventDefault` aqui. */
  function bindPress() {
    if (app.pressBound) return;
    app.pressBound = true;
    document.addEventListener('pointerdown', onPress, { passive: true, capture: true });
    document.addEventListener('pointerup', sinkUp, { passive: true, capture: true });
    document.addEventListener('pointercancel', sinkUp, { passive: true, capture: true });
  }

  /* ------------------------------------------------------------------ */
  /* Atajos de teclado                                                   */
  /* ------------------------------------------------------------------ */

  /* Las combinaciones reservan Alt+Mayus y dejan intactos los atajos simples
   * de Spotify, incluidos espacio y flechas. */

  /* El boton de "guardar" de la barra de Spotify: el mismo que el corazon. */
  function likeButton() {
    return (
      document.querySelector('[data-testid="add-button"]') ||
      Spgem.findButton(['guardar en tu biblioteca', 'save to your library', 'anadir a tus me gusta'])
    );
  }

  function extraControl(name) {
    const ids = { shuffle: 'control-button-shuffle', repeat: 'control-button-repeat', queue: 'control-button-queue', mute: 'volume-bar-toggle-mute-button' };
    const names = {
      shuffle: ['aleatorio', 'shuffle', 'activar modo aleatorio', 'enable shuffle'],
      repeat: ['repeticion', 'repeat', 'activar repeticion'],
      queue: ['cola', 'queue', 'fila de reproduccion'],
    };
    const byId = ids[name] ? document.querySelector('[data-testid="' + ids[name] + '"]') : null;
    if (byId && !Spgem.isOwn(byId)) return byId;
    if (name === 'mute') {
      const node = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
      if (node && !Spgem.isOwn(node)) return node;
      return Spgem.findButton(['silenciar', 'mute', 'quitar silencio', 'unmute']);
    }
    return names[name] ? Spgem.findButton(names[name], playerScope()) : null;
  }

  let queueClickInternal = false;

  function openNativeQueue() {
    return prepareQueue();
  }

  function openQueue() {
    /* Abrir la cola es abrir la hoja de la extension; el panel de Spotify se
     * abre detras, fuera de la pantalla, para poder leer sus filas. */
    if (Spgem.ui && Spgem.ui.openQueue) return Spgem.ui.openQueue();
    return prepareQueue();
  }

  /* Ultimo recurso: si la hoja no puede leer las filas, se cierra y se abre
   * el panel de cola de Spotify como cajon de la extension. */
  function showQueueDrawer() {
    if (Spgem.ui) Spgem.ui.closeQueue();
    HTML.removeAttribute('data-spgem-queue');
    if (!livePart('right')) refresh();
    HTML.setAttribute('data-spgem-right', 'open');
    HTML.removeAttribute('data-spgem-library');
    paintQueueButton();
    return true;
  }

  function closeNativeQueue() {
    const opened = app.nativeQueueOpenedByUs;
    app.nativeQueueOpenedByUs = false;
    if (opened) {
      const button = extraControl('queue');
      const pressed = button ? button.getAttribute('aria-pressed') : 'false';
      if (button && pressed !== 'false') {
        queueClickInternal = true;
        button.click();
        queueClickInternal = false;
      }
    }
    if (isMobileView()) HTML.removeAttribute('data-spgem-right');
  }

  function isTyping(node) {
    if (!node) return false;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return !!(node.isContentEditable || (node.closest && node.closest('[contenteditable="true"]')));
  }

  function onKey(event) {
    if (!isEnabled() || Spgem.settings.value.keys === false) return;
    if (event.defaultPrevented || event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
    if (isTyping(event.target)) return;
    const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : /^Digit[0-9]$/.test(event.code) ? event.code.slice(5) : String(event.key || '').toLowerCase();
    const action = Object.keys(Spgem.settings.value.keymap).find((name) => Spgem.settings.value.keymap[name] === key);
    if (!action) return;
    /* Primero se busca el boton y luego se decide. Antes se hacia
     * `preventDefault` antes de saber si habia algo que pulsar: si Spotify no
     * tenia ese boton, el atajo no hacia nada y ademas la barra espaciadora
     * dejaba de desplazar la pagina. `control()` ya devuelve si pulso algo. */
    let handled = false;
    if (action === 'play' || action === 'next' || action === 'prev') {
      handled = control(action);
    } else {
      const button = action === 'like' ? likeButton() : extraControl(action);
      if (button) {
        button.click();
        handled = true;
      }
    }
    if (handled) event.preventDefault();
  }

  function bindKeys() {
    if (app.keysBound) return;
    app.keysBound = true;
    document.addEventListener('keydown', onKey, true);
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

    clearLeftovers();
    buildPill();
    bindGestures();
    bindPlayerOpener();
    bindQueueOpener();
    bindPress();
    bindKeys();
    Spgem.settings.subscribe(applySettings);
    applySettings();
    app.ready = true;
    /* applySettings ya arranca el latido si la extension esta encendida; aqui
     * solo se da el primer pase. */
    tick();
  }

  Spgem.layout = {
    init,
    refresh,
    applySettings,
    report,
    control,
    syncTrack,
    seek,
    canSeek,
    coverTint,
    toggleRight,
    openQueue,
    openNativeQueue,
    closeNativeQueue,
    showQueueDrawer,
    toggleQueue,
    prepareQueue,
    queuePanel,
    pinQueuePanel,
    unpinQueuePanel,
    queueItems,
    queueVisible,
    queueEndInfo,
    queueSnapshot,
    playNextFromItem: playNextFromRow,
    progressPercent,
    toggleLibrary,
    closeDrawers,
    isReady: () => app.ready,
  };
})();
