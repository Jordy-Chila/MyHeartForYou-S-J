// ---------- Botón "Mi querida Sammy" + ramo 3D al estilo del video (mosaico de piezas pequeñas) ----------
// Las flores son mallas 3D reales (rosas de 17 pétalos, lirios stargazer de 6 tépalos) y la imagen final se
// "arma" con piezas pequeñas en forma de ladrillo, con relieve, grano y destellos, como en el video original.
// Orden: 1) llega la mariposa  2) sube en espiral alrededor del ramo soltando polvo mágico azul, y el ramo aparece
//   desde abajo a la altura por la que ella va pasando (papel, lazo, rosas y lirios)  3) sigue volando alrededor del ramo
// Tocar la mariposa la hace volar hacia la cámara y dispara el evento 'bq-butterfly' (lo usa heartwords.js).
(() => {
  const btn = document.createElement('button');
  btn.className = 'ask-btn bq-btn';
  btn.innerHTML = '<span class="bq-ico">✿</span><span class="bq-txt">Mi querida Sammy</span><span class="bq-ico">♡</span>';
  document.body.appendChild(btn);

  const layer = document.createElement('div');
  layer.className = 'bq-layer';
  layer.hidden = true;
  layer.innerHTML = '<div class="bq-title">Mi querida Sammy</div>'
    + '<div class="bq-bar"><button class="bq-zbtn" data-z="-1" aria-label="Alejar" title="Alejar"></button>'
    + '<button class="ask-btn bq-close">Volver al corazón</button>'
    + '<button class="bq-zbtn" data-z="1" aria-label="Acercar a las flores" title="Acercar"></button></div>';
  document.body.appendChild(layer);

  const MOBILE = Math.min(window.innerWidth, window.innerHeight) < 600 || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const Q = MOBILE ? 0.7 : 1;                      // resolución de las mallas
  const seg = (n) => Math.max(3, Math.round(n * Q));
  // aleatorio con semilla: el ramo sale SIEMPRE igual (ninguna flor cae en un lugar distinto)
  let seed = 20071005;
  const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rnd = (a, b) => a + R() * (b - a);
  const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hex = (h) => [h >> 16 & 255, h >> 8 & 255, h & 255].map((v) => Math.pow(v / 255, 2.2));   // sRGB -> lineal
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // tiempos (s)
  // T_S: la mariposa empieza la espiral (y el ramo a aparecer); T_F: el frente de aparición llega arriba; T_END: todo creció
  const T_S = 1.2, T_F = 7.2, T_END = 9.3, GROW = 1.0;

  // Marco local de una flor: eje n, giro spin. F(o, x, y, z) = o + x*t1 + y*n + z*t2
  function frame(n, spin) {
    const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let t1 = norm(cross(ref, n)), t2 = cross(n, t1);
    const c = Math.cos(spin), s = Math.sin(spin);
    [t1, t2] = [add3(t1.map((v) => v * c), t2, s), add3(t2.map((v) => v * c), t1, -s)];
    return (o, x, y, z) => [o[0] + x * t1[0] + y * n[0] + z * t2[0], o[1] + x * t1[1] + y * n[1] + z * t2[1], o[2] + x * t1[2] + y * n[2] + z * t2[2]];
  }

  // ---------- Constructor de geometría (posición, color, uv, centro y retraso de crecimiento) ----------
  class Geo {
    constructor() { this.p = []; this.c = []; this.uv = []; this.i = []; this.ac = []; this.ad = []; this.C = [0, 0, 0]; this.D = 0; }
    v(p, c, uv, d) {
      this.p.push(p[0], p[1], p[2]); this.c.push(c[0], c[1], c[2]); this.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
      this.ac.push(this.C[0], this.C[1], this.C[2]); this.ad.push(d === undefined ? this.D : d);
    }
    grid(nu, nv, fn) {   // superficie paramétrica: fn(a, b) con a, b en [0, 1] -> { p, c, uv?, d? }
      const base = this.p.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = fn(i / nu, j / nv); this.v(r.p, r.c, r.uv, r.d); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        this.i.push(a, c, b, b, c, d);
      }
    }
    tube(pts, rad, col, rs = 5) {
      const n = pts.length - 1;
      this.grid(rs, n, (a, b) => {
        const k = Math.round(b * n), p = pts[k];
        const t = norm(k < n ? add3(pts[k + 1], p, -1) : add3(p, pts[k - 1], -1));
        const r1 = norm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), r2 = cross(t, r1);
        const ang = a * TAU;
        return { p: add3(add3(p, r1, Math.cos(ang) * rad), r2, Math.sin(ang) * rad), c: col };
      });
    }
    ellipsoid(o, ax, ay, az, col, nu = 8, nv = 6) {
      this.grid(nu, nv, (a, b) => {
        const th = a * TAU, ph = b * Math.PI, s = Math.sin(ph);
        return { p: add3(add3(add3(o, ax, s * Math.cos(th)), az, s * Math.sin(th)), ay, Math.cos(ph)), c: col };
      });
    }
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('aC', new THREE.Float32BufferAttribute(this.ac, 3));
      g.setAttribute('aD', new THREE.Float32BufferAttribute(this.ad, 1));
      g.setIndex(this.i);
      g.computeVertexNormals();
      return g;
    }
  }

  // ---------- Texturas pintadas en canvas ----------
  function canvasTex(w, h, draw, srgb = true) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.flipY = false; t.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding;
    return t;
  }
  // tépalo de lirio stargazer: borde blanco, centro fucsia, nervio y pecas
  const lilyTex = () => canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#fff4f7'; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const s = y / h, hw = 0.4 + 0.08 * Math.sin(Math.PI * s);
      const k = s < 0.12 ? s / 0.12 * 0.7 : Math.min(1, 0.7 + 0.5 * s);
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(230,50,125,0)');
      g.addColorStop(Math.max(0.01, 0.5 - hw), `rgba(230,50,125,${0.05 * k})`);
      g.addColorStop(0.5 - hw * 0.45, `rgba(220,40,115,${0.85 * k})`);
      g.addColorStop(0.5, `rgba(196,22,96,${0.95 * k})`);
      g.addColorStop(0.5 + hw * 0.45, `rgba(220,40,115,${0.85 * k})`);
      g.addColorStop(Math.min(0.99, 0.5 + hw), `rgba(230,50,125,${0.05 * k})`);
      g.addColorStop(1, 'rgba(230,50,125,0)');
      x.fillStyle = g; x.fillRect(0, y, w, 2);
    }
    x.fillStyle = 'rgba(210,232,180,.8)'; x.fillRect(0, 0, w, h * 0.05);
    x.fillStyle = 'rgba(150,10,70,.5)'; x.fillRect(w / 2 - 1.5, h * 0.05, 3, h * 0.75);
    for (let i = 0; i < 70; i++) {
      const s = rnd(0.08, 0.68), u = 0.5 + rnd(-1, 1) * (0.22 + 0.06 * Math.sin(Math.PI * s));
      x.fillStyle = R() < 0.5 ? '#8e0a45' : '#a8125a';
      x.beginPath(); x.ellipse(u * w, s * h, rnd(1.4, 2.8), rnd(1.8, 3.6), 0, 0, TAU); x.fill();
    }
  });
  // papel: fibras (relieve)
  const paperTex = () => {
    const t = canvasTex(256, 256, (x, w, h) => {
      const img = x.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const v = 215 + R() * 40; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
      x.putImageData(img, 0, 0);
    }, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  // ---------- Material con crecimiento: cada pieza crece desde su centro aC a partir de aD ----------
  // Se ve con su propio color y textura desde que nace; solo tiene un leve brillo azul (el polvo mágico) mientras crece.
  const U = { value: 0 };
  function growable(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = U;
      sh.vertexShader = 'attribute vec3 aC;\nattribute float aD;\nuniform float uT;\nvarying float vG;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float gT = clamp((uT - aD) / ${GROW.toFixed(2)}, 0.0, 1.0);
         vG = gT;
         float gm = gT - 1.0;
         float g = 1.0 + 2.2 * gm * gm * gm + 1.2 * gm * gm;
         transformed = aC + (transformed - aC) * g;`);
      sh.fragmentShader = 'varying float vG;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
        `#include <dithering_fragment>
         gl_FragColor.rgb += vec3(0.02, 0.05, 0.13) * (1.0 - smoothstep(0.0, 0.5, vG)) * step(0.001, vG);`);
    };
    return mat;
  }

  // ---------- Envoltura (medidas del video: cono 40 %, flores 36 %, falda 18 % del alto) ----------
  const NECK_Y = -2.1, NECK_R = 0.5, RIM_Y = 1.25, RIM_R = 3.0, SIDES = 8;
  const MAUVE = hex(0xcb8f99), DEEP = hex(0xa66a78), LIGHT = hex(0xe0aab6), SKIRT = hex(0xd093a0);
  const cornerOf = (th) => { const a = TAU / SIDES, x = ((th % a) + a) % a; return Math.abs(x / a - 0.5) * 2; };   // 1 en las esquinas
  const polyR = (th) => { const a = TAU / SIDES, x = ((th % a) + a) % a - a / 2; return Math.cos(a / 2) / Math.cos(x); };   // paneles planos
  function buildWrap(g) {
    const N0 = g.p.length / 3;
    const layer = (rs, topFn, colFn, rot) => {
      g.grid(seg(200), seg(36), (a, b) => {
        const th = a * TAU + rot, top = topFn(th), s = b * top;
        const flare = Math.max(0, s - 0.9);
        const r = (NECK_R + (RIM_R - NECK_R) * Math.min(s, 1)) * polyR(th + 0.25 * s) * rs + flare * flare * 10;
        const y = NECK_Y + s * (RIM_Y - NECK_Y) + 0.012 * Math.sin(th * 29 + s * 37);
        const P = [r * Math.cos(th), y, r * Math.sin(th)];
        return { p: P, c: colFn(th, s, top), uv: [a * 9, s * 3], d: revealAt(P) };
      });
    };
    const panel = (th) => 0.92 + 0.12 * Math.sin(Math.floor((th + 0.1) / (TAU / SIDES)) * 2.7);
    // cono principal: borde con puntas suaves en las esquinas de los paneles
    const rimTop = (th) => 1 + 0.07 * Math.pow(cornerOf(th), 2) + 0.025 * Math.sin(th * 13);
    layer(1, rimTop, (th, s, top) => mix(mix(DEEP, MAUVE, 0.55 + 0.45 * s).map((v) => v * panel(th)), LIGHT, sstep(top - 0.05, top, s) * 0.5), 0);
    // capa interior (se ve por dentro de la boca)
    layer(0.975, (th) => rimTop(th) + 0.03, () => mix(MAUVE, LIGHT, 0.3), 0.05);
    // manga exterior con borde irregular (la línea de pliegue que se ve a media altura)
    layer(1.03, (th) => 0.66 + 0.05 * Math.sin(th * 5 + 1) + 0.03 * Math.sin(th * 17), (th, s) => mix(DEEP, MAUVE, 0.4 + 0.4 * s).map((v) => v * panel(th + 0.3)), 0.2);
    for (let k = N0; k < g.p.length / 3; k++) { g.ac[k * 3] = 0; g.ac[k * 3 + 1] = g.p[k * 3 + 1]; g.ac[k * 3 + 2] = 0; }
    // falda fruncida bajo el lazo (bulbo que se cierra abajo)
    const N1 = g.p.length / 3;
    g.grid(seg(140), seg(16), (a, b) => {
      const th = a * TAU, f = Math.abs(Math.sin(th * 9));
      const r = (0.44 + 0.16 * Math.sin(Math.PI * 0.62 * b) - 0.1 * sstep(0.8, 1, b)) * (1 + 0.06 * f);
      const P = [r * Math.cos(th), NECK_Y - 0.05 - b * 1.0, r * Math.sin(th)];
      return { p: P, c: mix(SKIRT, LIGHT, 0.1 + 0.25 * f), uv: [a * 5, b], d: revealAt(P) };
    });
    g.grid(seg(40), 3, (a, b) => { const th = a * TAU, r = (0.44 + 0.16 * Math.sin(Math.PI * 0.62) - 0.1) * (1 - b); const P = [r * Math.cos(th), NECK_Y - 1.05, r * Math.sin(th)]; return { p: P, c: SKIRT, d: revealAt(P) }; });
    for (let k = N1; k < g.p.length / 3; k++) { g.ac[k * 3] = 0; g.ac[k * 3 + 1] = g.p[k * 3 + 1]; g.ac[k * 3 + 2] = 0; }
  }

  // ---------- Lazo blanco (cinta en el cuello, lazadas y colas hacia la derecha, como en el video) ----------
  function ribbon(g, curve, width, col, n = 24) {
    g.grid(2, seg(n), (a, b) => { const c = curve(b); return { p: add3(c.p, c.w, (a - 0.5) * width), c: col }; });
  }
  function buildBow(g) {
    const W = hex(0xf2ecee), y0 = NECK_Y + 0.02, ang = 0.3;   // el moño está un poco a la derecha del frente
    const kx = Math.sin(ang), kz = Math.cos(ang), z0 = NECK_R + 0.1;
    const at = (x, y, z) => [x * kz + z * kx, y, -x * kx + z * kz];
    g.C = at(0, y0, z0); g.D = revealAt(g.C) + 0.35;   // el lazo se ata cuando el frente pasa por el cuello
    g.grid(seg(60), 2, (a, b) => { const th = a * TAU, r = NECK_R + 0.03; return { p: [r * Math.cos(th), y0 - 0.12 + b * 0.24, r * Math.sin(th)], c: W }; });
    for (const sd of [-1, 1]) {
      ribbon(g, (t) => {
        const a = t * TAU, L = sd > 0 ? 0.48 : 0.4;
        return { p: at(sd * (L + L * Math.cos(a + Math.PI)) + sd * 0.04, y0 + 0.2 * Math.sin(a) + (sd > 0 ? 0.08 : 0.03), z0 + 0.12 + 0.1 * (1 - Math.cos(a)) * 0.5), w: norm(at(0.15 * sd, 0.25, 1)) };
      }, 0.16, W, 30);
      ribbon(g, (t) => ({ p: at(sd * 0.03 + 0.3 * t + 0.05 * Math.sin(t * 5) * sd, y0 - 0.05 - t * (sd > 0 ? 0.95 : 0.8), z0 + 0.12 + t * 0.12), w: norm(at(1, 0.2 * sd, 0.3)) }), 0.13, W, 16);
    }
    g.ellipsoid(at(0, y0, z0 + 0.13), at(0.07, 0, 0), [0, 0.08, 0], at(0, 0, 0.05), W);
  }

  // ---------- Rosa: 17 pétalos que se abren progresivamente (fórmula del código que se ve en el video) ----------
  const ROSE_COL = { dusty: [0xb46e76, 0x62283a], cream: [0xd2b896, 0x786044], salmon: [0xc47c74, 0x723636], mauve: [0xa4606e, 0x561e30] };
  function buildRose(g, o, n, size, delay, kind) {
    const F = frame(n, R() * TAU);
    const [light, dark] = ROSE_COL[kind].map(hex);
    g.C = o;
    const petals = MOBILE ? 12 : 17;
    for (let k = 0; k < petals; k++) {
      const q = k / (petals - 1);
      const reach = size * (0.95 + 0.22 * q), span = 1.35 - 0.5 * q;
      const lean = (3 + 62 * Math.pow(q, 1.15)) * Math.PI / 180;
      const base = GOLDEN * k;
      g.grid(seg(8), seg(6), (a, b) => {
        const s = 0.25 + 0.75 * b, u = a * 2 - 1;
        const curl = 0.55 * q * sstep(0.62, 1, s);
        const edge = 1 - 0.2 * Math.pow(Math.abs(u), 2.6);
        const radius = size * (0.035 + 0.11 * q) + reach * s * edge * Math.sin(lean) * 0.8 + 0.11 * curl * size + 0.03 * size * u * (1 - 0.4 * q);
        const height = reach * s * edge * Math.cos(lean) * (1 - 0.12 * q) - 0.09 * curl * size + 0.06 * size * (1 - q) - 0.2 * size;
        const ang = base + u * span;
        const tone = sstep(0.15, 1, s) * (0.4 + 0.6 * q) + 0.1 * (1 - Math.abs(u));
        return { p: F(o, radius * Math.cos(ang), height, radius * Math.sin(ang)), c: mix(dark, light, Math.min(1, tone)), d: delay + q * 0.5 };
      });
    }
  }

  // ---------- Lirio stargazer: 6 tépalos curvados, estambres naranjas y pistilo ----------
  function buildLily(gp, gs, o, n, size, delay) {
    const F = frame(n, R() * TAU);
    gp.C = o; gs.C = o; gs.D = delay + 0.3;
    const NS = seg(14), NU = seg(6);
    for (let k = 0; k < 6; k++) {
      const outer = k % 2 === 0, a0 = k * Math.PI / 3 + rnd(-0.06, 0.06);
      const L = size * (outer ? 1 : 0.94), W = size * (outer ? 0.26 : 0.32);
      const e0 = (outer ? 36 : 42) * Math.PI / 180, bend = (outer ? 95 : 85) * Math.PI / 180;
      const spine = [[0.04 * size, 0.02 * size]];
      for (let i = 1; i <= NS; i++) {
        const s = i / NS, phi = e0 - bend * Math.pow(s, 1.7), [r, h] = spine[i - 1];
        spine.push([r + Math.cos(phi) * L / NS, h + Math.sin(phi) * L / NS]);
      }
      const twist = rnd(-0.12, 0.12);
      gp.grid(NU, NS, (a, b) => {
        const i = Math.round(b * NS), s = b, u = a * 2 - 1, [r, h] = spine[i];
        const phi = e0 - bend * Math.pow(s, 1.7);
        const w = W * Math.sin(Math.PI * Math.pow(s, 0.55)) * (1 - 0.25 * s) + 0.015 * size;
        const cup = 0.28 * w * u * u - 0.05 * w;
        const ang = a0 + (u * w) / Math.max(r, 0.05 * size) * 0.9 + twist * s;
        const rr = r - cup * Math.sin(phi), hh = h + cup * Math.cos(phi);
        return { p: F(o, rr * Math.cos(ang), hh, rr * Math.sin(ang)), c: [1, 1, 1], uv: [a, s], d: delay + s * 0.35 };
      });
    }
    const FIL = hex(0xd6e4bc), ANT = hex(0xd0601c);
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.PI / 6 + rnd(-0.2, 0.2), L = size * rnd(0.55, 0.62), pts = [];
      for (let i = 0; i <= 6; i++) {
        const s = i / 6, phi = (64 - 30 * s) * Math.PI / 180;
        pts.push(F(o, L * s * Math.cos(phi) * 0.95 * Math.cos(a), L * s * Math.sin(phi) * 1.05 + 0.03 * size, L * s * Math.cos(phi) * 0.95 * Math.sin(a)));
      }
      gs.tube(pts, 0.016 * size, FIL, 4);
      const tang = norm(F([0, 0, 0], -Math.sin(a), 0, Math.cos(a)));
      gs.ellipsoid(pts[6], tang.map((v) => v * 0.1 * size), F([0, 0, 0], 0, 0.04 * size, 0), F([0, 0, 0], Math.cos(a) * 0.04 * size, 0, Math.sin(a) * 0.04 * size), ANT, 7, 5);
    }
    const pp = []; for (let i = 0; i <= 5; i++) { const s = i / 5; pp.push(F(o, 0.04 * size * s, 0.62 * size * s, 0)); }
    gs.tube(pp, 0.016 * size, hex(0xcfe0b4), 4);
    gs.ellipsoid(pp[5], [0.04 * size, 0, 0], [0, 0.035 * size, 0], [0, 0, 0.04 * size], hex(0x9b2858), 6, 5);
  }

  function buildLeaf(g, o, n, len, delay) {
    const F = frame(n, R() * TAU), G1 = hex(0x2f5a2c), G2 = hex(0x16321a);
    g.C = o; g.D = delay;
    g.grid(4, seg(10), (a, b) => {
      const u = a * 2 - 1, w = Math.sin(Math.PI * Math.pow(b, 0.8)) * 0.18 * len;
      return { p: F(o, b * len, 0.3 * len * b - 0.5 * len * b * b + 0.06 * len * u * u, u * w), c: mix(G1, G2, Math.abs(u) * 0.6 + b * 0.2) };
    });
  }

  // ---------- Composición (cúpula ancha y baja sobre la boca del papel, como en el video) ----------
  // La cúpula está hundida en el papel: su centro queda por debajo del borde y solo asoma el casquete de arriba
  const DC = [0, RIM_Y - 1.0, 0], AX = 2.75, AY = 2.6;
  const Y_RIM = 1.0 / AY;                         // altura normalizada donde la cúpula toca el borde del papel
  const onDome = (n, k) => [DC[0] + n[0] * AX * k, DC[1] + n[1] * AY * k, DC[2] + n[2] * AX * k];
  const domeN = (n) => norm([n[0] / AX, n[1] / AY, n[2] / AX]);
  // dirección sobre el casquete visible a partir de (x, y) medidos en el video (x: -1 izq..1 der, y: 0 borde..1 cima)
  function capDir(x, y, back) {
    const ny = Y_RIM + y * (1 - Y_RIM), hr = Math.sqrt(1 - ny * ny), nx = x * hr * 0.98;
    const nz = Math.sqrt(Math.max(0.0, 1 - nx * nx - ny * ny));
    return norm(back ? [-nx, ny, -nz] : [nx, ny, nz]);
  }
  // Lirios vistos de frente en el video (x, y, tamaño)
  const LILY_FRONT = [[-0.63, 0.67, 0.95], [-0.88, 0.16, 0.9], [-0.48, 0.06, 1.0], [0.15, 0.08, 1.05], [0.62, 0.12, 1.0], [0.88, 0.4, 0.9], [0.45, 0.72, 0.95], [-0.08, 0.88, 0.9]];
  const lilyDirs = [];
  // casquete visible repartido de forma pareja (espiral áurea), desde la cima hasta un poco bajo el borde
  function capPoints(N, y0, rot) {
    const out = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i + 0.5) / N * (1 - y0), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + rot;
      out.push([r * Math.cos(a), y, r * Math.sin(a)]);
    }
    return out;
  }
  function buildFlowers(gMisc, gPetal, gStamen) {
    // lirios: los 8 del frente y su reflejo atrás (para que al girar el ramo siga lleno)
    LILY_FRONT.forEach(([x, y, sz]) => { lilyDirs.push([capDir(x, y, false), sz], [capDir(x * 0.95, y, true), sz]); });
    const nearLily = (n, lim) => lilyDirs.some(([d]) => dot(n, d) > Math.cos(lim));
    // rosas: todo el casquete, salteando el centro de cada lirio; cada una aparece cuando el frente llega a ella
    const KINDS = ['dusty', 'dusty', 'cream', 'salmon', 'dusty', 'mauve', 'salmon', 'cream'];
    let ri = 0;
    capPoints(MOBILE ? 42 : 50, Y_RIM - 0.12, 0).forEach((n) => {
      if (nearLily(n, 0.2)) return;
      const o = onDome(n, 0.98);
      buildRose(gMisc, o, norm(add3(domeN(n), [0, 0.2, 0])), 0.5, revealAt(o) + (ri % 5) * 0.04, KINDS[ri++ % KINDS.length]);
    });
    // segunda capa más adentro para tapar huecos
    capPoints(MOBILE ? 22 : 24, Y_RIM - 0.1, 1.3).forEach((n, i) => {
      const o = onDome(n, 0.87);
      buildRose(gMisc, o, norm(add3(domeN(n), [0, 0.2, 0])), 0.46, revealAt(o) + 0.05, KINDS[(i + 3) % KINDS.length]);
    });
    for (let i = 0; i < 18; i++) {   // hojas verde oscuro entre las flores
      const y = Y_RIM + 0.45 - (i + 0.5) / 18 * 0.5, r = Math.sqrt(1 - y * y), a = i * GOLDEN + 0.6;
      const n = [r * Math.cos(a), y, r * Math.sin(a)], o = onDome(n, 0.9);
      buildLeaf(gMisc, o, norm(add3(domeN(n), [0, 0.3, 0])), 0.85, revealAt(o) - 0.1);
    }
    // lirios encima: siempre en su lugar fijo; se abren junto con las rosas de su altura
    lilyDirs.forEach(([n, sz]) => {
      const o = onDome(n, 1.1);
      buildLily(gPetal, gStamen, o, norm(add3(domeN(n), [0, 0.12, 0])), sz, revealAt(o) + 0.3);
    });
    // más hojas por debajo de las flores: tapan los huecos (ya no hay una esfera oscura de relleno)
    capPoints(MOBILE ? 26 : 38, Y_RIM + 0.08, 0.6).forEach((n) => {   // solo sobre el borde: no atraviesan el papel
      const o = onDome(n, 0.84);
      buildLeaf(gMisc, o, norm(add3(domeN(n), [0, 0.3, 0])), 0.85, revealAt(o) - 0.1);
    });
  }

  // ---------- Vuelo de la mariposa y frente de aparición del ramo ----------
  // Entra por la izquierda, baja hasta la falda y sube en espiral alrededor del ramo (2 vueltas); el ramo aparece desde
  // abajo justo a la altura por la que ella va pasando. Al terminar sigue rodeándolo despacio, por encima de las flores.
  const Y_BOT = NECK_Y - 1.15, Y_TOP = 3.05;
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const frontT = (y) => T_S + (T_F - T_S) * clamp01((y - Y_BOT) / (Y_TOP - Y_BOT));   // cuándo llega el frente a la altura y
  const frontY = (t) => Y_BOT + (Y_TOP - Y_BOT) * clamp01((t - T_S) / (T_F - T_S));
  const W1 = 2 * TAU / (T_F - T_S), W2 = TAU / 13;   // 2 vueltas mientras se arma; después, una vuelta lenta cada 13 s
  const TH = (() => {   // ángulo de la mariposa alrededor del ramo (tabla cada 1/120 s, velocidad angular suave)
    const n = 120 * 60, a = new Float32Array(n + 1);
    for (let i = 1; i <= n; i++) {
      const t = i / 120;
      const w = t < T_S ? W1 * (0.45 + 0.55 * sstep(0, T_S, t)) : W1 + (W2 - W1) * sstep(T_F - 0.3, T_F + 2.2, t);
      a[i] = a[i - 1] + w / 120;
    }
    const off = 0.45 - a[Math.round(T_S * 120)];   // la espiral empieza adelante, abajo
    for (let i = 0; i <= n; i++) a[i] += off;
    return a;
  })();
  const thetaAt = (t) => {
    const f = Math.max(0, t) * 120, i = Math.floor(f);
    return i >= TH.length - 1 ? TH[TH.length - 1] + (t - 60) * W2 : TH[i] + (TH[i + 1] - TH[i]) * (f - i);
  };
  function bodyR(y) {   // radio exterior del ramo (papel o flores) a la altura y: la mariposa nunca lo atraviesa
    const r = y < NECK_Y ? 0.62 : y < RIM_Y + 0.3 ? NECK_R + (RIM_R - NECK_R) * clamp01((y - NECK_Y) / (RIM_Y - NECK_Y)) : 0;
    const dy = Math.min(0.85, Math.abs(y - DC[1]) / (AY * 1.15));
    return Math.max(r, (AX * 1.15 * Math.sqrt(1 - dy * dy) + 0.6) * sstep(RIM_Y - 1.6, RIM_Y - 0.2, y));
  }
  function bflyPath(t, out) {
    const th = thetaAt(t);
    let r, y;
    if (t < T_S) {   // entrada: viene de lejos por la izquierda y baja en curva hasta la falda
      const k = 1 - t / T_S, y1 = frontY(T_S) + 0.35;
      r = bodyR(y1) + 1.0 + 7 * k * k; y = y1 + 4.2 * k * k;
    } else {
      const m = sstep(T_F - 0.3, T_F + 2.2, t);   // 0 = espiral junto al frente, 1 = vuelta lenta sobre las flores
      const hS = frontY(t) + 0.35, rS = bodyR(hS) + 1.0;
      const narrow = camera && camera.aspect < 0.8;
      const rL = (narrow ? 3.0 : 3.9) + 0.45 * Math.sin(2 * th + 0.7);
      const hL = (narrow ? 3.6 : 3.0) + 0.35 * Math.sin(1.5 * th + 1.1) + 1.4 * tourZ;   // durante el acercamiento pasa por arriba
      r = rS + (rL - rS) * m; y = hS + (hL - hS) * m;
    }
    r += 0.15 * Math.sin(t * 2.3); y += 0.12 * Math.sin(t * 3.1);
    out[0] = r * Math.sin(th); out[1] = y; out[2] = r * Math.cos(th);
    return out;
  }
  const wrapPi = (a) => a - TAU * Math.round(a / TAU);
  // cuándo aparece un punto del ramo: cuando el frente llega a su altura; un poco antes del lado por el que ya pasó la mariposa
  function revealAt(p) { const tf = frontT(p[1]); return tf + 0.3 * wrapPi(Math.atan2(p[0], p[2]) - thetaAt(tf)) / W1; }

  // ---------- Mariposa azul (alas superiores e inferiores) ----------
  function foreWing(s) { s.moveTo(0, 0.02); s.bezierCurveTo(0.18, 0.3, 0.5, 0.62, 0.92, 0.66); s.bezierCurveTo(1.04, 0.52, 0.98, 0.22, 0.62, 0.05); s.bezierCurveTo(0.4, -0.02, 0.18, -0.03, 0, 0.02); }
  function hindWing(s) { s.moveTo(0, -0.02); s.bezierCurveTo(0.3, 0.02, 0.7, -0.12, 0.72, -0.42); s.bezierCurveTo(0.72, -0.72, 0.3, -0.78, 0.1, -0.48); s.bezierCurveTo(0.03, -0.3, 0, -0.12, 0, -0.02); }
  const WX0 = -0.05, WX1 = 1.1, WY0 = -0.85, WY1 = 0.75;
  const wingTex = () => canvasTex(256, 256, (x, w, h) => {
    x.setTransform(w / (WX1 - WX0), 0, 0, h / (WY1 - WY0), -WX0 * w / (WX1 - WX0), -WY0 * h / (WY1 - WY0));
    for (const fn of [foreWing, hindWing]) {
      const p = new Path2D(); fn(p); p.closePath();
      x.fillStyle = '#06102a'; x.fill(p);
      x.save(); x.scale(0.84, 0.84);
      const g = x.createRadialGradient(0.05, 0, 0.02, 0.1, 0, 0.9);
      g.addColorStop(0, '#9be3ff'); g.addColorStop(0.35, '#3a9bff'); g.addColorStop(0.75, '#1446d6'); g.addColorStop(1, '#0b2a8a');
      x.fillStyle = g; x.fill(p);
      x.restore();
    }
    x.lineWidth = 0.008; x.strokeStyle = 'rgba(5,15,50,.55)';
    for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; x.beginPath(); x.moveTo(0.02, 0); x.lineTo(0.85 * Math.cos(a), 0.7 * Math.sin(a)); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.9)';
    [[0.86, 0.56], [0.92, 0.46], [0.95, 0.34], [0.66, -0.52], [0.55, -0.62], [0.38, -0.66]].forEach(([px, py]) => { x.beginPath(); x.arc(px, py, 0.02, 0, TAU); x.fill(); });
  });
  function buildButterfly() {
    const mat = new THREE.MeshStandardMaterial({ map: wingTex(), side: THREE.DoubleSide, roughness: 0.6, metalness: 0, emissive: 0x1840c0, emissiveIntensity: 0.35 });
    const wing = (sign) => {
      const grp = new THREE.Group();
      for (const fn of [foreWing, hindWing]) {
        const sh = new THREE.Shape(); fn(sh);
        const geo = new THREE.ShapeGeometry(sh, 14);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i), py = pos.getY(i);
          uv.setXY(i, (px - WX0) / (WX1 - WX0), (py - WY0) / (WY1 - WY0));
          pos.setZ(i, 0.12 * px * px + 0.04 * py * py);
        }
        geo.computeVertexNormals();
        grp.add(new THREE.Mesh(geo, mat));
      }
      grp.scale.x = sign;
      const pivot = new THREE.Group(); pivot.add(grp);
      return pivot;
    };
    const b = new THREE.Group();
    const wl = wing(-1), wr = wing(1);
    b.add(wl, wr);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), bodyMat); body.scale.set(0.7, 5, 0.7); body.position.y = -0.06; b.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), bodyMat); head.position.y = 0.2; b.add(head);
    for (const sd of [-1, 1]) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.22, 0), new THREE.Vector3(sd * 0.06, 0.38, 0.02), new THREE.Vector3(sd * 0.15, 0.46, 0.03));
      b.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.008, 4), bodyMat));
    }
    b.userData = { wl, wr };
    return b;
  }

  // ---------- Polvo que "da vida": sale de la mariposa y vuela hasta cada pieza justo cuando empieza a crecer ----------
  function buildStream(geos) {
    const N = MOBILE ? 1400 : 2600, pos = [], from = [], del = [], bp = [0, 0, 0];
    const total = geos.reduce((s, g) => s + g.p.length / 3, 0);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    for (let i = 0; i < N; i++) {
      let k = Math.floor(Math.random() * total), g = geos[0];
      for (const gg of geos) { const c = gg.p.length / 3; if (k < c) { g = gg; break; } k -= c; }
      pos.push(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]);
      const d = g.ad[k];
      bflyPath(d - 0.8, bp);
      from.push(bp[0] + gauss() * 0.25, bp[1] + gauss() * 0.25, bp[2] + gauss() * 0.25);
      del.push(d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aFrom', new THREE.Float32BufferAttribute(from, 3));
    geo.setAttribute('aD', new THREE.Float32BufferAttribute(del, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: U },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aFrom; attribute float aD; uniform float uT; varying float vA; varying float vK;
        void main() {
          float k = clamp((uT - (aD - 0.8)) / 0.8, 0.0, 1.0);
          float e = k * k * (3.0 - 2.0 * k);
          vec3 p = mix(aFrom, position, e) + sin(3.14159 * e) * vec3(sin(aFrom.x * 7.0), 0.5 + 0.4 * cos(aFrom.z * 5.0), cos(aFrom.y * 6.0)) * 0.3;
          vA = (k > 0.0 && k < 1.0) ? (1.0 - k * 0.5) : 0.0;
          vK = e;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = 1.6;
        }`,
      fragmentShader: `varying float vA; varying float vK;
        void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(mix(vec3(0.3, 0.62, 1.5), vec3(1.0, 0.86, 0.95), vK) * vA * 1.2, 1.0); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  // ---------- Polvo mágico azul que suelta la mariposa: queda flotando, se dispersa y se apaga ----------
  function buildDust() {
    const N = MOBILE ? 520 : 900;
    const p0 = new Float32Array(N * 3), vel = new Float32Array(N * 3), info = new Float32Array(N * 4);
    const aP = new THREE.BufferAttribute(p0, 3), aV = new THREE.BufferAttribute(vel, 3), aI = new THREE.BufferAttribute(info, 4);
    [aP, aV, aI].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', aP); geo.setAttribute('aVel', aV); geo.setAttribute('aInfo', aI);   // aInfo: nacimiento, vida, tamaño, semilla
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: U, uScale: { value: 300 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aVel; attribute vec4 aInfo; uniform float uT; uniform float uScale; varying float vA; varying float vS;
        void main() {
          float age = uT - aInfo.x, k = age / aInfo.y;
          vA = (age >= 0.0 && k < 1.0) ? pow(1.0 - k, 1.3) * min(1.0, age * 10.0) : 0.0;
          vS = aInfo.w;
          vec3 p = position + aVel * ((1.0 - exp(-1.6 * age)) / 1.6) - vec3(0.0, 0.08 * age * age, 0.0)
                 + 0.14 * age * vec3(sin(uT * 1.7 + aInfo.w * 31.0), 0.5 * sin(uT * 1.3 + aInfo.w * 17.0), cos(uT * 1.5 + aInfo.w * 23.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vA *= smoothstep(1.5, 4.0, -mv.z);   // muy cerca de la cámara se apaga (no se ven cuadros enormes)
          gl_PointSize = vA > 0.0 ? clamp(aInfo.z * uScale / -mv.z * (1.0 - 0.45 * k), 1.0, 3.5) : 0.0;
        }`,
      fragmentShader: `uniform float uT; varying float vA; varying float vS;
        void main() {
          if (vA <= 0.0) discard;
          float tw = 0.6 + 0.4 * sin(uT * 16.0 + vS * 70.0);
          vec3 c = mix(vec3(0.18, 0.5, 1.7), vec3(0.75, 0.92, 1.8), step(0.72, fract(vS * 13.0)));
          gl_FragColor = vec4(c * vA * tw, 1.0);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    let head = 0, acc = 0, hasLast = false;
    const lastP = new THREE.Vector3();
    pts.userData = {
      reset() { for (let i = 0; i < N; i++) info[i * 4] = -100; aI.needsUpdate = true; acc = 0; hasLast = false; },
      emit(pos, t, dt, rate) {
        if (!hasLast) { lastP.copy(pos); hasLast = true; }
        const vx = (pos.x - lastP.x) / Math.max(dt, 0.008), vy = (pos.y - lastP.y) / Math.max(dt, 0.008), vz = (pos.z - lastP.z) / Math.max(dt, 0.008);
        const vk = Math.min(1, 12 / (Math.hypot(vx, vy, vz) + 1e-3));   // límite si hubo un salto
        acc += rate * dt;
        const n = Math.floor(acc); acc -= n;
        for (let j = 0; j < n; j++) {
          const f = (j + Math.random()) / n, i = head; head = (head + 1) % N;
          p0[i * 3] = lastP.x + (pos.x - lastP.x) * f + (Math.random() - 0.5) * 0.3;
          p0[i * 3 + 1] = lastP.y + (pos.y - lastP.y) * f + (Math.random() - 0.5) * 0.3;
          p0[i * 3 + 2] = lastP.z + (pos.z - lastP.z) * f + (Math.random() - 0.5) * 0.3;
          vel[i * 3] = -vx * vk * 0.06 + (Math.random() - 0.5) * 0.45;
          vel[i * 3 + 1] = -vy * vk * 0.06 + (Math.random() - 0.5) * 0.45 - 0.05;
          vel[i * 3 + 2] = -vz * vk * 0.06 + (Math.random() - 0.5) * 0.45;
          info[i * 4] = t - dt * (1 - f); info[i * 4 + 1] = 1.5 + Math.random() * 1.6;
          info[i * 4 + 2] = 0.05 + Math.random() * 0.08; info[i * 4 + 3] = Math.random();
        }
        lastP.copy(pos);
        if (n) aP.needsUpdate = aV.needsUpdate = aI.needsUpdate = true;
      },
    };
    pts.userData.reset();
    return pts;
  }

  // ---------- Pase final: mosaico de piezas tipo ladrillo con relieve, grano y destellos ----------
  const POST_FS = `
    uniform sampler2D tScene; uniform vec2 uRes; uniform vec2 uTile; uniform float uTime;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec2 px = vUv * uRes;
      float row = floor(px.y / uTile.y);
      float off = mod(row, 2.0) * 0.5 * uTile.x;               // filas desfasadas (ladrillo)
      float col = floor((px.x + off) / uTile.x);
      vec2 l = vec2(fract((px.x + off) / uTile.x), fract(px.y / uTile.y));
      vec2 c = vec2((col + 0.5) * uTile.x - off, (row + 0.5) * uTile.y) / uRes;
      float dx = 0.25 * uTile.x / uRes.x;
      vec3 s = 0.5 * (texture2D(tScene, c - vec2(dx, 0.0)).rgb + texture2D(tScene, c + vec2(dx, 0.0)).rgb);
      vec2 id = vec2(col, row);
      float n = h21(id);
      vec3 tone = aces(s * 0.9);
      tone = max(mix(vec3(dot(tone, vec3(0.3, 0.59, 0.11))), tone, 1.18), 0.0) * (0.9 + 0.2 * n);            // grano: cada pieza con un tono un poco distinto
      float bev = (smoothstep(0.6, 1.0, l.y) - smoothstep(0.4, 0.0, l.y)) * 0.2 + (smoothstep(0.35, 0.0, l.x) - smoothstep(0.65, 1.0, l.x)) * 0.08;
      vec2 e = min(l, 1.0 - l) * uTile;
      float gap = smoothstep(0.0, 1.3, min(e.x, e.y));
      float sheen = 0.1 * (1.0 - smoothstep(0.0, 0.45, length(l - vec2(0.35, 0.68))));
      vec3 outc = tone * (1.0 + bev + sheen) * mix(0.5, 1.0, gap);
      float lum = dot(tone, vec3(0.3, 0.59, 0.11));
      float sp = step(0.987, h21(id + 17.7)) * pow(max(0.0, sin(uTime * 2.2 + n * 80.0)), 10.0) * smoothstep(0.3, 0.65, lum);
      outc += sp;
      gl_FragColor = vec4(pow(outc, vec3(1.0 / 2.2)), 1.0);
    }`;

  // ---------- Carta: sobre crema con sello de corazón, apoyada junto al lazo (pasa por el mismo mosaico) ----------
  const LW = 1.3, LH = 0.84, FLAP = LH * 0.58;
  function heartShape(r) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -r * 0.95);
    sh.bezierCurveTo(r * 0.25, -r * 0.6, r * 1.05, -r * 0.2, r * 0.98, r * 0.35);
    sh.bezierCurveTo(r * 0.9, r * 0.9, r * 0.25, r * 1.0, 0, r * 0.52);
    sh.bezierCurveTo(-r * 0.25, r * 1.0, -r * 0.9, r * 0.9, -r * 0.98, r * 0.35);
    sh.bezierCurveTo(-r * 1.05, -r * 0.2, -r * 0.25, -r * 0.6, 0, -r * 0.95);
    return sh;
  }
  function buildLetter() {
    const mat = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, o));
    const frontTex = canvasTex(256, 166, (x, w, h) => {
      x.fillStyle = '#f4e6cf'; x.fillRect(0, 0, w, h);
      const tri = (a, b, c, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...c); x.fill(); };
      tri([0, 0], [0, h], [w * 0.5, h * 0.5], '#ebd9bb');          // solapas laterales
      tri([w, 0], [w, h], [w * 0.5, h * 0.5], '#ebd9bb');
      tri([0, h], [w, h], [w * 0.5, h * 0.44], '#f7ecd9');         // solapa de abajo
      x.strokeStyle = 'rgba(130,90,60,.7)'; x.lineWidth = 6;
      x.beginPath(); x.moveTo(0, h); x.lineTo(w * 0.5, h * 0.44); x.lineTo(w, h); x.stroke();
      x.strokeStyle = 'rgba(120,85,60,.7)'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
    });
    frontTex.flipY = true; frontTex.needsUpdate = true;
    const g = new THREE.Group();
    const back = new THREE.Mesh(new THREE.PlaneGeometry(LW, LH), mat({ color: 0xe6d3b3 })); back.position.z = -0.014;
    const paper = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(LW * 0.88, LH * 0.84), mat({ color: 0xfffcf6, roughness: 0.95 }));
    const ph = new THREE.Mesh(new THREE.ShapeGeometry(heartShape(0.1), 12), mat({ color: 0xd81b3c, emissive: 0x500010, emissiveIntensity: 0.5 }));
    ph.position.set(0, LH * 0.42 - 0.16, 0.002);
    paper.add(sheet, ph); paper.position.z = -0.007;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(LW, LH), mat({ map: frontTex }));
    const pivot = new THREE.Group(); pivot.position.set(0, LH / 2, 0.006);
    const triGeo = (tip) => { const sh = new THREE.Shape(); sh.moveTo(-LW / 2, 0); sh.lineTo(LW / 2, 0); sh.lineTo(0, -tip); sh.closePath(); return new THREE.ShapeGeometry(sh); };
    const flapEdge = new THREE.Mesh(triGeo(FLAP + 0.12), mat({ color: 0x7a5a3a })); flapEdge.position.z = -0.002;
    const flap = new THREE.Mesh(triGeo(FLAP), mat({ color: 0xfaf0de }));
    const sealMat = mat({ color: 0xb0001c, emissive: 0x900018, emissiveIntensity: 0.9, roughness: 0.6 });
    const seal = new THREE.Mesh(new THREE.ShapeGeometry(heartShape(0.15), 14), sealMat); seal.position.set(0, -FLAP + 0.17, 0.004);
    pivot.add(flapEdge, flap, seal);
    g.add(back, paper, front, pivot);
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
    g.userData = { paper, pivot, sealMat };
    return g;
  }

  // ---------- Escena ----------
  let built = false, renderer, scene, camera, root, bfly, dust, key, meshes = [], raf = 0, t0 = 0, last = 0, shadowsOn = false;
  let rt, postScene, postCam, postMat;
  let rotY = 0, rotX = 0, velY = 0, dragging = false, px = 0, py = 0, idle = 0, tourOff = false, tourZ = 0;
  let zoomLv = 0;   // acercamiento con los botones + y − (0 = ramo completo, 1 = primer plano de los lirios)
  let playerShown = false, avoid = 0;   // reproductor de música (player.js) y cuánto baja la mariposa para no pasar detrás de él
  const _pv = new THREE.Vector3(), _camUp = new THREE.Vector3(), _camR = new THREE.Vector3(), _fp = new THREE.Vector3();
  const _qO = new THREE.Quaternion(), _qF = new THREE.Quaternion();
  let flyT = -1, flyFrom = null, gone = false, downX = 0, downY = 0, tNow = 0;   // mariposa tocada -> vuela hacia ti
  let camD = 10;
  // carta: lp = apertura 0..1 (sube hacia lpGoal); se avisa a heartwords.js al terminar de abrirse
  let letter, letterIn = -1, lp = 0, lpGoal = 0, letterSent = false;
  const LETTER_POS = new THREE.Vector3(1.0, -2.35, 0.85);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitLetter(cx, cy) {
    if (!letter || !letter.visible || letterIn < 0) return false;
    ndc.set(cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(letter, true).length > 0;
  }
  const closeTarget = new THREE.Vector3();
  const v3 = () => new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), _bpA = [0, 0, 0], _bpB = [0, 0, 0], _m4 = new THREE.Matrix4();
  const _vel = new THREE.Vector3(), _fw = new THREE.Vector3(), _nn = new THREE.Vector3(), _sd = new THREE.Vector3();
  function orientBfly(roll) {
    _nn.subVectors(camera.position, bfly.position).normalize().multiplyScalar(0.85).addScaledVector(UP, 0.4).normalize();
    _fw.copy(_vel).normalize().addScaledVector(UP, 0.6);
    _fw.addScaledVector(_nn, -_fw.dot(_nn));
    if (_fw.lengthSq() < 1e-4) _fw.copy(UP).addScaledVector(_nn, -_nn.y);
    _fw.normalize();
    _sd.crossVectors(_fw, _nn);
    bfly.quaternion.setFromRotationMatrix(_m4.makeBasis(_sd, _fw, _nn));
    bfly.rotateY(roll);   // alabeo
  }
  function bflyScreen() { const p = bfly.position.clone().project(camera); return [(p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight]; }

  function build() {
    const canvas = document.createElement('canvas');
    layer.prepend(canvas);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 1);
    renderer.shadowMap.enabled = !MOBILE;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    root = new THREE.Group();
    scene.add(root);

    // luz suave y pareja (sin brillos de "foto de producto")
    scene.add(new THREE.HemisphereLight(0xfff2f5, 0x2a1418, 0.6));
    key = new THREE.DirectionalLight(0xfff6f0, 1.15);
    key.position.set(-3, 7, 6);
    key.castShadow = !MOBILE;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -5; key.shadow.camera.right = key.shadow.camera.top = 5;
    key.shadow.camera.near = 1; key.shadow.camera.far = 20;
    key.shadow.radius = 5; key.shadow.bias = -0.0015; key.shadow.normalBias = 0.03;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd6e2, 0.35); fill.position.set(5, 2, 4); scene.add(fill);
    const front = new THREE.DirectionalLight(0xfff0f3, 0.55); front.position.set(0, -1, 10); scene.add(front);

    const paper = paperTex();
    const gWrap = new Geo(), gBow = new Geo(), gMisc = new Geo(), gPetal = new Geo(), gStamen = new Geo();
    buildWrap(gWrap); buildBow(gBow); buildFlowers(gMisc, gPetal, gStamen);
    const matte = (o) => growable(new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }, o)));
    const parts = [
      [gWrap, matte({ vertexColors: true, bumpMap: paper, bumpScale: 0.01 })],
      [gBow, matte({ vertexColors: true, roughness: 0.7 })],
      [gMisc, matte({ vertexColors: true, roughness: 0.85 })],
      [gPetal, matte({ map: lilyTex(), roughness: 0.75 })],
      [gStamen, matte({ vertexColors: true, roughness: 0.8, side: THREE.FrontSide })],
    ];
    for (const [g, m] of parts) {
      const mesh = new THREE.Mesh(g.build(), m);
      mesh.receiveShadow = !MOBILE; mesh.frustumCulled = false;
      root.add(mesh); meshes.push(mesh);
    }
    root.add(buildStream([gWrap, gBow, gMisc, gPetal]));
    bfly = buildButterfly();
    scene.add(bfly);
    dust = buildDust();
    scene.add(dust);
    letter = buildLetter();
    letter.position.copy(LETTER_POS);
    letter.rotation.set(-0.22, -0.18, 0.16);
    letter.visible = false;
    root.add(letter);
    closeTarget.set(...onDome(lilyDirs[6][0], 1.12));   // primer plano: el lirio grande de abajo al centro

    rt = new THREE.WebGLRenderTarget(4, 4, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      type: renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
    postMat = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: rt.texture }, uRes: { value: new THREE.Vector2() }, uTile: { value: new THREE.Vector2() }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    });
    postScene = new THREE.Scene();
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; dragging = true; takeOver(); px = e.clientX; py = e.clientY; velY = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
      velY = dx * 0.008; rotY += velY;
      rotX = Math.max(-0.25, Math.min(0.4, rotX + dy * 0.004)); idle = 0;
    });
    const end = () => { dragging = false; };
    canvas.addEventListener('pointerup', (e) => {
      end();
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
      if (lpGoal === 0 && lp < 0.05 && tNow - letterIn > 0.7 && hitLetter(e.clientX, e.clientY)) { lpGoal = 1; letterSent = false; return; }
      if (flyT >= 0 || tNow < T_F + 0.5 || bfly.position.z < -0.8) return;
      const [sx, sy] = bflyScreen();
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < Math.max(55, window.innerWidth * 0.06)) { flyT = tNow; flyFrom = bfly.position.clone(); }
    });
    canvas.addEventListener('mousemove', (e) => {
      if (dragging) return;
      if (flyT >= 0) { canvas.style.cursor = hitLetter(e.clientX, e.clientY) ? 'pointer' : ''; return; }
      if (tNow < T_F + 0.5 || bfly.position.z < -0.8) { canvas.style.cursor = ''; return; }
      const [sx, sy] = bflyScreen();
      canvas.style.cursor = Math.hypot(e.clientX - sx, e.clientY - sy) < 55 ? 'pointer' : '';
    });
    canvas.addEventListener('pointercancel', end);
    window.addEventListener('resize', resize);
    built = true;
  }

  function resize() {
    if (!built) return;
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    // tamaño de cada pieza del mosaico (~200 filas en pantalla)
    const th = Math.max(2.5, Math.min(h, w * 1.3) / 200) * dpr, tw = th * 1.6;
    rt.setSize(Math.ceil(W / (tw / 2)), Math.ceil(H / th));
    postMat.uniforms.uRes.value.set(W, H);
    postMat.uniforms.uTile.value.set(tw, th);
    document.documentElement.style.setProperty('--bt', (th / dpr).toFixed(2) + 'px');   // el reproductor usa el mismo tamaño de pieza
    camera.aspect = w / h;
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(15));
    camD = Math.max(8.4 / k, 7.0 / (k * camera.aspect));
    camera.updateProjectionMatrix();
    dust.material.uniforms.uScale.value = rt.height / k;   // tamaño del polvo en unidades del mundo
  }

  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const EL = THREE.MathUtils.degToRad(15), LOOK = new THREE.Vector3(0, 0.45, 0);
  const _base = new THREE.Vector3(), _tgt = new THREE.Vector3(), _cam = new THREE.Vector3(), _look = new THREE.Vector3();
  // ---------- Zoom con botones: mismo movimiento que el acercamiento automático, por pasos ----------
  const zBtns = layer.querySelectorAll('.bq-zbtn');
  const zIn = layer.querySelector('.bq-zbtn[data-z="1"]'), zOut = layer.querySelector('.bq-zbtn[data-z="-1"]');
  function updZoomBtns() {
    zIn.disabled = tourOff && zoomLv >= 1;
    zOut.disabled = tourOff && zoomLv <= 0;
  }
  function takeOver() {   // la persona toma el control: se cancela el recorrido automático sin saltos
    if (!tourOff) { tourOff = true; zoomLv = Math.round(tourZ * 4) / 4; }
    updZoomBtns();
  }
  function zoomBy(d) {
    // durante el acercamiento automático, el − aleja de una vez hasta ver el ramo completo; luego va paso a paso
    if (!tourOff && d < 0) { tourOff = true; zoomLv = 0; updZoomBtns(); return; }
    takeOver(); zoomLv = Math.min(1, Math.max(0, zoomLv + d * 0.25)); updZoomBtns();
  }
  zBtns.forEach((b) => b.addEventListener('click', () => zoomBy(+b.dataset.z)));

  const _tgtS = new THREE.Vector3();
  let tgtInit = false;
  function placeCamera(t, dt) {
    // recorrido de cámara del video: se acerca a los lirios, se queda un momento y vuelve a alejarse
    let z = zoomLv;
    if (!tourOff) {
      z = ease((t - T_END - 0.3) / 1.8) * (1 - ease((t - T_END - 4.6) / 2.4));
      if (t > T_END + 7.2) { tourOff = true; zoomLv = 0; updZoomBtns(); }
    }
    tourZ += (z - tourZ) * Math.min(1, dt * (tourOff ? 3 : 8));
    _base.set(0, LOOK.y + camD * Math.sin(EL), camD * Math.cos(EL));
    // en el recorrido sigue al lirio; con los botones mira al frente del ramo aunque se lo gire
    if (tourOff) _tgt.copy(closeTarget).add(root.position); else _tgt.copy(closeTarget).applyMatrix4(root.matrixWorld);
    if (!tgtInit) { _tgtS.copy(_tgt); tgtInit = true; } else _tgtS.lerp(_tgt, Math.min(1, dt * 3));
    _cam.copy(_base).sub(_tgtS).setLength(camD * 0.34).add(_tgtS);
    camera.position.lerpVectors(_base, _cam, tourZ);
    _look.lerpVectors(LOOK, _tgtS, tourZ);
    camera.lookAt(_look);
  }

  function frameLoop(now) {
    raf = requestAnimationFrame(frameLoop);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const t = (now - t0) / 1000;
    U.value = t; tNow = t;
    // las sombras se activan cuando todo terminó de crecer (la sombra no sigue la animación)
    if (!shadowsOn && t > T_END && !MOBILE) { meshes.forEach((m) => { m.castShadow = true; }); shadowsOn = true; }

    idle += dt;
    if (!dragging) { velY *= Math.pow(0.05, dt); rotY += velY; }
    if (!dragging && idle > 2.5) rotY *= Math.pow(0.6, dt);   // vuelve solo a mostrar el frente
    root.rotation.y = rotY + 0.32 * Math.sin(t * 0.42) * ease((t - T_F) / 3);   // vaivén suave cuando ya está armado
    root.rotation.x = rotX;
    root.position.y = 0.03 * Math.sin(t * 0.9);
    root.updateMatrixWorld();
    if (flyT >= 0) tourOff = true;
    placeCamera(t, dt);

    // mariposa: entra, sube en espiral alrededor del ramo mientras este aparece y luego lo sigue rodeando
    bflyPath(t, _bpA); bflyPath(t + 0.04, _bpB);
    // si su vuelo pasa por detrás del reproductor de música, baja lo justo para pasar por debajo (y vuelve a subir al alejarse)
    const pr = window.bqPlayer && bqPlayer.rect();
    let drop = 0;
    if (pr && flyT < 0) {
      _pv.set(_bpA[0], _bpA[1], _bpA[2]);
      const dist = _pv.distanceTo(camera.position);
      _pv.project(camera);
      const sx = (_pv.x + 1) / 2 * window.innerWidth, sy = (1 - _pv.y) / 2 * window.innerHeight, m = 110;
      const wx = 1 - ease((sx - pr.right) / m);               // 1 a la par del reproductor, 0 ya lejos a su derecha
      const need = pr.bottom + 34 - sy;                       // píxeles que le faltan para pasar por debajo
      if (_pv.z < 1 && need > 0 && wx > 0) drop = Math.min(2.6, need * wx * 2 * dist * Math.tan(camera.fov * Math.PI / 360) / window.innerHeight);
    }
    avoid += (drop - avoid) * Math.min(1, dt * 3);
    _bpA[1] -= avoid; _bpB[1] -= avoid;
    bfly.position.set(_bpA[0], _bpA[1], _bpA[2]);
    _vel.set(_bpB[0] - _bpA[0], _bpB[1] - _bpA[1], _bpB[2] - _bpA[2]).divideScalar(0.04);
    orientBfly(0.3 * Math.sin(t * 2.6));
    const flap = 0.15 + 1.1 * (0.5 + 0.5 * Math.sin(t * 13));
    bfly.userData.wl.rotation.y = flap; bfly.userData.wr.rotation.y = -flap;
    bfly.scale.setScalar(0.62);
    if (flyT >= 0) bfly.position.copy(flyFrom);   // el vuelo hacia la cámara parte de donde se la tocó
    if (flyT >= 0 && !gone) {
      // vuelo 3D hacia el espectador: curva con balanceo, aleteo rápido y la perspectiva hace que se acerque
      const D = 2.1, f = Math.min(1, (t - flyT) / D);
      const e = f * f * (2.2 - 1.2 * f);                       // arranca suave y acelera al final
      const cam = camera.position;
      const fwd = v3().subVectors(_look, cam).normalize();
      const endP = cam.clone().addScaledVector(fwd, 0.9);       // justo frente a la cámara
      const ctrl = v3().lerpVectors(flyFrom, endP, 0.45).add(v3().set(-2.4, -0.8, 0));   // se curva hacia un lado y baja al centro
      const at = (ff, out) => {
        const ee = ff * ff * (2.2 - 1.2 * ff);
        out.copy(flyFrom).multiplyScalar((1 - ee) * (1 - ee)).addScaledVector(ctrl, 2 * ee * (1 - ee)).addScaledVector(endP, ee * ee);
        out.x += 0.25 * Math.sin(ff * 9) * (1 - ff); out.y += 0.18 * Math.sin(ff * 13) * (1 - ff);   // pequeño zigzag de mariposa
        return out;
      };
      const p = at(f, v3());
      if (f < 0.98) _vel.subVectors(at(f + 0.02, _fp), p); else _vel.subVectors(p, at(f - 0.02, _fp));
      bfly.position.copy(p);
      // viene hacia ti de frente: la cabeza apunta hacia donde vuela y se le ve el lomo con las alas abiertas,
      // con solo un leve alabeo en las curvas (sin girar sobre su propio eje)
      _qO.copy(bfly.quaternion);                                  // cómo venía orientada rodeando el ramo
      _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      _camR.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _nn.subVectors(cam, p).normalize().multiplyScalar(0.72).addScaledVector(_camUp, 0.7).normalize();
      _fw.copy(_vel).normalize(); _fw.addScaledVector(_nn, -_fw.dot(_nn));
      if (_fw.lengthSq() < 1e-4) _fw.copy(_camUp).negate();
      _fw.normalize(); _sd.crossVectors(_fw, _nn);
      _qF.setFromRotationMatrix(_m4.makeBasis(_sd, _fw, _nn));
      bfly.quaternion.copy(_qO).slerp(_qF, ease(f / 0.16));      // pasa suave de su vuelo alrededor al vuelo hacia ti
      bfly.rotateY(Math.max(-0.35, Math.min(0.35, -_vel.dot(_camR) * 2.2)));   // alabeo leve hacia el lado de la curva
      const ff = 0.1 + 1.25 * (0.5 + 0.5 * Math.sin(t * 24));
      bfly.userData.wl.rotation.y = ff; bfly.userData.wr.rotation.y = -ff;
      bfly.scale.setScalar(0.63);
      if (f >= 1) {
        const q = p.clone().project(camera);
        const sx = Math.min(innerWidth * 0.85, Math.max(innerWidth * 0.15, (q.x + 1) / 2 * innerWidth));
        const sy = Math.min(innerHeight * 0.85, Math.max(innerHeight * 0.15, (1 - q.y) / 2 * innerHeight));
        gone = true; bfly.visible = false;                     // desaparece por completo antes del flash
        window.dispatchEvent(new CustomEvent('bq-butterfly', { detail: { x: sx, y: sy } }));
      }
    }
    if (!gone) dust.userData.emit(bfly.position, t, dt, t < T_END ? (MOBILE ? 150 : 240) : (MOBILE ? 90 : 140));

    if (letter.visible) {
      // aparece con un pequeño rebote, flota suave y el sello late; al tocarla se abre la solapa y sube el papel
      const k = Math.min(1, (t - letterIn) / 0.7);
      const pop = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      letter.scale.setScalar(Math.max(0.001, pop));
      letter.position.y = LETTER_POS.y + 0.03 * Math.sin(t * 2.1) * (1 - lp);
      lp = lpGoal > lp ? Math.min(lpGoal, lp + dt / 1.4) : Math.max(lpGoal, lp - dt / 0.9);
      const { paper, pivot, sealMat } = letter.userData;
      const e1 = ease(lp / 0.5), e2 = ease((lp - 0.3) / 0.25), e3 = ease((lp - 0.45) / 0.55);
      pivot.rotation.x = -Math.PI * e1;
      pivot.position.z = 0.006 - 0.024 * e2;
      paper.position.y = LH * 0.55 * e3;
      sealMat.emissiveIntensity = 0.8 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3.2));
      if (lp >= 1 && !letterSent) { letterSent = true; window.dispatchEvent(new CustomEvent('bq-letter-open')); }
    }

    // el reproductor de música aparece cuando el ramo ya está completo
    if (!playerShown && t > T_END + 0.4) { playerShown = true; layer.classList.add('done'); if (window.bqPlayer) bqPlayer.show(); }

    postMat.uniforms.uTime.value = t;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  function open() {
    if (!built) build();
    if (window.bqPlayer) bqPlayer.prepare();   // dentro del toque: deja el audio listo para sonar al completarse el ramo
    playerShown = false; avoid = 0; layer.classList.remove('done');
    layer.hidden = false;
    document.body.classList.add('bouquet-open');
    resize();
    rotY = 0; velY = 0; rotX = 0; idle = 0; tourOff = false; tourZ = 0; zoomLv = 0; tgtInit = false; updZoomBtns();
    flyT = -1; gone = false; bfly.visible = true; dust.userData.reset();
    letter.visible = false; letterIn = -1; lp = lpGoal = 0;
    meshes.forEach((m) => { m.castShadow = false; }); shadowsOn = false;
    t0 = last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frameLoop);
    requestAnimationFrame(() => layer.classList.add('on'));
  }
  function close() {
    layer.classList.remove('on');
    if (window.bqPlayer) bqPlayer.hide();
    setTimeout(() => {
      layer.hidden = true;
      cancelAnimationFrame(raf);
      document.body.classList.remove('bouquet-open');
    }, 600);
  }
  btn.addEventListener('click', open);
  layer.querySelector('.bq-close').addEventListener('click', close);
  // Esc cierra el ramo solo si el corazón de la carta no está abierto (ese Esc vuelve al ramo)
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !layer.hidden && !document.querySelector('.hw-layer:not([hidden])')) close(); });
  // carta junto al lazo: heartwords.js la muestra tras el flash y la vuelve a cerrar al salir del corazón
  window.bqLetter = {
    show() { if (!built || layer.hidden) return; letter.visible = true; letterIn = tNow; lp = lpGoal = 0; letterSent = false; },
    close() { lpGoal = 0; letterSent = false; },
  };
  // prueba: ?ramo abre el ramo directo; ?ramo=fin lo muestra ya armado (sin acercamiento); ?ramo=9 salta a ese segundo
  const qs = new URLSearchParams(location.search);
  if (qs.has('ramo')) setTimeout(() => {
    open();
    const v = qs.get('ramo');
    if (v === 'fin') { t0 -= 20000; tourOff = true; updZoomBtns(); } else if (+v > 0) t0 -= +v * 1000;
  }, 300);
})();
