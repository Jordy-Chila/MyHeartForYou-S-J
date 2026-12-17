// ---------- Mariposa -> brillo -> carta blanca -> corazón de "te quiero" en muchos idiomas ----------
(() => {
  const PHRASES = [
    'Te quiero', 'I love you', "Je t'aime", 'Ti amo', 'Ich liebe dich', 'Eu te amo', 'Ik hou van jou',
    'Jag älskar dig', 'Jeg elsker deg', 'Jeg elsker dig', 'Minä rakastan sinua', 'Kocham cię', 'Miluji tě',
    'Szeretlek', 'Te iubesc', 'Volim te', 'Обичам те', 'Я тебя люблю', 'Я тебе кохаю', "Σ'αγαπώ",
    'Seni seviyorum', 'Men seni sevaman', 'Мен сені сүйемін', 'Ես քեզ սիրում եմ', 'მიყვარხარ',
    'أحبك', 'אני אוהב אותך', 'دوستت دارم', 'मैं तुमसे प्यार करता हूँ', 'আমি তোমাকে ভালোবাসি',
    'நான் உன்னை காதலிக்கிறேன்', 'ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു', 'ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ', 'ฉันรักเธอ',
    'Anh yêu em', 'Aku cinta kamu', 'Mahal kita', 'Saya cintakan awak', '我爱你', '愛してる', '사랑해',
    'Nakupenda', 'Ndiyakuthanda', 'Ngiyakuthanda', 'Ina son ki', 'Mo nifẹ rẹ', 'Ég elska þig',
    'Tá grá agam duit', "Rwy'n dy garu di", "T'estimo", 'Maite zaitut', 'Te amo', 'Mi amas vin',
    'Ma armastan sind', 'Es tevi mīlu', 'Aš tave myliu', 'Ljubim te', 'Të dua', 'Ti voglio bene',
    "Hiyu m gị n'anya", 'Kuv hlub koj', 'Ua here au ia oe', 'Aloha au iā ʻoe',
    'Mi querida Sammy',
  ];

  const over = document.createElement('div');
  over.className = 'hw-layer';
  over.hidden = true;
  over.innerHTML = '<canvas class="hw-canvas"></canvas><button class="ask-btn hw-close">Volver al ramo</button>';
  document.body.appendChild(over);
  const cv = over.querySelector('.hw-canvas');
  const ctx = cv.getContext('2d');
  const settled = document.createElement('canvas');      // frases ya escritas (se dibujan una sola vez, con su brillo)
  const sctx = settled.getContext('2d');

  // ----- 1) flash suave donde desaparece la mariposa; 2) al terminar, la carta aparece junto al lazo -----
  const FLASH = 1100;
  function flash(x, y, done) {
    const f = document.createElement('div');
    f.className = 'hw-flash';
    f.style.setProperty('--x', x + 'px'); f.style.setProperty('--y', y + 'px');
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 110;
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      s.style.animationDelay = Math.random() * 0.15 + 's';
      f.appendChild(s);
    }
    document.body.appendChild(f);
    setTimeout(() => { f.remove(); done(); }, FLASH);
  }
  const showLetter = () => window.bqLetter && window.bqLetter.show();
  window.addEventListener('bq-butterfly', (e) => {
    const { x, y } = e.detail || {};
    flash(isFinite(x) ? x : innerWidth / 2, isFinite(y) ? y : innerHeight / 2, showLetter);
  });

  // ----- 3) la carta terminó de abrirse (bouquet.js): pantalla a negro y luego el corazón -----
  window.addEventListener('bq-letter-open', () => {
    over.hidden = false; over.className = 'hw-layer';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    requestAnimationFrame(() => over.classList.add('on'));
    setTimeout(startHeart, 750);
  });

  // ----- corazón de frases: filas justificadas dentro de la silueta x=16sin³t, y=13cos t−5cos2t−2cos3t−cos4t -----
  let raf = 0, items = [], t0 = 0, W = 0, H = 0, DPR = 1, center = { x: 0, y: 0 }, fullAt = 0;
  const heartXY = (t) => [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  const FONT = (px) => `700 ${px}px "Segoe UI", system-ui, Arial, "Noto Sans", sans-serif`;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    for (const c of [cv, settled]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    // el corazón ocupa x∈[-16,16], y∈[-17,11.8]
    // un poco más ancho que alto, como en la referencia
    const SX = 1.12, S = Math.min(W * 0.94 / (32 * SX), H * 0.74 / 28.8);
    const cx = W / 2, cy = H * 0.46;
    const P = (hx, hy) => [cx + hx * S * SX, cy - (hy + 2.6) * S];
    const N = 480, poly = [];
    for (let i = 0; i < N; i++) poly.push(P(...heartXY(i / N * Math.PI * 2)));
    // tramos horizontales del interior a la altura y
    const spans = (y) => {
      const xs = [];
      for (let i = 0, j = N - 1; i < N; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y)) xs.push(xi + (y - yi) * (xj - xi) / (yj - yi));
      }
      xs.sort((a, b) => a - b);
      const out = [];
      for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]);
      return out;
    };
    const both = (A, B) => {   // intersección de dos listas de tramos
      const out = [];
      for (const [a0, a1] of A) for (const [b0, b1] of B) { const l = Math.max(a0, b0), r = Math.min(a1, b1); if (r > l) out.push([l, r]); }
      return out;
    };
    const fs = Math.max(7.5, Math.min(22, S * 0.6));
    const rowH = fs * 1.42, gap = fs * 0.75;
    const pool = PHRASES.map((txt) => ({ txt }));
    let queue = shuffle(pool.slice());
    const take = () => { if (!queue.length) queue = shuffle(pool.slice()); return queue.pop(); };
    const width = (txt, size) => { ctx.font = FONT(size); return ctx.measureText(txt).width; };
    const shortest = pool.map((p) => p.txt).sort((a, b) => width(a, fs) - width(b, fs)).slice(0, 10);

    const edges = [], inner = [];
    const top = P(0, 11.8)[1], bottom = P(0, -17)[1];
    for (let y = top + rowH * 0.6; y < bottom - fs * 0.3; y += rowH) {
      const segs = both(spans(y - fs * 0.42), spans(y + fs * 0.42)).map(([a, b]) => [a + 1, b - 1]);
      for (const [a, b] of segs) {
        const L = b - a, row = [];
        let used = 0;
        for (let tries = 0; tries < 14; tries++) {
          const ph = take(), size = fs * (0.8 + Math.random() * 0.32), w = width(ph.txt, size);
          if (used + (row.length ? gap : 0) + w <= L) { row.push({ txt: ph.txt, size, w }); used += (row.length > 1 ? gap : 0) + w; tries = 0; }
          else if (tries > 4 && row.length) break;
        }
        if (!row.length) {   // tramo angosto (punta o lóbulos): una frase corta y más pequeña
          for (const size of [fs, fs * 0.8, fs * 0.66]) {
            const txt = shortest.find((t) => width(t, size) <= L);
            if (txt) { row.push({ txt, size, w: width(txt, size) }); break; }
          }
          if (!row.length) continue;
        }
        const sum = row.reduce((q, it) => q + it.w, 0);
        const g = row.length > 1 ? (L - sum) / (row.length - 1) : 0;
        let x = row.length > 1 ? a : a + (L - sum) / 2;
        row.forEach((it, k) => {
          const o = { txt: it.txt, size: it.size, x: x + it.w / 2, y, drawn: false, born: 0 };
          (k === 0 || k === row.length - 1 ? edges : inner).push(o);
          x += it.w + g;
        });
      }
    }
    // orden de aparición como en el video: el contorno desde el centro de arriba, por la derecha hasta la punta
    // y subiendo por la izquierda; después el relleno, frase por frase
    const angle = (o) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < N; i++) { const d = (poly[i][0] - o.x) ** 2 + (poly[i][1] - o.y) ** 2; if (d < bd) { bd = d; best = i; } }
      return best;
    };
    edges.forEach((o) => { o.a = angle(o); });
    edges.sort((p, q) => p.a - q.a);
    shuffle(inner);
    const T0 = 0.3, T_EDGE = 4.6, T_FILL = 5.6;
    edges.forEach((o, i) => { o.born = T0 + i * T_EDGE / edges.length; });
    inner.forEach((o, i) => { o.born = T0 + T_EDGE + i * T_FILL / Math.max(1, inner.length); });
    items = edges.concat(inner);
    fullAt = T0 + T_EDGE + T_FILL + 0.6;
    center = { x: cx, y: (top + bottom) / 2 };
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0); sctx.clearRect(0, 0, W, H);
  }

  const RED = '#ff3328';
  function drawLit(c, o) {           // frase encendida, ya asentada
    c.font = FONT(o.size);
    c.shadowColor = 'rgba(255,40,30,.75)'; c.shadowBlur = 6 * DPR;
    c.fillStyle = RED;
    c.fillText(o.txt, o.x, o.y);
  }
  function drawIgnite(c, o, a) {     // se enciende: destello claro y un poco más grande que baja a rojo
    const f = Math.sin(Math.min(1, a) * Math.PI);          // 0 -> 1 -> 0
    const k = 1 + 0.18 * f;
    c.save();
    c.translate(o.x, o.y); c.scale(k, k);
    c.font = FONT(o.size);
    c.shadowColor = `rgba(255,${Math.round(60 + 140 * f)},${Math.round(50 + 120 * f)},.95)`;
    c.shadowBlur = (6 + 18 * f) * DPR;
    const g = Math.round(51 + 190 * f), b = Math.round(40 + 190 * f);
    c.fillStyle = `rgb(255,${g},${b})`;
    c.globalAlpha = Math.min(1, a * 3);
    c.fillText(o.txt, 0, 0);
    c.restore();
  }

  // palabra que se enciende un momento: brilla más clara y con halo, sin crecer (no tapa a las vecinas)
  const SPARK = 1.3;
  let sparks = [], nextSpark = 0;
  function drawSpark(c, o, a) {
    const f = Math.sin(Math.min(1, a) * Math.PI) ** 1.5;
    c.font = FONT(o.size);
    c.shadowColor = `rgba(255,${Math.round(70 + 120 * f)},${Math.round(60 + 110 * f)},.95)`;
    c.shadowBlur = (6 + 16 * f) * DPR;
    c.fillStyle = `rgb(255,${Math.round(51 + 175 * f)},${Math.round(40 + 175 * f)})`;
    c.fillText(o.txt, o.x, o.y);
    if (f > 0.4) c.fillText(o.txt, o.x, o.y);          // segunda pasada: halo más intenso en el punto máximo
  }

  function startHeart() {
    layout();
    over.classList.add('heart');
    t0 = performance.now();
    sparks = []; nextSpark = fullAt;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const t = (now - t0) / 1000;
    for (const c of [ctx, sctx]) { c.textAlign = 'center'; c.textBaseline = 'middle'; }
    // las frases que terminan de encenderse pasan al lienzo fijo (una vez); las que se están encendiendo se dibujan cada cuadro
    const lighting = [];
    for (const o of items) {
      if (o.drawn || t < o.born) continue;
      const a = (t - o.born) / 0.55;
      if (a >= 1) { sctx.setTransform(DPR, 0, 0, DPR, 0, 0); drawLit(sctx, o); o.drawn = true; } else lighting.push([o, a]);
    }
    sctx.shadowBlur = 0;
    // ya completo: sin latido; algunas palabras sueltas se vuelven a encender un momento, al azar
    if (t > fullAt && items.length) {
      while (nextSpark <= t) {
        const o = items[Math.floor(Math.random() * items.length)];
        if (!sparks.some((sp) => sp.o === o)) sparks.push({ o, t: nextSpark });
        nextSpark += 0.12 + Math.random() * 0.22;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    ctx.drawImage(settled, 0, 0, W, H);
    sparks = sparks.filter((sp) => t - sp.t < SPARK);
    for (const sp of sparks) drawSpark(ctx, sp.o, (t - sp.t) / SPARK);
    for (const [o, a] of lighting) drawIgnite(ctx, o, a);
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }

  // ----- volver al ramo (botón o Esc): el corazón se apaga y la carta se cierra y queda junto al lazo -----
  function close() {
    if (over.hidden) return;
    over.classList.remove('on');
    window.bqLetter && window.bqLetter.close();
    setTimeout(() => { over.hidden = true; over.className = 'hw-layer'; cancelAnimationFrame(raf); }, 700);
  }
  over.querySelector('.hw-close').addEventListener('click', close);
  window.addEventListener('resize', () => { if (over.classList.contains('heart')) layout(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !over.hidden) close(); });

  // prueba: ?carta abre el ramo armado con la carta ya puesta junto al lazo
  if (new URLSearchParams(location.search).has('carta')) {
    history.replaceState(null, '', '?ramo=fin');
    setTimeout(() => { document.querySelector('.bq-btn').click(); setTimeout(showLetter, 900); }, 300);
  }
})();
