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

  const SHEET_STYLE =
    'position:fixed;inset:0;z-index:2147483000;display:none;align-items:flex-end;' +
    'justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom, 0px));';
  const CARD_STYLE =
    'width:100%;max-width:520px;max-height:84vh;overflow:auto;-webkit-overflow-scrolling:touch;';

  function makeSheet(id) {
    const wrap = el('div', { id, class: 'spgem-sheet', style: SHEET_STYLE });
    const card = el('div', { class: 'spgem-sheet-card', style: CARD_STYLE });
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
    if (id === 'spgem-sheet-settings') nodes.report = null;
  }

  ui.closePlayer = () => close('spgem-sheet-player');

  ui.closeAll = () => {
    close('spgem-sheet-settings');
    close('spgem-sheet-player');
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

  /* ------------------------------------------------------------------ */
  /* Ajustes                                                            */
  /* ------------------------------------------------------------------ */

  ui.openSettings = () => {
    if (!nodes.settings) nodes.settings = makeSheet('spgem-sheet-settings');
    const card = nodes.settings.card;
    card.textContent = '';
    const settings = Spgem.settings;

    card.appendChild(
      el('div', { class: 'spgem-head' }, [
        el('div', { class: 'spgem-head-title', text: 'Interfaz' }),
        iconButton('close', 'Cerrar', () => close('spgem-sheet-settings')),
      ])
    );

    card.appendChild(
      field(
        'Extension',
        segmented(
          [
            { value: 'on', label: 'Encendida' },
            { value: 'off', label: 'Apagada' },
          ],
          () => (settings.value.enabled === false ? 'off' : 'on'),
          (next) => settings.set({ enabled: next === 'on' })
        )
      )
    );

    card.appendChild(
      field(
        'Vista',
        segmented(
          [
            { value: 'mobile', label: 'App movil' },
            { value: 'classic', label: 'Clasica' },
          ],
          () => settings.value.mode,
          (next) => settings.set({ mode: next })
        )
      )
    );

    card.appendChild(
      field(
        'Cristal',
        segmented(
          [
            { value: 'glass', label: 'Completo' },
            { value: 'lite', label: 'Ligero' },
            { value: 'solid', label: 'Solido' },
          ],
          () => settings.value.style,
          (next) => settings.set({ style: next })
        )
      )
    );

    const depthValue = el('span', { class: 'spgem-value', text: settings.value.depth + '%' });
    const depthRange = el('input', {
      type: 'range',
      class: 'spgem-range',
      min: '60',
      max: '140',
      step: '5',
      value: String(settings.value.depth),
      'aria-label': 'Profundidad del cristal',
    });
    depthRange.addEventListener('input', () => {
      depthValue.textContent = depthRange.value + '%';
      settings.set({ depth: Number(depthRange.value) });
    });
    card.appendChild(
      el('div', { class: 'spgem-field' }, [
        el('div', { class: 'spgem-field-head' }, [
          el('span', { class: 'spgem-label', text: 'Profundidad' }),
          depthValue,
        ]),
        depthRange,
      ])
    );

    card.appendChild(
      field(
        'Tinte',
        segmented(
          [
            { value: 'cover', label: 'Portada' },
            { value: 'fixed', label: 'Fijo' },
          ],
          () => settings.value.tint,
          (next) => settings.set({ tint: next })
        )
      )
    );

    const sizeValue = el('span', { class: 'spgem-value', text: settings.value.textSize + '%' });
    const range = el('input', {
      type: 'range',
      class: 'spgem-range',
      min: '90',
      max: '130',
      step: '5',
      value: String(settings.value.textSize),
      'aria-label': 'Tamano del texto',
    });
    range.addEventListener('input', () => {
      sizeValue.textContent = range.value + '%';
      settings.set({ textSize: Number(range.value) });
    });
    card.appendChild(
      el('div', { class: 'spgem-field' }, [
        el('div', { class: 'spgem-field-head' }, [
          el('span', { class: 'spgem-label', text: 'Tamano del texto' }),
          sizeValue,
        ]),
        range,
      ])
    );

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
      Spgem.settings.reset();
      ui.openSettings();
    });

    card.appendChild(footer);
    card.appendChild(report);
    card.appendChild(
      el('div', {
        class: 'spgem-note',
        text:
          'Ligero deja el desenfoque en la capsula y en la lente, y quita el de la barra, las hojas y los cajones. ' +
          'Los ajustes se guardan en este navegador. Abre Spotify con el sitio de escritorio: en Orion, menu de la pagina, Version de escritorio.',
      })
    );

    open('spgem-sheet-settings');
  };

  /* ------------------------------------------------------------------ */
  /* Reproductor a pantalla completa                                    */
  /* ------------------------------------------------------------------ */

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

    if (Spgem.app && Spgem.app.parts && Spgem.app.parts.right) {
      const queue = el('button', { type: 'button', class: 'spgem-btn spgem-btn-wide' }, [
        icon('list', 18),
        el('span', { text: 'Cola y dispositivos' }),
      ]);
      queue.addEventListener('click', () => {
        if (Spgem.layout) Spgem.layout.toggleRight();
      });
      card.appendChild(queue);
    }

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
      const pct = track.pct === null || track.pct === undefined ? 0 : Math.max(0, Math.min(100, track.pct));
      fill.style.transform = 'scaleX(' + Math.round(pct * 100) / 10000 + ')';
    }
    if (cur) cur.textContent = formatTime(track.cur);
    if (dur) dur.textContent = formatTime(track.dur);
    if (play) {
      play.textContent = '';
      play.appendChild(icon(track.playing ? 'pause' : 'play', 26));
    }
  };

  ui.paintPlayer = paintPlayer;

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
