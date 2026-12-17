(() => {
  // ¿móvil o pantalla táctil pequeña? -> menos partículas y menor resolución interna para mantener los 60 fps
  const IS_MOBILE = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });   // los puntos se suavizan en el shader
  const DPR = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 1);
  document.body.appendChild(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const root = new THREE.Group();   // se controla con el mouse
  scene.add(root);

  // ---------- Corazón: contorno paramétrico con volumen tipo almohada ----------
  const HEART_COUNT = 18000;
  const hPos = new Float32Array(HEART_COUNT * 3);
  const hSeed = new Float32Array(HEART_COUNT * 4);
  const K = 0.2;       // escala del contorno (x en [-16,16] -> ±3.2)
  const T = 2.1;       // grosor máximo (profundidad)
  // Jacobiano del mapeo radial: muestrear t con esta densidad reparte las partículas de forma uniforme por área
  const heartX = (t) => 16 * Math.pow(Math.sin(t), 3);
  const heartY = (t) => 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  const jac = (t) => {
    const dx = 48 * Math.sin(t) * Math.sin(t) * Math.cos(t);
    const dy = -13 * Math.sin(t) + 10 * Math.sin(2 * t) + 6 * Math.sin(3 * t) + 4 * Math.sin(4 * t);
    return Math.abs(heartX(t) * dy - heartY(t) * dx);
  };
  let jMax = 0;
  for (let i = 0; i < 720; i++) jMax = Math.max(jMax, jac(i / 720 * Math.PI * 2));

  for (let n = 0; n < HEART_COUNT; n++) {
    let t;
    do { t = Math.random() * Math.PI * 2; } while (Math.random() * jMax > jac(t));
    const hx = heartX(t);
    const hy = heartY(t);
    const r = Math.random();
    let s, z, shell = 1;
    const prof = (q) => Math.sqrt(Math.max(0, 1 - q * q));
    if (r < 0.45) {                 // superficie con grosor (no una lámina fina)
      s = Math.sqrt(Math.random());
      const side = Math.random() < 0.5 ? -1 : 1;
      z = side * T * prof(s) * (0.82 + Math.random() * 0.18) + (Math.random() - 0.5) * 0.3;
    } else if (r < 0.60) {          // borde que define la silueta
      s = 1 - Math.random() * 0.05;
      z = (Math.random() - 0.5) * 0.7;
    } else {                        // relleno volumétrico suave
      s = Math.sqrt(Math.random());
      z = (Math.random() * 2 - 1) * T * prof(s) * 0.85;
      shell = 0;
    }
    hPos[n * 3] = hx * s * K;
    hPos[n * 3 + 1] = (hy * s + 2.5) * K;
    hPos[n * 3 + 2] = z;
    hSeed[n * 4] = Math.random();
    hSeed[n * 4 + 1] = Math.random() * 6.2831;
    hSeed[n * 4 + 2] = Math.random();
    hSeed[n * 4 + 3] = shell;
  }

  // ---------- Partículas ambientales ----------
  const AMB_COUNT = 900;
  const aPos = new Float32Array(AMB_COUNT * 3);
  const aSeed = new Float32Array(AMB_COUNT * 4);
  for (let i = 0; i < AMB_COUNT; i++) {
    const r = 4.2 + Math.pow(Math.random(), 0.8) * 5.5;
    const th = Math.random() * 6.2831;
    const ph = Math.acos(2 * Math.random() - 1);
    aPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    aPos[i * 3 + 1] = r * Math.cos(ph) * 0.8;
    aPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    aSeed[i * 4] = Math.random();
    aSeed[i * 4 + 1] = Math.random() * 6.2831;
    aSeed[i * 4 + 2] = Math.random();
    aSeed[i * 4 + 3] = 0;
  }

  const vertex = /* glsl */`
    attribute vec4 aSeed;          // x: rand, y: fase, z: rand2, w: cáscara(1)/interior(0)
    uniform float uTime;
    uniform float uBeat;
    uniform float uPx;
    uniform float uAmbient;
    varying float vAlpha;
    varying vec3 vColor;

    void main() {
      vec3 p = position;
      float t = uTime;
      float ph = aSeed.y;

      if (uAmbient < 0.5) {
        // vibración orgánica
        vec3 wob = vec3(
          sin(t * (0.7 + aSeed.x) + ph) + sin(t * 1.9 + ph * 2.3) * 0.4,
          sin(t * (0.8 + aSeed.z) + ph * 1.7) + sin(t * 2.1 + ph) * 0.4,
          sin(t * (0.6 + aSeed.x * aSeed.z) + ph * 0.6) + sin(t * 1.7 + ph * 3.1) * 0.4
        );
        p += wob * 0.045;
        // latido: todo el corazón crece y cada partícula se expande un poco distinto
        vec3 dir = normalize(p + vec3(0.0001));
        p *= 1.0 + 0.075 * uBeat;
        p += dir * uBeat * (0.06 + aSeed.x * 0.16);
      } else {
        // deriva aleatoria suave
        vec3 d = vec3(
          sin(t * 0.30 * (0.5 + aSeed.x) + ph),
          sin(t * 0.25 * (0.5 + aSeed.z) + ph * 1.9),
          cos(t * 0.28 * (0.5 + aSeed.x) + ph * 0.7)
        );
        p += d * (0.5 + aSeed.z * 0.9);
        p *= 1.0 + 0.02 * uBeat;
      }

      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;

      float depth = -mv.z;
      float atten = 9.0 / depth;                     // profundidad: lejos = más pequeño
      float tw = 0.7 + 0.3 * sin(t * 2.0 + ph * 3.0); // centelleo

      if (uAmbient < 0.5) {
        float sz = (1.7 + aSeed.x * 2.4) * (aSeed.w > 0.5 ? 1.0 : 0.8);
        gl_PointSize = sz * atten * uPx * (1.0 + 0.5 * uBeat);
        // gradiente romántico-futurista: magenta -> rosa -> toque cian en los bordes
        vec3 c1 = vec3(1.0, 0.12, 0.38);
        vec3 c2 = vec3(1.0, 0.45, 0.70);
        vec3 c3 = vec3(0.35, 0.75, 1.0);
        float m = clamp(p.y * 0.12 + 0.5 + sin(ph) * 0.15, 0.0, 1.0);
        vec3 col = mix(c1, c2, m);
        col = mix(col, c3, smoothstep(0.82, 1.0, aSeed.x) * 0.55);
        vColor = col * (0.75 + 0.9 * uBeat);
        vAlpha = tw * (aSeed.w > 0.5 ? 0.9 : 0.6);
      } else {
        gl_PointSize = (0.8 + aSeed.x * 1.6) * atten * uPx;
        vColor = mix(vec3(0.6, 0.8, 1.0), vec3(1.0, 0.6, 0.85), aSeed.z);
        vAlpha = tw * 0.45;
      }
    }
  `;
  const fragment = /* glsl */`
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float core = smoothstep(0.5, 0.0, d);
      float a = core * core * vAlpha;
      gl_FragColor = vec4(vColor * (0.6 + core), a);
    }
  `;

  const makeMaterial = (ambient) => new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uPx: { value: DPR * 1.6 },
      uAmbient: { value: ambient ? 1 : 0 },
    },
  });

  const makePoints = (pos, seed, ambient) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const pts = new THREE.Points(g, makeMaterial(ambient));
    pts.frustumCulled = false;
    return pts;
  };

  const heart = makePoints(hPos, hSeed, false);
  const HEART_BASE = IS_MOBILE ? Math.round(HEART_COUNT * 0.5) : HEART_COUNT;
  heart.geometry.setDrawRange(0, HEART_BASE);
  const ambient = makePoints(aPos, aSeed, true);
  root.add(heart);
  root.add(ambient);

  // ---------- Fondo estrellado: constelaciones que se transforman (Tauro <-> Libra) ----------
  const sky = new THREE.Group();
  scene.add(sky);   // fuera de "root": el fondo no gira con el corazón
  const SKY_Z = -30;
  const SLOTS = 20; // ambas constelaciones usan los mismos 20 "puntos": cada estrella migra a su nueva posición

  // [ascensión recta (h), declinación (°), brillo]
  const CONSTELLATIONS = {
    tauro: {
      label: 'Samantha · 05/05/2007',
      main: [
        [4.599, 16.51, 1.0],   // 0 Aldebarán
        [5.438, 28.61, 0.9],   // 1 Elnath
        [5.627, 21.14, 0.65],  // 2 Tianguan
        [4.477, 19.18, 0.65],  // 3 Ain
        [4.330, 15.63, 0.6],   // 4 γ
        [4.382, 17.54, 0.55],  // 5 δ1
        [4.478, 15.87, 0.7],   // 6 θ2
        [4.011, 12.49, 0.5],   // 7 λ
        [3.413, 9.03, 0.45],   // 8 ο
        [3.453, 9.73, 0.45],   // 9 ξ
        [3.791, 24.11, 0.7],   // 10 Alcyone (Pléyades)
      ],
      edges: [[2,0],[0,6],[6,4],[4,5],[5,3],[3,1],[4,7],[7,9],[9,8],[0,5]],
      cluster: 10,             // las estrellas sobrantes forman las Pléyades
    },
    libra: {
      label: 'Jordy · 01/10/2000',
      main: [
        [14.848, -16.04, 0.9], // 0 Zubenelgenubi
        [15.283, -9.38, 0.9],  // 1 Zubeneschamali
        [15.592, -14.79, 0.6], // 2 Zubenelhakrabi
        [15.068, -25.28, 0.55],// 3 σ
        [15.617, -28.13, 0.5], // 4 υ
        [15.645, -29.78, 0.5], // 5 τ
        [15.000, -8.52, 0.6],  // 6 δ
        [15.898, -16.73, 0.45],// 7 θ
      ],
      edges: [[0,1],[1,2],[2,4],[4,3],[3,0],[1,6],[4,5],[2,7],[0,1],[1,2]],
      cluster: -1,
    },
  };

  // Proyecta a un plano, centra y escala cada constelación para que ocupe un recuadro similar
  function buildConstellation(c) {
    const ra0 = c.main.reduce((a, s) => a + s[0], 0) / c.main.length;
    const dec0 = c.main.reduce((a, s) => a + s[1], 0) / c.main.length;
    const proj = (ra, dec) => [(ra0 - ra) * 15 * Math.cos(dec0 * Math.PI / 180), dec - dec0];
    const pts = c.main.map(([ra, dec, b]) => [...proj(ra, dec), b]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const sc = Math.min(30 / w, 17 / h);
    const slots = pts.map(([x, y, b]) => [(x - cx) * sc, (y - cy) * sc, b]);
    // estrellas sobrantes: cúmulo (Pléyades) o polvo estelar alrededor de la figura
    while (slots.length < SLOTS) {
      const base = c.cluster >= 0 ? slots[c.cluster] : slots[Math.floor(Math.random() * c.main.length)];
      const r = c.cluster >= 0 ? 1.3 : 3.2;
      slots.push([base[0] + (Math.random() - 0.5) * r * 2, base[1] + (Math.random() - 0.5) * r * 2, 0.15 + Math.random() * 0.15]);
    }
    return { slots, edges: c.edges, label: c.label };
  }
  const CA = buildConstellation(CONSTELLATIONS.tauro);
  const CB = buildConstellation(CONSTELLATIONS.libra);

  // estrellas de la constelación (interpolación A -> B en el shader)
  const cpA = new Float32Array(SLOTS * 3), cpB = new Float32Array(SLOTS * 3);
  const cSz = new Float32Array(SLOTS * 2), cAl = new Float32Array(SLOTS * 2), cId = new Float32Array(SLOTS);
  for (let i = 0; i < SLOTS; i++) {
    cpA.set([CA.slots[i][0], CA.slots[i][1], SKY_Z], i * 3);
    cpB.set([CB.slots[i][0], CB.slots[i][1], SKY_Z], i * 3);
    const bA = CA.slots[i][2], bB = CB.slots[i][2];
    cSz.set([10 + bA * 14, 10 + bB * 14], i * 2);
    cAl.set([0.7 + bA * 0.3, 0.7 + bB * 0.3], i * 2);
    cId[i] = i;
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cpA, 3));
  cGeo.setAttribute('aPosB', new THREE.BufferAttribute(cpB, 3));
  cGeo.setAttribute('aSz', new THREE.BufferAttribute(cSz, 2));
  cGeo.setAttribute('aAl', new THREE.BufferAttribute(cAl, 2));
  cGeo.setAttribute('aId', new THREE.BufferAttribute(cId, 1));
  const glowFrag = /* glsl */`
    varying float vA; varying vec3 vTint;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float g = pow(smoothstep(0.5, 0.0, d), 2.2);
      gl_FragColor = vec4(vTint * g, g * vA);
    }`;
  const consMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: DPR }, uMix: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 aPosB; attribute vec2 aSz; attribute vec2 aAl; attribute float aId;
      uniform float uTime; uniform float uPx; uniform float uMix;
      varying float vA; varying vec3 vTint;
      void main() {
        float h = fract(sin(aId * 12.9898) * 43758.5453);
        float arc = sin(3.14159265 * uMix);
        // cada estrella viaja en una curva distinta (suave y orgánica) hacia su nuevo sitio
        vec3 p = mix(position, aPosB, uMix);
        p.xy += vec2(cos(h * 6.2831 + uTime * 0.4), sin(h * 6.2831 + uTime * 0.4)) * arc * (1.5 + h * 2.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        float sz = mix(aSz.x, aSz.y, uMix);
        gl_PointSize = sz * uPx * (1.0 + 0.35 * arc);
        vA = mix(aAl.x, aAl.y, uMix) * (0.8 + 0.2 * sin(uTime * (1.0 + h * 1.5) + h * 40.0)) * (1.0 - 0.25 * arc);
        vTint = h < 0.5 ? vec3(0.8, 0.9, 1.0) : vec3(1.0, 0.92, 0.85);
      }`,
    fragmentShader: glowFrag,
  });
  const consPts = new THREE.Points(cGeo, consMat);
  consPts.frustumCulled = false;
  consPts.renderOrder = -2;
  sky.add(consPts);

  // líneas: se desvanecen mientras las estrellas migran y reaparecen con la nueva figura
  const lA = [], lB = [];
  CA.edges.forEach((e, i) => {
    const eb = CB.edges[i];
    for (const k of [0, 1]) {
      lA.push(CA.slots[e[k]][0], CA.slots[e[k]][1], SKY_Z);
      lB.push(CB.slots[eb[k]][0], CB.slots[eb[k]][1], SKY_Z);
    }
  });
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lA, 3));
  lGeo.setAttribute('aPosB', new THREE.Float32BufferAttribute(lB, 3));
  const lineMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uMix: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 aPosB; uniform float uMix; varying float vA;
      void main() {
        vec3 p = mix(position, aPosB, uMix);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        vA = 0.35 * pow(abs(2.0 * uMix - 1.0), 2.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() { gl_FragColor = vec4(vec3(0.5, 0.66, 1.0) * vA, vA); }`,
  });
  const lines = new THREE.LineSegments(lGeo, lineMat);
  lines.frustumCulled = false;
  lines.renderOrder = -3;
  sky.add(lines);

  // estrellas de fondo: miles, de brillo variable pero siempre menor que la constelación
  const bg = [];   // x, y, z, size, alpha
  for (let i = 0; i < 9000; i++) {
    const x = (Math.random() * 2 - 1) * 65, y = (Math.random() * 2 - 1) * 42;
    const z = SKY_Z - Math.random() * 15;
    const big = Math.random() < 0.1;
    bg.push(x, y, z, big ? 3.2 + Math.random() * 1.8 : 1.4 + Math.random() * 1.8, big ? 0.45 + Math.random() * 0.2 : 0.22 + Math.random() * 0.3);
  }
  const sp = new Float32Array(bg.length / 5 * 3), ss = new Float32Array(bg.length / 5), sa = new Float32Array(bg.length / 5);
  for (let i = 0; i < ss.length; i++) {
    sp[i * 3] = bg[i * 5]; sp[i * 3 + 1] = bg[i * 5 + 1]; sp[i * 3 + 2] = bg[i * 5 + 2];
    ss[i] = bg[i * 5 + 3]; sa[i] = bg[i * 5 + 4];
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sa, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: DPR } },
    vertexShader: /* glsl */`
      attribute float aSize; attribute float aAlpha;
      uniform float uTime; uniform float uPx;
      varying float vA; varying vec3 vTint;
      void main() {
        float h = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vTint = h < 0.6 ? vec3(0.75, 0.85, 1.0) : (h < 0.85 ? vec3(1.0, 0.95, 0.85) : vec3(1.0, 0.75, 0.85));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPx;
        vA = aAlpha * (0.6 + 0.4 * sin(uTime * (0.8 + h * 2.2) + h * 60.0));
      }`,
    fragmentShader: glowFrag,
  });
  const starPts = new THREE.Points(starGeo, starMat);
  starPts.frustumCulled = false;
  starPts.renderOrder = -4;
  const STARS_BASE = IS_MOBILE ? 4500 : 9000;
  starGeo.setDrawRange(0, STARS_BASE);
  sky.add(starPts);

  // ciclo: Tauro (pausa) -> Libra (pausa) -> Tauro ..., o cambio inmediato si el usuario toca la constelación
  const HOLD = 14, MORPH = 5;
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);   // smootherstep
  let skyCur = 0, skyMorphStart = -1, skyHoldStart = 0;
  const skyMix = (time) => {
    if (skyMorphStart >= 0) {
      const p = (time - skyMorphStart) / MORPH;
      if (p >= 1) { skyCur = 1 - skyCur; skyMorphStart = -1; skyHoldStart = time; return skyCur; }
      return skyCur === 0 ? ease(p) : 1 - ease(p);
    }
    if (time - skyHoldStart >= HOLD) skyMorphStart = time;
    return skyCur;
  };
  const startMorph = (time) => { if (skyMorphStart < 0) skyMorphStart = time; };

  // ¿está el punto de pantalla (px) sobre alguna estrella o línea de la constelación visible?
  const _v = new THREE.Vector3();
  const toScreen = (x, y) => {
    _v.set(x, y, SKY_Z);
    sky.localToWorld(_v);
    _v.project(camera);
    return [(_v.x * 0.5 + 0.5) * window.innerWidth, (-_v.y * 0.5 + 0.5) * window.innerHeight];
  };
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  function hitConstellation(px, py) {
    const C = skyCur === 0 ? CA : CB;
    const R = Math.max(22, Math.min(window.innerWidth, window.innerHeight) * 0.04);
    const sc = C.slots.map(([x, y]) => toScreen(x, y));
    for (const [sx, sy] of sc) if (Math.hypot(px - sx, py - sy) < R) return true;
    for (const [i, j] of C.edges) if (segDist(px, py, sc[i][0], sc[i][1], sc[j][0], sc[j][1]) < R * 0.45) return true;
    return false;
  }
  const sign = document.getElementById('sign') || document.createElement('div');
  let signShown = 'A';
  function updateSign(mix) {
    const want = mix < 0.5 ? 'A' : 'B';
    if (want === signShown) return;
    signShown = want;
    sign.style.opacity = 0;
    setTimeout(() => { sign.textContent = want === 'A' ? CA.label : CB.label; sign.style.opacity = 1; }, 700);
  }

  // ---------- Resize / encuadre responsivo ----------
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    camera.aspect = w / h;
    // asegura que el corazón (~±3.4 de ancho) quepa tanto en pantallas anchas como en móviles
    const halfW = 4.4;
    const fovV = THREE.MathUtils.degToRad(camera.fov);
    const distH = 3.9 / Math.tan(fovV / 2);
    const distW = halfW / (Math.tan(fovV / 2) * camera.aspect);
    camera.position.set(0, 0.4, Math.max(distH, distW));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    // la constelación (≈34×21 u) se ajusta al ancho visible del fondo; en vertical se sube sobre el corazón
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (Math.abs(SKY_Z) + camera.position.z);
    const visW = visH * camera.aspect;
    sky.scale.setScalar(THREE.MathUtils.clamp(visW * 0.95 / 32, 0.55, 1.25));
    sky.position.y = camera.aspect < 1 ? THREE.MathUtils.clamp((1.1 - camera.aspect) * 16, 0, 9) : visH * 0.06;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- Interacción: arrastre + giro manual con inercia ----------
  let rotY = 0, rotX = 0.12, velY = 0, velX = 0;
  let dragging = false, lastX = 0, lastY = 0;
  // Giro automático: desde el primer giro, el corazón sigue girando solo hacia el lado en que se soltó
  // Al empezar, el giro automático conserva la velocidad con que el usuario soltó el corazón,
  // luego va bajando poco a poco hasta la velocidad "normal" de crucero (AUTO_SPEED).
  const AUTO_SPEED = 0.7;                       // rad/s (velocidad normal)
  const MAX_FLING = 9;                          // rad/s (tope de la velocidad inicial)
  const DECEL_RATE = 0.5, ACCEL_RATE = 1.5;     // 1/s: qué tan rápido se acerca a la velocidad normal
  let omega = 0, lastMoveT = 0;                 // velocidad angular del arrastre (rad/s, con signo)
  let gestureDx = 0, autoDir = 0, autoV = 0;
  const stopAuto = () => { autoDir = 0; autoV = 0; };
  function registerSpin(dir, releaseOmega) {
    autoDir = dir; velY = 0;
    autoV = dir * Math.min(MAX_FLING, Math.max(Math.abs(releaseOmega), AUTO_SPEED * 0.6));   // arranca a la velocidad que traía el usuario
  }

  // Zona sensible del corazón: muestra de partículas proyectadas a pantalla (sigue la rotación actual)
  const HIT_SAMPLES = [];
  for (let i = 0; i < HEART_COUNT; i += 12) HIT_SAMPLES.push(hPos[i * 3], hPos[i * 3 + 1], hPos[i * 3 + 2]);
  const _hv = new THREE.Vector3();
  function overHeart(px, py) {
    root.updateMatrixWorld();
    const R = Math.max(18, Math.min(window.innerWidth, window.innerHeight) * 0.03);
    const R2 = R * R;
    for (let i = 0; i < HIT_SAMPLES.length; i += 3) {
      _hv.set(HIT_SAMPLES[i], HIT_SAMPLES[i + 1], HIT_SAMPLES[i + 2]).applyMatrix4(root.matrixWorld).project(camera);
      const dx = (_hv.x * 0.5 + 0.5) * window.innerWidth - px;
      const dy = (-_hv.y * 0.5 + 0.5) * window.innerHeight - py;
      if (dx * dx + dy * dy < R2) return true;
    }
    return false;
  }

  let downX = 0, downY = 0, downT = 0;
  canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX; downY = e.clientY; downT = performance.now();
    if (!overHeart(e.clientX, e.clientY)) return;   // sólo se gira si se agarra el corazón
    if (autoDir !== 0) stopAuto();   // agarrarlo lo detiene
    gestureDx = 0; omega = 0; lastMoveT = performance.now();
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) {
      canvas.classList.toggle('hover-const', hitConstellation(e.clientX, e.clientY));
      canvas.classList.toggle('over-heart', overHeart(e.clientX, e.clientY));
      return;
    }
    canvas.classList.remove('hover-const');
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    velY = dx * 0.006; velX = dy * 0.004;
    gestureDx += dx;
    const nowT = performance.now();
    omega += (dx * 0.006 / (Math.max(8, nowT - lastMoveT) / 1000) - omega) * 0.5;   // rad/s suavizado
    lastMoveT = nowT;
    rotY += velY; rotX += velX;
    rotX = Math.max(-1.2, Math.min(1.2, rotX));
  });
  const endDrag = () => { dragging = false; canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', (e) => {
    const isClick = Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && performance.now() - downT < 500;
    const wasDrag = dragging;
    const releaseOmega = performance.now() - lastMoveT > 90 ? 0 : omega;   // si se detuvo antes de soltar, no hay impulso
    endDrag();
    const held = performance.now() - lastMoveT > 250;   // se quedó quieto con el corazón agarrado: lo dejó donde quería
    if (wasDrag && !held && Math.abs(gestureDx) > 25) registerSpin(Math.sign(gestureDx), releaseOmega);
    if (isClick && hitConstellation(e.clientX, e.clientY)) startMorph(clock.elapsedTime);
  });
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- Latido (lub-dub) con pausa ----------
  // Hombre joven (26 años) en reposo: ~62 lpm (ciclo ≈ 0.97 s), con una leve variación natural al respirar.
  const BPM = 62;
  const bump = (p, c, w) => Math.exp(-Math.pow((p - c) / w, 2));
  let beat = 0, beatPhase = 0;   // beatPhase: 0..1 dentro de cada ciclo
  function beatTarget(p) {
    // "lub" (sístole) más fuerte, "dub" más suave, y reposo hasta el siguiente latido
    return Math.min(1, bump(p, 0.10, 0.075) + 0.6 * bump(p, 0.38, 0.09));
  }

  // ---------- Bucle ----------
  const clock = new THREE.Clock();
  // Si el dispositivo no llega a ~33 fps durante 2 s, baja la calidad un escalón (máx. 2)
  let quality = 0, emaDt = 0.016, slowT = 0;
  function setQuality(level) {
    quality = level;
    const ratio = DPR * [1, 0.78, 0.6][level];
    renderer.setPixelRatio(ratio);
    resize();
    heart.material.uniforms.uPx.value = ratio * 1.6;
    ambient.material.uniforms.uPx.value = ratio * 1.6;
    starMat.uniforms.uPx.value = ratio;
    consMat.uniforms.uPx.value = ratio;
    heart.geometry.setDrawRange(0, Math.round(HEART_BASE * [1, 0.7, 0.45][level]));
    starGeo.setDrawRange(0, Math.round(STARS_BASE * [1, 0.7, 0.45][level]));
  }
  function animate() {
    requestAnimationFrame(animate);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const time = clock.elapsedTime;
    if (document.body.classList.contains('letter-open') || document.body.classList.contains('bouquet-open')) return;   // la carta tapa todo: no gastar GPU detrás
    if (time > 3 && quality < 2) {
      emaDt += (Math.min(rawDt, 0.2) - emaDt) * 0.08;
      if (emaDt > 0.031) { slowT += rawDt; if (slowT > 2) { setQuality(quality + 1); slowT = 0; emaDt = 0.016; } } else slowT = 0;
    }

    const bpm = BPM * (1 + 0.04 * Math.sin(time * 0.9));   // arritmia sinusal respiratoria (±4 %)
    beatPhase = (beatPhase + dt * bpm / 60) % 1;
    const target = beatTarget(beatPhase);
    beat += (target - beat) * Math.min(1, dt * 13);       // suavizado: sin cambios bruscos

    if (!dragging) {
      velY *= Math.pow(0.04, dt);       // inercia
      velX *= Math.pow(0.04, dt);
      rotY += velY;
      rotX += velX;
      const rate = Math.abs(autoV) > AUTO_SPEED ? DECEL_RATE : ACCEL_RATE;   // frena despacio / acelera con suavidad
      autoV += (autoDir * AUTO_SPEED - autoV) * Math.min(1, dt * rate);
      rotY += autoV * dt;
    }

    root.rotation.set(rotX, rotY, 0);
    heart.material.uniforms.uTime.value = time;
    heart.material.uniforms.uBeat.value = beat;
    ambient.material.uniforms.uTime.value = time;
    starMat.uniforms.uTime.value = time;
    const mix = skyMix(time);
    consMat.uniforms.uTime.value = time;
    consMat.uniforms.uMix.value = mix;
    lineMat.uniforms.uMix.value = mix;
    updateSign(mix);
    ambient.material.uniforms.uBeat.value = beat;

    // leve balanceo de cámara para dar sensación cinematográfica
    camera.position.x = Math.sin(time * 0.15) * 0.35;
    camera.position.y = 0.4 + Math.sin(time * 0.2) * 0.15;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }
  animate();
})();

// ---------- Notificaciones que aparecen a la derecha cada cierto tiempo ----------
(() => {
  // Edita aquí los mensajes: título + texto
  const NOTES = [
    { t: 'Para Samantha', m: 'Cada latido de este corazón lleva tu nombre.' },
    { t: 'Dos estrellas', m: 'Tauro y Libra: cielos distintos, el mismo corazón.' },
    { t: 'Una pausa', m: 'Respira. Mira las estrellas. Aquí alguien piensa en ti.' },
    { t: 'Recordatorio', m: 'Hoy también eres la mejor parte de mi día.' },
    { t: 'Mensaje de Jordy', m: 'Si pudiera, te regalaría una constelación entera.' },
    { t: 'Dato curioso', m: 'Un corazón late unas 100.000 veces al día. El mío, casi todas por ti.' },
  ];
  const FIRST_DELAY = 6000;     // primera notificación
  const EVERY = [18000, 28000]; // espera aleatoria entre notificaciones (ms)
  const VISIBLE = 7000;         // tiempo en pantalla (ms)

  const wrap = document.createElement('div');
  wrap.className = 'toast-wrap';
  wrap.setAttribute('aria-live', 'polite');
  document.body.appendChild(wrap);

  const HEART = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6fa5"/><stop offset="1" stop-color="#ff2d6f"/></linearGradient></defs><path fill="url(#tg)" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 4.5 6.4 4.5c2.1 0 3.7 1.1 5.6 3.2 1.9-2.1 3.5-3.2 5.6-3.2 3.7 0 5.5 3.9 4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  const rnd = (a, b) => a + Math.random() * (b - a);
  let idx = Math.floor(Math.random() * NOTES.length);

  function show() {
    const n = NOTES[idx++ % NOTES.length];
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<div class="t-head"><span class="t-ico">' + HEART + '</span><span class="t-app">Mi corazón</span>' +
      '<button class="t-close" aria-label="Cerrar">&times;</button></div>' +
      '<div class="t-title"></div><div class="t-text"></div><div class="t-bar"></div>';
    el.querySelector('.t-title').textContent = n.t;
    el.querySelector('.t-text').textContent = n.m;
    el.querySelector('.t-bar').style.animationDuration = VISIBLE + 'ms';
    wrap.appendChild(el);

    let timer = 0, closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      el.classList.remove('show');
      setTimeout(() => el.remove(), 700);
      setTimeout(show, rnd(EVERY[0], EVERY[1]));
    };
    const arm = (ms) => { clearTimeout(timer); timer = setTimeout(close, ms); };
    el.querySelector('.t-close').addEventListener('click', close);
    el.addEventListener('mouseenter', () => { clearTimeout(timer); el.classList.add('hold'); });
    el.addEventListener('mouseleave', () => { el.classList.remove('hold'); arm(2500); });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    arm(VISIBLE);
  }
  setTimeout(show, FIRST_DELAY);
})();

// ---------- Botón "¿Quieres saber algo?" + aviso con la pregunta ----------
(() => {
  // Preguntas capciosas: la respuesta obvia es "Sí". Cada una trae su mensaje de "Sí" y su texto para la imagen.
  // Edita o agrega las tuyas: { q: pregunta, stop: texto de la imagen, yes: mensaje al aceptar }
  const ITEMS = [
    { q: '¿Me amas?', stop: 'acepta que me amas', yes: '¡Sí! Sabía que lo dirías. Te amo, Samantha.' },
    { q: '¿Verdad que piensas en mí más de lo que admites?', stop: 'acepta que piensas en mí', yes: 'Lo sabía. Yo también pienso en ti, todo el día.' },
    { q: '¿Me extrañas cuando no estoy?', stop: 'acepta que me extrañas', yes: 'Yo también te extraño. Siempre, Samantha.' },
    { q: '¿Soy tu persona favorita?', stop: 'acepta que soy tu persona favorita', yes: 'Tú eres la mía. Desde siempre.' },
    { q: '¿Te hago sonreír aunque no quieras?', stop: 'acepta que te hago sonreír', yes: 'Esa sonrisa es mi parte favorita del día.' },
    { q: '¿Admites que este corazón es el más bonito que has visto?', stop: 'acepta que es el más bonito', yes: 'Lo hice pensando en ti, así que tenía que serlo.' },
    { q: '¿Me darías un abrazo ahora mismo?', stop: 'acepta que quieres un abrazo', yes: 'Abrazo anotado. Pendiente, con intereses.' },
    { q: '¿Verdad que sonríes cuando ves mi nombre en tu pantalla?', stop: 'acepta que sonríes por mí', yes: 'Y yo cuando veo el tuyo. Empate.' },
  ];
  let current = ITEMS[0], lastIdx = -1;
  function pickItem() {
    let i;
    do { i = Math.floor(Math.random() * ITEMS.length); } while (ITEMS.length > 1 && i === lastIdx);
    lastIdx = i;
    current = ITEMS[i];
  }
  const MAX_NO = 2;   // los dos primeros "No" mueven el aviso; al tercero aparece la imagen
  const ask = document.createElement('button');
  ask.className = 'ask-btn';
  ask.textContent = '¿Quieres saber algo?';
  document.body.appendChild(ask);

  const layer = document.createElement('div');
  layer.className = 'ask-layer';
  layer.hidden = true;
  layer.innerHTML =
    '<div class="ask-card" role="dialog" aria-live="polite">' +
      '<div class="ask-head"><span class="ask-dot"></span><span>Aviso</span></div>' +
      '<div class="ask-q"></div>' +
      '<div class="ask-actions"><button class="ask-yes">Sí</button><button class="ask-no">No</button></div>' +
    '</div>' +
    '<div class="ask-stop" hidden>' +
      '<img src="gorila.png" alt="" width="280" height="498">' +
      '<p>Deja de darle "No" y acepta que me amas</p>' +
      '<button class="ask-yes">Está bien, sí</button>' +
    '</div>';
  document.body.appendChild(layer);

  const card = layer.querySelector('.ask-card');
  const stop = layer.querySelector('.ask-stop');
  const q = layer.querySelector('.ask-q');
  const actions = layer.querySelector('.ask-actions');
  const head = layer.querySelector('.ask-head span:last-child');
  const stopText = layer.querySelector('.ask-stop p');
  let noCount = 0;

  function center() {
    const r = card.getBoundingClientRect();
    card.style.transition = 'none';
    card.style.left = Math.round((window.innerWidth - r.width) / 2) + 'px';
    card.style.top = Math.round((window.innerHeight - r.height) / 2) + 'px';
    void card.offsetWidth;
    card.style.transition = '';
  }
  function open() {
    noCount = 0;
    head.textContent = 'Aviso';
    pickItem();
    q.textContent = current.q;
    stopText.textContent = 'Deja de darle "No" y ' + current.stop;
    actions.hidden = false;
    stop.hidden = true;
    card.hidden = false;
    layer.hidden = false;
    layer.classList.remove('dim');
    center();
    requestAnimationFrame(() => layer.classList.add('on'));
  }
  function close() {
    layer.classList.remove('on', 'dim');
    setTimeout(() => { layer.hidden = true; }, 350);
  }
  function moveRandom() {
    const r = card.getBoundingClientRect();
    const m = 10;
    const maxX = Math.max(m, window.innerWidth - r.width - m);
    const maxY = Math.max(m, window.innerHeight - r.height - m);
    let x, y, tries = 0;
    do {   // evita quedarse casi en el mismo sitio
      x = m + Math.random() * (maxX - m);
      y = m + Math.random() * (maxY - m);
    } while (tries++ < 8 && Math.hypot(x - r.left, y - r.top) < 120);
    card.style.left = Math.round(x) + 'px';
    card.style.top = Math.round(y) + 'px';
  }
  function hearts() {
    for (let i = 0; i < 28; i++) {
      const h = document.createElement('span');
      h.className = 'fly-heart';
      h.textContent = '♥';
      h.style.left = Math.random() * 100 + 'vw';
      h.style.fontSize = 14 + Math.random() * 26 + 'px';
      h.style.animationDuration = 2.8 + Math.random() * 2.4 + 's';
      h.style.animationDelay = Math.random() * 0.9 + 's';
      document.body.appendChild(h);
      setTimeout(() => h.remove(), 6500);
    }
  }
  // ---------- Carta: papel arrugado que se desarruga y revela el poema ----------
  const POEM_TITLE = '[ Latente ]';
  const POEM = [
    'No sé cuándo\nempecé a mirarte distinto.',
    'Yo,\naprendiendo a entenderte\nsin apurarme,\nporque lo tuyo no es simple.',
    'Eres de las que no piden ayuda,\nporque prefieren demostrar\nque pueden solas.',
    'Observas más de lo que hablas,\npiensas más de lo que muestras.',
    'Y aun así,\nte gusta que te cuiden,\nque te consientan…\naunque no lo pidas en voz alta.',
    'Radiante,\nincluso cuando decides no serlo.',
    'Yo,\nmirándote con cuidado,\ncomo quien entiende\nque no todo en ti\nse deja ver de una vez.',
    'No creo poder explicarte.',
    'Pero si me dejas,\nprefiero quedarme ahí…',
    'siendo un turista\nde algo que no es mío,\npero que igual\nno quiero dejar de mirar.',
    '- Jordy Chila.',
  ];

  const letter = document.createElement('div');
  letter.className = 'letter';
  letter.hidden = true;
  letter.setAttribute('role', 'dialog');
  letter.setAttribute('aria-label', 'Carta');
  letter.innerHTML =
    '<img class="letter-ball" src="papel.png" alt="">' +
    '<div class="letter-sheet"><div class="letter-paper"><i class="cr cr-a"></i><i class="cr cr-b"></i></div><div class="letter-text"></div></div>' +
    '<button class="letter-close">Cerrar</button>';
  layer.appendChild(letter);
  const ball = letter.querySelector('.letter-ball');
  const sheet = letter.querySelector('.letter-sheet');
  const text = letter.querySelector('.letter-text');
  const lClose = letter.querySelector('.letter-close');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
  text.innerHTML =
    '<p class="st st-title">' + esc(POEM_TITLE) + '</p>' +
    POEM.map((p, i) => '<p class="st' + (i === POEM.length - 1 ? ' st-sign' : '') + '">' + esc(p) + '</p>').join('');
  const stanzas = [...text.querySelectorAll('.st')];

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);   // easeInOutCubic
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  let letterRaf = 0, letterTimers = [], letterOpen = false, userScrolled = false;

  const crA = letter.querySelector('.cr-a'), crB = letter.querySelector('.cr-b');
  function setWrinkle(u) {   // u: 0 = muy arrugado ... 1 = hoja con pliegues suaves
    crA.style.opacity = (1 - 0.8 * u).toFixed(3);
    crB.style.opacity = (0.95 * (1 - u) * (1 - u)).toFixed(3);
  }
  // borde irregular, como papel rasgado
  const paperEl = letter.querySelector('.letter-paper');
  function tornEdge() {
    const j = (m) => (Math.random() - 0.5) * 2 * m, N = 16, p = [];
    for (let i = 0; i < N; i++) p.push([(i / N) * 100 + j(0.9), j(0.9)]);               // arriba
    for (let i = 0; i < N * 1.6; i++) p.push([100 + j(0.9), (i / (N * 1.6)) * 100 + j(0.9)]);   // derecha
    for (let i = 0; i < N; i++) p.push([100 - (i / N) * 100 + j(0.9), 100 + j(0.9)]);   // abajo
    for (let i = 0; i < N * 1.6; i++) p.push([j(0.9), 100 - (i / (N * 1.6)) * 100 + j(0.9)]);   // izquierda
    paperEl.style.clipPath = 'polygon(' + p.map((q) => q[0].toFixed(2) + '% ' + q[1].toFixed(2) + '%').join(',') + ')';
  }
  // Secuencia (inspirada en el video de referencia): sobre negro, una bolita diminuta se acerca girando,
  // se abre en una hoja rasgada y arrugada, y las arrugas se van suavizando hasta quedar lisa.
  function openLetter() {
    letterOpen = true; userScrolled = false;
    document.body.classList.add('letter-open');   // oculta las notificaciones mientras se lee
    card.hidden = true;
    layer.classList.add('dim', 'letter-dim');
    letter.hidden = false;
    text.classList.remove('show');
    text.scrollTop = 0;
    lClose.classList.remove('on');
    ball.style.opacity = 0; sheet.style.opacity = 0;
    tornEdge();
    setWrinkle(0);
    const halfDiag = Math.hypot(sheet.offsetWidth, sheet.offsetHeight) / 2;
    sheet.style.clipPath = "circle(0px at 50% 50%)";
    const t0 = performance.now();
    const SLOW = +new URLSearchParams(location.search).get("slow") || 1;   // sólo para pruebas: ?slow=6 ralentiza la animación
    let revealed = false;
    const T_SWAP0 = 1900, T_SWAP = 1100, T_UNFOLD = 3900, T_BALL = 2900;   // ms
    function frame(now) {
      const t = (now - t0) / SLOW;
      const endT = T_SWAP0 + T_UNFOLD;
      {   // sólo transform/opacity/clip-path: se anima a la frecuencia completa de la pantalla
        const g = easeIO(clamp01(t / T_BALL));
        const swap = easeIO(clamp01((t - T_SWAP0) / T_SWAP));
        ball.style.opacity = (clamp01(t / 350) * (1 - swap)).toFixed(3);
        ball.style.transform = 'translateY(' + (Math.sin(t / 380) * 2).toFixed(1) + 'px) scale(' + (0.08 + 0.6 * g).toFixed(3) +
          ') rotate(' + (-50 + 59 * g).toFixed(1) + 'deg)';
        const u = easeIO(clamp01((t - T_SWAP0) / T_UNFOLD));
        // la hoja brota desde el centro de la bolita (círculo que crece) mientras la bolita se desvanece
        const bloom = easeIO(clamp01((t - 1700) / 2300));
        sheet.style.opacity = clamp01((t - 1700) / 250).toFixed(3);
        sheet.style.clipPath = bloom >= 1 ? "none" : "circle(" + (halfDiag * (0.3 + 0.8 * bloom)).toFixed(0) + "px at 50% 50%)";
        // la hoja se "desdobla" en 3D: empieza inclinada y gira hasta quedar plana
        sheet.style.transform = 'perspective(1100px) rotateX(' + (34 * (1 - u)).toFixed(2) + 'deg) rotateY(' + (-24 * (1 - u)).toFixed(2) +
          'deg) rotate(' + (9 * (1 - u)).toFixed(2) + 'deg) scale(' + (0.5 + 0.5 * u).toFixed(3) + ')';
        setWrinkle(u);
      }
      if (!revealed && t > endT - T_UNFOLD * 0.22) {   // cuando casi está lisa, aparece el texto
        revealed = true;
        stanzas.forEach((st, i) => { st.style.transitionDelay = (i * 0.55).toFixed(2) + 's'; });
        text.classList.add('show');
        stanzas.forEach((st, i) => {
          letterTimers.push(setTimeout(() => {
            if (userScrolled || !letterOpen) return;
            text.scrollTo({ top: Math.max(0, st.offsetTop + st.offsetHeight - text.clientHeight + 36), behavior: 'smooth' });
          }, i * 550 + 250));
        });
        letterTimers.push(setTimeout(() => lClose.classList.add('on'), stanzas.length * 550 + 600));
      }
      if (t < endT + 200 || !revealed) letterRaf = requestAnimationFrame(frame);
      else { ball.style.opacity = 0; sheet.style.transform = 'none'; sheet.style.clipPath = 'none'; setWrinkle(1); }
    }
    letterRaf = requestAnimationFrame(frame);
  }
  function closeLetter() {
    letterOpen = false;
    document.body.classList.remove("letter-open");
    cancelAnimationFrame(letterRaf);
    letterTimers.forEach(clearTimeout); letterTimers = [];
    close();
    setTimeout(() => { letter.hidden = true; text.classList.remove('show'); layer.classList.remove('letter-dim'); }, 380);
  }
  lClose.addEventListener('click', closeLetter);
  ['wheel', 'touchstart', 'pointerdown'].forEach((ev) => text.addEventListener(ev, () => { userScrolled = true; }, { passive: true }));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && letterOpen) closeLetter(); });

  let yesTimer = 0;
  function accept() {
    stop.hidden = true;
    card.hidden = false;
    layer.classList.remove('dim');
    head.textContent = 'Aviso';
    q.textContent = current.yes;
    actions.hidden = true;
    center();
    hearts();
    clearTimeout(yesTimer);
    yesTimer = setTimeout(openLetter, 2200);   // primero la respuesta, después la carta
  }

  ask.addEventListener('click', () => { const b = card.querySelector('.ask-done'); if (b) b.hidden = true; open(); });
  layer.querySelectorAll('.ask-yes').forEach((b) => { if (!b.classList.contains('ask-done')) b.addEventListener('click', accept); });
  layer.querySelector('.ask-no').addEventListener('click', () => {
    noCount++;
    if (noCount > MAX_NO) {
      card.hidden = true;
      stop.hidden = false;
      layer.classList.add('dim');
    } else {
      moveRandom();
    }
  });
  window.addEventListener('resize', () => { if (!layer.hidden && !card.hidden && noCount === 0) center(); });
})();
