// ---------- Reproductor de música del ramo (arriba a la izquierda, estilo mosaico como el ramo) ----------
// bouquet.js lo muestra cuando el ramo terminó de armarse (bqPlayer.show) y lo esconde al volver al corazón (bqPlayer.hide).
// Se puede pausar, retroceder/adelantar 10 s, mover la barra y silenciar todo. bqPlayer.rect() da su caja en pantalla
// para que la mariposa no pase por detrás de él.
// Botón "Letra": abre a la derecha la letra sincronizada con la canción (la línea que se canta se ilumina y la lista avanza sola).
// La letra no viene copiada aquí: se toma de musica/catorce.lrc si existe o, si no, del sitio público lrclib.net.
(() => {
  const SONG = { src: 'musica/catorce.mp3', title: 'Catorce', artist: 'Sebastián Romero' };
  const VOL = 0.85;
  const LRC = ['musica/catorce.lrc', 'https://lrclib.net/api/get/9864014',
    'https://lrclib.net/api/get?artist_name=' + encodeURIComponent(SONG.artist) + '&track_name=' + encodeURIComponent(SONG.title) + '&duration=224'];
  const LEAD = 0.15;   // la línea se ilumina un instante antes de que se cante
  // notita que aparece debajo del reproductor al marcar la canción como favorita (corazón)
  const NOTE_1 = { head: 'Samantha;', lines: ['Eres mis canciones preferidas', 'Tienes que ser tú, solo tú', 'Eres lo mejor que podría pasarle a mi vida', 'Perfecta melodía'] };
  // notita de la pantalla del corazón de frases (arriba a la izquierda, a la altura del reproductor); sale siempre
  const NOTE_HEART = 'No sabes lo afortunado que me siento en tenerte en mi vida. Te mereces esto y mucho más, mi amor, '
    + 'por todo el esfuerzo que has hecho en BCM. Te amo y estoy orgulloso ♡';
  function addHeartNote() {
    const hw = document.querySelector('.hw-layer');
    if (!hw || hw.querySelector('.hw-note')) return;
    const n = document.createElement('div');
    n.className = 'mp-note hw-note';
    n.textContent = NOTE_HEART;
    hw.appendChild(n);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addHeartNote); else setTimeout(addHeartNote, 0);
  window.addEventListener('bq-letter-open', addHeartNote);
  const audio = new Audio();
  audio.src = SONG.src; audio.loop = true; audio.preload = 'metadata';

  let el = null, card, ui = {}, visible = false, userPaused = false, muted = false, liked = false, unlocked = false, fadeRaf = 0;
  // Si el servidor no deja saltar dentro del archivo (no admite pedir trozos), se descarga una copia entera a memoria
  // y al adelantar o mover la barra se cambia a ella. La música empieza enseguida con el archivo normal, sin esperar.
  let blobURL = null, loading = false, pendingSeek = null;
  const seekableOK = () => { const sk = audio.seekable; return sk.length > 0 && sk.end(sk.length - 1) > 1; };
  function swapTo(t) {
    const wasPlaying = !audio.paused;
    audio.src = blobURL;
    audio.addEventListener('loadedmetadata', () => {
      audio.currentTime = t; tick();
      if (wasPlaying) audio.play().catch(() => {});
    }, { once: true });
  }
  function load() {
    if (loading) return;
    loading = true;
    const go = () => {
      if (seekableOK()) return;   // el servidor ya permite saltar: no hace falta la copia (no se gastan datos de más)
      fetch(SONG.src).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => {
        blobURL = URL.createObjectURL(b);
        if (pendingSeek !== null) { const t = pendingSeek; pendingSeek = null; swapTo(t); }
        else if (audio.paused && audio.currentTime === 0) audio.src = blobURL;   // aún no suena: cambiar ya, sin cortes
      }).catch(() => {});
    };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  }
  function seekTo(t) {
    const sk = audio.seekable, n = sk.length;
    if ((n > 0 && t >= sk.start(0) && t <= sk.end(n - 1)) || (blobURL && audio.src === blobURL)) { audio.currentTime = t; tick(); return; }
    if (blobURL) swapTo(t);
    else { pendingSeek = t; if (ui.cur) ui.cur.textContent = fmt(t); }   // la copia aún se descarga: salta en cuanto llegue
  }
  const fmt = (s) => (!isFinite(s) || s < 0) ? '0:00' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const ICON = {
    heart: svg('<path class="mp-heart" d="M12 20.4l-1.3-1.2C5.6 14.6 2.4 11.7 2.4 8.1 2.4 5.2 4.7 3 7.5 3c1.7 0 3.3.8 4.5 2.1C13.2 3.8 14.8 3 16.5 3c2.8 0 5.1 2.2 5.1 5.1 0 3.6-3.2 6.5-8.3 11.1L12 20.4z"/>'),
    back: svg('<path d="M11.5 5.5v13L2.5 12zM21.5 5.5v13l-9-6.5z"/>'),
    fwd: svg('<path d="M12.5 5.5v13l9-6.5zM2.5 5.5v13l9-6.5z"/>'),
    play: svg('<path d="M7 4.2v15.6L20 12z"/>'),
    pause: svg('<path d="M6 4.5h4.4v15H6zM13.6 4.5H18v15h-4.4z"/>'),
    vol: svg('<path d="M3 9v6h4l5 4.5v-15L7 9z"/><path class="mp-wave" d="M15.5 8.6a4.8 4.8 0 010 6.8M18.4 5.8a8.8 8.8 0 010 12.4"/>'),
    lyr: svg('<path d="M4 6.5h11M4 11h11M4 15.5h6.5"/><path class="mp-fillp" d="M19.6 4.2v9.6a2.6 2.6 0 11-1.6-2.4V6.4l-2.2.6V5.3z"/>'),
    close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    mute: svg('<path d="M3 9v6h4l5 4.5v-15L7 9z"/><path class="mp-wave" d="M16 9.2l5 5.6M21 9.2l-5 5.6"/>'),
  };

  // esquinas en escalera (como las piezas del mosaico): polígono de un rectángulo redondeado cuantizado
  function stepClip(w, h, r, s) {
    const pts = [];
    const corner = (cx, cy, a0) => {   // cuarto de círculo de radio r alrededor de (cx, cy), en escalones de s
      const n = Math.max(2, Math.round(r / s));
      for (let i = 0; i <= n; i++) {
        const a = a0 + (Math.PI / 2) * (i / n);
        const x = Math.round((cx + r * Math.cos(a)) / s) * s, y = Math.round((cy + r * Math.sin(a)) / s) * s;
        const p = pts[pts.length - 1];
        if (p) pts.push([x, p[1]]);   // escalón: primero horizontal, luego vertical
        pts.push([x, y]);
      }
    };
    corner(w - r, r, -Math.PI / 2); corner(w - r, h - r, 0); corner(r, h - r, Math.PI / 2); corner(r, r, Math.PI);
    return 'polygon(' + pts.map(([x, y]) => `${Math.min(w, Math.max(0, x)).toFixed(1)}px ${Math.min(h, Math.max(0, y)).toFixed(1)}px`).join(',') + ')';
  }
  function reshape() {
    if (!card) return;
    const tile = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bt')) || 4.5;
    card.style.clipPath = stepClip(card.offsetWidth, card.offsetHeight, 18, Math.max(2, tile * 0.8));
    if (lyrOpen && lyrCard.offsetWidth) lyrCard.style.clipPath = stepClip(lyrCard.offsetWidth, lyrCard.offsetHeight, 18, Math.max(2, tile * 0.8));
  }

  // ---------- letra sincronizada ----------
  let lyr, lyrCard, lyrList, lyrView, lines = null, lineEls = [], lyrLoading = null, lyrOpen = false, lyrIdx = -2, lyrRaf = 0;
  function parseLRC(txt) {
    const out = [];
    String(txt || '').split(/\r?\n/).forEach((l) => {
      const m = l.match(/^\s*\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (m) out.push({ t: +m[1] * 60 + +m[2], s: m[3].trim() || '♪' });   // línea vacía = parte instrumental
    });
    out.sort((a, b) => a.t - b.t);
    while (out.length && out[out.length - 1].s === '♪') out.pop();
    return out;
  }
  function loadLyrics() {
    if (lines || lyrLoading) return;
    lyrMsg('Cargando la letra…');
    const ok = (a) => (a.length ? a : Promise.reject(new Error('vacía')));
    const local = () => fetch(LRC[0]).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then(parseLRC).then(ok);
    const remote = (u) => () => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then((j) => ok(parseLRC(j.syncedLyrics)));
    lyrLoading = local().catch(remote(LRC[1])).catch(remote(LRC[2]))
      .then((a) => { lines = a; renderLyrics(); })
      .catch(() => lyrMsg('No se pudo cargar la letra. Revisa tu conexión a internet e inténtalo de nuevo.'))
      .finally(() => { lyrLoading = null; });
  }
  function lyrMsg(txt) {
    lyrList.innerHTML = ''; lineEls = [];
    const d = document.createElement('div');
    d.className = 'lyr-msg'; d.textContent = txt;
    lyrList.appendChild(d); lyrList.style.transform = '';
  }
  function renderLyrics() {
    lyrList.innerHTML = '';
    const mk = (txt, t) => {
      const d = document.createElement('div');
      d.className = 'lyr-line'; d.textContent = txt;   // texto plano: nada de lo que llega se interpreta como HTML
      d.addEventListener('click', () => { seekTo(Math.max(0, t)); if (audio.paused && !userPaused) play(false); });
      lyrList.appendChild(d);
      return d;
    };
    lineEls = [mk('♪', 0)].concat(lines.map((l) => mk(l.s, l.t)));   // el primero acompaña la introducción
    lineEls.forEach((d) => { if (d.textContent === '♪') d.classList.add('lyr-note'); });
    lyrIdx = -2; lyrFrame();
  }
  function setLyrIdx(i) {
    lyrIdx = i;
    const k = i + 1;   // lineEls[0] es la introducción
    lineEls.forEach((d, j) => { d.classList.toggle('cur', j === k); d.classList.toggle('past', j < k); });
    const cur = lineEls[k];
    if (cur) {
      const y = cur.offsetTop + cur.offsetHeight / 2 - lyrView.clientHeight * 0.42;
      lyrList.style.transform = `translateY(${-Math.max(0, y).toFixed(1)}px)`;
    }
  }
  function lyrFrame() {
    cancelAnimationFrame(lyrRaf); lyrRaf = 0;
    if (!lyrOpen || !lines) return;
    const c = (pendingSeek !== null ? pendingSeek : audio.currentTime) + LEAD;
    let i = -1;
    while (i + 1 < lines.length && lines[i + 1].t <= c) i++;
    if (i !== lyrIdx) setLyrIdx(i);
    lyrRaf = requestAnimationFrame(lyrFrame);
  }
  function setLyrOpen(o) {
    lyrOpen = o;
    ui.lyr.classList.toggle('on', o);
    ui.lyr.setAttribute('aria-pressed', String(o));
    if (o) {
      lyr.hidden = false;
      requestAnimationFrame(() => { lyr.classList.add('on'); reshape(); });
      loadLyrics();
      lyrIdx = -2; lyrFrame();
    } else {
      lyr.classList.remove('on');
      cancelAnimationFrame(lyrRaf); lyrRaf = 0;
      setTimeout(() => { if (!lyrOpen) lyr.hidden = true; }, 600);
    }
  }

  function build() {
    if (el) return;
    const layer = document.querySelector('.bq-layer');
    el = document.createElement('div');
    el.className = 'mp'; el.hidden = true;
    el.innerHTML = `<div class="mp-card">
        <div class="mp-head">
          <div><div class="mp-title">${SONG.title}</div><div class="mp-artist">${SONG.artist}</div></div>
          <button class="mp-lyr" aria-pressed="false" aria-label="Ver la letra de la canción">${ICON.lyr}<span>Letra</span></button>
        </div>
        <div class="mp-times"><span class="mp-cur">0:00</span><span class="mp-dur">0:00</span></div>
        <div class="mp-bar" role="slider" aria-label="Posición de la canción" tabindex="0"><div class="mp-fill"></div><div class="mp-knob"></div></div>
        <div class="mp-ctrls">
          <button class="mp-b mp-like" aria-label="Me encanta">${ICON.heart}</button>
          <button class="mp-b mp-back" aria-label="Retroceder 10 segundos">${ICON.back}</button>
          <button class="mp-b mp-play" aria-label="Reproducir">${ICON.play}</button>
          <button class="mp-b mp-fwd" aria-label="Adelantar 10 segundos">${ICON.fwd}</button>
          <button class="mp-b mp-vol" aria-label="Silenciar">${ICON.vol}</button>
        </div>
      </div>
      <div class="mp-notes" aria-live="polite">
        <div class="mp-note"><div class="mp-note-head">${NOTE_1.head}</div>${NOTE_1.lines.map((l) => `<div>${l}</div>`).join('')}</div>
      </div>`;
    layer.appendChild(el);
    card = el.querySelector('.mp-card');
    ['cur', 'dur', 'bar', 'fill', 'knob', 'like', 'back', 'play', 'fwd', 'vol', 'lyr'].forEach((k) => { ui[k] = el.querySelector('.mp-' + k); });

    // panel de la letra (lado derecho; en pantallas angostas, franja abajo)
    lyr = document.createElement('div');
    lyr.className = 'lyr'; lyr.hidden = true;
    lyr.innerHTML = `<div class="lyr-card" role="region" aria-label="Letra de ${SONG.title}">
        <div class="lyr-head"><span>Letra · ${SONG.title}</span><button class="lyr-x" aria-label="Cerrar la letra">${ICON.close}</button></div>
        <div class="lyr-view"><div class="lyr-list"></div></div>
        <div class="lyr-foot">Letra sincronizada de lrclib.net</div>
      </div>`;
    layer.appendChild(lyr);
    lyrCard = lyr.querySelector('.lyr-card'); lyrList = lyr.querySelector('.lyr-list'); lyrView = lyr.querySelector('.lyr-view');
    ui.lyr.addEventListener('click', () => setLyrOpen(!lyrOpen));
    lyr.querySelector('.lyr-x').addEventListener('click', () => setLyrOpen(false));
    window.addEventListener('resize', () => { if (lyrOpen && lyrIdx > -2) setLyrIdx(lyrIdx); });

    ui.play.addEventListener('click', () => {
      if (audio.paused) { userPaused = false; play(false); } else { userPaused = true; audio.pause(); }
    });
    ui.back.addEventListener('click', () => seekTo(Math.max(0, audio.currentTime - 10)));
    ui.fwd.addEventListener('click', () => { if (isFinite(audio.duration)) seekTo(Math.min(audio.duration - 0.5, audio.currentTime + 10)); });
    ui.vol.addEventListener('click', () => setMuted(!muted));
    el.querySelector('.mp-notes').addEventListener('click', () => { if (liked) ui.like.click(); });
    ui.like.addEventListener('click', () => {
      liked = !liked;
      ui.like.classList.toggle('on', liked);
      ui.like.setAttribute('aria-label', liked ? 'Quitar de favoritas' : 'Me encanta');
      el.classList.toggle('notes', liked);   // muestra u oculta las notitas de abajo
      ui.like.classList.remove('pop'); void ui.like.offsetWidth; ui.like.classList.add('pop');
    });
    // barra: tocar o arrastrar para mover la canción
    let seeking = false;
    const seek = (e) => {
      const r = ui.bar.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      if (isFinite(audio.duration)) seekTo(f * audio.duration);
    };
    ui.bar.addEventListener('pointerdown', (e) => { seeking = true; ui.bar.setPointerCapture(e.pointerId); seek(e); });
    ui.bar.addEventListener('pointermove', (e) => { if (seeking) seek(e); });
    ui.bar.addEventListener('pointerup', () => { seeking = false; });
    ui.bar.addEventListener('pointercancel', () => { seeking = false; });
    ui.bar.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') ui.fwd.click(); else if (e.key === 'ArrowLeft') ui.back.click(); else return;
      e.preventDefault();
    });

    audio.addEventListener('timeupdate', tick);
    audio.addEventListener('loadedmetadata', tick);
    audio.addEventListener('play', syncPlay);
    audio.addEventListener('pause', syncPlay);
    window.addEventListener('resize', reshape);
    syncPlay(); tick();
  }

  function tick() {
    if (!el) return;
    const d = audio.duration, c = audio.currentTime, f = isFinite(d) && d > 0 ? c / d : 0;
    ui.cur.textContent = fmt(c); ui.dur.textContent = fmt(d);
    ui.fill.style.width = (f * 100).toFixed(2) + '%';
    ui.knob.style.left = (f * 100).toFixed(2) + '%';
    ui.bar.setAttribute('aria-valuenow', Math.round(f * 100));
  }
  function syncPlay() {
    if (!el) return;
    const playing = !audio.paused;
    ui.play.innerHTML = playing ? ICON.pause : ICON.play;
    ui.play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    el.classList.toggle('playing', playing);
  }
  function setMuted(m) {
    muted = m;
    audio.muted = m;
    document.querySelectorAll('audio, video').forEach((x) => { x.muted = m; });   // silencia todo lo que suene en la página
    ui.vol.innerHTML = m ? ICON.mute : ICON.vol;
    ui.vol.setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar');
    ui.vol.classList.toggle('off', m);
  }
  function fadeTo(v, secs, done) {
    cancelAnimationFrame(fadeRaf);
    const v0 = audio.volume, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / (secs * 1000));
      audio.volume = Math.min(1, Math.max(0, v0 + (v - v0) * k));
      if (k < 1) fadeRaf = requestAnimationFrame(step); else if (done) done();
    };
    fadeRaf = requestAnimationFrame(step);
  }
  function play(fade) {
    if (fade) audio.volume = 0;
    const p = audio.play();
    if (p && p.then) p.then(() => { if (fade) fadeTo(VOL, 1.8); else audio.volume = VOL; }).catch(() => { audio.volume = VOL; syncPlay(); });
    else audio.volume = VOL;
  }

  window.bqPlayer = {
    // se llama al abrir el ramo (toque de la persona): deja el audio "desbloqueado" para que luego pueda sonar solo
    prepare() {
      build();
      visible = false; el.classList.remove('on'); el.hidden = true;
      if (!unlocked) {
        audio.muted = true;
        const after = () => { audio.muted = muted; load(); };
        const p = audio.play();
        if (p && p.then) p.then(() => {
          unlocked = true;
          if (!visible) { audio.pause(); audio.currentTime = 0; }   // si el reproductor ya apareció, que siga sonando
          after();
        }).catch(after);
        else after();
      } else load();
    },
    show() {
      build();
      if (visible) return;
      visible = true;
      el.hidden = false;
      reshape();
      requestAnimationFrame(() => { el.classList.add('on'); reshape(); });
      if (!userPaused) play(true);
    },
    hide() {
      if (!el) return;
      visible = false;
      if (lyrOpen) setLyrOpen(false);
      el.classList.remove('on');
      setTimeout(() => { if (!visible) el.hidden = true; }, 700);
      if (!audio.paused) fadeTo(0, 0.6, () => audio.pause());
    },
    rect() { return visible && card ? card.getBoundingClientRect() : null; },
  };
})();
