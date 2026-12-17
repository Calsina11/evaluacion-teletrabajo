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
export function analyzeGlare(img, canvas, mode = 'mesa', region = null) {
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
