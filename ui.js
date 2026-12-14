/* Hojas de la extension: ajustes, informe y reproductor a pantalla completa.
 * Las piezas llevan estilos criticos en linea para que las hojas sigan
 * funcionando aunque el CSS de cristal no llegue a cargar. */
(() => {
  'use strict';
  const Spgem = window.Spgem;
  if (!Spgem) return;
  const { el, icon } = Spgem;

  const ui = (Spgem.ui = {});
  const nodes = {};

  /* Datos locales separados por publicacion. No se envian a Spotify. */
  const localKey = 'spgem:extras:' + Spgem.settings.defaults.mode + ':v2';
  const legacyLocalKey = 'spgem:extras:' + Spgem.settings.defaults.mode + ':v1';
  const emptyExtras = () => ({ pins: [], snoozes: [], stats: {}, antiRepeat: false, recentTracks: [] });
  let extras = emptyExtras();
  let migratingExtras = false;
  try {
    let raw = localStorage.getItem(localKey);
    if (!raw) {
      raw = localStorage.getItem(legacyLocalKey);
      migratingExtras = !!raw;
    }
    const saved = JSON.parse(raw || 'null');
    if (saved && Array.isArray(saved.pins) && Array.isArray(saved.snoozes) && saved.stats && typeof saved.stats === 'object' && !Array.isArray(saved.stats)) {
      extras = {
        pins: saved.pins,
        snoozes: saved.snoozes,
        stats: saved.stats,
        antiRepeat: saved.antiRepeat === true,
        recentTracks: Array.isArray(saved.recentTracks) ? saved.recentTracks.filter((key) => typeof key === 'string').slice(-500) : [],
      };
    }
  } catch (error) { extras = emptyExtras(); }
  function saveExtras() {
    try { localStorage.setItem(localKey, JSON.stringify(extras)); return true; }
    catch (error) { return false; }
  }
  if (migratingExtras) saveExtras();
  let lastTrack = '';
  let lastPosition = null;
  let listened = 0;
  let counted = false;
  let lastSkipped = '';
  let lastSkipAt = 0;
  let repeatSkipCount = 0;
  let skipPendingKey = '';
  const MAX_REPEAT_SKIPS = 3;
  let extraMessage = '';

  function currentTrack() { return (Spgem.app && Spgem.app.track) || {}; }
  function snoozeCurrent(kind) {
    const track = currentTrack();
    const name = kind === 'artist' ? track.artist : track.title;
    const key = kind === 'artist' ? Spgem.norm(track.artist) : trackKey(track);
    if (!name || !key) { extraMessage = 'No se pudo identificar la canción o el artista.'; paintExtras(); return; }
    extras.snoozes = extras.snoozes.filter((item) => item.kind !== kind || item.key !== key);
    extras.snoozes.push({ kind, key, name, until: Date.now() + 86400000 });
    const saved = saveExtras();
    extraMessage = (saved ? 'Silenciado por 24 horas: ' : 'Solo en esta sesión: ') + name + '. Usa Deshacer para quitarlo.';
    lastSkipped = '';
    checkLocalFeatures();
    paintExtras();
  }

  function checkLocalFeatures() {
    if (!Spgem.settings.value.enabled) return;
    const track = currentTrack();
    const key = trackKey(track);
    const identity = track.id ? 'id:' + track.id : key ? 'name:' + key : '';
    if (!key || !track.playing) { lastPosition = null; return; }
    const now = Date.now();
    const repeatedStart =
      identity === lastTrack &&
      Number.isFinite(lastPosition) &&
      Number.isFinite(track.cur) &&
      Number.isFinite(track.dur) &&
      track.dur > 0 &&
      track.cur < 5 &&
      lastPosition - track.cur > 10 &&
      (lastPosition >= track.dur - 5 || skipPendingKey === identity);
    if (repeatedStart) {
      lastTrack = '';
      skipPendingKey = '';
    }
    if (identity !== lastTrack) {
      lastTrack = identity;
      lastPosition = null;
      listened = 0;
      counted = false;
      lastSkipped = '';
      if (skipPendingKey && skipPendingKey !== identity) skipPendingKey = '';
      if (extras.antiRepeat) {
        if (extras.recentTracks.includes(identity)) {
          if (repeatSkipCount >= MAX_REPEAT_SKIPS) {
            extraMessage = 'Límite de seguridad: se deja sonar esta repetición tras ' + MAX_REPEAT_SKIPS + ' saltos seguidos.';
            paintLocalPanel();
            paintExtras();
          } else if (Spgem.layout && Spgem.layout.control && Spgem.layout.control('next')) {
            repeatSkipCount += 1;
            lastSkipAt = now;
            skipPendingKey = identity;
            extraMessage = 'Repetición local saltada (' + repeatSkipCount + '/' + MAX_REPEAT_SKIPS + ').';
            paintLocalPanel();
            paintExtras();
            return;
          } else {
            extraMessage = 'No se pudo solicitar el salto a Spotify.';
            paintLocalPanel();
            paintExtras();
          }
        } else {
          repeatSkipCount = 0;
          extras.recentTracks.push(identity);
          if (extras.recentTracks.length > 500) extras.recentTracks.splice(0, extras.recentTracks.length - 500);
          if (!saveExtras()) extraMessage = 'El almacenamiento no está disponible: el anti-repetición dura esta sesión.';
        }
      } else {
        repeatSkipCount = 0;
      }
    }
    if (skipPendingKey === identity) return;
    const blocked = extras.snoozes.some((item) => item.until > now && (item.kind === 'track' ? item.key === key : item.kind === 'artist' && item.key === Spgem.norm(track.artist)));
    if (blocked) {
      /* Un fallo de Spotify o una lista entera silenciada no dispara saltos sin fin. */
      if (lastSkipped !== key && now - lastSkipAt >= 5000 && Spgem.layout && Spgem.layout.control('next')) {
        lastSkipped = key;
        lastSkipAt = now;
      }
      lastPosition = null;
      return;
    }
    if (Number.isFinite(track.cur)) {
      if (lastPosition !== null) {
        const delta = track.cur - lastPosition;
        if (delta > 0 && delta <= 3) listened += delta;
        else if (delta < -10 && track.cur < 5) { listened = 0; counted = false; }
      }
      lastPosition = track.cur;
    }
    if (!counted && listened >= 30) {
      counted = true;
      const statKey = JSON.stringify([track.title, track.artist || '']);
      const entry = extras.stats[statKey] || { title: track.title, artist: track.artist || '', count: 0 };
      entry.count += 1;
      extras.stats[statKey] = entry;
      if (!saveExtras()) extraMessage = 'El almacenamiento no está disponible: las estadísticas duran esta sesión.';
      paintExtras();
    }
  }

  function pinCurrentPage() {
    const path = location.pathname;
    if (!/^\/(playlist|artist)\/[a-zA-Z0-9]+\/?$/.test(path)) {
      extraMessage = 'Abre una playlist o un artista para fijarlo.';
    } else {
      const heading = document.querySelector('main h1, [data-testid="main-view"] h1, h1');
      const name = heading && heading.textContent.trim() || (path.includes('/artist/') ? 'Artista' : 'Playlist');
      extras.pins = extras.pins.filter((item) => item.path !== path);
      extras.pins.push({ path, name: name.slice(0, 120) });
      extraMessage = saveExtras() ? 'Acceso fijado.' : 'Acceso fijado solo durante esta sesión.';
    }
    paintLocalPanel();
  }

  function paintLocalPanel() {
    if (!nodes.localPanel) return;
    const panel = nodes.localPanel;
    panel.textContent = '';
    if (extraMessage) panel.appendChild(el('div', { class: 'spgem-note', text: extraMessage, 'aria-live': 'polite' }));
    panel.appendChild(section('Repeticiones locales'));
    panel.appendChild(toggle('Evitar canciones ya escuchadas', () => extras.antiRepeat === true, (next) => {
      extras.antiRepeat = next;
      repeatSkipCount = 0;
      skipPendingKey = '';
      lastTrack = '';
      extraMessage = next ? 'Anti-repetición activada; usa el historial local guardado en este navegador.' : 'Anti-repetición desactivada.';
      saveExtras();
      checkLocalFeatures();
      paintLocalPanel();
    }));
    panel.appendChild(el('div', { class: 'spgem-note', text: 'Recuerda hasta 500 canciones observadas y salta repeticiones con un máximo de 3 saltos consecutivos. No cambia tu cola de Spotify.' }));
    panel.appendChild(section('Snooze local · 24 horas'));
    const snoozeButtons = el('div', { class: 'spgem-seg spgem-seg-wrap' });
    for (const [kind, label] of [['track', 'Silenciar canción'], ['artist', 'Silenciar artista']]) {
      const button = el('button', { type: 'button', class: 'spgem-seg-item', text: label });
      button.addEventListener('click', () => { snoozeCurrent(kind); paintLocalPanel(); });
      snoozeButtons.appendChild(button);
    }
    panel.appendChild(snoozeButtons);
    const active = extras.snoozes.filter((item) => item.until > Date.now());
    if (!active.length) panel.appendChild(el('div', { class: 'spgem-note', text: 'No hay canciones ni artistas silenciados.' }));
    for (const item of active) {
      const button = el('button', { type: 'button', class: 'spgem-btn', text: 'Deshacer: ' + item.name });
      button.addEventListener('click', () => { extras.snoozes = extras.snoozes.filter((other) => other !== item); saveExtras(); extraMessage = 'Silencio eliminado.'; paintLocalPanel(); });
      panel.appendChild(button);
    }
    panel.appendChild(section('Accesos fijados'));
    const pin = el('button', { type: 'button', class: 'spgem-btn', text: 'Fijar playlist o artista abierto' });
    pin.addEventListener('click', pinCurrentPage);
    panel.appendChild(pin);
    for (const item of extras.pins) {
      if (!/^\/(playlist|artist)\/[a-zA-Z0-9]+\/?$/.test(item.path)) continue;
      const row = el('div', { class: 'spgem-field spgem-field-row' });
      const link = el('a', { href: item.path, text: item.name, style: 'color:inherit;overflow-wrap:anywhere;' });
      const remove = el('button', { type: 'button', class: 'spgem-btn', text: 'Quitar', 'aria-label': 'Quitar ' + item.name });
      remove.addEventListener('click', () => { extras.pins = extras.pins.filter((other) => other !== item); saveExtras(); paintLocalPanel(); });
      row.appendChild(link); row.appendChild(remove); panel.appendChild(row);
    }
    panel.appendChild(section('Mini Wrapped local'));
    panel.appendChild(el('div', { class: 'spgem-note', text: 'Cuenta una escucha tras 30 segundos reproducidos observados; solo en esta pestaña mientras la extensión está activa. No incluye historial anterior ni álbumes.' }));
    const top = Object.values(extras.stats).filter((item) => item && typeof item.count === 'number').sort((a, b) => b.count - a.count).slice(0, 10);
    if (!top.length) panel.appendChild(el('div', { class: 'spgem-note', text: 'Aún no hay escuchas registradas.' }));
    for (const item of top) panel.appendChild(el('div', { class: 'spgem-note', text: item.title + (item.artist ? ' · ' + item.artist : '') + ' — ' + item.count }));
    const artists = new Map();
    for (const item of Object.values(extras.stats)) {
      if (item && item.artist && typeof item.count === 'number') artists.set(item.artist, (artists.get(item.artist) || 0) + item.count);
    }
    if (artists.size) panel.appendChild(el('div', { class: 'spgem-note', text: 'Artistas más escuchados: ' + Array.from(artists.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => name + ' (' + count + ')').join(' · ') }));
    const reset = el('button', { type: 'button', class: 'spgem-btn', text: 'Borrar estadísticas locales' });
    reset.addEventListener('click', () => { extras.stats = {}; saveExtras(); extraMessage = 'Estadísticas borradas.'; paintLocalPanel(); });
    panel.appendChild(reset);
  }

  /* El temporizador vive en esta pestaña; no sobrevive a una recarga. */
  let sleepUntil = 0;
  let sleepMode = '';
  let sleepTrack = '';
  let sleepQueueKey = '';
  let sleepQueueId = '';
  let sleepQueueCount = 0;
  let sleepQueueSignature = '';
  let sleepMessage = 'Desactivado. Mantén Spotify abierto y la extensión encendida.';
  let sleepInterval = 0;

  function trackKey(track) {
    return track && track.title ? track.title + '\n' + (track.artist || '') : '';
  }

  function stopSleep(message) {
    sleepMode = '';
    sleepUntil = 0;
    sleepTrack = '';
    sleepQueueKey = '';
    sleepQueueId = '';
    sleepQueueCount = 0;
    sleepQueueSignature = '';
    window.clearInterval(sleepInterval);
    sleepInterval = 0;
    sleepMessage = message;
  }

  function setSleep(minutes) {
    stopSleep('Temporizador cancelado.');
    if (minutes) {
      sleepMode = 'time';
      sleepUntil = Date.now() + minutes * 60000;
      sleepMessage = '';
      sleepInterval = window.setInterval(checkSleep, 1000);
    }
  }

  function sleepAtTrackEnd() {
    const track = Spgem.app && Spgem.app.track;
    const key = trackKey(track);
    if (!Spgem.settings.value.enabled || !key || !Number.isFinite(track.dur) || track.dur <= 0 || !Number.isFinite(track.cur)) {
      stopSleep('No se puede detectar la canción y su duración. Inicia la reproducción e inténtalo de nuevo.');
      paintExtras();
      return;
    }
    stopSleep('');
    sleepMode = 'track';
    sleepTrack = key;
    sleepInterval = window.setInterval(checkSleep, 1000);
    paintExtras();
  }

  function sleepAtQueueEnd() {
    const info = Spgem.layout && Spgem.layout.queueEndInfo ? Spgem.layout.queueEndInfo() : { ok: false, message: 'No se puede comprobar la cola en esta versión.' };
    if (!Spgem.settings.value.enabled || !info.ok || !info.visible) {
      stopSleep(!Spgem.settings.value.enabled ? 'No se puede activar: la extensión está apagada.' : info.message || 'Abre la cola de Spotify e inténtalo de nuevo.');
      paintExtras();
      return;
    }
    stopSleep('');
    sleepMode = 'queue';
    sleepQueueKey = info.lastKey;
    sleepQueueId = info.lastId || '';
    sleepQueueCount = info.count;
    sleepQueueSignature = info.signature || '';
    sleepInterval = window.setInterval(checkSleep, 1000);
    paintExtras();
  }

  function pauseForSleep() {
    const mode = sleepMode;
    const button = Spgem.playButton();
    const label = Spgem.norm(Spgem.labelOf(button));
    const reason = mode === 'queue' ? 'Final de la cola' : 'Temporizador terminado';
    if (!Spgem.settings.value.enabled) stopSleep('No se pausó: la extensión está apagada.');
    else if (/pausa|pause/.test(label)) {
      button.click();
      stopSleep(reason + ': se solicitó pausar.');
    } else if (/reproducir|play|reanudar|resume/.test(label)) stopSleep(reason + '; la reproducción ya estaba pausada.');
    else stopSleep('No se pudo identificar el reproductor para pausarlo.');
  }

  function checkSleep() {
    if (!sleepMode) return;
    if (sleepMode === 'time' && Date.now() >= sleepUntil) pauseForSleep();
    if (sleepMode === 'track') {
      const track = Spgem.app && Spgem.app.track;
      const key = trackKey(track);
      if (!Spgem.settings.value.enabled) stopSleep('No se pausó: la extensión está apagada.');
      else if (key && key !== sleepTrack) stopSleep('Temporizador cancelado: cambió la canción antes de detectar su final.');
      else if (key && track.playing && Number.isFinite(track.cur) && Number.isFinite(track.dur) && track.dur > 0 && track.cur >= Math.max(0, track.dur - 1.5)) pauseForSleep();
    }
    if (sleepMode === 'queue') {
      const track = Spgem.app && Spgem.app.track;
      const info = Spgem.layout && Spgem.layout.queueEndInfo ? Spgem.layout.queueEndInfo() : { ok: false, message: 'No se puede comprobar la cola.' };
      if (!Spgem.settings.value.enabled) stopSleep('No se pausó: la extensión está apagada.');
      else if (!info.ok || !info.visible) stopSleep('Temporizador de cola cancelado: la cola dejó de estar visible o completa.');
      else if (info.lastKey !== sleepQueueKey || info.count !== sleepQueueCount || info.signature !== sleepQueueSignature || (sleepQueueId && info.lastId !== sleepQueueId)) stopSleep('Temporizador de cola cancelado: la cola cambió.');
      else if (sleepQueueId && track.id === sleepQueueId && track.playing && Number.isFinite(track.cur) && Number.isFinite(track.dur) && track.dur > 0 && track.cur >= Math.max(0, track.dur - 1.5)) pauseForSleep();
    }
    paintExtras();
  }

  function queueSummary() {
    const layout = Spgem.layout;
    if (!layout || !layout.queueVisible || !layout.queueVisible()) return 'Abre la cola de Spotify para leer las canciones visibles.';
    const items = layout.queueItems ? layout.queueItems() : null;
    if (!items) return 'No se pueden leer canciones de la cola en esta vista.';
    if (!items.length) return 'La cola de Spotify está vacía o aún no cargó las canciones.';
    let seconds = 0;
    let count = 0;
    for (const item of items) {
      if (!Number.isFinite(item.seconds)) continue;
      seconds += item.seconds;
      count += 1;
    }
    if (!count) return 'Spotify no muestra la duración de las canciones visibles.';
    const finish = new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return 'Al menos ' + formatTime(seconds) + ' en filas visibles · fin orientativo ' + finish + ' (' + count + ' de ' + items.length + ' filas). No incluye tiempo no visible; la cola puede tener más canciones sin cargar.';
  }

  function paintExtras() {
    if (nodes.timerStatus) nodes.timerStatus.textContent = sleepMode === 'time' ? 'Quedan ' + formatTime(Math.max(0, Math.ceil((sleepUntil - Date.now()) / 1000))) + '. Mantén Spotify abierto.' : sleepMode === 'track' ? 'Se pausará cerca del final de la canción actual. Si cambias de canción, se cancela.' : sleepMode === 'queue' ? 'Se pausará al terminar la última canción confirmada de la cola. Si cambia la cola o deja de estar visible, se cancela.' : sleepMessage;
    if (nodes.queueStatus) nodes.queueStatus.textContent = queueSummary();
  }

  const SHEET_STYLE =
    'position:fixed;inset:0;z-index:2147483000;display:none;align-items:flex-end;' +
    'justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom, 0px));';
  const CARD_STYLE =
    'width:100%;max-width:520px;max-height:84vh;overflow:auto;-webkit-overflow-scrolling:touch;';

  /* Ajustes y cola conservan la cabecera fuera de su zona desplazable. La cola
   * respeta ademas los margenes seguros del iPhone y la Dynamic Island. */
  const SETTINGS_CARD_STYLE =
    'width:100%;max-width:520px;max-height:calc(100dvh - 20px);' +
    'display:flex;flex-direction:column;overflow:hidden;';
  const QUEUE_CARD_STYLE =
    'width:100%;max-width:520px;' +
    'max-height:calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 32px);' +
    'max-height:calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 32px);' +
    'display:flex;flex-direction:column;overflow:hidden;';

  function makeSheet(id) {
    const wrap = el('div', { id, class: 'spgem-sheet', style: SHEET_STYLE });
    if (id === QUEUE_SHEET) wrap.style.paddingTop = 'calc(10px + env(safe-area-inset-top, 0px))';
    /* Ajustes y cola tienen cabecera fija y solo desplazan su propio cuerpo. */
    const style = id === 'spgem-sheet-settings' ? SETTINGS_CARD_STYLE : id === QUEUE_SHEET ? QUEUE_CARD_STYLE : CARD_STYLE;
    const card = el('div', { class: 'spgem-sheet-card', style });
    if (Spgem.app && Spgem.app.cssFailed) {
      /* Sin el CSS de la extension la hoja no tendria fondo ni color. */
      card.style.background = 'rgba(20, 18, 26, .97)';
      card.style.color = '#fff';
      card.style.padding = '14px 16px';
      card.style.borderRadius = '20px';
    }
    wrap.appendChild(card);
    wrap.addEventListener('click', (event) => {
      if (event.target === wrap) close(id);
    });
    document.body.appendChild(wrap);
    return { wrap, card };
  }

  function open(id) {
    const wrap = document.getElementById(id);
    if (!wrap) return;
    wrap.style.display = 'flex';
  }

  function close(id) {
    const wrap = document.getElementById(id);
    if (!wrap) return;
    wrap.style.display = 'none';
    if (id === 'spgem-sheet-settings') {
      nodes.report = null;
      nodes.timerStatus = null;
      nodes.queueStatus = null;
      nodes.localPanel = null;
    }
    if (id === QUEUE_SHEET) {
      document.documentElement.removeAttribute('data-spgem-queue');
      if (Spgem.layout && Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
      nodes.queueSig = '';
    }
  }

  ui.closePlayer = () => close('spgem-sheet-player');

  ui.closeAll = () => {
    close('spgem-sheet-settings');
    close('spgem-sheet-player');
    close(QUEUE_SHEET);
  };

  function iconButton(name, label, onClick, extraClass) {
    const button = el('button', { type: 'button', class: 'spgem-icon-btn' + (extraClass ? ' ' + extraClass : ''), 'aria-label': label, title: label }, [
      icon(name, 22),
    ]);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      onClick(event);
    });
    return button;
  }

  function segmented(options, getValue, onChange) {
    const wrap = el('div', { class: 'spgem-seg', role: 'group' });
    const items = {};
    for (const option of options) {
      const item = el('button', { type: 'button', class: 'spgem-seg-item', text: option.label });
      item.addEventListener('click', () => {
        onChange(option.value);
        paint();
      });
      items[option.value] = item;
      wrap.appendChild(item);
    }
    function paint() {
      const current = getValue();
      for (const [key, item] of Object.entries(items)) {
        item.classList.toggle('is-on', key === current);
      }
    }
    paint();
    return wrap;
  }

  function field(label, control) {
    return el('div', { class: 'spgem-field' }, [
      el('span', { class: 'spgem-label', text: label }),
      control,
    ]);
  }

  /* Un deslizador con su valor a la derecha: los ajustes numericos son todos
   * iguales, asi que se arman con la misma pieza. */
  function slider(label, min, max, step, getValue, onChange) {
    const value = el('span', { class: 'spgem-value', text: getValue() + '%' });
    const input = el('input', {
      type: 'range',
      class: 'spgem-range',
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(getValue()),
      'aria-label': label,
    });
    input.addEventListener('input', () => {
      value.textContent = input.value + '%';
      onChange(Number(input.value));
    });
    return el('div', { class: 'spgem-field' }, [
      el('div', { class: 'spgem-field-head' }, [
        el('span', { class: 'spgem-label', text: label }),
        value,
      ]),
      input,
    ]);
  }

  /* Un interruptor: pastilla con la bola, igual que en el panel del icono. */
  function toggle(label, getValue, onChange) {
    const button = el('button', {
      type: 'button',
      class: 'spgem-switch',
      role: 'switch',
      'aria-label': label,
    });
    const dot = el('span');
    button.appendChild(dot);
    const paint = (current) => {
      button.setAttribute('aria-checked', current ? 'true' : 'false');
    };
    paint(getValue());
    button.addEventListener('click', () => {
      const next = !getValue();
      onChange(next);
      paint(next);
    });
    return el('div', { class: 'spgem-field spgem-field-row' }, [
      el('span', { class: 'spgem-label', text: label }),
      button,
    ]);
  }

  /* Un titulo de seccion: agrupa sin gastar pantalla. */
  const section = (title) => el('p', { class: 'spgem-section', text: title });

  /* ------------------------------------------------------------------ */
  /* Ajustes                                                            */
  /* ------------------------------------------------------------------ */

  ui.openSettings = () => {
    if (!nodes.settings) nodes.settings = makeSheet('spgem-sheet-settings');
    const card = nodes.settings.card;
    card.textContent = '';
    const settings = Spgem.settings;
    const value = () => settings.value;

    /* La tarjeta no baja por su cuenta: es una columna con la cabecera fija
     * arriba y el cuerpo que baja. Antes bajaba la tarjeta entera, y como es mas
     * alta que la pantalla, la cabecera ("Interfaz" y la X) se quedaba fuera de
     * la vista y no habia manera de subir hasta ella. */
    card.appendChild(
      el('div', { class: 'spgem-head' }, [
        el('div', { class: 'spgem-head-title', text: 'Interfaz' }),
        iconButton('close', 'Cerrar', () => close('spgem-sheet-settings')),
      ])
    );

    /* Todo lo demas vive aqui dentro y es lo unico que baja. */
    const body = el('div', { class: 'spgem-sheet-body', id: 'spgem-settings-body' });
    card.appendChild(body);

    const presets = el('div', { class: 'spgem-seg spgem-seg-wrap', role: 'group', 'aria-label': 'Presets' });
    const presetLabels = {
      balanced: 'Equilibrado',
      crystal: 'Cristal',
      performance: 'Rendimiento',
      accessible: 'Accesible',
      desktop: 'Cristal PC',
    };
    for (const name of settings.presetNames) {
      const label = presetLabels[name] || name;
      const button = el('button', { type: 'button', class: 'spgem-seg-item', text: label });
      button.classList.toggle('is-on', value().preset === name);
      button.addEventListener('click', () => {
        settings.applyPreset(name);
        ui.openSettings();
      });
      presets.appendChild(button);
    }
    body.appendChild(field('Preset', presets));

    body.appendChild(
      field(
        'Extension',
        segmented(
          [
            { value: 'on', label: 'Encendida' },
            { value: 'off', label: 'Apagada' },
          ],
          () => (value().enabled === false ? 'off' : 'on'),
          (next) => settings.set({ enabled: next === 'on' })
        )
      )
    );

    body.appendChild(section('Apariencia'));
    body.appendChild(toggle('Modo AMOLED', () => value().amoled === true, (next) => settings.set({ amoled: next })));

    body.appendChild(
      field(
        'Vista',
        segmented(
          [
            { value: 'mobile', label: 'App movil' },
            { value: 'desktop', label: 'Escritorio' },
            { value: 'classic', label: 'Clasica' },
          ],
          () => value().mode,
          (next) => settings.set({ mode: next })
        )
      )
    );

    body.appendChild(
      field(
        'Cristal',
        segmented(
          [
            { value: 'glass', label: 'Completo' },
            { value: 'lite', label: 'Ligero' },
            { value: 'solid', label: 'Solido' },
          ],
          () => value().style,
          (next) => settings.set({ style: next })
        )
      )
    );

    body.appendChild(slider('Profundidad', 60, 140, 5, () => value().depth, (next) => settings.set({ depth: next })));
    body.appendChild(slider('Desenfoque', 0, 140, 5, () => value().blur, (next) => settings.set({ blur: next })));
    body.appendChild(slider('Opacidad del vidrio', 60, 140, 5, () => value().alpha, (next) => settings.set({ alpha: next })));

    body.appendChild(
      field(
        'Tinte',
        segmented(
          [
            { value: 'cover', label: 'Portada' },
            { value: 'fixed', label: 'Fijo' },
          ],
          () => value().tint,
          (next) => settings.set({ tint: next })
        )
      )
    );
    body.appendChild(
      slider('Fuerza del tinte', 0, 140, 5, () => value().tintStrength, (next) => settings.set({ tintStrength: next }))
    );

    body.appendChild(slider('Tamano del texto', 90, 130, 5, () => value().textSize, (next) => settings.set({ textSize: next })));
    body.appendChild(
      slider('Legibilidad', 100, 160, 5, () => value().legibility, (next) => settings.set({ legibility: next }))
    );

    body.appendChild(section('Diseño'));

    body.appendChild(
      toggle('Capsula del reproductor', () => value().player !== false, (next) => settings.set({ player: next }))
    );

    body.appendChild(
      field(
        'Densidad',
        segmented(
          [
            { value: 'compact', label: 'Compacta' },
            { value: 'normal', label: 'Normal' },
            { value: 'roomy', label: 'Espaciosa' },
          ],
          () => value().density,
          (next) => settings.set({ density: next })
        )
      )
    );

    body.appendChild(
      field(
        'Controles',
        segmented(
          [
            { value: 'full', label: 'Completos' },
            { value: 'simple', label: 'Minimos' },
          ],
          () => value().controls,
          (next) => settings.set({ controls: next })
        )
      )
    );

    body.appendChild(
      toggle('Gestos en la capsula', () => value().gestures !== false, (next) => settings.set({ gestures: next }))
    );

    body.appendChild(section('Solo música'));

    body.appendChild(
      toggle('Solo música', () => value().music === true, (next) => settings.set({ music: next }))
    );

    body.appendChild(
      toggle('Corazón clásico', () => value().heart === true, (next) => settings.set({ heart: next }))
    );

    body.appendChild(section('Atajos de teclado'));

    body.appendChild(toggle('Atajos', () => value().keys !== false, (next) => settings.set({ keys: next })));
    body.appendChild(el('div', { class: 'spgem-note', text: 'Usa Alt + Mayús y la letra elegida. Las flechas y los atajos de Spotify no se cambian.' }));
    const actions = { play: 'Reproducir / pausar', prev: 'Anterior', next: 'Siguiente', like: 'Guardar', shuffle: 'Aleatorio', repeat: 'Repetir', queue: 'Cola', mute: 'Silenciar' };
    for (const [action, label] of Object.entries(actions)) {
      const input = el('input', { type: 'text', maxlength: '1', value: value().keymap[action], 'aria-label': 'Tecla para ' + label, style: 'width:3em;text-align:center;background:#222;color:white;border:1px solid #777;border-radius:8px;padding:8px;' });
      input.addEventListener('change', () => {
        const key = input.value.toLowerCase();
        if (!/^[a-z0-9]$/.test(key) || Object.entries(value().keymap).some(([name, assigned]) => name !== action && assigned === key)) {
          input.value = value().keymap[action];
          input.setCustomValidity('Usa una letra o número que no esté asignado.');
          input.reportValidity();
          return;
        }
        input.setCustomValidity('');
        settings.set({ keymap: Object.assign({}, value().keymap, { [action]: key }) });
        input.value = key;
      });
      input.addEventListener('input', () => input.setCustomValidity(''));
      body.appendChild(field(label, input));
    }

    body.appendChild(section('Temporizador de sueño'));
    const timerStatus = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    const timerButtons = el('div', { class: 'spgem-seg spgem-seg-wrap', role: 'group', 'aria-label': 'Temporizador de sueño' });
    for (const minutes of [15, 30, 60, 0]) {
      const button = el('button', { type: 'button', class: 'spgem-seg-item', text: minutes ? minutes + ' min' : 'Cancelar' });
      button.addEventListener('click', () => { setSleep(minutes); paintExtras(); });
      timerButtons.appendChild(button);
    }
    const endTrackButton = el('button', { type: 'button', class: 'spgem-seg-item', text: 'Al terminar la canción' });
    endTrackButton.addEventListener('click', sleepAtTrackEnd);
    timerButtons.appendChild(endTrackButton);
    const endQueueButton = el('button', { type: 'button', class: 'spgem-seg-item', text: 'Al final de la cola' });
    endQueueButton.addEventListener('click', sleepAtQueueEnd);
    timerButtons.appendChild(endQueueButton);
    body.appendChild(timerButtons);
    body.appendChild(timerStatus);
    body.appendChild(el('div', { class: 'spgem-note', text: 'El temporizador de cola solo se activa si Spotify expone todas las filas y su recuento total y la última canción es inequívoca; la cola debe permanecer abierta. Mantén la pestaña visible y la extensión encendida.' }));
    nodes.timerStatus = timerStatus;
    body.appendChild(section('Cola visible'));
    const queueStatus = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    nodes.queueStatus = queueStatus;
    body.appendChild(queueStatus);
    const queueButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Abrir la cola' });
    queueButton.addEventListener('click', () => {
      if (ui.openQueue()) close('spgem-sheet-settings');
    });
    body.appendChild(queueButton);
    nodes.localPanel = el('div');
    body.appendChild(nodes.localPanel);
    paintLocalPanel();
    paintExtras();

    body.appendChild(section('Accesibilidad y rendimiento'));

    body.appendChild(toggle('Movimiento', () => value().motion !== false, (next) => settings.set({ motion: next })));

    const report = el('pre', { class: 'spgem-report', id: 'spgem-report', text: '' });
    report.style.display = 'none';
    nodes.report = report;

    const footer = el('div', { class: 'spgem-footer' }, [
      el('button', { type: 'button', class: 'spgem-btn' }, [
        icon('list', 18),
        el('span', { text: 'Informe' }),
      ]),
      el('button', { type: 'button', class: 'spgem-btn' }, [el('span', { text: 'Restablecer' })]),
    ]);
    const [reportButton, resetButton] = footer.children;

    reportButton.addEventListener('click', () => {
      if (report.style.display !== 'none') {
        report.style.display = 'none';
        return;
      }
      report.textContent = Spgem.layout ? Spgem.layout.report() : 'Sin datos.';
      report.style.display = 'block';
      report.scrollTop = 0;
    });

    resetButton.addEventListener('click', () => {
      settings.reset();
      ui.openSettings();
    });

    body.appendChild(footer);
    body.appendChild(report);
    body.appendChild(
      el('div', {
        class: 'spgem-note',
        text:
          'Los mismos ajustes estan en el icono de la extension en Orion. ' +
          'Ligero deja el desenfoque en la capsula y en la lente. ' +
          'Abre Spotify con el sitio de escritorio: en Orion, menu de la pagina, Version de escritorio.',
      })
    );

    open('spgem-sheet-settings');
  };

  /* ------------------------------------------------------------------ */
  /* Reproductor a pantalla completa                                    */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* Cola: hoja propia con la lista que Spotify tiene en su cola          */
  /* ------------------------------------------------------------------ */

  /* En el telefono el panel de cola de Spotify no se ve. La lista se lee de
   * ese panel aunque no se pinte y se dibuja aqui, en una hoja de la
   * extension. Es solo lectura: muestra lo que Spotify tiene en su cola. */
  const QUEUE_SHEET = 'spgem-sheet-queue';
  let queueAskedAt = 0;

  function queueOpen() {
    const wrap = document.getElementById(QUEUE_SHEET);
    return !!wrap && wrap.style.display === 'flex';
  }

  ui.queueOpen = queueOpen;

  ui.openQueue = () => {
    if (!nodes.queue) nodes.queue = makeSheet(QUEUE_SHEET);
    /* Abre el panel de cola de Spotify; se deja fuera de la pantalla y con
     * alto real para que dibuje sus filas, que son virtuales. */
    document.documentElement.setAttribute('data-spgem-queue', 'open');
    if (Spgem.layout && Spgem.layout.prepareQueue) Spgem.layout.prepareQueue();
    const panel = Spgem.layout && Spgem.layout.queuePanel ? Spgem.layout.queuePanel() : null;
    if (panel && Spgem.layout && Spgem.layout.pinQueuePanel) Spgem.layout.pinQueuePanel(panel);
    queueAskedAt = Date.now();
    nodes.queueSig = '';
    open(QUEUE_SHEET);
    paintQueue();
    return true;
  };

  ui.closeQueue = () => {
    if (queueOpen()) close(QUEUE_SHEET);
    else {
      document.documentElement.removeAttribute('data-spgem-queue');
      if (Spgem.layout && Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
    }
  };

  function queueRow(item, now) {
    return el('div', { class: 'spgem-queue-row' + (now ? ' is-now' : '') }, [
      el('img', { class: 'spgem-queue-cover', alt: '', src: item.cover || null }),
      el('div', { class: 'spgem-queue-meta' }, [
        el('b', { text: item.title }),
        el('span', { text: item.artist || '' }),
      ]),
      el('span', { class: 'spgem-queue-time', text: item.seconds ? formatTime(item.seconds) : '' }),
    ]);
  }

  function queueFallback() {
    const button = el('button', { type: 'button', class: 'spgem-btn spgem-btn-wide', text: 'Ver la cola en Spotify' });
    button.addEventListener('click', () => {
      if (Spgem.layout && Spgem.layout.showQueueDrawer) Spgem.layout.showQueueDrawer();
    });
    return button;
  }

  /* Se llama en cada latido: solo se redibuja si la cola o la cancion cambian,
   * para no perder el sitio donde se estaba desplazando. */
  function paintQueue() {
    if (!queueOpen() || !nodes.queue) return;
    /* El panel de Spotify se queda montado fuera de la pantalla mientras la
     * hoja esta abierta: sin alto no dibuja sus filas virtuales. */
    const panel = Spgem.layout && Spgem.layout.queuePanel ? Spgem.layout.queuePanel() : null;
    if (panel && Spgem.layout && Spgem.layout.pinQueuePanel) Spgem.layout.pinQueuePanel(panel);
    else if (Spgem.layout && Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
    const items = Spgem.layout && Spgem.layout.queueItems ? Spgem.layout.queueItems() : null;
    const waiting = Date.now() - queueAskedAt < 4000;
    const current = currentTrack();
    const sig = JSON.stringify([items, waiting, current.title || '']);
    if (sig === nodes.queueSig) return;
    nodes.queueSig = sig;

    const card = nodes.queue.card;
    const previousBody = card.querySelector('.spgem-queue-body');
    const previousScrollTop = previousBody ? previousBody.scrollTop : 0;
    card.textContent = '';
    card.appendChild(el('div', { class: 'spgem-grip' }));
    card.appendChild(
      el('div', { class: 'spgem-head spgem-queue-head' }, [
        el('div', { class: 'spgem-head-title', text: 'Cola' }),
        iconButton('down', 'Cerrar la cola', () => close(QUEUE_SHEET)),
      ])
    );
    const body = el('div', {
      class: 'spgem-queue-body',
      style: 'flex:1 1 auto;min-height:0;max-height:calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 136px);max-height:calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 136px);overflow-y:auto;-webkit-overflow-scrolling:touch;',
    });
    card.appendChild(body);
    const restoreScroll = () => { body.scrollTop = previousScrollTop; };

    if (!items) {
      body.appendChild(
        el('div', {
          class: 'spgem-note',
          text: waiting
            ? 'Abriendo la cola de Spotify…'
            : 'No se pudo leer la cola. Ábrela con el botón «Cola» del reproductor y vuelve a intentarlo.',
        })
      );
      if (!waiting) body.appendChild(queueFallback());
      restoreScroll();
      return;
    }
    if (!items.length) {
      body.appendChild(el('div', { class: 'spgem-note', text: 'La cola de Spotify está vacía o aún no cargó las canciones.' }));
      body.appendChild(queueFallback());
      restoreScroll();
      return;
    }
    const first = items[0];
    const nowPlaying = !!current.title && Spgem.norm(first.title) === Spgem.norm(current.title);
    const next = nowPlaying ? items.slice(1) : items;
    if (nowPlaying) {
      body.appendChild(el('div', { class: 'spgem-queue-label', text: 'Sonando ahora' }));
      body.appendChild(queueRow(first, true));
    }
    if (next.length) {
      body.appendChild(el('div', { class: 'spgem-queue-label', text: 'A continuación · ' + next.length }));
      for (const item of next) body.appendChild(queueRow(item, false));
    }
    body.appendChild(
      el('div', {
        class: 'spgem-note',
        text: 'Solo lectura: refleja la cola de Spotify. Si Spotify no ha cargado la lista entera, aquí sale solo lo cargado.',
      })
    );
    body.appendChild(queueFallback());
    restoreScroll();
  }


  ui.paintQueue = paintQueue;

  ui.openPlayer = () => {
    if (!nodes.player) nodes.player = makeSheet('spgem-sheet-player');
    const card = nodes.player.card;
    card.textContent = '';

    card.appendChild(el('div', { class: 'spgem-grip' }));
    card.appendChild(
      el('div', { class: 'spgem-head' }, [
        el('div', { class: 'spgem-head-title', text: 'Reproduciendo' }),
        iconButton('down', 'Bajar', () => close('spgem-sheet-player')),
      ])
    );

    const art = el('img', { class: 'spgem-full-art', id: 'spgem-full-art', alt: '' });
    const title = el('div', { class: 'spgem-full-title', id: 'spgem-full-title', text: '' });
    const artist = el('div', { class: 'spgem-full-artist', id: 'spgem-full-artist', text: '' });

    const fill = el('div', { class: 'spgem-full-fill', id: 'spgem-full-fill' });
    const bar = el('div', { class: 'spgem-full-bar', id: 'spgem-full-bar', role: 'slider', 'aria-label': 'Progreso' }, [fill]);
    bar.addEventListener('click', (event) => {
      const rect = bar.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
      if (Spgem.layout) Spgem.layout.seek(pct);
    });

    const times = el('div', { class: 'spgem-times' }, [
      el('span', { id: 'spgem-full-cur', text: '0:00' }),
      el('span', { id: 'spgem-full-dur', text: '0:00' }),
    ]);

    const playButton = iconButton('play', 'Reproducir o pausar', () => {
      if (Spgem.layout) Spgem.layout.control('play');
    }, 'spgem-primary');
    playButton.id = 'spgem-full-play';

    const controls = el('div', { class: 'spgem-full-controls' }, [
      iconButton('prev', 'Anterior', () => {
        if (Spgem.layout) Spgem.layout.control('prev');
      }),
      playButton,
      iconButton('next', 'Siguiente', () => {
        if (Spgem.layout) Spgem.layout.control('next');
      }),
    ]);

    card.appendChild(art);
    card.appendChild(title);
    card.appendChild(artist);
    card.appendChild(bar);
    card.appendChild(times);
    card.appendChild(controls);
    const snooze = el('div', { class: 'spgem-seg spgem-seg-wrap', role: 'group', 'aria-label': 'Snooze local' });
    for (const [kind, label] of [['track', 'Saltar canción 24 h'], ['artist', 'Saltar artista 24 h']]) {
      const button = el('button', { type: 'button', class: 'spgem-seg-item', text: label });
      button.addEventListener('click', () => { snoozeCurrent(kind); status.textContent = extraMessage; });
      snooze.appendChild(button);
    }
    const status = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    card.appendChild(snooze);
    card.appendChild(status);

    const queue = el('button', { type: 'button', class: 'spgem-btn spgem-btn-wide' }, [
      icon('queue', 18),
      el('span', { text: 'Cola' }),
    ]);
    queue.addEventListener('click', () => {
      close('spgem-sheet-player');
      ui.openQueue();
    });
    card.appendChild(queue);

    open('spgem-sheet-player');
    paintPlayer();
  };

  const paintPlayer = () => {
    if (!nodes.player) return;
    const track = (Spgem.app && Spgem.app.track) || {};
    const art = document.getElementById('spgem-full-art');
    const title = document.getElementById('spgem-full-title');
    const artist = document.getElementById('spgem-full-artist');
    const fill = document.getElementById('spgem-full-fill');
    const cur = document.getElementById('spgem-full-cur');
    const dur = document.getElementById('spgem-full-dur');
    const play = document.getElementById('spgem-full-play');

    if (art) {
      if (track.cover) {
        art.src = track.cover;
        art.style.display = 'block';
      } else {
        art.removeAttribute('src');
        art.style.display = 'none';
      }
    }
    if (title) title.textContent = track.title || 'Nada sonando';
    if (artist) artist.textContent = track.artist || '';
    if (fill) {
      const pct = Spgem.layout && Spgem.layout.progressPercent
        ? Spgem.layout.progressPercent()
        : track.pct === null || track.pct === undefined ? 0 : Math.max(0, Math.min(100, track.pct));
      fill.style.transform = 'scaleX(' + (pct / 100) + ')';
    }
    if (cur) cur.textContent = formatTime(track.cur);
    if (dur) dur.textContent = formatTime(track.dur);
    if (play) {
      play.textContent = '';
      play.appendChild(icon(track.playing ? 'pause' : 'play', 26));
    }
  };

  ui.paintPlayer = paintPlayer;
  ui.paintExtras = paintExtras;
  ui.checkSleep = checkSleep;
  ui.checkLocalFeatures = checkLocalFeatures;

  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return '0:00';
    const total = Math.round(value);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hours > 0 ? hours + ':' + pad(minutes) + ':' + pad(seconds) : minutes + ':' + pad(seconds);
  }

  ui.formatTime = formatTime;
})();
