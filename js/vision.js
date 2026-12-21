// Análisis de imagen en el propio dispositivo (MediaPipe Tasks Vision, sin servidor).
// Las fotos nunca se envían a ningún sitio: se procesan en el navegador y se descartan.

const MP = './vendor/mediapipe/vision_bundle.mjs';
const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
const MODELS = {
  pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  objects: 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite'
};

let mpPromise, filesetPromise;
const cache = {};

async function lib() {
  mpPromise ||= import(new URL('../vendor/mediapipe/vision_bundle.mjs', import.meta.url).href);
  const mp = await mpPromise;
  filesetPromise ||= mp.FilesetResolver.forVisionTasks(WASM);
  return { mp, fileset: await filesetPromise };
}

async function getTask(kind, mode = 'IMAGE') {
  const key = kind + mode;
  if (cache[key]) return cache[key];
  const { mp, fileset } = await lib();
  const base = { modelAssetPath: MODELS[kind], delegate: 'GPU' };
  const make = async (delegate) => {
    const baseOptions = { ...base, delegate };
    if (kind === 'pose') return mp.PoseLandmarker.createFromOptions(fileset, { baseOptions, runningMode: mode, numPoses: 1 });
    if (kind === 'face') return mp.FaceLandmarker.createFromOptions(fileset, { baseOptions, runningMode: mode, numFaces: 1 });
    if (kind === 'objects') return mp.ObjectDetector.createFromOptions(fileset, { baseOptions, runningMode: mode, scoreThreshold: 0.3, maxResults: 15 });
  };
  try { cache[key] = await make('GPU'); } catch { cache[key] = await make('CPU'); }
  return cache[key];
}

// ---------- utilidades geométricas ----------
const deg = r => r * 180 / Math.PI;
export function angle3(a, b, c) { // ángulo en b (grados)
  const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y];
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
  return deg(Math.acos(Math.min(1, Math.max(-1, cos))));
}
function fromVertical(top, bottom) { // inclinación del segmento respecto a la vertical (grados, + hacia delante)
  return deg(Math.atan2(top.x - bottom.x, bottom.y - top.y));
}

// ---------- 1. Postura (foto lateral) ----------
// Índices MediaPipe Pose: 0 nariz, 2/5 ojos, 7/8 orejas, 11/12 hombros, 13/14 codos, 15/16 muñecas,
// 23/24 caderas, 25/26 rodillas, 27/28 tobillos. Impares = izquierda, pares = derecha.
export async function analyzePosture(img) {
  const task = await getTask('pose');
  const res = task.detect(img);
  if (!res.landmarks || !res.landmarks.length) return { ok: false, error: 'No se ha detectado ninguna persona en la foto.' };
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const L = res.landmarks[0].map(p => ({ x: p.x * W, y: p.y * H, v: p.visibility ?? 1 }));
  const left = [7, 11, 13, 15, 23, 25, 27].reduce((s, i) => s + L[i].v, 0);
  const right = [8, 12, 14, 16, 24, 26, 28].reduce((s, i) => s + L[i].v, 0);
  const side = left >= right ? 'izquierdo' : 'derecho';
  const k = side === 'izquierdo'
    ? { eye: 2, ear: 7, sh: 11, el: 13, wr: 15, hip: 23, knee: 25, ank: 27 }
    : { eye: 5, ear: 8, sh: 12, el: 14, wr: 16, hip: 24, knee: 26, ank: 28 };
  const P = Object.fromEntries(Object.entries(k).map(([n, i]) => [n, L[i]]));
  const missing = Object.entries(P).filter(([, p]) => p.v < 0.5).map(([n]) => n);
  // Dirección hacia la que mira la persona (hacia la pantalla): signo en x de nariz respecto a oreja
  const facing = Math.sign(L[0].x - P.ear.x) || 1;
  const flip = p => ({ x: p.x * facing, y: p.y });
  const F = Object.fromEntries(Object.entries(P).map(([n, p]) => [n, flip(p)]));
  const result = {
    ok: true, side, facing, points: P, missing,
    rodilla: angle3(P.hip, P.knee, P.ank),
    codo: angle3(P.sh, P.el, P.wr),
    cadera: angle3(P.sh, P.hip, P.knee),
    tronco: -fromVertical(F.sh, F.hip),      // + = reclinado hacia atrás
    cuello: fromVertical(F.ear, F.sh),       // + = cabeza adelantada / flexión
    W, H
  };
  // talón y punta del pie (para estimar el suelo)
  const foot = side === 'izquierdo' ? [L[29], L[31]] : [L[30], L[32]];
  result.footY = Math.max(foot[0].y, foot[1].y);
  result.footVis = Math.min(foot[0].v, foot[1].v);
  return result;
}

// Proporciones antropométricas respecto a la estatura H (Drillis y Contini, 1966):
// pierna (rodilla-tobillo) 0,246·H, muslo (cadera-rodilla) 0,245·H,
// brazo (hombro-codo) 0,186·H, antebrazo (codo-muñeca) 0,146·H.
const SEG = [['knee', 'ank', 0.246], ['hip', 'knee', 0.245], ['sh', 'el', 0.186], ['el', 'wr', 0.146]];

// Medidas del puesto a partir de la foto lateral y la estatura del trabajador.
// Devuelve alturas en cm (mesa, asiento), distancia ojos-pantalla y ángulo al borde de la pantalla.
export function bodyMeasures(res, statureCm, screenBox = null) {
  const P = res.points;
  const scales = SEG.filter(([a, b]) => P[a].v > 0.5 && P[b].v > 0.5)
    .map(([a, b, k]) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y) / (k * statureCm));
  if (scales.length < 2) return { ok: false, error: 'No se ven bien las piernas y los brazos para calcular la escala.' };
  scales.sort((x, y) => x - y);
  const s = scales[Math.floor(scales.length / 2)]; // píxeles por cm
  const floorY = res.footY + 1 * s;
  const out = { ok: true, pxPerCm: s };
  // Mesa: la muñeca, con las manos en el teclado, queda unos 4 cm por encima del tablero
  out.mesa = Math.round((floorY - P.wr.y) / s - 4);
  // Asiento: el centro de la cadera queda ~5,5 % de la estatura por encima del asiento
  out.asiento = Math.round((floorY - P.hip.y) / s - 0.055 * statureCm);
  if (screenBox) {
    const near = res.facing > 0 ? screenBox.originX : screenBox.originX + screenBox.width;
    out.distPantalla = Math.round(Math.abs(near - P.eye.x) / s);
    out.top = { x: near, y: screenBox.originY };
    out.gazeTop = gazeToScreenTop(P.eye, out.top, res.facing);
  }
  out.plausible = out.mesa > 50 && out.mesa < 110 && out.asiento > 25 && out.asiento < 75;
  return out;
}

export async function findScreen(img) {
  const objs = await detectObjects(img);
  const scr = objs.filter(o => o.name === 'tv' || o.name === 'laptop').sort((a, b) => b.score - a.score)[0];
  return scr ? scr.box : null;
}

// Elementos del puesto en una imagen: pantalla, portátil, teclado externo, ratón, silla
export async function scene(img) {
  const objs = await detectObjects(img);
  const best = n => objs.filter(o => o.name === n).sort((a, b) => b.score - a.score)[0] || null;
  const laptop = best('laptop'), tv = best('tv'), kb = best('keyboard'), mouse = best('mouse'), chair = best('chair');
  // Un teclado detectado aparte (fuera de la caja del portátil) indica teclado externo
  let kbExterno = null;
  if (kb && laptop) {
    const a = kb.box, l = laptop.box;
    const ix = Math.max(0, Math.min(a.originX + a.width, l.originX + l.width) - Math.max(a.originX, l.originX));
    const iy = Math.max(0, Math.min(a.originY + a.height, l.originY + l.height) - Math.max(a.originY, l.originY));
    kbExterno = (ix * iy) / (a.width * a.height) < 0.5;
  } else if (kb && tv) kbExterno = true;
  const screen = tv || laptop;
  return { objs, screenBox: screen ? screen.box : null, monitor: !!tv, portatil: !!laptop, kbExterno, raton: !!mouse, silla: !!chair };
}

// Ángulo de la línea ojo → borde superior de la pantalla (punto marcado por el usuario).
// + = el borde está por debajo de los ojos (grados bajo la horizontal).
export function gazeToScreenTop(eye, top, facing) {
  const dx = (top.x - eye.x) * facing;
  const dy = top.y - eye.y;
  return deg(Math.atan2(dy, Math.max(dx, 1)));
}

// ---------- 2. Distancia ojos-pantalla con el iris ----------
const IRIS_MM = 11.7;
export async function createFaceTracker() { return getTask('face', 'VIDEO'); }

// Devuelve diámetro del iris en píxeles y luminancia cara/fondo (para detectar contraluz)
export function measureFaceFrame(task, video, canvas) {
  const res = task.detectForVideo(video, performance.now());
  if (!res.faceLandmarks || !res.faceLandmarks.length) return null;
  const W = video.videoWidth, H = video.videoHeight;
  const lm = res.faceLandmarks[0];
  if (lm.length < 478) return null;
  const px = i => ({ x: lm[i].x * W, y: lm[i].y * H });
  const d1 = Math.hypot(px(469).x - px(471).x, px(469).y - px(471).y);
  const d2 = Math.hypot(px(474).x - px(476).x, px(474).y - px(476).y);
  const iris = (d1 + d2) / 2;
  // contraluz: brillo medio de la cara frente al de la franja superior de la imagen
  let xs = lm.map(p => p.x * W), ys = lm.map(p => p.y * H);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  canvas.width = 160; canvas.height = Math.round(160 * H / W);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(video, 0, 0, canvas.width, canvas.height);
  const s = canvas.width / W;
  const mean = (x, y, w, h) => {
    const d = g.getImageData(Math.max(0, x | 0), Math.max(0, y | 0), Math.max(1, w | 0), Math.max(1, h | 0)).data;
    let t = 0; for (let i = 0; i < d.length; i += 4) t += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return t / (d.length / 4);
  };
  const face = mean(box.x0 * s, box.y0 * s, (box.x1 - box.x0) * s, (box.y1 - box.y0) * s);
  // fondo: franjas a izquierda y derecha de la cara, en la mitad superior
  const bgL = box.x0 * s > 10 ? mean(0, 0, box.x0 * s - 2, canvas.height / 2) : null;
  const bgR = (W - box.x1) * s > 10 ? mean(box.x1 * s + 2, 0, canvas.width - box.x1 * s - 2, canvas.height / 2) : null;
  const bg = Math.max(bgL ?? 0, bgR ?? 0);
  return { iris, W, H, face, bg };
}

export function focalFromFov(W, hfovDeg = 65) { return (W / 2) / Math.tan((hfovDeg * Math.PI / 180) / 2); }
export function distanceCm(irisPx, focalPx) { return (focalPx * IRIS_MM / irisPx) / 10; }
export function focalFromKnown(irisPx, knownCm) { return irisPx * knownCm * 10 / IRIS_MM; }

// ---------- 3. Elementos del puesto (foto frontal) ----------
const ES = {
  chair: 'silla', tv: 'pantalla/monitor', laptop: 'portátil', keyboard: 'teclado', mouse: 'ratón',
  'dining table': 'mesa', person: 'persona', 'cell phone': 'móvil', book: 'libro', cup: 'taza',
  'potted plant': 'planta', bed: 'cama', couch: 'sofá', bottle: 'botella', clock: 'reloj', lamp: 'lámpara'
};
export async function detectObjects(img) {
  const task = await getTask('objects');
  const res = task.detect(img);
  return (res.detections || []).map(d => ({
    name: d.categories[0].categoryName,
    es: ES[d.categories[0].categoryName] || d.categories[0].categoryName,
    score: d.categories[0].score,
    box: d.boundingBox
  }));
}

// ---------- 4. Brillos / reflejos ----------
// Busca píxeles mucho más brillantes que su entorno y poco saturados (reflejo especular).
// mode 'pantalla': pantalla apagada (fondo oscuro); mode 'mesa': superficie de la mesa.
export function analyzeGlare(img, canvas, mode = 'mesa', region = null, exclude = null) {
  const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height;
  const w = 400, h = Math.round(400 * H0 / W0);
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  const r = region || (mode === 'pantalla'
    ? { x: 0.15, y: 0.15, w: 0.7, h: 0.7 }
    : { x: 0.1, y: 0.4, w: 0.8, h: 0.55 });
  const rx = Math.round(r.x * w), ry = Math.round(r.y * h), rw = Math.round(r.w * w), rh = Math.round(r.h * h);
  const id = g.getImageData(rx, ry, rw, rh);
  const d = id.data;
  const Y = new Float32Array(rw * rh);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) Y[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const sorted = Float32Array.from(Y).sort();
  const med = sorted[Math.floor(sorted.length / 2)];
  const thr = mode === 'pantalla' ? Math.max(med + 60, 110) : Math.max(med * 1.6, med + 70, 200);
  let hits = 0;
  for (let j = 0, i = 0; j < Y.length; j++, i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    const sat = mx ? (mx - mn) / mx : 0;
    const px = rx + (j % rw), py = ry + ((j / rw) | 0);
    if (exclude && px >= exclude.x * w && px <= (exclude.x + exclude.w) * w && py >= exclude.y * h && py <= (exclude.y + exclude.h) * h) continue;
    if (Y[j] >= thr && sat < 0.35) {
      hits++;
      d[i] = 255; d[i + 1] = 0; d[i + 2] = 0; // marca en rojo
    }
  }
  g.putImageData(id, rx, ry);
  g.strokeStyle = '#facc15'; g.lineWidth = 2; g.strokeRect(rx, ry, rw, rh);
  const frac = hits / Y.length;
  const limit = mode === 'pantalla' ? 0.03 : 0.015;
  return { fraction: frac, median: med, threshold: thr, glare: frac > limit, limit };
}

// ---------- 5. Medidas sobre el plano de la mesa con un A4 ----------
// Homografía de 4 puntos (DLT) imagen → plano en mm.
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b);
  return [...h, 1];
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
export function applyH(H, [x, y]) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
// Esquinas del A4 apaisado tal y como se marcan: sup-izq, sup-der, inf-der, inf-izq (mm)
export const A4 = [[0, 0], [297, 0], [297, 210], [0, 210]];

// ---------- 6. Modo guiado en directo ----------
// Analiza la imagen de la cámara de forma continua y dice qué falta para una buena captura.
export async function createLive() {
  const pose = await getTask('pose', 'VIDEO');
  let objects = null;
  try { objects = await getTask('objects', 'VIDEO'); } catch (e) { console.warn(e); }
  return { pose, objects, n: 0, lastScreen: null, history: [] };
}

// Devuelve { checks: [{id, ok, msg}], ready, landmarks }
export function liveCheck(live, video, tilt = null) {
  const t = performance.now();
  live.n++;
  const res = live.pose.detectForVideo(video, t);
  if (live.objects && live.n % 3 === 1) {
    const od = live.objects.detectForVideo(video, t + 0.1);
    const scr = (od.detections || []).filter(d => ['tv', 'laptop'].includes(d.categories[0].categoryName))
      .sort((a, b) => b.categories[0].score - a.categories[0].score)[0];
    live.lastScreen = scr ? scr.boundingBox : null;
  }
  const checks = [];
  const add = (id, ok, msg) => checks.push({ id, ok, msg });
  const lm = res.landmarks && res.landmarks[0];
  if (!lm) {
    add('persona', false, 'No te veo. Siéntate en tu sitio y que la cámara te enfoque de lado.');
    return { checks, ready: false };
  }
  const vis = i => (lm[i].visibility ?? 1) > 0.5 && lm[i].x > 0.01 && lm[i].x < 0.99 && lm[i].y > 0.01 && lm[i].y < 0.99;
  const anyVis = (a, b) => vis(a) || vis(b);
  add('persona', true, 'Persona detectada');
  const headOk = anyVis(7, 8) || vis(0);
  const feetOk = anyVis(27, 28) && (anyVis(29, 30) || anyVis(31, 32));
  if (!headOk) add('cuerpo', false, 'No se ve tu cabeza. Aleja un poco el móvil o súbelo.');
  else if (!feetOk) add('cuerpo', false, 'No se ven tus pies. Aleja un poco el móvil o bájalo a la altura de la mesa.');
  else add('cuerpo', true, 'Cuerpo entero visible');
  // De lado: hombros casi superpuestos en horizontal respecto a la longitud del tronco
  const shW = Math.abs(lm[11].x - lm[12].x) * video.videoWidth;
  const torso = Math.hypot((lm[11].x - lm[23].x) * video.videoWidth, (lm[11].y - lm[23].y) * video.videoHeight) || 1;
  add('lado', shW / torso < 0.45, shW / torso < 0.45 ? 'Vista de lado' : 'La cámara te ve de frente. Colócala a tu lado, a la altura de la mesa.');
  // Tamaño: la persona no debe ocupar demasiado poco
  const ys = lm.map(p => p.y), h = Math.max(...ys) - Math.min(...ys);
  if (h < 0.4) add('tamano', false, 'Estás muy lejos. Acerca un poco el móvil.');
  else add('tamano', true, 'Distancia correcta');
  add('pantalla', !!live.lastScreen, live.lastScreen ? 'Pantalla visible' : 'No veo la pantalla. Que se vea también la pantalla en la imagen.');
  if (tilt !== null) {
    const ok = Math.abs(tilt - 90) < 20;
    add('movil', ok, ok ? 'Móvil recto' : 'Pon el móvil recto, en vertical, sin inclinarlo.');
  }
  // Quietud: poco movimiento de la cadera y el hombro en los últimos fotogramas
  live.history.push([lm[11].x, lm[11].y, lm[23].x, lm[23].y]);
  if (live.history.length > 6) live.history.shift();
  const mv = live.history.length < 6 ? 1 : Math.max(...live.history.slice(1).map((p, i) => Math.hypot(p[0] - live.history[i][0], p[1] - live.history[i][1])));
  add('quieto', mv < 0.015, mv < 0.015 ? 'Imagen estable' : 'Quédate quieto unos segundos, con las manos en el teclado.');
  return { checks, ready: checks.every(c => c.ok) };
}

// ---------- 7. Detección automática del folio A4 ----------
// Busca la mayor región blanca (muy clara y poco saturada) con forma de cuadrilátero.
// Devuelve las 4 esquinas en píxeles de la fuente, en orden: sup-izq, sup-der, inf-der, inf-izq.
// Folio con marco negro (impreso con la plantilla o pintado con rotulador a 1 cm del borde).
// Se busca un anillo oscuro con forma de cuadrilátero y el interior claro: funciona aunque la mesa sea blanca.
export const MARCO_MM = 10; // distancia del borde exterior del marco al borde del folio
export function detectMarco(source, work = document.createElement('canvas')) {
  const SW = source.videoWidth || source.naturalWidth || source.width;
  const SH = source.videoHeight || source.naturalHeight || source.height;
  if (!SW || !SH) return null;
  const w = 480, h = Math.round(480 * SH / SW), N = w * h;
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const Y = new Float32Array(N);
  for (let i = 0, j = 0; j < N; i += 4, j++) Y[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  // media local con imagen integral (umbral adaptativo)
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += Y[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const r = Math.max(8, Math.round(w / 20));
  const dark = new Uint8Array(N);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = Y[y * w + x];
      dark[y * w + x] = v < m - 30 && v < 150 ? 1 : 0;
    }
  }
  const lab = new Int32Array(N), stack = new Int32Array(N);
  let id = 0, best = null;
  for (let j = 0; j < N; j++) {
    if (!dark[j] || lab[j]) continue;
    id++; let sp = 0; stack[sp++] = j; lab[j] = id;
    let n = 0, tl = [0, 0, Infinity], br = [0, 0, -Infinity], tr = [0, 0, -Infinity], bl = [0, 0, Infinity], touches = false;
    while (sp) {
      const k = stack[--sp], x = k % w, y = (k / w) | 0; n++;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true;
      const s1 = x + y, s2 = x - y;
      if (s1 < tl[2]) tl = [x, y, s1]; if (s1 > br[2]) br = [x, y, s1];
      if (s2 > tr[2]) tr = [x, y, s2]; if (s2 < bl[2]) bl = [x, y, s2];
      if (x > 0 && dark[k - 1] && !lab[k - 1]) { lab[k - 1] = id; stack[sp++] = k - 1; }
      if (x < w - 1 && dark[k + 1] && !lab[k + 1]) { lab[k + 1] = id; stack[sp++] = k + 1; }
      if (y > 0 && dark[k - w] && !lab[k - w]) { lab[k - w] = id; stack[sp++] = k - w; }
      if (y < h - 1 && dark[k + w] && !lab[k + w]) { lab[k + w] = id; stack[sp++] = k + w; }
    }
    if (touches || n < 80) continue;
    const q = [tl, tr, br, bl].map(p => [p[0], p[1]]);
    let A = 0; for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; A += x1 * y2 - x2 * y1; }
    A = Math.abs(A) / 2;
    if (A < N * 0.008 || n / A > 0.6 || n / A < 0.02) continue;
    if (best && A <= best.A) continue;
    if (!anillo(lab, id, q, w, h)) continue;
    best = { A, q, n };
  }
  if (!best) return null;
  const k = SW / w;
  const corners = best.q.map(([x, y]) => [x * k, y * k]);
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const horiz = (side(0, 1) + side(3, 2)) / 2, vert = (side(1, 2) + side(0, 3)) / 2;
  if (horiz / vert > 3 || vert / horiz > 3) return null;
  const det = { corners, landscape: horiz >= vert, fill: best.A / N, marco: true };
  // zona blanca de dentro del marco (para la luz)
  const Hi = homography(a4Plane(det), corners), L = det.landscape;
  const m = MARCO_MM + 12;
  det.blanco = (L ? [[m, m], [297 - m, m], [297 - m, 210 - m], [m, 210 - m]] : [[m, m], [210 - m, m], [210 - m, 297 - m], [m, 297 - m]]).map(p => applyH(Hi, p));
  return det;
}

// ¿El componente forma un marco? Los 4 lados oscuros y el centro claro.
function anillo(lab, id, q, w, h) {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === id; };
  for (let e = 0; e < 4; e++) {
    const [x1, y1] = q[e], [x2, y2] = q[(e + 1) % 4];
    const len = Math.hypot(x2 - x1, y2 - y1); if (len < 15) return false;
    const reach = Math.max(4, len * 0.08);
    let hit = 0; const S = 20;
    for (let i = 1; i < S; i++) {
      const t = i / S, px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
      const dx = cx - px, dy = cy - py, dl = Math.hypot(dx, dy) || 1;
      for (let s = 0; s <= reach; s++) if (at(px + dx / dl * s, py + dy / dl * s)) { hit++; break; }
    }
    if (hit < (S - 1) * 0.8) return false;
  }
  // centro: casi nada del marco
  let inside = 0, tot = 0;
  for (let a = 0.3; a <= 0.71; a += 0.1) for (let b = 0.3; b <= 0.71; b += 0.1) {
    const top = [q[0][0] + (q[1][0] - q[0][0]) * a, q[0][1] + (q[1][1] - q[0][1]) * a];
    const bot = [q[3][0] + (q[2][0] - q[3][0]) * a, q[3][1] + (q[2][1] - q[3][1]) * a];
    tot++; if (at(top[0] + (bot[0] - top[0]) * b, top[1] + (bot[1] - top[1]) * b)) inside++;
  }
  return inside / tot < 0.1;
}

// Busca primero el folio con marco; si no lo hay, un folio blanco liso (sirve en mesas oscuras).
// ref (opcional): modelo de color del objeto de referencia (folio, libreta…) sacado de la foto inicial.
export function detectA4(source, work = document.createElement('canvas'), ref = null) {
  if (ref && ref.tipo === 'color') { const d = detectColor(source, work, ref); if (d) return d; }
  return detectMarco(source, work) || detectBlanco(source, work);
}

// ---- Objeto de referencia por color ----
const crom = (r, g, b) => { const s = r + g + b + 1; return [r / s, g / s, 0.299 * r + 0.587 * g + 0.114 * b]; };
const medianOf = a => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
function pasa(ref, r, g, b) {
  const [cr, cg, Y] = crom(r, g, b);
  return Math.hypot(cr - ref.cr, cg - ref.cg) < ref.tolC && Y > ref.Y * 0.45 && Y < ref.Y * 1.7 + 10 && Y > 20;
}
// Aprende el color del objeto dentro del recuadro guía (box en coordenadas de la imagen, 0–1).
// Devuelve también cuánto se parece al fondo (si se parece mucho, no servirá para buscarlo).
export function aprendeColor(source, box, work = document.createElement('canvas')) {
  const SW = source.videoWidth || source.naturalWidth || source.width;
  const SH = source.videoHeight || source.naturalHeight || source.height;
  const w = 320, h = Math.round(320 * SH / SW);
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const px = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const x0 = box.x * w, y0 = box.y * h, x1 = (box.x + box.w) * w, y1 = (box.y + box.h) * h;
  const crs = [], cgs = [], Ys = [];
  // centro del recuadro (70 %): ahí debe estar el objeto
  for (let y = Math.round(y0 + (y1 - y0) * 0.15); y < y1 - (y1 - y0) * 0.15; y += 2)
    for (let x = Math.round(x0 + (x1 - x0) * 0.15); x < x1 - (x1 - x0) * 0.15; x += 2) { const [cr, cg, Y] = crom(...px(x, y)); crs.push(cr); cgs.push(cg); Ys.push(Y); }
  const ref = { tipo: 'color', cr: medianOf(crs), cg: medianOf(cgs), Y: medianOf(Ys) };
  const mad = medianOf(crs.map((v, i) => Math.hypot(v - ref.cr, cgs[i] - ref.cg)));
  ref.tolC = Math.max(0.035, mad * 4);
  // ¿cuánto del objeto pasa el filtro y cuánto del fondo (fuera del recuadro)?
  let inOk = 0, inN = 0, outOk = 0, outN = 0;
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    const dentro = x > x0 + (x1 - x0) * 0.15 && x < x1 - (x1 - x0) * 0.15 && y > y0 + (y1 - y0) * 0.15 && y < y1 - (y1 - y0) * 0.15;
    const fuera = x < x0 - 4 || x > x1 + 4 || y < y0 - 4 || y > y1 + 4;
    const ok = pasa(ref, ...px(x, y));
    if (dentro) { inN++; inOk += ok; } else if (fuera) { outN++; outOk += ok; }
  }
  ref.dentro = inN ? inOk / inN : 0;
  ref.fondo = outN ? outOk / outN : 1;
  // un objeto blanco o gris no aporta color: mejor usar el marco o el folio blanco
  ref.color = Math.hypot(ref.cr - 1 / 3, ref.cg - 1 / 3) > 0.03;
  ref.sirve = ref.dentro > 0.6 && ref.fondo < 0.12;
  return ref;
}
export function detectColor(source, work, ref) {
  const SW = source.videoWidth || source.naturalWidth || source.width;
  const SH = source.videoHeight || source.naturalHeight || source.height;
  if (!SW || !SH) return null;
  const w = 320, h = Math.round(320 * SH / SW);
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) mask[j] = pasa(ref, d[i], d[i + 1], d[i + 2]) ? 1 : 0;
  // cierra huecos pequeños (reflejos, letras de la tapa)
  const m2 = mask.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const j = y * w + x; if (!mask[j]) { let c = mask[j - 1] + mask[j + 1] + mask[j - w] + mask[j + w]; if (c >= 3) m2[j] = 1; } }
  const det = cuadMayor(m2, w, h, SW);
  if (det) det.color = true;
  return det;
}

function detectBlanco(source, work = document.createElement('canvas')) {
  const SW = source.videoWidth || source.naturalWidth || source.width;
  const SH = source.videoHeight || source.naturalHeight || source.height;
  if (!SW || !SH) return null;
  const w = 320, h = Math.round(320 * SH / SW);
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const Y = new Float32Array(w * h), sat = new Float32Array(w * h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) {
    const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    Y[j] = 0.299 * r + 0.587 * gg + 0.114 * b; sat[j] = mx ? (mx - mn) / mx : 0;
  }
  const sorted = Float32Array.from(Y).sort();
  const med = sorted[sorted.length >> 1];
  const thr = Math.max(med + 35, 140);
  const mask = new Uint8Array(w * h);
  for (let j = 0; j < w * h; j++) mask[j] = Y[j] >= thr && sat[j] < 0.28 ? 1 : 0;
  return cuadMayor(mask, w, h, SW);
}

// Componente conexa más grande de la máscara, si tiene forma de cuadrilátero lleno
function cuadMayor(mask, w, h, SW) {
  // componente conexa más grande
  const lab = new Int32Array(w * h); let best = null, id = 0;
  const stack = new Int32Array(w * h);
  for (let j = 0; j < w * h; j++) {
    if (!mask[j] || lab[j]) continue;
    id++; let sp = 0; stack[sp++] = j; lab[j] = id;
    let n = 0, tl = [0, 0, Infinity], br = [0, 0, -Infinity], tr = [0, 0, -Infinity], bl = [0, 0, Infinity], touches = false;
    while (sp) {
      const k = stack[--sp], x = k % w, y = (k / w) | 0; n++;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true;
      const s1 = x + y, s2 = x - y;
      if (s1 < tl[2]) tl = [x, y, s1]; if (s1 > br[2]) br = [x, y, s1];
      if (s2 > tr[2]) tr = [x, y, s2]; if (s2 < bl[2]) bl = [x, y, s2];
      for (const nb of [k - 1, k + 1, k - w, k + w]) {
        if (nb < 0 || nb >= w * h || lab[nb] || !mask[nb]) continue;
        if ((nb === k - 1 && x === 0) || (nb === k + 1 && x === w - 1)) continue;
        lab[nb] = id; stack[sp++] = nb;
      }
    }
    if (!touches && (!best || n > best.n)) best = { n, q: [tl, tr, br, bl] };
  }
  if (!best || best.n < w * h * 0.004) return null;
  const q = best.q.map(p => [p[0], p[1]]);
  // área del cuadrilátero (fórmula del zapatero) frente al área de la región: debe ser parecida
  let A = 0; for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; A += x1 * y2 - x2 * y1; }
  A = Math.abs(A) / 2;
  if (A < 1 || best.n / A < 0.8 || best.n / A > 1.15) return null;
  const k = SW / w;
  const corners = q.map(([x, y]) => [x * k, y * k]);
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const horiz = (side(0, 1) + side(3, 2)) / 2, vert = (side(1, 2) + side(0, 3)) / 2;
  return { corners, landscape: horiz >= vert, fill: best.n / (w * h) };
}

// Plano del folio en mm según su orientación en la imagen
// Con marco, las esquinas detectadas son las del marco (a MARCO_MM del borde), pero las coordenadas
// siguen siendo las del folio entero: así el resto del código no cambia.
export function a4Plane(det) {
  const m = det.marco ? MARCO_MM : 0;
  return det.landscape ? [[m, m], [297 - m, m], [297 - m, 210 - m], [m, 210 - m]] : [[m, m], [210 - m, m], [210 - m, 297 - m], [m, 297 - m]];
}

// Altura del tablero sin tocar la pantalla: con el folio de pie contra la pata, busca por encima
// del folio la línea horizontal más marcada y continua (el canto del tablero) entre 45 y 110 cm.
// Si hay dos líneas fuertes a 1–6 cm (cara de abajo y de arriba del tablero) se queda con la de arriba.
export function deskEdgeHeight(source, det, work = document.createElement('canvas')) {
  const SW = source.videoWidth || source.width, SH = source.videoHeight || source.height;
  if (!det || !SW) return null;
  const w = 320, h = Math.round(320 * SH / SW), k = w / SW;
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const Y = new Float32Array(w * h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) Y[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const H = homography(det.corners, a4Plane(det));
  const c = det.corners.map(p => [p[0] * k, p[1] * k]);
  const cx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4;
  const ws = Math.abs(c[1][0] - c[0][0]);
  const x0 = Math.max(2, Math.round(cx - 2.5 * ws)), x1 = Math.min(w - 3, Math.round(cx + 2.5 * ws));
  const topY = Math.min(c[0][1], c[1][1]);
  const hAt = y => (297 - applyH(H, [cx / k, y / k])[1]) / 10;
  const rows = [];
  for (let y = Math.round(topY) - 2; y >= 3; y--) {
    const hc = hAt(y);
    if (hc < 45) continue;
    if (hc > 110) break;
    let sum = 0, pos = 0, neg = 0, n = 0;
    for (let x = x0; x <= x1; x++) {
      const df = Y[(y + 2) * w + x] - Y[(y - 2) * w + x];
      sum += df; n++;
      if (df > 8) pos++; else if (df < -8) neg++;
    }
    const agree = Math.abs(pos - neg) / n;
    rows.push({ y, hc, score: Math.abs(sum / n) * agree, agree });
  }
  if (!rows.length) return null;
  // máximos locales
  // máximos locales en una ventana de ±3 filas; una meseta cuenta como un solo pico (su centro)
  const peaks = [];
  for (let i = 0; i < rows.length; i++) {
    let isMax = true, j0 = i, j1 = i;
    for (let j = Math.max(0, i - 3); j <= Math.min(rows.length - 1, i + 3); j++) if (rows[j].score > rows[i].score) { isMax = false; break; }
    if (!isMax || (peaks.length && i - peaks[peaks.length - 1].i <= 3)) continue;
    while (j1 + 1 < rows.length && rows[j1 + 1].score === rows[i].score) j1++;
    const m = rows[(j0 + j1) >> 1];
    peaks.push({ ...m, i });
  }
  peaks.sort((a, b) => b.score - a.score);
  const best = peaks[0];
  if (!best || best.score < 4 || best.agree < 0.45) return null;
  const upper = peaks.find(p => p !== best && p.score >= 0.6 * best.score && p.hc - best.hc >= 1.5 && p.hc - best.hc <= 6);
  const pick = upper || best;
  return { cm: pick.hc, y: pick.y / k, score: +best.score.toFixed(1) };
}
