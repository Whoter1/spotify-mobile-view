/* Spotify Mobile View - utilidades compartidas.
 * Los content scripts no admiten import, asi que todo cuelga del objeto
 * global Spgem que crean los modulos en orden. */
(() => {
  'use strict';
  if (window.Spgem) return;
  const Spgem = (window.Spgem = {});

  const SVG_NS = 'http://www.w3.org/2000/svg';
  Spgem.OWN = 'data-spgem';
  /* Contadores para el informe: dicen cuanto trabajo hace la extension. */
  Spgem.stats = { scan: 0, detect: 0, prune: 0, tick: 0 };

  /* Marca todos los nodos que crea la extension, para no confundirlos
   * con los de Spotify al buscar o al leer el informe. */
  Spgem.el = (tag, attrs, children) => {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'text') node.textContent = value;
        else if (key === 'class') node.className = value;
        else if (key === 'style') node.setAttribute('style', value);
        else node.setAttribute(key, value === true ? '' : String(value));
      }
    }
    if (children) {
      for (const child of [].concat(children)) if (child) node.appendChild(child);
    }
    node.setAttribute(Spgem.OWN, '1');
    return node;
  };

  Spgem.isOwn = (node) => !!(node && node.closest && node.closest('[data-spgem]'));

  const ICONS = {
    home: '<path d="M3.6 10.7 12 3.9l8.4 6.8"/><path d="M5.8 9.9V19a1.2 1.2 0 0 0 1.2 1.2h3.1v-4.9h3.8v4.9H17a1.2 1.2 0 0 0 1.2-1.2V9.9"/>',
    search: '<circle cx="10.7" cy="10.7" r="6.1"/><path d="m15.3 15.3 4.4 4.4"/>',
    library: '<path d="M4.4 4.8v14.4"/><path d="M9.6 4.8v14.4"/><path d="m14.4 5.4 4.1 13.4"/>',
    play: '<path d="M7.6 4.9 19 12 7.6 19.1z"/>',
    pause: '<rect x="6.9" y="4.9" width="3.5" height="14.2" rx="1.1"/><rect x="13.6" y="4.9" width="3.5" height="14.2" rx="1.1"/>',
    prev: '<path d="M18.2 6 9.8 12l8.4 6z"/><rect x="5" y="6" width="2.2" height="12" rx="1"/>',
    next: '<path d="M5.8 6 14.2 12 5.8 18z"/><rect x="16.8" y="6" width="2.2" height="12" rx="1"/>',
    close: '<path d="m6.2 6.2 11.6 11.6"/><path d="M17.8 6.2 6.2 17.8"/>',
    down: '<path d="m6.4 9.4 5.6 5.6 5.6-5.6"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5"/>',
    list: '<path d="M4.5 7h15"/><path d="M4.5 12h15"/><path d="M4.5 17h9"/>',
    /* La cola: tres lineas (la lista) y un triangulo (lo que viene despues).
     * El triangulo va relleno porque a 20 px un contorno se cierra y se lee
     * como una mancha; las lineas finas aguantan el trazo. */
    queue: '<path d="M3.5 6h13"/><path d="M3.5 11.5h13"/><path d="M3.5 17h8"/><path d="M15.2 14.3v6.4l5.3-3.2z" fill="currentColor" stroke="none"/>',
  };

  Spgem.icon = (name, size = 22) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const solid = name === 'play' || name === 'pause' || name === 'prev' || name === 'next';
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', solid ? 'currentColor' : 'none');
    svg.setAttribute('stroke', solid ? 'none' : 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICONS[name] || '';
    svg.setAttribute(Spgem.OWN, '1');
    return svg;
  };

  /* ------------------------------------------------------------------ */
  /* Lectura de la pagina                                                */
  /* ------------------------------------------------------------------ */

  /* querySelectorAll que tambien entra en los shadow roots de los
   * componentes web de Spotify. Sin ambito se busca en toda la pagina: era el
   * fallo de las versiones anteriores, que devolvian una lista vacia. */
  const scan = (selector, scope) => {
    Spgem.stats.scan += 1;
    const found = [];
    const pending = [scope || document];
    const visited = new Set();
    while (pending.length) {
      const root = pending.pop();
      if (!root || visited.has(root) || !root.querySelectorAll) continue;
      visited.add(root);
      try {
        found.push(...root.querySelectorAll(selector));
      } catch (e) {
        continue;
      }
      if (root.shadowRoot) pending.push(root.shadowRoot);
      for (const node of root.querySelectorAll('*')) {
        if (node.shadowRoot) pending.push(node.shadowRoot);
      }
    }
    return found;
  };
  Spgem.scan = scan;

  const attr = (node, name) => {
    try {
      return node && node.getAttribute ? node.getAttribute(name) : null;
    } catch (e) {
      return null;
    }
  };

  /* Minusculas y sin tildes, para comparar etiquetas en castellano e ingles. */
  const norm = (value) =>
    String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  Spgem.norm = norm;

  Spgem.labelOf = (node) => (attr(node, 'aria-label') || attr(node, 'title') || '').trim();

  /* Boton o enlace de Spotify por su etiqueta accesible.
   * Se compara el nombre exacto (o el nombre seguido de un espacio) para no
   * confundir "Reproducir" con "Reproducir ahora". */
  Spgem.findButton = (names, scope) => {
    const wanted = names.map(norm);
    for (const node of scan('button,[role="button"],a', scope || document)) {
      if (Spgem.isOwn(node)) continue;
      const candidates = [];
      const label = Spgem.labelOf(node);
      if (label) candidates.push(label);
      const text = (node.textContent || '').trim();
      if (text && text.length < 32) candidates.push(text);
      for (const candidate of candidates) {
        const value = norm(candidate);
        if (!value) continue;
        if (wanted.some((want) => value === want || value.startsWith(want + ' '))) return node;
      }
    }
    return null;
  };

  /* Boton de reproducir o pausar de la barra de Spotify. Se busca primero por
   * su atributo de prueba, que sigue existiendo aunque la barra este oculta;
   * si no esta, por su etiqueta en la mitad baja de la pantalla. */
  Spgem.playButton = () => {
    const byId = document.querySelector('[data-testid="control-button-playpause"]');
    if (byId && !Spgem.isOwn(byId)) return byId;
    let best = null;
    let bestTop = -1;
    for (const node of scan('button,[role="button"]')) {
      if (Spgem.isOwn(node)) continue;
      const value = norm(Spgem.labelOf(node));
      if (value !== 'pausar' && value !== 'reproducir' && value !== 'pause' && value !== 'play') continue;
      const box = node.getBoundingClientRect();
      if (box.top < window.innerHeight * 0.6) continue;
      if (box.top > bestTop) {
        best = node;
        bestTop = box.top;
      }
    }
    return best;
  };

  const TESTIDS = {
    /* La barra de arriba de esta version de Spotify se llama global-nav-bar;
     * la de las anteriores, top-banner o top-bar. */
    banner: ['top-banner', 'top-bar', 'global-nav-bar'],
    nav: ['global-nav'],
    library: ['left-sidebar'],
    main: ['main-view'],
    player: ['now-playing-bar'],
    right: ['right-sidebar'],
  };

  /* El contenedor de la cuadricula no se busca por nombre sino por forma:
   * es el ancestro de las piezas que reparte el ancho entre sus hijos. */
  const depthOf = (node) => {
    let depth = 0;
    let current = node;
    while (current && current.parentElement) {
      current = current.parentElement;
      depth += 1;
    }
    return depth;
  };

  const gridRoot = (seeds) => {
    if (!seeds.length) return null;
    const candidates = [];
    for (const seed of seeds) {
      let node = seed.parentElement;
      for (let depth = 0; node && depth < 10; depth += 1) {
        if (node === document.body || node === document.documentElement) break;
        candidates.push(node);
        node = node.parentElement;
      }
    }

    let best = null;
    let bestScore = 0;
    for (const node of [...new Set(candidates)]) {
      const kids = [...node.children].filter((kid) => !Spgem.isOwn(kid));
      if (kids.length < 2) continue;
      /* Cuantas piezas contiene y cuantos hijos comparten la misma
       * distribucion de columnas: eso distingue una cuadricula real. */
      const contained = seeds.filter((seed) => node.contains(seed)).length;
      const templates = new Map();
      for (const kid of kids) {
        const template = getComputedStyle(kid).gridTemplateColumns || 'none';
        if (!template || template === 'none') continue;
        templates.set(template, (templates.get(template) || 0) + 1);
      }
      let same = 0;
      for (const count of templates.values()) same = Math.max(same, count);
      const score = contained * 20 + same * 5 + Math.min(depthOf(node), 40) * 0.5;
      if (score > bestScore) {
        best = node;
        bestScore = score;
      }
    }
    return best;
  };

  /* Una sola pasada por los data-testid de la pagina para todas las piezas:
   * antes se barria la pagina entera seis veces por deteccion. */
  Spgem.detect = () => {
    Spgem.stats.detect += 1;
    const parts = {};
    const keys = Object.keys(TESTIDS);
    const claimed = new Set();
    let pending = keys.length;
    for (const node of scan('[data-testid]')) {
      if (Spgem.isOwn(node) || claimed.has(node)) continue;
      const id = attr(node, 'data-testid');
      if (!id) continue;
      /* El primer nombre que encaja se queda el nodo: una barra que hace de
       * cabecera no debe acabar marcada tambien como navegacion. */
      for (const key of keys) {
        if (parts[key]) continue;
        if (TESTIDS[key].some((want) => id === want || id.startsWith(want + '-'))) {
          parts[key] = node;
          claimed.add(node);
          pending -= 1;
          break;
        }
      }
      if (!pending) break;
    }
    /* En escritorio el contenido tiene id="main-view" aunque no se marque. */
    if (!parts.main) {
      const byId = document.getElementById('main-view');
      if (byId && !Spgem.isOwn(byId)) parts.main = byId;
    }
    /* El panel derecho (cola y vista "Estas escuchando") tampoco lleva
     * `data-testid`: es un `aside` con id fijo. */
    if (!parts.right) {
      const byId = document.getElementById('Desktop_PanelContainer_Id');
      if (byId && !Spgem.isOwn(byId)) parts.right = byId;
    }

    const seeds = Object.values(parts).filter(Boolean);
    let root = gridRoot(seeds);

    /* Plan B: si la cuadricula no se pudo leer, sube desde el contenido. */
    if (!root) {
      let node = parts.main || document.querySelector('main');
      while (node && node.parentElement && node.parentElement !== document.body) node = node.parentElement;
      if (node && node !== document.body && node !== document.documentElement) root = node;
    }
    return { root, parts };
  };

  /* Inventario para el informe: nombres reales que usa este Spotify. */
  Spgem.inventory = (limit = 120) => {
    const testids = new Map();
    for (const node of scan('[data-testid]')) {
      if (Spgem.isOwn(node)) continue;
      const id = attr(node, 'data-testid');
      if (!id) continue;
      testids.set(id, (testids.get(id) || 0) + 1);
    }
    const labels = new Map();
    for (const node of scan('[aria-label]')) {
      if (Spgem.isOwn(node)) continue;
      const value = (attr(node, 'aria-label') || '').trim();
      if (!value || value.length > 60) continue;
      labels.set(value, (labels.get(value) || 0) + 1);
    }
    const controls = [];
    for (const node of scan('button,[role="button"],input[type="range"],[role="slider"]')) {
      if (Spgem.isOwn(node)) continue;
      const label = Spgem.labelOf(node);
      const testid = attr(node, 'data-testid') || '';
      if (!label && !testid) continue;
      const line = ((label || '(sin nombre)') + (testid ? ' [' + testid + ']' : '')).trim();
      if (!controls.includes(line)) controls.push(line);
    }
    const order = (a, b) => b[1] - a[1];
    return {
      testids: [...testids.entries()].sort(order).slice(0, limit),
      labels: [...labels.entries()].sort(order).slice(0, limit),
      controls: controls.slice(0, limit * 2),
    };
  };
})();
