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
  const emptyExtras = () => ({ pins: [], snoozes: [], stats: {}, daily: {}, antiRepeat: false, recentTracks: [], repeatHours: 24 });
  const REPEAT_INTERVALS = [1, 6, 24, 168, 720];
  const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
  function cleanDaily(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    const keys = Object.keys(raw).filter((day) => DAY_KEY.test(day)).sort().slice(-60);
    for (const day of keys) {
      const value = raw[day];
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      if (!Number.isInteger(value.count) || value.count < 0) continue;
      const artists = {};
      if (value.artists && typeof value.artists === 'object' && !Array.isArray(value.artists)) {
        for (const [name, count] of Object.entries(value.artists)) {
          if (typeof name === 'string' && name && Number.isInteger(count) && count > 0) artists[name.slice(0, 200)] = count;
        }
      }
      out[day] = { count: value.count, artists };
    }
    return out;
  }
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
      const nowMigrated = Date.now();
      const recentTracks = Array.isArray(saved.recentTracks)
        ? saved.recentTracks
            .map((entry) => {
              if (typeof entry === 'string') return { key: entry, at: nowMigrated };
              if (entry && typeof entry.key === 'string') {
                return { key: entry.key, at: Number.isFinite(entry.at) ? entry.at : nowMigrated };
              }
              return null;
            })
            .filter(Boolean)
            .slice(-500)
        : [];
      extras = {
        pins: saved.pins,
        snoozes: saved.snoozes,
        stats: saved.stats,
        daily: cleanDaily(saved.daily),
        antiRepeat: saved.antiRepeat === true,
        recentTracks,
        repeatHours: REPEAT_INTERVALS.includes(saved.repeatHours) ? saved.repeatHours : 24,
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
  let pinMessage = '';

  function recentTrackKey(entry) {
    if (typeof entry === 'string') return entry;
    return entry && typeof entry.key === 'string' ? entry.key : '';
  }

  function repeatWindowMs() {
    const hours = Number(extras.repeatHours);
    return (Number.isFinite(hours) && hours > 0 ? hours : 24) * 3600000;
  }

  function recentTrackCount(now) {
    const span = repeatWindowMs();
    return extras.recentTracks.filter((entry) => {
      const key = recentTrackKey(entry);
      if (!key) return false;
      if (typeof entry === 'string') return true;
      if (!Number.isFinite(entry.at) || entry.at <= 0) return true;
      return now - entry.at <= span;
    }).length;
  }

  function pruneRecentTracks(now) {
    const span = repeatWindowMs();
    const before = extras.recentTracks.length;
    extras.recentTracks = extras.recentTracks.filter((entry) => {
      if (!recentTrackKey(entry)) return false;
      if (typeof entry === 'string') return true;
      if (!Number.isFinite(entry.at) || entry.at <= 0) return true;
      return now - entry.at <= span;
    });
    return before !== extras.recentTracks.length;
  }

  function repeatIntervalLabel(hours) {
    if (hours === 1) return '1 hora';
    if (hours === 720) return '30 días';
    if (hours === 168) return '7 días';
    return hours + ' horas';
  }

  function paintRepeatStatus() {
    if (!nodes.repeatStatus) return;
    const count = recentTrackCount(Date.now());
    const state = extras.antiRepeat ? 'Activado' : 'Desactivado';
    let text = 'Bloqueo de repeticiones: ' + state + ' · intervalo ' + repeatIntervalLabel(Number(extras.repeatHours) || 24) +
      ' · ' + count + (count === 1 ? ' canción en el historial reciente' : ' canciones en el historial reciente') +
      ' · límite de ' + MAX_REPEAT_SKIPS + ' saltos seguidos';
    if (extras.antiRepeat && repeatSkipCount > 0) {
      text += ' · ' + repeatSkipCount + ' de ' + MAX_REPEAT_SKIPS + ' saltos usados';
    }
    if (nodes.repeatStatus.textContent !== text) nodes.repeatStatus.textContent = text;
    if (nodes.repeatMessage) {
      nodes.repeatMessage.textContent = extraMessage || '';
      nodes.repeatMessage.hidden = !extraMessage;
    }
  }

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
        const nowAt = now;
        const span = repeatWindowMs();
        pruneRecentTracks(nowAt);
        const alreadyHeard = extras.recentTracks.some((entry) => {
          if (recentTrackKey(entry) !== identity) return false;
          if (typeof entry === 'string') return true;
          if (!Number.isFinite(entry.at) || entry.at <= 0) return true;
          return nowAt - entry.at <= span;
        });
        if (alreadyHeard) {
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
          extras.recentTracks.push({ key: identity, at: nowAt });
          if (extras.recentTracks.length > 500) extras.recentTracks.splice(0, extras.recentTracks.length - 500);
          if (!saveExtras()) extraMessage = 'El almacenamiento no está disponible: el anti-repetición dura esta sesión.';
          paintRepeatStatus();
        }
      } else {
        repeatSkipCount = 0;
        paintRepeatStatus();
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
      const day = localDayKey(new Date());
      const dayEntry = extras.daily[day] || { count: 0, artists: {} };
      dayEntry.count += 1;
      const artistName = track.artist || 'Artista desconocido';
      dayEntry.artists[artistName] = (dayEntry.artists[artistName] || 0) + 1;
      extras.daily[day] = dayEntry;
      if (!saveExtras()) extraMessage = 'El almacenamiento no está disponible: las estadísticas duran esta sesión.';
      paintExtras();
    }
  }

  function pinCurrentPage() {
    const path = location.pathname;
    if (!/^\/(playlist|artist)\/[a-zA-Z0-9]+\/?$/.test(path)) {
      pinMessage = 'Abre una playlist o un artista para fijarlo.';
    } else {
      const heading = document.querySelector('main h1, [data-testid="main-view"] h1, h1');
      const name = heading && heading.textContent.trim() || (path.includes('/artist/') ? 'Artista' : 'Playlist');
      extras.pins = extras.pins.filter((item) => item.path !== path);
      extras.pins.push({ path, name: name.slice(0, 120) });
      pinMessage = saveExtras() ? 'Acceso fijado.' : 'Acceso fijado solo durante esta sesión.';
    }
    paintNavigationPanel();
  }

  function dataCountSummary(counts) {
    return counts.settings + ' ajustes, ' + counts.presets + ' presets, ' + counts.pins + ' accesos fijados, bloqueo de repeticiones ' + (counts.antiRepeat ? 'activado' : 'desactivado') + ', ' + counts.stats + ' estadísticas y ' + counts.history + ' canciones en historial';
  }

  function exportLocalData() {
    const payload = {
      format: 'spgem-local-data',
      version: 1,
      edition: Spgem.settings.defaults.mode,
      settings: Spgem.settings.value,
      local: extras,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spotify-mobile-view-datos-' + payload.edition + '.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { settings: 1, presets: payload.settings.customPresets.length, pins: extras.pins.length, antiRepeat: extras.antiRepeat ? 1 : 0, stats: Object.keys(extras.stats).length, history: extras.recentTracks.length };
  }

  function validateLocalData(data) {
    const rootKeys = ['format', 'version', 'edition', 'settings', 'local'];
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some((key) => !rootKeys.includes(key)) || rootKeys.some((key) => !Object.prototype.hasOwnProperty.call(data, key)) || data.format !== 'spgem-local-data' || data.version !== 1 || data.edition !== Spgem.settings.defaults.mode) return null;
    const local = data.local;
    const localKeys = ['pins', 'snoozes', 'stats', 'antiRepeat', 'recentTracks', 'repeatHours', 'daily'];
    const requiredLocalKeys = ['pins', 'snoozes', 'stats', 'antiRepeat', 'recentTracks', 'repeatHours'];
    if (!local || typeof local !== 'object' || Array.isArray(local) || Object.keys(local).some((key) => !localKeys.includes(key)) || requiredLocalKeys.some((key) => !Object.prototype.hasOwnProperty.call(local, key)) ||
        !Array.isArray(local.pins) || !Array.isArray(local.snoozes) ||
        !local.stats || typeof local.stats !== 'object' || Array.isArray(local.stats) ||
        typeof local.antiRepeat !== 'boolean' || !Array.isArray(local.recentTracks) || !REPEAT_INTERVALS.includes(local.repeatHours)) return null;
    const dailyRaw = Object.prototype.hasOwnProperty.call(local, 'daily') ? local.daily : {};
    if (!dailyRaw || typeof dailyRaw !== 'object' || Array.isArray(dailyRaw)) return null;
    if (Object.entries(dailyRaw).some(([day, value]) => !DAY_KEY.test(day) || !value || typeof value !== 'object' || Array.isArray(value) || !Number.isInteger(value.count) || value.count < 0)) return null;
    if (Object.values(dailyRaw).some((value) => value.artists !== undefined && (!value.artists || typeof value.artists !== 'object' || Array.isArray(value.artists) || Object.entries(value.artists).some(([name, count]) => typeof name !== 'string' || !name || !Number.isInteger(count) || count < 0)))) return null;
    if (local.pins.some((item) => !item || typeof item !== 'object' || typeof item.path !== 'string' || !/^\/(playlist|artist)\/[a-zA-Z0-9]+\/?$/.test(item.path) || typeof item.name !== 'string')) return null;
    if (local.snoozes.some((item) => !item || typeof item !== 'object' || !['track', 'artist'].includes(item.kind) || typeof item.key !== 'string' || typeof item.name !== 'string' || !Number.isFinite(item.until))) return null;
    if (Object.values(local.stats).some((item) => !item || typeof item !== 'object' || typeof item.title !== 'string' || typeof item.artist !== 'string' || !Number.isInteger(item.count) || item.count < 0)) return null;
    if (local.recentTracks.some((item) => !item || typeof item !== 'object' || typeof item.key !== 'string' || !Number.isFinite(item.at))) return null;
    if (local.pins.length > 500 || local.snoozes.length > 500 || local.recentTracks.length > 500 || Object.keys(local.stats).length > 5000) return null;
    return {
      pins: local.pins.map((item) => ({ path: item.path, name: item.name.slice(0, 120) })),
      snoozes: local.snoozes.map((item) => ({ kind: item.kind, key: item.key, name: item.name, until: item.until })),
      stats: JSON.parse(JSON.stringify(local.stats)),
      daily: cleanDaily(dailyRaw),
      antiRepeat: local.antiRepeat,
      recentTracks: local.recentTracks.map((item) => ({ key: item.key, at: item.at })),
      repeatHours: local.repeatHours,
    };
  }

  function importLocalData(data) {
    const nextExtras = validateLocalData(data);
    if (!nextExtras || !Spgem.settings.importData(data.settings)) return null;
    extras = nextExtras;
    const saved = saveExtras();
    extraMessage = saved ? 'Datos locales restaurados.' : 'Datos restaurados solo durante esta sesión: no se pudo guardar el almacenamiento local.';
    pinMessage = '';
    repeatSkipCount = 0;
    skipPendingKey = '';
    lastTrack = '';
    paintRepeatPanel();
    paintLocalPanel();
    paintNavigationPanel();
    paintExtras();
    return {
      settings: 1,
      presets: data.settings.customPresets.length,
      pins: extras.pins.length,
      antiRepeat: extras.antiRepeat ? 1 : 0,
      stats: Object.keys(extras.stats).length,
      history: extras.recentTracks.length,
    };
  }

  ui.exportLocalData = exportLocalData;
  ui.importLocalData = importLocalData;

  /* ------------------------------------------------------------------ */
  /* Mi semana: historial local por día                                 */
  /* ------------------------------------------------------------------ */

  const WEEK_SHEET = 'spgem-sheet-week';
  const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  let weekReturnFocus = null;
  let weekView = null;
  let weekViewToken = 0;

  function localDayKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function weekSnapshot() {
    const now = new Date();
    const days = [];
    let total = 0;
    const artists = new Map();
    for (let offset = 0; offset < 7; offset += 1) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = localDayKey(date);
      const entry = extras.daily[key] || { count: 0, artists: {} };
      const count = Number.isInteger(entry.count) ? entry.count : 0;
      total += count;
      days.push({
        key,
        label: offset === 0 ? 'Hoy' : offset === 1 ? 'Ayer' : WEEKDAYS[date.getDay()],
        count,
      });
      for (const [name, value] of Object.entries(entry.artists || {})) {
        if (!name || !Number.isInteger(value) || value <= 0) continue;
        artists.set(name, (artists.get(name) || 0) + value);
      }
    }
    const topArtists = Array.from(artists.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = days.reduce((value, day) => Math.max(value, day.count), 0);
    return { days, total, max, topArtists };
  }

  function buildWeekSheet() {
    if (nodes.week) return;
    const sheet = makeSheet(WEEK_SHEET);
    const card = sheet.card;
    const header = el('div', { class: 'spgem-week-head' }, [
      el('div', { class: 'spgem-week-heading' }, [
        el('span', { class: 'spgem-week-kicker', text: 'Escuchas locales' }),
        el('h2', { class: 'spgem-week-title', text: 'Mi semana' }),
      ]),
      iconButton('close', 'Cerrar Mi semana', () => closeWeek(), 'spgem-week-close'),
    ]);
    const totalNumber = el('span', { class: 'spgem-week-total-number', text: '0' });
    const totalLabel = el('span', { class: 'spgem-week-total-label', text: 'Escuchas esta semana' });
    const totalBox = el('div', { class: 'spgem-week-total' }, [totalNumber, totalLabel]);
    const daysList = el('div', { class: 'spgem-week-days', role: 'list', 'aria-label': 'Escuchas de los últimos siete días' });
    const empty = el('div', { class: 'spgem-week-empty' });
    const artistsList = el('div', { class: 'spgem-week-artists' });
    const status = el('div', { class: 'spgem-week-status', 'aria-live': 'polite' });
    const clear = el('button', { type: 'button', class: 'spgem-week-clear', text: 'Borrar historial local' });
    clear.addEventListener('click', () => {
      extras.daily = {};
      const saved = saveExtras();
      status.textContent = saved ? 'Historial local borrado.' : 'Historial borrado solo durante esta sesión.';
      paintWeek();
      paintExtras();
    });
    const body = el('div', { class: 'spgem-week-body' }, [
      totalBox,
      el('div', { class: 'spgem-week-card' }, [
        el('span', { class: 'spgem-week-section', text: 'Últimos siete días' }),
        daysList,
        empty,
      ]),
      el('div', { class: 'spgem-week-card' }, [
        el('span', { class: 'spgem-week-section', text: 'Artistas principales' }),
        artistsList,
      ]),
      el('div', { class: 'spgem-week-card spgem-week-clear-card' }, [clear, status]),
    ]);
    card.appendChild(header);
    card.appendChild(body);
    nodes.week = { wrap: sheet.wrap, card, totalNumber, totalLabel, daysList, empty, artistsList, clear, status };
  }

  function paintWeek() {
    if (!nodes.week) return;
    const week = nodes.week;
    const snap = weekSnapshot();
    week.totalNumber.textContent = String(snap.total);
    week.totalLabel.textContent = snap.total === 1 ? 'Escucha esta semana' : 'Escuchas esta semana';
    week.daysList.textContent = '';
    for (const day of snap.days) {
      const width = snap.max > 0 ? Math.round((day.count / snap.max) * 100) : 0;
      const bar = el('span', { class: 'spgem-week-bar', 'aria-hidden': 'true' });
      bar.style.width = width + '%';
      const count = el('span', { class: 'spgem-week-day-count', text: String(day.count) });
      const label = el('span', { class: 'spgem-week-day-label', text: day.label });
      const row = el('div', {
        class: 'spgem-week-day',
        role: 'listitem',
        'aria-label': day.label + ': ' + day.count + (day.count === 1 ? ' escucha' : ' escuchas'),
      }, [
        label,
        el('span', { class: 'spgem-week-bar-track', 'aria-hidden': 'true' }, [bar]),
        count,
      ]);
      row.classList.toggle('is-today', day.key === snap.days[0].key);
      week.daysList.appendChild(row);
    }
    const hasAny = Object.values(extras.daily).some((entry) => entry && entry.count > 0);
    week.empty.textContent = snap.total === 0
      ? (hasAny
        ? 'No hay escuchas en los últimos siete días.'
        : 'Aún no hay escuchas registradas. El registro empieza desde hoy y se guarda solo en esta edición.')
      : '';
    week.empty.style.display = snap.total === 0 ? 'block' : 'none';
    week.artistsList.textContent = '';
    if (!snap.topArtists.length) {
      week.artistsList.appendChild(el('div', { class: 'spgem-week-artist-empty', text: 'Aún no hay artistas registrados esta semana.' }));
    } else {
      for (const [name, count] of snap.topArtists) {
        const row = el('div', { class: 'spgem-week-artist' }, [
          el('span', { class: 'spgem-week-artist-name', text: name }),
          el('span', { class: 'spgem-week-artist-count', text: count + (count === 1 ? ' escucha' : ' escuchas') }),
        ]);
        week.artistsList.appendChild(row);
      }
    }
  }

  function openWeek() {
    if (nodes.week && nodes.week.wrap.style.display === 'flex') {
      paintWeek();
      return;
    }
    buildWeekSheet();
    const wrap = nodes.week.wrap;
    weekReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    weekView = captureView();
    weekViewToken += 1;
    nodes.week.status.textContent = '';
    paintWeek();
    open(WEEK_SHEET);
    window.requestAnimationFrame(() => {
      if (nodes.week && nodes.week.wrap.style.display === 'flex') {
        const current = document.activeElement;
        if (current && wrap.contains(current)) return;
        try { wrap.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
      }
    });
  }

  function closeWeek() {
    const wrap = nodes.week && nodes.week.wrap;
    if (!wrap || wrap.style.display === 'none') return;
    wrap.style.display = 'none';
    const view = weekView;
    const target = weekReturnFocus;
    const token = weekViewToken;
    weekView = null;
    weekReturnFocus = null;
    const restore = () => {
      if (token !== weekViewToken) return;
      if (wrap.style.display === 'flex') return;
      restoreView(view);
      const current = document.activeElement;
      const canTakeFocus = !current || current === document.body || current === document.documentElement || wrap.contains(current);
      if (canTakeFocus && target && target.isConnected && typeof target.focus === 'function') {
        try { target.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
      }
    };
    restore();
    window.requestAnimationFrame(restore);
    window.setTimeout(restore, 45);
  }

  ui.openWeek = openWeek;
  ui.closeWeek = closeWeek;

  function paintRepeatPanel() {
    if (!nodes.repeatPanel) {
      paintRepeatStatus();
      return;
    }
    const panel = nodes.repeatPanel;
    panel.textContent = '';
    panel.appendChild(toggle('Evitar canciones ya escuchadas', () => extras.antiRepeat === true, (next) => {
      extras.antiRepeat = next;
      repeatSkipCount = 0;
      skipPendingKey = '';
      lastTrack = '';
      extraMessage = next ? 'Bloqueo de repeticiones activado; usa el historial local guardado en este navegador.' : 'Bloqueo de repeticiones desactivado.';
      saveExtras();
      checkLocalFeatures();
      paintLocalPanel();
      paintRepeatPanel();
      paintExtras();
    }));
    const interval = segmented(
      REPEAT_INTERVALS.map((hours) => ({ value: String(hours), label: repeatIntervalLabel(hours) })),
      () => String(Number(extras.repeatHours) || 24),
      (next) => {
        extras.repeatHours = Number(next);
        const pruned = pruneRecentTracks(Date.now());
        extraMessage = 'Intervalo del bloqueo: ' + repeatIntervalLabel(extras.repeatHours) + '.' +
          (pruned ? ' Se quitaron las canciones fuera de ese intervalo.' : '');
        saveExtras();
        repeatSkipCount = 0;
        skipPendingKey = '';
        paintRepeatPanel();
        paintLocalPanel();
        paintExtras();
      }
    );
    interval.setAttribute('aria-label', 'Intervalo del bloqueo de repeticiones');
    interval.classList.add('spgem-repeat-intervals');
    panel.appendChild(field('Recordar canciones durante', interval));
    const status = el('div', { class: 'spgem-note', id: 'spgem-repeat-status', 'aria-live': 'polite' });
    panel.appendChild(status);
    const message = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    panel.appendChild(message);
    panel.appendChild(el('div', {
      class: 'spgem-note',
      text: 'Recuerda hasta 500 canciones observadas en este navegador y salta repeticiones con un máximo de 3 saltos seguidos. No cambia tu cola de Spotify.',
    }));
    nodes.repeatStatus = status;
    nodes.repeatMessage = message;
    paintRepeatStatus();
  }

  function paintLocalPanel() {
    if (!nodes.localPanel) return;
    const panel = nodes.localPanel;
    panel.textContent = '';
    if (extraMessage) panel.appendChild(el('div', { class: 'spgem-note', text: extraMessage, 'aria-live': 'polite' }));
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
    paintRepeatStatus();
  }

  function paintNavigationPanel() {
    if (!nodes.navigationPanel) return;
    const panel = nodes.navigationPanel;
    panel.textContent = '';
    if (pinMessage) panel.appendChild(el('div', { class: 'spgem-note', text: pinMessage, 'aria-live': 'polite' }));
    panel.appendChild(section('Accesos fijados'));
    const pin = el('button', { type: 'button', class: 'spgem-btn', text: 'Fijar playlist o artista abierto' });
    pin.addEventListener('click', pinCurrentPage);
    panel.appendChild(pin);
    const pins = extras.pins.filter((item) => /^\/(playlist|artist)\/[a-zA-Z0-9]+\/?$/.test(item.path));
    if (!pins.length) panel.appendChild(el('div', { class: 'spgem-note', text: 'No hay accesos fijados.' }));
    for (const item of pins) {
      const row = el('div', { class: 'spgem-field spgem-field-row' });
      const link = el('a', { href: item.path, text: item.name, style: 'color:inherit;overflow-wrap:anywhere;' });
      const remove = el('button', { type: 'button', class: 'spgem-btn', text: 'Quitar', 'aria-label': 'Quitar ' + item.name });
      remove.addEventListener('click', () => {
        extras.pins = extras.pins.filter((other) => other !== item);
        pinMessage = saveExtras() ? 'Acceso quitado.' : 'Acceso quitado solo durante esta sesión.';
        paintNavigationPanel();
      });
      row.appendChild(link); row.appendChild(remove); panel.appendChild(row);
    }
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

  function timerStatusText() {
    if (sleepMode === 'time') return 'Quedan ' + formatTime(Math.max(0, Math.ceil((sleepUntil - Date.now()) / 1000))) + '. Mantén Spotify abierto.';
    if (sleepMode === 'track') return 'Se pausará cerca del final de la canción actual. Si cambias de canción, se cancela.';
    if (sleepMode === 'queue') return 'Se pausará al terminar la última canción confirmada de la cola. Si cambia la cola o deja de estar visible, se cancela.';
    return sleepMessage;
  }

  function sleepState() {
    return { active: !!sleepMode, mode: sleepMode, text: timerStatusText() };
  }

  function cancelSleep() {
    stopSleep('Temporizador cancelado.');
    paintExtras();
  }

  function queueSummary() {
    const snap = Spgem.layout && Spgem.layout.queueSnapshot ? Spgem.layout.queueSnapshot() : null;
    if (!snap) return 'No se puede leer la cola en esta versión.';
    if (!snap.ok) return snap.message || 'Spotify no muestra la cola.';
    if (!snap.visible) return 'Abre la cola de Spotify para leer las canciones visibles.';
    if (!snap.items.length) return snap.message || 'No hay canciones siguientes en la cola.';
    let seconds = 0;
    let count = 0;
    for (const item of snap.items) {
      if (Number.isFinite(item.seconds)) {
        seconds += item.seconds;
        count += 1;
      }
    }
    if (!count) return snap.items.length + ' canciones siguientes · Spotify no muestra su duración.';
    const finish = new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return snap.items.length + ' canciones siguientes · al menos ' + formatTime(seconds) + ' en ' + count + ' filas visibles · fin orientativo ' + finish + '. No incluye canciones aún no cargadas.';
  }

  function paintExtras() {
    if (nodes.timerStatus) nodes.timerStatus.textContent = timerStatusText();
    if (nodes.queueStatus) nodes.queueStatus.textContent = queueSummary();
    if (nodes.queue && nodes.queue.wrap && nodes.queue.wrap.style.display === 'flex') paintQueue();
    if (nodes.week && nodes.week.wrap && nodes.week.wrap.style.display === 'flex') paintWeek();
  }

  const SHEET_STYLE =
    'position:fixed;inset:0;z-index:2147483000;display:none;align-items:flex-end;' +
    'justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom, 0px));';
  const CARD_STYLE =
    'width:100%;max-width:520px;max-height:84vh;overflow:auto;-webkit-overflow-scrolling:touch;';
  const QUEUE_SHEET = 'spgem-sheet-queue';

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
    const isPlayer = id === 'spgem-sheet-player';
    const isQueue = id === 'spgem-sheet-queue';
    const isWeek = id === 'spgem-sheet-week';
    const isDialog = isPlayer || isQueue || isWeek;
    const wrap = el('div', {
      id,
      class: 'spgem-sheet' + (isPlayer ? ' spgem-player-sheet' : isQueue ? ' spgem-queue-sheet' : isWeek ? ' spgem-week-sheet' : ''),
      style: SHEET_STYLE,
      role: isDialog ? 'dialog' : null,
      'aria-modal': isDialog ? 'true' : null,
      'aria-label': isPlayer ? 'Reproductor' : isQueue ? 'Cola de reproducción' : isWeek ? 'Mi semana' : null,
      tabindex: isDialog ? '-1' : null,
    });
    if (isQueue || isWeek) wrap.style.paddingTop = 'calc(8px + env(safe-area-inset-top, 0px))';
    /* La de ajustes lleva cabecera fija y cuerpo que baja; las demas, una
     * tarjeta normal que baja entera. Reproductor y cola se reparten con sus
     * propias reglas. */
    const style = id === 'spgem-sheet-settings' ? SETTINGS_CARD_STYLE : isDialog ? '' : CARD_STYLE;
    const card = el('div', {
      class: 'spgem-sheet-card' + (isPlayer ? ' spgem-full-card' : isQueue ? ' spgem-queue-card' : isWeek ? ' spgem-week-card' : ''),
      style,
    });
    if (Spgem.app && Spgem.app.cssFailed) {
      /* Sin el CSS de la extension la hoja no tendria fondo ni color. */
      card.style.background = 'rgba(20, 18, 26, .97)';
      card.style.color = '#fff';
      card.style.padding = '14px 16px';
      card.style.borderRadius = '20px';
    }
    wrap.appendChild(card);
    wrap.addEventListener('click', (event) => {
      if (event.target !== wrap) return;
      if (isPlayer) closePlayer();
      else if (isQueue) closeQueue();
      else if (isWeek) closeWeek();
      else close(id);
    });
    if (isDialog) {
      wrap.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (isPlayer) closePlayer();
          else if (isQueue) closeQueue();
          else closeWeek();
          return;
        }
        if (event.key !== 'Tab') return;
        const focusable = Array.from(
          wrap.querySelectorAll('button:not([disabled]),input:not([disabled]),summary,a[href],[tabindex]:not([tabindex="-1"])')
        ).filter((node) => node.getClientRects().length);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (document.activeElement === wrap) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    }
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
      if (nodes.settingsUnsub) {
        nodes.settingsUnsub();
        nodes.settingsUnsub = null;
      }
      nodes.report = null;
      nodes.timerStatus = null;
      nodes.queueStatus = null;
      nodes.localPanel = null;
      nodes.repeatPanel = null;
      nodes.navigationPanel = null;
      nodes.repeatStatus = null;
      nodes.repeatMessage = null;
      nodes.settingsPreview = null;
      nodes.settingsPreviewLabel = null;
    }
    if (id === QUEUE_SHEET) {
      document.documentElement.removeAttribute('data-spgem-queue');
      if (Spgem.layout && Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
    }
  }

  ui.closePlayer = () => closePlayer();

  ui.closeAll = () => {
    close('spgem-sheet-settings');
    closePlayer();
    closeQueue();
    closeWeek();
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

  let settingsTabId = 'appearance';

  const SETTINGS_TABS = [
    { id: 'appearance', label: 'Apariencia' },
    { id: 'navigation', label: 'Navegación' },
    { id: 'playback', label: 'Reproducción' },
  ];

  function syncSettingsPreview(current) {
    const preview = nodes.settingsPreview;
    if (!preview) return;
    preview.setAttribute('data-style', current.style);
    preview.setAttribute('data-density', current.density);
    preview.setAttribute('data-view', current.mode);
    const style = current.style === 'solid' ? 'Cristal sólido' : current.style === 'lite' ? 'Cristal ligero' : 'Cristal completo';
    const density = current.density === 'compact' ? 'Densidad compacta' : current.density === 'roomy' ? 'Densidad espaciosa' : 'Densidad normal';
    if (nodes.settingsPreviewLabel) {
      const text = style + ' · ' + density;
      if (nodes.settingsPreviewLabel.textContent !== text) nodes.settingsPreviewLabel.textContent = text;
    }
  }

  function buildSettingsPreview() {
    const pill = el('div', { class: 'spgem-preview-pill', 'aria-hidden': 'true' }, [
      el('div', { class: 'spgem-preview-track' }, [
        el('div', { class: 'spgem-preview-art' }),
        el('div', { class: 'spgem-preview-meta' }, [
          el('span', { class: 'spgem-preview-title', text: 'Canción de muestra' }),
          el('span', { class: 'spgem-preview-artist', text: 'Artista de ejemplo' }),
        ]),
        el('span', { class: 'spgem-preview-play' }, [icon('play', 14)]),
      ]),
      el('div', { class: 'spgem-preview-progress' }, [el('span')]),
      el('div', { class: 'spgem-preview-tabs' }, [
        el('span', { text: 'Inicio' }),
        el('span', { text: 'Buscar' }),
        el('span', { text: 'Biblioteca' }),
      ]),
    ]);
    const label = el('span', { class: 'spgem-preview-label', id: 'spgem-preview-label' });
    const wrap = el('div', {
      class: 'spgem-settings-preview',
      role: 'group',
      'aria-label': 'Vista previa del cristal y la densidad',
    }, [
      el('div', { class: 'spgem-preview-top' }, [
        el('span', { class: 'spgem-preview-kicker', text: 'Vista previa' }),
        label,
      ]),
      el('div', { class: 'spgem-preview-stage' }, [
        el('span', { class: 'spgem-preview-orb orb-a', 'aria-hidden': 'true' }),
        el('span', { class: 'spgem-preview-orb orb-b', 'aria-hidden': 'true' }),
        el('span', { class: 'spgem-preview-orb orb-c', 'aria-hidden': 'true' }),
        pill,
      ]),
    ]);
    nodes.settingsPreview = wrap;
    nodes.settingsPreviewLabel = label;
    return wrap;
  }

  ui.openSettings = () => {
    if (!nodes.settings) nodes.settings = makeSheet('spgem-sheet-settings');
    if (nodes.settingsUnsub) {
      nodes.settingsUnsub();
      nodes.settingsUnsub = null;
    }
    const card = nodes.settings.card;
    card.textContent = '';
    const settings = Spgem.settings;
    const value = () => settings.value;

    /* La tarjeta no baja por su cuenta: es una columna con la cabecera fija
     * arriba, la vista previa, las pestanas y el cuerpo que baja. */
    card.appendChild(
      el('div', { class: 'spgem-head' }, [
        el('div', { class: 'spgem-head-title', text: 'Personalización' }),
        iconButton('close', 'Cerrar', () => close('spgem-sheet-settings')),
      ])
    );
    card.appendChild(buildSettingsPreview());

    const tablist = el('div', { class: 'spgem-settings-tabs', role: 'tablist', 'aria-label': 'Secciones de personalización' });
    const panels = {};
    const tabButtons = {};
    const body = el('div', { class: 'spgem-sheet-body', id: 'spgem-settings-body' });

    for (const def of SETTINGS_TABS) {
      const button = el('button', {
        type: 'button',
        class: 'spgem-settings-tab',
        role: 'tab',
        id: 'spgem-tab-' + def.id,
        'aria-controls': 'spgem-settings-' + def.id,
        'aria-selected': def.id === settingsTabId ? 'true' : 'false',
        tabindex: def.id === settingsTabId ? '0' : '-1',
        text: def.label,
      });
      tabButtons[def.id] = button;
      tablist.appendChild(button);
      const panel = el('section', {
        class: 'spgem-settings-panel',
        role: 'tabpanel',
        id: 'spgem-settings-' + def.id,
        'aria-labelledby': 'spgem-tab-' + def.id,
        hidden: def.id !== settingsTabId,
      });
      panels[def.id] = panel;
      body.appendChild(panel);
    }

    const selectTab = (id, focus) => {
      if (!panels[id]) return;
      settingsTabId = id;
      for (const def of SETTINGS_TABS) {
        const active = def.id === id;
        tabButtons[def.id].classList.toggle('is-on', active);
        tabButtons[def.id].setAttribute('aria-selected', active ? 'true' : 'false');
        tabButtons[def.id].tabIndex = active ? 0 : -1;
        panels[def.id].hidden = !active;
      }
      body.scrollTop = 0;
      if (focus) tabButtons[id].focus();
    };

    for (const def of SETTINGS_TABS) {
      const button = tabButtons[def.id];
      button.addEventListener('click', () => selectTab(def.id, false));
      button.addEventListener('keydown', (event) => {
        const index = SETTINGS_TABS.findIndex((item) => item.id === settingsTabId);
        let next = null;
        if (event.key === 'ArrowRight') next = (index + 1) % SETTINGS_TABS.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = SETTINGS_TABS.length - 1;
        if (next === null) return;
        event.preventDefault();
        selectTab(SETTINGS_TABS[next].id, true);
      });
    }

    card.appendChild(tablist);
    card.appendChild(body);

    const appearance = panels.appearance;
    const navigation = panels.navigation;
    const playback = panels.playback;

    /* ---------------------------------------------------------- Apariencia -- */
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
    appearance.appendChild(field('Preset', presets));

    const customPresetList = el('div', { class: 'spgem-custom-presets' });
    const paintCustomPresets = () => {
      customPresetList.textContent = '';
      for (const preset of value().customPresets || []) {
        const row = el('div', { class: 'spgem-custom-preset-row' });
        const apply = el('button', {
          type: 'button',
          class: 'spgem-custom-preset-apply' + (value().preset === 'user:' + preset.name.trim().toLocaleLowerCase() ? ' is-on' : ''),
          text: preset.name,
          'aria-label': 'Aplicar preset ' + preset.name,
        });
        apply.addEventListener('click', () => {
          settings.applyPreset(preset.name);
          ui.openSettings();
        });
        const remove = el('button', {
          type: 'button',
          class: 'spgem-custom-preset-delete',
          text: 'Eliminar',
          'aria-label': 'Eliminar preset ' + preset.name,
        });
        remove.addEventListener('click', () => {
          settings.deleteCustomPreset(preset.name);
          ui.openSettings();
        });
        row.appendChild(apply);
        row.appendChild(remove);
        customPresetList.appendChild(row);
      }
    };
    paintCustomPresets();
    appearance.appendChild(field('Presets propios', customPresetList));
    const customPresetName = el('input', {
      type: 'text',
      class: 'spgem-custom-preset-name',
      maxlength: '32',
      placeholder: 'Nombre del preset',
      'aria-label': 'Nombre del preset propio',
    });
    const saveCustomPreset = el('button', { type: 'button', class: 'spgem-btn spgem-custom-preset-save', text: 'Guardar aspecto actual' });
    const customPresetStatus = el('div', { class: 'spgem-note spgem-custom-preset-status', 'aria-live': 'polite' });
    saveCustomPreset.addEventListener('click', () => {
      const result = settings.saveCustomPreset(customPresetName.value);
      customPresetStatus.textContent = result.message || ('Preset «' + result.name + '» guardado en esta edición.');
      if (result.ok) ui.openSettings();
    });
    appearance.appendChild(el('div', { class: 'spgem-custom-preset-save-row' }, [customPresetName, saveCustomPreset]));
    appearance.appendChild(customPresetStatus);
    appearance.appendChild(
      field(
        'Extensión',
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

    appearance.appendChild(section('Cristal y color'));
    appearance.appendChild(toggle('Modo AMOLED', () => value().amoled === true, (next) => settings.set({ amoled: next })));
    appearance.appendChild(
      field(
        'Cristal',
        segmented(
          [
            { value: 'glass', label: 'Completo' },
            { value: 'lite', label: 'Ligero' },
            { value: 'solid', label: 'Sólido' },
          ],
          () => value().style,
          (next) => settings.set({ style: next })
        )
      )
    );
    appearance.appendChild(slider('Profundidad', 60, 140, 5, () => value().depth, (next) => settings.set({ depth: next })));
    appearance.appendChild(slider('Desenfoque', 0, 140, 5, () => value().blur, (next) => settings.set({ blur: next })));
    appearance.appendChild(slider('Opacidad del vidrio', 60, 140, 5, () => value().alpha, (next) => settings.set({ alpha: next })));
    appearance.appendChild(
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
    appearance.appendChild(
      slider('Fuerza del tinte', 0, 140, 5, () => value().tintStrength, (next) => settings.set({ tintStrength: next }))
    );
    appearance.appendChild(
      field(
        'Densidad de la cápsula',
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

    appearance.appendChild(section('Texto y movimiento'));
    appearance.appendChild(slider('Tamaño del texto', 90, 130, 5, () => value().textSize, (next) => settings.set({ textSize: next })));
    appearance.appendChild(
      slider('Legibilidad', 100, 160, 5, () => value().legibility, (next) => settings.set({ legibility: next }))
    );
    appearance.appendChild(toggle('Movimiento', () => value().motion !== false, (next) => settings.set({ motion: next })));
    appearance.appendChild(el('div', { class: 'spgem-note', text: 'El movimiento reducido del sistema también se respeta y apaga las animaciones.' }));

    /* --------------------------------------------------------- Navegación -- */
    navigation.appendChild(section('Vista'));
    navigation.appendChild(
      field(
        'Vista',
        segmented(
          [
            { value: 'mobile', label: 'App móvil' },
            { value: 'desktop', label: 'Escritorio' },
            { value: 'classic', label: 'Clásica' },
          ],
          () => value().mode,
          (next) => settings.set({ mode: next })
        )
      )
    );
    navigation.appendChild(
      toggle('Cápsula del reproductor', () => value().player !== false, (next) => settings.set({ player: next }))
    );
    navigation.appendChild(
      field(
        'Controles de la cápsula',
        segmented(
          [
            { value: 'full', label: 'Completos' },
            { value: 'simple', label: 'Mínimos' },
          ],
          () => value().controls,
          (next) => settings.set({ controls: next })
        )
      )
    );
    navigation.appendChild(
      toggle('Gestos en la cápsula', () => value().gestures !== false, (next) => settings.set({ gestures: next }))
    );

    navigation.appendChild(section('Atajos de teclado'));
    navigation.appendChild(toggle('Atajos', () => value().keys !== false, (next) => settings.set({ keys: next })));
    navigation.appendChild(el('div', { class: 'spgem-note', text: 'Usa Alt + Mayús y la letra elegida. Las flechas y los atajos de Spotify no se cambian.' }));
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
      navigation.appendChild(field(label, input));
    }
    nodes.navigationPanel = el('div');
    navigation.appendChild(nodes.navigationPanel);

    /* -------------------------------------------------------- Reproducción -- */
    playback.appendChild(section('Música'));
    playback.appendChild(toggle('Solo música', () => value().music === true, (next) => settings.set({ music: next })));
    playback.appendChild(toggle('Corazón clásico', () => value().heart === true, (next) => settings.set({ heart: next })));

    playback.appendChild(section('Bloqueo de repeticiones'));
    nodes.repeatPanel = el('div');
    playback.appendChild(nodes.repeatPanel);

    nodes.localPanel = el('div');
    playback.appendChild(nodes.localPanel);

    playback.appendChild(section('Mi semana'));
    const weekButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Abrir Mi semana' });
    weekButton.addEventListener('click', () => {
      close('spgem-sheet-settings');
      openWeek();
    });
    playback.appendChild(weekButton);
    playback.appendChild(el('div', { class: 'spgem-note', text: 'Muestra las escuchas de los últimos siete días registradas en esta edición y sus artistas principales.' }));

    playback.appendChild(section('Temporizador de sueño'));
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
    playback.appendChild(timerButtons);
    playback.appendChild(timerStatus);
    playback.appendChild(el('div', { class: 'spgem-note', text: 'El temporizador de cola solo se activa si Spotify expone todas las filas y su recuento total y la última canción es inequívoca; la cola debe permanecer abierta. Mantén la pestaña visible y la extensión encendida.' }));
    nodes.timerStatus = timerStatus;

    playback.appendChild(section('Cola visible'));
    const queueStatus = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    nodes.queueStatus = queueStatus;
    playback.appendChild(queueStatus);
    const queueButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Abrir cola' });
    queueButton.addEventListener('click', () => {
      if (ui.openQueue()) close('spgem-sheet-settings');
    });
    playback.appendChild(queueButton);

    playback.appendChild(section('Datos locales'));
    playback.appendChild(el('div', { class: 'spgem-note', text: 'Exporta o restaura ajustes, presets propios, accesos fijados, bloqueo de repeticiones, estadísticas e historial de esta edición.' }));
    const dataActions = el('div', { class: 'spgem-local-data-actions' });
    const exportButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Exportar datos JSON' });
    const importButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Importar datos JSON' });
    const importFile = el('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Archivo JSON de datos locales' });
    importFile.style.display = 'none';
    const dataStatus = el('div', { class: 'spgem-note', 'aria-live': 'polite' });
    exportButton.addEventListener('click', () => {
      const counts = exportLocalData();
      dataStatus.textContent = 'Archivo exportado: ' + dataCountSummary(counts) + '.';
    });
    importButton.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', async () => {
      const file = importFile.files && importFile.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const counts = importLocalData(data);
        if (!counts) {
          dataStatus.textContent = 'El archivo no es válido o no corresponde a esta edición. No se modificó ningún dato.';
        } else {
          dataStatus.textContent = 'Datos restaurados: ' + dataCountSummary(counts) + '.';
          ui.openSettings();
        }
      } catch (error) {
        dataStatus.textContent = 'No se pudo leer el JSON. No se modificó ningún dato.';
      }
      importFile.value = '';
    });
    dataActions.appendChild(exportButton);
    dataActions.appendChild(importButton);
    dataActions.appendChild(importFile);
    playback.appendChild(dataActions);
    playback.appendChild(dataStatus);

    /* ---------------------------------------------------- Pie del panel -- */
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
          'Los mismos ajustes están en el icono de la extensión en Orion. ' +
          'Ligero deja el desenfoque en la cápsula y en la lente. ' +
          'Abre Spotify con el sitio de escritorio: en Orion, menú de la página, Versión de escritorio.',
      })
    );

    syncSettingsPreview(value());
    nodes.settingsUnsub = settings.subscribe((next) => syncSettingsPreview(next));
    selectTab(settingsTabId, false);
    paintRepeatPanel();
    paintLocalPanel();
    paintNavigationPanel();
    paintExtras();
    open('spgem-sheet-settings');
  };

  /* ------------------------------------------------------------------ */
  /* Reproductor a pantalla completa                                    */
  /* ------------------------------------------------------------------ */

  let playerReturnFocus = null;
  let playerView = null;
  let playerViewToken = 0;
  let playerScrubbing = false;
  let playerPendingPct = 0;
  let playerPendingAt = 0;
  let playerPendingUntil = 0;
  let playerLastSeekPct = NaN;
  let playerLastSeekAt = 0;
  let playerTrackKey = '';

  function syncPlayerSoon() {
    for (const delay of [70, 260, 700]) {
      window.setTimeout(() => {
        if (Spgem.layout && Spgem.layout.syncTrack) Spgem.layout.syncTrack();
        if (nodes.player && nodes.player.wrap.style.display === 'flex') paintPlayer();
      }, delay);
    }
  }

  function captureView() {
    const scrolled = [];
    const seen = new Set();
    const add = (node) => {
      if (!node || seen.has(node) || Spgem.isOwn(node)) return;
      seen.add(node);
      if (node.scrollTop || node.scrollLeft) {
        scrolled.push({ node, top: node.scrollTop, left: node.scrollLeft });
      }
    };
    add(document.scrollingElement);
    add(document.documentElement);
    add(document.body);
    const main = Spgem.app && Spgem.app.parts && Spgem.app.parts.main;
    add(main);
    if (main && main.querySelectorAll) {
      for (const node of main.querySelectorAll('*')) {
        if (node.scrollTop || node.scrollLeft) add(node);
      }
    }
    for (const root of document.querySelectorAll('[data-spgem-root], [data-spgem-area="main"], [data-spgem-desk="main"], main, [role="main"]')) {
      add(root);
      if (!main && root.querySelectorAll) {
        for (const node of root.querySelectorAll('*')) {
          if (node.scrollTop || node.scrollLeft) add(node);
        }
      }
    }
    if (!main) {
      for (const node of document.querySelectorAll('div,section')) {
        if (node.scrollTop || node.scrollLeft) add(node);
      }
    }
    return { scrolled, x: window.scrollX, y: window.scrollY };
  }

  function restoreView(view) {
    if (!view) return;
    if (Number.isFinite(view.x) && Number.isFinite(view.y)) window.scrollTo(view.x, view.y);
    for (const item of view.scrolled) {
      if (!item.node || !item.node.isConnected) continue;
      if (item.node.scrollTop !== item.top) item.node.scrollTop = item.top;
      if (item.node.scrollLeft !== item.left) item.node.scrollLeft = item.left;
    }
  }

  function closePlayer() {
    const wrap = nodes.player && nodes.player.wrap;
    if (!wrap || wrap.style.display === 'none') return;
    wrap.style.display = 'none';
    const view = playerView;
    const target = playerReturnFocus;
    const token = playerViewToken;
    playerView = null;
    playerReturnFocus = null;
    playerScrubbing = false;
    playerPendingUntil = 0;
    const restore = () => {
      if (token !== playerViewToken) return;
      if (wrap.style.display === 'flex') return;
      restoreView(view);
      const current = document.activeElement;
      const canTakeFocus = !current || current === document.body || current === document.documentElement || wrap.contains(current);
      if (canTakeFocus && target && target.isConnected && typeof target.focus === 'function') {
        try {
          target.focus({ preventScroll: true });
        } catch (error) {
          /* el elemento de origen ya no se puede enfocar */
        }
      }
    };
    restore();
    window.requestAnimationFrame(restore);
    window.setTimeout(restore, 45);
  }

  function playerTotal() {
    const track = currentTrack();
    return Number.isFinite(track.dur) && track.dur > 0 ? track.dur : 0;
  }

  function paintPlayerSeekValue(pct) {
    const value = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
    const range = nodes.player && nodes.player.range;
    const cur = nodes.player && nodes.player.cur;
    const dur = nodes.player && nodes.player.dur;
    const track = currentTrack();
    const total = playerTotal();
    const currentText = total > 0 ? formatTime((total * value) / 100) : formatTime(track.cur);
    const durationText = formatTime(track.dur);
    if (cur && cur.textContent !== currentText) cur.textContent = currentText;
    if (dur && dur.textContent !== durationText) dur.textContent = durationText;
    if (range) {
      if (Math.abs(Number(range.value) - value) > 0.05) range.value = String(value);
      range.style.setProperty('--spgem-seek', value + '%');
      range.setAttribute('aria-valuetext', currentText + ' de ' + durationText);
    }
  }

  function paintPlayerProgress() {
    if (!nodes.player || !nodes.player.wrap || nodes.player.wrap.style.display !== 'flex') return;
    const range = nodes.player.range;
    if (!range) return;
    if (playerScrubbing) {
      paintPlayerSeekValue(Number(range.value) || 0);
      return;
    }
    const track = currentTrack();
    const total = playerTotal();
    const actual = Spgem.layout && Spgem.layout.progressPercent
      ? Spgem.layout.progressPercent()
      : track.pct === null || track.pct === undefined ? 0 : Math.max(0, Math.min(100, track.pct));
    let shown = actual;
    const now = performance.now();
    if (playerPendingUntil) {
      if (Math.abs(actual - playerPendingPct) < 2.5) {
        playerPendingUntil = 0;
      } else if (now < playerPendingUntil) {
        shown = playerPendingPct;
        if (track.playing && total > 0) {
          shown = Math.min(100, shown + ((now - playerPendingAt) / 1000 / total) * 100);
        }
      } else {
        playerPendingUntil = 0;
      }
    }
    paintPlayerSeekValue(shown);
  }

  ui.openPlayer = () => {
    if (nodes.player && nodes.player.wrap.style.display === 'flex') {
      paintPlayer();
      return;
    }
    if (!nodes.player) nodes.player = makeSheet('spgem-sheet-player');
    const card = nodes.player.card;
    const wrap = nodes.player.wrap;
    playerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    playerView = captureView();
    playerViewToken += 1;
    playerScrubbing = false;
    playerPendingUntil = 0;
    playerLastSeekPct = NaN;
    playerLastSeekAt = 0;
    playerTrackKey = '';
    card.textContent = '';

    const art = el('img', {
      class: 'spgem-full-art',
      id: 'spgem-full-art',
      alt: 'Portada de la canción',
      draggable: 'false',
    });
    const title = el('h2', { class: 'spgem-full-title', id: 'spgem-full-title', text: '' });
    const artist = el('div', { class: 'spgem-full-artist', id: 'spgem-full-artist', text: '' });

    const cur = el('span', { id: 'spgem-full-cur', text: '0:00' });
    const dur = el('span', { id: 'spgem-full-dur', text: '0:00' });
    const range = el('input', {
      type: 'range',
      class: 'spgem-full-range',
      id: 'spgem-full-range',
      min: '0',
      max: '100',
      step: '0.1',
      value: '0',
      'aria-label': 'Posición de la canción',
    });

    const commitSeek = (pct) => {
      const value = Math.max(0, Math.min(100, Number(pct) || 0));
      const now = performance.now();
      if (Math.abs(value - playerLastSeekPct) < 0.05 && now - playerLastSeekAt < 250) return true;
      if (!Spgem.layout || !Spgem.layout.seek || !Spgem.layout.seek(value)) return false;
      playerLastSeekPct = value;
      playerLastSeekAt = now;
      playerPendingPct = value;
      playerPendingAt = now;
      playerPendingUntil = now + 1400;
      paintPlayerSeekValue(value);
      return true;
    };

    range.addEventListener('pointerdown', () => {
      if (!range.disabled) playerScrubbing = true;
    });
    range.addEventListener('input', () => {
      const value = Math.max(0, Math.min(100, Number(range.value) || 0));
      paintPlayerSeekValue(value);
      if (!playerScrubbing) commitSeek(value);
    });
    range.addEventListener('change', () => {
      playerScrubbing = false;
      commitSeek(Number(range.value) || 0);
    });
    const finishScrub = () => {
      if (!playerScrubbing) return;
      playerScrubbing = false;
      commitSeek(Number(range.value) || 0);
    };
    range.addEventListener('pointerup', finishScrub);
    range.addEventListener('lostpointercapture', finishScrub);
    range.addEventListener('pointercancel', () => {
      if (!playerScrubbing) return;
      playerScrubbing = false;
      playerPendingUntil = 0;
      paintPlayer();
    });

    const times = el('div', { class: 'spgem-times' }, [cur, dur]);
    const seekBox = el('div', { class: 'spgem-full-seek' }, [range, times]);

    const playButton = iconButton('play', 'Reproducir', () => {
      if (Spgem.layout) Spgem.layout.control('play');
      syncPlayerSoon();
    }, 'spgem-primary');
    playButton.id = 'spgem-full-play';

    const controls = el('div', { class: 'spgem-full-controls' }, [
      iconButton('prev', 'Anterior', () => {
        if (Spgem.layout) Spgem.layout.control('prev');
        syncPlayerSoon();
      }),
      playButton,
      iconButton('next', 'Siguiente', () => {
        if (Spgem.layout) Spgem.layout.control('next');
        syncPlayerSoon();
      }),
    ]);

    const head = el('div', { class: 'spgem-player-head' }, [
      el('span', { class: 'spgem-player-kicker', text: 'Reproduciendo' }),
      iconButton('down', 'Volver a la vista anterior', closePlayer, 'spgem-player-close'),
    ]);

    const snooze = el('div', { class: 'spgem-seg spgem-seg-wrap', role: 'group', 'aria-label': 'Silencio local' });
    for (const [kind, label] of [['track', 'Silenciar canción 24 h'], ['artist', 'Silenciar artista 24 h']]) {
      const button = el('button', { type: 'button', class: 'spgem-seg-item', text: label });
      button.addEventListener('click', () => {
        snoozeCurrent(kind);
        const note = document.getElementById('spgem-player-status');
        if (note) note.textContent = extraMessage;
      });
      snooze.appendChild(button);
    }

    const more = el('details', { class: 'spgem-player-more' }, [
      el('summary', { text: 'Más opciones' }),
      snooze,
    ]);

    if (Spgem.layout) {
      const queue = el('button', { type: 'button', class: 'spgem-btn spgem-btn-wide' }, [
        icon('queue', 18),
        el('span', { text: 'Cola' }),
      ]);
      queue.addEventListener('click', () => {
        if (Spgem.layout) Spgem.layout.toggleRight();
      });
      more.appendChild(queue);
    }

    const status = el('div', { class: 'spgem-note', id: 'spgem-player-status', 'aria-live': 'polite' });
    const panel = el('div', { class: 'spgem-player-panel' }, [
      head,
      title,
      artist,
      seekBox,
      controls,
      more,
      status,
    ]);

    card.appendChild(el('div', { class: 'spgem-grip', 'aria-hidden': 'true' }));
    card.appendChild(art);
    card.appendChild(panel);
    nodes.player.range = range;
    nodes.player.cur = cur;
    nodes.player.dur = dur;
    nodes.player.art = art;
    nodes.player.title = title;
    nodes.player.artist = artist;
    nodes.player.play = playButton;
    open('spgem-sheet-player');
    if (Spgem.layout && Spgem.layout.syncTrack) Spgem.layout.syncTrack();
    paintPlayer();

    window.requestAnimationFrame(() => {
      if (nodes.player && nodes.player.wrap.style.display === 'flex') {
        const current = document.activeElement;
        if (current && nodes.player.wrap.contains(current)) return;
        try {
          nodes.player.wrap.focus({ preventScroll: true });
        } catch (error) {
          /* el foco no cambia el desplazamiento de la vista anterior */
        }
      }
    });
  };

  const paintPlayer = () => {
    if (!nodes.player) return;
    const wrap = nodes.player.wrap;
    if (!wrap || wrap.style.display !== 'flex') return;
    const track = currentTrack();
    const playerIdentity = JSON.stringify([track.id || '', track.title || '', track.artist || '']);
    if (playerIdentity !== playerTrackKey) {
      playerTrackKey = playerIdentity;
      playerScrubbing = false;
      playerPendingUntil = 0;
      playerLastSeekPct = NaN;
      playerLastSeekAt = 0;
    }
    const art = nodes.player.art;
    const title = nodes.player.title;
    const artist = nodes.player.artist;
    const play = nodes.player.play;

    if (art) {
      if (track.cover) {
        if (art.getAttribute('src') !== track.cover) art.src = track.cover;
        art.alt = track.title ? 'Portada de ' + track.title : 'Portada del álbum';
        art.style.display = 'block';
      } else {
        art.removeAttribute('src');
        art.style.display = 'none';
      }
    }
    if (title) title.textContent = track.title || 'Nada sonando';
    if (artist) artist.textContent = track.artist || '';
    const tint = Spgem.layout && Spgem.layout.coverTint ? Spgem.layout.coverTint(track.cover) : '';
    if (tint) wrap.style.setProperty('--spgem-player-tint', tint);
    else wrap.style.removeProperty('--spgem-player-tint');
    if (play) {
      const state = track.playing ? 'pause' : 'play';
      const label = track.playing ? 'Pausar' : 'Reproducir';
      if (play.getAttribute('data-state') !== state) {
        play.setAttribute('data-state', state);
        play.textContent = '';
        play.appendChild(icon(state, 28));
      }
      play.setAttribute('aria-label', label);
      play.title = label;
    }
    const range = nodes.player.range;
    if (range) {
      const seekable = !Spgem.layout || !Spgem.layout.canSeek ? true : Spgem.layout.canSeek();
      range.disabled = !seekable;
    }
    paintPlayerProgress();
  };

  /* ------------------------------------------------------------------ */
  /* Cola de reproducción y temporizador                                */
  /* ------------------------------------------------------------------ */

  let queueReturnFocus = null;
  let queueView = null;
  let queueViewToken = 0;
  let queueAskedAt = 0;

  function queueIsOpen() {
    return !!(nodes.queue && nodes.queue.wrap && nodes.queue.wrap.style.display === 'flex');
  }

  function buildQueueSheet() {
    if (nodes.queue) return;
    const sheet = makeSheet('spgem-sheet-queue');
    const card = sheet.card;
    const header = el('div', { class: 'spgem-queue-head' }, [
      el('div', { class: 'spgem-queue-heading' }, [
        el('span', { class: 'spgem-queue-kicker', text: 'Reproducción' }),
        el('h2', { class: 'spgem-queue-title', text: 'Cola' }),
      ]),
      iconButton('close', 'Cerrar cola', () => closeQueue(), 'spgem-queue-close'),
    ]);
    const nowArt = el('img', { class: 'spgem-queue-now-art', alt: '', draggable: 'false' });
    const nowTitle = el('div', { class: 'spgem-queue-now-title', text: 'Nada sonando' });
    const nowArtist = el('div', { class: 'spgem-queue-now-artist', text: '' });
    const nowBox = el('div', { class: 'spgem-queue-now' }, [
      nowArt,
      el('div', { class: 'spgem-queue-now-meta' }, [
        el('span', { class: 'spgem-queue-now-label', text: 'Canción actual' }),
        nowTitle,
        nowArtist,
      ]),
    ]);
    const timerState = el('span', { class: 'spgem-queue-timer-state', text: 'Desactivado' });
    const timerStatus = el('div', { class: 'spgem-queue-timer-status', 'aria-live': 'polite' });
    const timerHint = el('div', { class: 'spgem-queue-timer-hint' });
    const endButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Pausar al final de la cola' });
    const cancelButton = el('button', { type: 'button', class: 'spgem-btn', text: 'Cancelar temporizador' });
    const timerBox = el('section', { class: 'spgem-queue-timer', 'aria-label': 'Temporizador' }, [
      el('div', { class: 'spgem-queue-timer-head' }, [
        el('span', { class: 'spgem-queue-timer-kicker', text: 'Temporizador' }),
        timerState,
      ]),
      timerStatus,
      timerHint,
      el('div', { class: 'spgem-queue-timer-actions' }, [endButton, cancelButton]),
    ]);
    const listCount = el('span', { class: 'spgem-queue-list-count', text: '0' });
    const listHead = el('div', { class: 'spgem-queue-list-head' }, [
      el('span', { class: 'spgem-queue-list-title', text: 'A continuación' }),
      listCount,
    ]);
    const search = el('input', {
      type: 'search',
      class: 'spgem-queue-search',
      placeholder: 'Buscar por título o artista',
      'aria-label': 'Buscar en la cola por título o artista',
      autocomplete: 'off',
    });
    const clearSearch = el('button', {
      type: 'button',
      class: 'spgem-queue-clear',
      text: 'Limpiar filtro',
      'aria-label': 'Limpiar búsqueda en la cola',
    });
    const searchSummary = el('div', { class: 'spgem-queue-search-summary', 'aria-live': 'polite' });
    const searchScope = el('div', { class: 'spgem-queue-search-scope' });
    searchScope.style.display = 'none';
    const searchBox = el('div', { class: 'spgem-queue-searchbox' }, [
      el('div', { class: 'spgem-queue-search-row' }, [search, clearSearch]),
      searchSummary,
      searchScope,
    ]);
    search.addEventListener('input', () => paintQueue());
    clearSearch.addEventListener('click', () => {
      search.value = '';
      paintQueue();
      try { search.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
    });
    const list = el('div', { class: 'spgem-queue-list' });
    const listEmpty = el('div', { class: 'spgem-queue-empty', text: 'Cargando la cola de Spotify…' });
    const fallback = el('button', { type: 'button', class: 'spgem-btn spgem-btn-wide', text: 'Ver la cola en Spotify' });
    fallback.style.display = 'none';
    fallback.addEventListener('click', () => {
      if (Spgem.layout && Spgem.layout.showQueueDrawer) Spgem.layout.showQueueDrawer();
    });
    const actionStatus = el('div', { class: 'spgem-queue-status', 'aria-live': 'polite' });
    const note = el('div', { class: 'spgem-queue-note', text: 'Se muestran las canciones que Spotify ya cargó en la cola.' });
    const body = el('div', { class: 'spgem-queue-body' }, [nowBox, timerBox, searchBox, listHead, list, listEmpty, fallback, actionStatus, note]);
    card.appendChild(header);
    card.appendChild(body);

    endButton.addEventListener('click', () => {
      sleepAtQueueEnd();
      paintQueue();
    });
    cancelButton.addEventListener('click', () => {
      cancelSleep();
      paintQueue();
    });

    nodes.queue = {
      wrap: sheet.wrap,
      card,
      art: nowArt,
      title: nowTitle,
      artist: nowArtist,
      timerState,
      timerStatus,
      timerHint,
      endButton,
      cancelButton,
      listCount,
      list,
      listEmpty,
      fallback,
      actionStatus,
      search,
      clearSearch,
      searchSummary,
      searchScope,
      signature: '',
    };
  }

  function queueRow(item) {
    const art = el('img', { class: 'spgem-queue-item-art', alt: '', draggable: 'false' });
    if (item.cover) {
      art.src = item.cover;
      art.style.display = 'block';
    } else {
      art.style.display = 'none';
    }
    const info = el('div', { class: 'spgem-queue-item-info' }, [
      el('div', { class: 'spgem-queue-item-title', text: item.title }),
      el('div', { class: 'spgem-queue-item-meta', text: item.artist || 'Artista desconocido' }),
    ]);
    const time = el('span', { class: 'spgem-queue-item-time', text: Number.isFinite(item.seconds) ? formatTime(item.seconds) : '—' });
    const next = el('button', {
      type: 'button',
      class: 'spgem-queue-item-next',
      text: 'A continuación',
      'aria-label': 'Reproducir ' + item.title + (item.artist ? ' de ' + item.artist : '') + ' a continuación',
    });
    next.addEventListener('click', async () => {
      if (nodes.queue && nodes.queue.actionStatus) nodes.queue.actionStatus.textContent = 'Consultando las opciones nativas de Spotify…';
      let message;
      try {
        message = Spgem.layout && Spgem.layout.playNextFromItem
          ? await Spgem.layout.playNextFromItem(item)
          : 'No se puede usar el menú nativo de Spotify.';
      } catch (error) {
        message = 'No se pudo usar el menú nativo de Spotify para esta canción.';
      }
      if (nodes.queue && nodes.queue.actionStatus) nodes.queue.actionStatus.textContent = message;
      paintQueue();
    });
    return el('div', { class: 'spgem-queue-item' }, [art, info, time, next]);
  }

  function paintQueue() {
    if (!queueIsOpen() || !Spgem.layout) return;
    const q = nodes.queue;
    const panel = Spgem.layout.queuePanel ? Spgem.layout.queuePanel() : null;
    if (panel && Spgem.layout.pinQueuePanel) Spgem.layout.pinQueuePanel(panel);
    else if (Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
    const track = currentTrack();
    if (q.art) {
      if (track.cover) {
        if (q.art.getAttribute('src') !== track.cover) q.art.src = track.cover;
        q.art.style.display = 'block';
      } else {
        q.art.removeAttribute('src');
        q.art.style.display = 'none';
      }
    }
    if (q.title) q.title.textContent = track.title || 'Nada sonando';
    if (q.artist) q.artist.textContent = track.artist || '';

    const state = sleepState();
    const endInfo = Spgem.layout.queueEndInfo
      ? Spgem.layout.queueEndInfo()
      : { ok: false, message: 'No se puede comprobar la cola en esta versión.' };
    const endReady = !!(endInfo && endInfo.ok && endInfo.visible);
    q.timerState.textContent = state.active
      ? state.mode === 'queue' ? 'Fin de cola' : state.mode === 'time' ? 'Tiempo' : 'Final de canción'
      : 'Desactivado';
    q.timerState.classList.toggle('is-active', state.active);
    q.timerStatus.textContent = state.text;
    q.endButton.textContent = state.mode === 'queue' ? 'Fin de cola activo' : 'Pausar al final de la cola';
    q.endButton.disabled = !endReady || state.mode === 'queue';
    q.cancelButton.disabled = !state.active;
    if (state.mode === 'queue') {
      q.timerHint.textContent = endInfo.ok && endInfo.lastTitle
        ? 'Última canción confirmada: ' + endInfo.lastTitle + (endInfo.lastArtist ? ' — ' + endInfo.lastArtist : '') + '.'
        : 'Comprobando la última canción de la cola…';
    } else if (endReady) {
      q.timerHint.textContent = 'Listo: última canción identificada · ' + endInfo.lastTitle + (endInfo.lastArtist ? ' — ' + endInfo.lastArtist : '') + '.';
    } else if (endInfo && endInfo.ok && !endInfo.visible) {
      q.timerHint.textContent = 'Abre la cola de Spotify para confirmar la última canción.';
    } else {
      q.timerHint.textContent = (endInfo && endInfo.message) || 'No se pudo comprobar la última canción de la cola.';
    }

    const snap = Spgem.layout.queueSnapshot
      ? Spgem.layout.queueSnapshot()
      : { ok: false, visible: false, count: 0, total: 0, partial: false, items: [], message: 'No se puede leer la cola en esta versión.' };
    const items = snap && snap.ok ? snap.items : [];
    const query = Spgem.norm(q.search ? q.search.value.trim() : '');
    const matches = query
      ? items.filter((item) => Spgem.norm(item.title + ' ' + (item.artist || '')).indexOf(query) !== -1)
      : items;
    const waiting = !(snap && snap.ok) && Date.now() - queueAskedAt < 4000;
    if (q.fallback) q.fallback.style.display = (snap && snap.ok) || waiting ? 'none' : 'inline-flex';
    if (q.clearSearch) q.clearSearch.disabled = !q.search || !q.search.value.trim();
    if (q.searchSummary) {
      let summary = '';
      if (query) {
        if (!items.length) summary = 'Spotify no ha cargado canciones siguientes donde buscar.';
        else if (!matches.length) summary = 'Ninguna de las ' + items.length + (items.length === 1 ? ' canción cargada coincide.' : ' canciones cargadas coincide.');
        else summary = matches.length + ' de ' + items.length + (items.length === 1 ? ' canción coincide.' : ' canciones coinciden.');
      }
      if (q.searchSummary.textContent !== summary) q.searchSummary.textContent = summary;
    }
    if (q.searchScope) {
      const partial = !!(snap && snap.ok && snap.partial);
      q.searchScope.style.display = partial ? 'block' : 'none';
      if (partial) {
        const scope = 'Spotify solo cargó ' + (snap.count || items.length) + ' de ' + (snap.total || snap.count || items.length) + ' canciones de la cola; la búsqueda se aplica solo a las canciones cargadas.';
        if (q.searchScope.textContent !== scope) q.searchScope.textContent = scope;
      }
    }
    if (q.listCount) q.listCount.textContent = String(matches.length);
    if (q.list) q.list.style.display = matches.length ? 'flex' : 'none';
    if (q.listEmpty) {
      q.listEmpty.style.display = matches.length ? 'none' : 'block';
      let message = snap && snap.message ? snap.message : 'No hay canciones siguientes en la cola.';
      if (waiting) message = 'Abriendo la cola de Spotify…';
      else if (items.length && query) message = 'Ninguna canción cargada coincide con la búsqueda.';
      if (q.listEmpty.textContent !== message) q.listEmpty.textContent = message;
    }
    const signature = matches.map((item) => [item.token, item.id, item.title, item.artist, item.seconds, item.cover].join(':')).join('|') + '#' + query;
    if (signature !== q.signature) {
      q.signature = signature;
      q.list.textContent = '';
      for (const item of matches) q.list.appendChild(queueRow(item));
    }
  }

  function openQueueUi() {
    if (queueIsOpen()) {
      paintQueue();
      return true;
    }
    buildQueueSheet();
    const wrap = nodes.queue.wrap;
    queueReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    queueView = captureView();
    queueViewToken += 1;
    if (nodes.queue.search) nodes.queue.search.value = '';
    nodes.queue.signature = '';
    queueAskedAt = Date.now();
    if (nodes.queue.actionStatus) nodes.queue.actionStatus.textContent = '';
    HTML.setAttribute('data-spgem-queue', 'open');
    const prepared = Spgem.layout && Spgem.layout.prepareQueue ? Spgem.layout.prepareQueue() : false;
    const panel = Spgem.layout && Spgem.layout.queuePanel ? Spgem.layout.queuePanel() : null;
    if (panel && Spgem.layout && Spgem.layout.pinQueuePanel) Spgem.layout.pinQueuePanel(panel);
    open(QUEUE_SHEET);
    if (nodes.queue.actionStatus && !prepared) {
      nodes.queue.actionStatus.textContent = 'Spotify no expone el botón de cola en esta vista.';
    }
    paintQueue();
    for (const delay of [120, 350, 800]) {
      window.setTimeout(() => {
        if (queueIsOpen()) paintQueue();
      }, delay);
    }
    window.requestAnimationFrame(() => {
      if (queueIsOpen()) {
        const current = document.activeElement;
        if (current && wrap.contains(current)) return;
        try {
          wrap.focus({ preventScroll: true });
        } catch (error) {
          /* el foco no cambia el desplazamiento de la vista anterior */
        }
      }
    });
    return true;
  }

  function toggleQueue() {
    if (queueIsOpen()) {
      closeQueue();
      return true;
    }
    return openQueueUi();
  }

  function closeQueue() {
    const wrap = nodes.queue && nodes.queue.wrap;
    if (!wrap || wrap.style.display === 'none') return;
    wrap.style.display = 'none';
    if (Spgem.layout && Spgem.layout.unpinQueuePanel) Spgem.layout.unpinQueuePanel();
    HTML.removeAttribute('data-spgem-queue');
    if (Spgem.layout && Spgem.layout.closeNativeQueue) Spgem.layout.closeNativeQueue();
    const view = queueView;
    const target = queueReturnFocus;
    const token = queueViewToken;
    queueView = null;
    queueReturnFocus = null;
    const restore = () => {
      if (token !== queueViewToken) return;
      if (wrap.style.display === 'flex') return;
      restoreView(view);
      const current = document.activeElement;
      const canTakeFocus = !current || current === document.body || current === document.documentElement || wrap.contains(current);
      if (canTakeFocus && target && target.isConnected && typeof target.focus === 'function') {
        try {
          target.focus({ preventScroll: true });
        } catch (error) {
          /* el elemento de origen ya no se puede enfocar */
        }
      }
    };
    restore();
    window.requestAnimationFrame(restore);
    window.setTimeout(restore, 45);
    window.setTimeout(checkSleep, 120);
  }

  ui.openQueue = openQueueUi;
  ui.queueOpen = queueIsOpen;
  ui.toggleQueue = toggleQueue;
  ui.closeQueue = closeQueue;
  ui.paintQueue = paintQueue;
  ui.sleepState = sleepState;
  ui.cancelSleep = cancelSleep;
  ui.startQueueEnd = sleepAtQueueEnd;

  ui.paintPlayer = paintPlayer;
  ui.paintPlayerProgress = paintPlayerProgress;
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
