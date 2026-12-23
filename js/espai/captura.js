// Captura de la habitación para el «Espacio en 3D». El cliente está de pie en el centro con el móvil vertical y gira
// despacio; las fotos se hacen solas cuando el móvil apunta a cada punto que falta y la imagen está quieta y nítida.
// Dos anillos: recto (muebles y paredes) y hacia abajo (mesas y suelo); el techo es opcional.
// La orientación completa (giroscopio) acompaña a cada foto como matriz R cámara→mundo (convenio de three.js).
// Las imágenes se quedan en el móvil: aquí no se guarda ni se envía nada.
import { speak, desbloquearVoz, setVoice } from '../voz.js';

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const wrap = a => ((a % 360) + 540) % 360 - 180;
const espera = ms => new Promise(r => setTimeout(r, ms));
const lim = (x, a, b) => Math.min(b, Math.max(a, x));

const LADO = 960;            // lado mayor de cada fotograma
const VFOV = 65;             // campo de visión del lado largo de la cámara principal de un móvil
const PITCH = { nivel: -5, abajo: -38, techo: 30 };
const TOL_YAW = 7, TOL_PITCH = 9, TOL_ROLL = 20;
const RAPIDO = 24;           // °/s: a partir de aquí se pide ir más despacio
const NITIDO = 24;           // °/s: por encima, la foto saldría movida
const SIN_GIRO_N = 40, SIN_GIRO_MIN = 24;

// ---------- Orientación ----------
export function mult(A, B) {
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return C;
}
const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };

// W3C: R = Rz(α)·Rx(β)·Ry(γ), del dispositivo a la tierra (x este, y norte, z arriba). Se pasa a y-arriba con Rx(−90°)
// y se deshace el giro de la pantalla, porque el vídeo ya llega girado con ella.
export function rotacionMovil(alpha, beta, gamma, pantalla = 0) {
  return mult(mult(Rx(-Math.PI / 2), mult(Rz(rad(alpha)), mult(Rx(rad(beta)), Ry(rad(gamma || 0))))), Rz(-rad(pantalla)));
}
// R = Ry(−yaw)·Rx(pitch)·Rz(roll). roll positivo: móvil girado en sentido antihorario visto desde detrás.
export const rotacionDe = (yaw, pitch, roll = 0) => mult(Ry(-rad(yaw)), mult(Rx(rad(pitch)), Rz(rad(roll))));
export function angulos(R) {
  return { yaw: wrap(deg(Math.atan2(-R[2], R[8]))), pitch: deg(Math.asin(lim(-R[5], -1, 1))), roll: deg(Math.atan2(R[3], R[4])) };
}
export const direccion = (yaw, pitch) => { const c = Math.cos(rad(pitch)); return [Math.sin(rad(yaw)) * c, Math.sin(rad(pitch)), -Math.cos(rad(yaw)) * c]; };
const giroEntre = (A, B) => { let t = 0; for (let i = 0; i < 9; i++) t += A[i] * B[i]; return deg(Math.acos(lim((t - 1) / 2, -1, 1))); };

// Puntos que hay que fotografiar, según la proporción del vídeo (4:3 ≈ 51° de ancho, 16:9 ≈ 39°): ≥ 35 % de solape
export function objetivos(proporcion = 4 / 3) {
  const h = deg(2 * Math.atan(Math.tan(rad(VFOV / 2)) / Math.max(1, proporcion)));
  const anillo = (nombre, n) => Array.from({ length: n }, (_, i) => ({ anillo: nombre, yaw: wrap(i * 360 / n), pitch: PITCH[nombre], foto: null }));
  const n = Math.ceil(360 / (h * 0.62)), nb = Math.ceil(360 * Math.cos(rad(PITCH.abajo)) / (h * 0.62));
  return [...anillo('nivel', n), ...anillo('abajo', nb), ...anillo('techo', 4)];
}

// ---------- Imagen ----------
const tam = f => [f.videoWidth || f.width, f.videoHeight || f.height];
function copia(fuente, cv) {
  const [W, H] = tam(fuente), k = Math.min(1, LADO / Math.max(W, H));
  cv ||= document.createElement('canvas');
  const w = Math.round(W * k), h = Math.round(H * k);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.getContext('2d').drawImage(fuente, 0, 0, w, h);
  return cv;
}
// Nitidez (energía de la laplaciana), brillo medio y miniatura gris para ver si la imagen cambia
const medidor = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  return fuente => {
    const [W, H] = tam(fuente), k = 384 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.drawImage(fuente, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, y = new Uint8Array(w * h), mini = new Float32Array(256);
    let brillo = 0, lap = 0;
    for (let i = 0, j = 0; j < y.length; i += 4, j++) { y[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; brillo += y[j]; mini[((j / w | 0) * 16 / h | 0) * 16 + ((j % w) * 16 / w | 0)] += y[j]; }
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const p = j * w + i, l = 4 * y[p] - y[p - 1] - y[p + 1] - y[p - w] - y[p + w]; lap += l * l; }
    for (let i = 0; i < 256; i++) mini[i] *= 256 / (w * h);
    return { nitidez: lap / (w * h), brillo: brillo / (w * h), mini };
  };
};
const cambio = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

// ---------- Interfaz ----------
const FIG = `<svg viewBox="0 0 240 150" aria-hidden="true"><path d="M20 122 60 78h120l40 44z" fill="#e0e7ff"/><path d="M60 78V22h120v56" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2"/>
<path d="M76 40h34v24H76z" fill="#bae6fd" stroke="#94a3b8"/><path d="M138 62h34M142 62v18M168 62v18" stroke="#64748b" stroke-width="3"/>
<ellipse cx="120" cy="116" rx="54" ry="15" fill="none" stroke="#2563eb" stroke-width="4" stroke-dasharray="9 6"/><path d="m170 104 6 13-14 2z" fill="#2563eb"/>
<circle cx="120" cy="56" r="10" fill="#1e3a8a"/><path d="M108 116V82q0-12 12-12t12 12v34z" fill="#1e3a8a"/><path d="m126 78 18-8" stroke="#1e3a8a" stroke-width="6" stroke-linecap="round"/><rect x="141" y="56" width="9" height="17" rx="2" fill="#facc15" stroke="#0f172a"/></svg>`;
const T = {
  arriba: 'Levanta un poco el móvil.', abajo: 'Baja un poco el móvil.', recto: 'Pon el móvil recto, de pie.',
  derecha: 'Gira despacio hacia la derecha.', izquierda: 'Vuelve un poco hacia la izquierda.', quieto: 'Así. Aguanta un momento.', lento: 'Más despacio.',
  suelo: 'Inclina el móvil hacia el suelo.', techo: 'Levanta el móvil hacia el techo.',
  sinGiro: 'Gira muy despacio hasta dar la vuelta entera.', sigue: 'Sigue girando, muy despacio.'
};
const FASE = { nivel: 'Primera vuelta: con el móvil recto', abajo: 'Segunda vuelta: mirando al suelo', techo: 'Opcional: el techo', sinGiro: 'Una vuelta entera' };

// onFoto recibe cada foto en cuanto se hace y onReinicio avisa de que las anteriores ya no valen
export function captura(el, { onFin, onCancelar, onFoto, onReinicio } = {}) {
  el.innerHTML = `
    <div class="cap-intro">
      <div class="cap-fig">${FIG}</div>
      <h2>Enseña la habitación con el móvil</h2>
      <ol class="cap-pasos">
        <li><b>Ponte de pie en el centro</b><span>No camines: solo tienes que girar sobre ti.</span></li>
        <li><b>Sujeta el móvil de pie, delante de los ojos</b><span>Apunta a los puntos amarillos que verás en la imagen.</span></li>
        <li><b>Da dos vueltas despacio</b><span>Una con el móvil recto y otra mirando al suelo. Las fotos se hacen solas.</span></li>
      </ol>
      <p class="cap-error" role="alert" hidden></p>
      <button type="button" class="cap-empezar">Empezar</button>
      <button type="button" class="sec cap-volver">Volver</button>
      <p class="hint">Enciende la luz y sube el volumen: te iremos guiando con la voz. Las imágenes se analizan en tu móvil y no se envían a ningún sitio.</p>
    </div>
    <div class="cap-vivo" hidden>
      <div class="cap-cam"><video playsinline muted autoplay></video><canvas class="cap-guia"></canvas><div class="cap-flash"></div>
        <div class="cap-top"><button type="button" class="cap-x" aria-label="Cancelar">✕</button><b class="cap-fase"></b><button type="button" class="cap-voz" aria-label="Voz">🔊</button><button type="button" class="cap-otra" aria-label="Cambiar cámara" hidden>🔄</button></div>
      </div>
      <div class="cap-panel">
        <div class="cap-medio"><div class="cap-anillo"></div><p class="cap-dice" aria-live="polite"></p></div>
        <p class="cap-aviso" hidden></p>
        <div class="cap-btns"><button type="button" class="cap-fin" disabled>Terminar</button></div>
      </div>
    </div>`;
  const $ = s => el.querySelector(s);
  const video = $('video'), guia = $('.cap-guia'), mide = medidor();
  let stream = null, vivo = false, acabado = false, raf = 0, vigila = 0, wl = null, abriendo = false, voz = true;
  let camaras = [], camIdx = 0, negroDesde = 0, probadas = 0, t0 = 0, ocultoT = 0;
  let puntos = [], libres = [], fase = 'nivel', modo = null, yaw0 = null;                  // modo: 'giro' | 'sinGiro'
  let hist = [], absoluta = false, relativa = false, vel = 0;                               // orientaciones recientes {t, yaw, pitch, roll}
  let zona = null, rapidoDesde = 0, ultimaFoto = 0, dichoT = 0, dicho = '', textoT = 0, texto = '', brilloFijo = null, exposicion = 'auto';
  let cuadro = null, ultimaMed = 0, ventana = null, refMini = null;

  // ---- Sensores
  // Se prefiere la orientación relativa (giroscopio): la brújula da saltos cerca de metales. Basta con que sea coherente.
  const onOri = e => {
    if (e.alpha === null || e.alpha === undefined || e.beta === null) return;
    if (e.type === 'deviceorientationabsolute') { if (relativa) return; absoluta = true; }
    else { if (absoluta) hist = []; relativa = true; absoluta = false; }
    const t = performance.now(), R = rotacionMovil(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0);
    const a = { t, ...angulos(R), R }, u = hist[hist.length - 1];
    if (u) {
      // salto imposible para una persona: el sensor ha cambiado de origen y se corrige el cero
      const dy = wrap(a.yaw - u.yaw);
      if (yaw0 !== null && t - u.t < 120 && Math.abs(dy) > 15 && Math.abs(dy) / Math.max(8, t - u.t) > 0.8 && Math.abs(a.pitch) < 60) { yaw0 = wrap(yaw0 + dy); hist = []; zona = null; }
    }
    hist.push(a); while (hist.length > 90 || (hist.length && t - hist[0].t > 1200)) hist.shift();
    const v = hist.find(h => t - h.t < 160);
    if (v && t - v.t > 40) vel = giroEntre(v.R, R) / (t - v.t) * 1000; else if (hist.length < 3) vel = 0;
  };
  // Orientación en el instante t (interpolada), con el rumbo contado desde la primera foto
  const tumbado = () => innerWidth > innerHeight; // en horizontal los anillos no cubrirían de suelo a techo
  const oriEn = t => {
    if (!hist.length || performance.now() - hist[hist.length - 1].t > 1500) return null;
    let i = hist.length - 1; while (i > 0 && hist[i].t > t) i--;
    const a = hist[i], b = hist[i + 1] || a, k = b === a ? 0 : lim((t - a.t) / (b.t - a.t), 0, 1);
    return { yaw: wrap(a.yaw + k * wrap(b.yaw - a.yaw) - (yaw0 ?? a.yaw)), bruto: wrap(a.yaw + k * wrap(b.yaw - a.yaw)), pitch: a.pitch + k * (b.pitch - a.pitch), roll: a.roll + k * wrap(b.roll - a.roll) };
  };

  // ---- Cámara (mismo cuidado que en recorrido.js: hay móviles cuya primera cámara trasera sale negra)
  async function abrirCamara(id) {
    stream && stream.getTracks().forEach(t => t.stop());
    // 4:3 aprovecha todo el sensor: el vídeo 16:9 recorta los lados
    const base = { width: { ideal: 1920 }, height: { ideal: 1440 }, aspectRatio: { ideal: 4 / 3 } };
    const pide = v => navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    let s;
    try { s = await pide(id ? { ...base, deviceId: { exact: id } } : { ...base, facingMode: { ideal: 'environment' } }); }
    catch (e) { if (e.name === 'NotAllowedError') throw e; s = await pide({ facingMode: { ideal: 'environment' } }); }
    if (acabado) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; video.srcObject = s; await video.play().catch(() => { });
    try {
      const todas = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const traseras = todas.filter(d => /back|rear|trase|environment|posterior/i.test(d.label));
      camaras = traseras.length ? traseras : todas;
      const act = s.getVideoTracks()[0]?.getSettings().deviceId;
      camIdx = Math.max(0, camaras.findIndex(c => c.deviceId === act));
    } catch { }
    $('.cap-otra').hidden = camaras.length < 2;
    negroDesde = 0; exposicion = 'auto'; brilloFijo = null;
  }
  async function siguienteCamara() {
    if (camaras.length < 2 || abriendo) return;
    abriendo = true;
    try { await abrirCamara(camaras[(camIdx + 1) % camaras.length].deviceId); reinicia(); } catch { aviso('No se ha podido abrir esa cámara.'); }
    abriendo = false;
  }
  function vigilaNegro() {
    clearInterval(vigila); probadas = 0;
    vigila = setInterval(async () => {
      if (!stream || document.hidden || abriendo) return;
      const b = video.readyState >= 2 ? mide(video).brillo : 0, now = performance.now();
      if (b > 12) { if (negroDesde) aviso(''); negroDesde = 0; probadas = 0; return; }
      negroDesde ||= now;
      if (now - negroDesde < 2500) return;
      negroDesde = now;
      if (!fotos().length && probadas < camaras.length - 1) { probadas++; aviso('La imagen sale negra: pruebo otra cámara…'); await siguienteCamara(); }
      else aviso('La imagen sale negra. Comprueba que no tapas la cámara y que hay luz.');
    }, 700);
  }
  // Exposición y blancos fijos para que las fotos casen entre sí. Si el móvil lo hace mal (imagen oscura o quemada), se vuelve a automático.
  async function fijaExposicion(brillo) {
    exposicion = 'fija';
    try {
      const tr = stream.getVideoTracks()[0], c = tr.getCapabilities?.() || {}, s = tr.getSettings?.() || {}, q = {};
      if (c.exposureMode?.includes('manual') && brillo > 70 && brillo < 190) { q.exposureMode = 'manual'; if (s.exposureTime) q.exposureTime = s.exposureTime; if (s.iso) q.iso = s.iso; }
      if (c.whiteBalanceMode?.includes('manual')) { q.whiteBalanceMode = 'manual'; if (s.colorTemperature) q.colorTemperature = s.colorTemperature; }
      if (!Object.keys(q).length) return;
      await tr.applyConstraints({ advanced: [q] });
      if (q.exposureMode) brilloFijo = { b: brillo, t: performance.now() };
    } catch { }
  }
  function vigilaExposicion(brillo) {
    if (!brilloFijo) return;
    const recien = performance.now() - brilloFijo.t < 900;
    if (brillo < 35 || brillo > 225 || (recien && Math.abs(brillo - brilloFijo.b) > 45)) {
      brilloFijo = null;
      stream.getVideoTracks()[0].applyConstraints({ advanced: [{ exposureMode: 'continuous', whiteBalanceMode: 'continuous' }] }).catch(() => { });
    }
  }

  // ---- Avisos y voz
  const aviso = m => { const a = $('.cap-aviso'); a.textContent = m; a.hidden = !m; };
  const di = (m, forzar) => {
    const now = performance.now();
    if (!voz || (!forzar && now - dichoT < (m === dicho ? 7000 : 3500))) return;
    dicho = m; dichoT = now; speak(m);
  };
  const escribe = m => {
    const now = performance.now();
    if (m === texto || (texto && now - textoT < 600)) return;
    texto = m; textoT = now; $('.cap-dice').textContent = m;
  };

  // ---- Progreso
  const fotos = () => modo === 'sinGiro' ? libres : puntos.filter(p => p.foto).map(p => p.foto);
  const de = a => puntos.filter(p => p.anillo === a), faltan = a => de(a).filter(p => !p.foto);
  const ponFase = f => {
    fase = f; el.querySelector('.cap-vivo').dataset.fase = f; $('.cap-fase').textContent = FASE[modo === 'sinGiro' ? 'sinGiro' : f];
  };
  function reinicia() {
    const avisa = fotos().length;
    const [W, H] = tam(video);
    puntos = objetivos(W && H ? Math.max(W, H) / Math.min(W, H) : 4 / 3);
    if (avisa) onReinicio?.();
    libres = []; yaw0 = null; zona = null; ventana = null; refMini = null; ultimaFoto = performance.now();
    ponFase('nivel'); pintaAnillo();
    if (avisa) di('Se ha interrumpido. Empezamos la vuelta otra vez.', true);
  }
  // Brújula vista desde arriba: anillo de fuera = recto, el de dentro = suelo; la aguja es hacia donde apunta el móvil
  const arco = (r, a, b) => { const p = x => `${(60 + r * Math.sin(rad(x))).toFixed(2)} ${(60 - r * Math.cos(rad(x))).toFixed(2)}`; return `M${p(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p(b)}`; };
  function pintaAnillo() {
    const n = fotos().length;
    let s = '';
    if (modo === 'sinGiro') s = `<path class="cap-s" stroke-width="11" d="${arco(50, 0, 359.9)}"/>` + (n ? `<path class="cap-s hecho" stroke-width="11" d="${arco(50, 0, Math.min(359.9, n / SIN_GIRO_N * 360))}"/>` : '');
    else for (const [a, r, w] of [['nivel', 51, 11], ['abajo', 37, 9]]) {
      const ps = de(a), m = 180 / ps.length;
      s += ps.map(p => `<path class="cap-s${p.foto ? ' hecho' : ''}${fase === a ? ' activo' : ''}" stroke-width="${w}" d="${arco(r, p.yaw - m + 2, p.yaw + m - 2)}"/>`).join('');
    }
    const total = modo === 'sinGiro' ? SIN_GIRO_N : fase === 'techo' ? 4 : de(fase).length, van = modo === 'sinGiro' ? n : total - faltan(fase).length;
    $('.cap-anillo').innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true">${s}${modo === 'giro' ? '<g class="cap-aguja"><path d="M60 60 46 12A50 50 0 0 1 74 12z"/></g>' : ''}<circle cx="60" cy="60" r="21" fill="#fff"/><text x="60" y="66" text-anchor="middle">${van}/${total}</text></svg>`;
    const listo = modo === 'sinGiro' ? n >= SIN_GIRO_MIN : modo && de('nivel').filter(p => p.foto).length >= 0.6 * de('nivel').length;
    $('.cap-fin').disabled = !listo;
    $('.cap-fin').textContent = fase === 'techo' && !van ? 'Terminar sin el techo' : 'Terminar';
    $('.cap-fin').classList.toggle('cap-suave', modo === 'giro' && fase !== 'techo'); // aún falta: que no invite a pulsarlo
  }

  function destello() {
    const f = $('.cap-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    try { navigator.vibrate?.(35); } catch { }
  }
  function guarda(p, m) {
    if (yaw0 === null) { yaw0 = m.o.bruto; m.o.yaw = 0; }
    p.foto = { img: m.img, R: rotacionDe(m.o.yaw, m.o.pitch, m.o.roll), yaw: m.o.yaw, pitch: m.o.pitch, roll: m.o.roll, t: (m.t - t0) / 1000 };
    p.hechoT = performance.now(); ultimaFoto = p.hechoT; zona = null; destello(); onFoto?.(p.foto);
    if (exposicion === 'auto') fijaExposicion(m.brillo);
    if (fase === 'nivel' && !faltan('nivel').length) { ponFase('abajo'); if (faltan('abajo').length) di('Muy bien. Ahora inclina el móvil hacia el suelo y da otra vuelta despacio.', true); }
    if (fase === 'abajo' && !faltan('abajo').length) { ponFase('techo'); di('Muy bien. Si quieres, enfoca también el techo. Si no, pulsa terminar.', true); }
    pintaAnillo();
    if (fase === 'techo' && !faltan('techo').length) termina();
  }

  // ---- Una imagen nueva de la cámara
  function conGiro(now) {
    const tc = cuadro.t, o = oriEn(tc);
    if (!o || tumbado()) { zona = null; return; }
    // punto que falta más cercano a donde se apunta (el techo solo en su fase)
    let p = null, dm = 1e9;
    if (Math.abs(o.roll) < TOL_ROLL) for (const q of puntos) {
      if (q.foto || (q.anillo === 'techo' && fase !== 'techo') || (yaw0 === null && q !== puntos[0])) continue;
      const dy = Math.abs(wrap(q.yaw - o.yaw)), dp = Math.abs(q.pitch - o.pitch), ty = TOL_YAW * (q.anillo === 'nivel' ? 1 : 1.25);
      const d = Math.hypot(dy / ty, dp / TOL_PITCH);
      if (dy <= ty && dp <= TOL_PITCH && d < dm) { dm = d; p = q; }
    }
    // al salir de un punto se guarda su mejor imagen, si estaba lo bastante quieta
    if (zona && zona.p !== p) { const z = zona; zona = null; if (z.m && z.m.vel < NITIDO) guarda(z.p, z.m); if (acabado) return; if (p?.foto) p = null; }
    if (!p || now - t0 < 2000) return; // da tiempo a mirar la pantalla antes de la primera foto
    zona ||= { p, t: now, n: 0, m: null, quieto: 0, otro: null };
    const med = mide(video); vigilaExposicion(med.brillo);
    if (med.brillo < 12) return;
    const pts = med.nitidez / (1 + vel / 8) / (1 + dm);
    zona.n++; zona.dm = dm;
    if (!zona.m || pts > zona.m.pts) { const cv = copia(video, zona.otro); zona.otro = zona.m?.img || null; zona.m = { img: cv, o, pts, vel, dm, t: tc, brillo: med.brillo }; }
    if (vel < 6) zona.quieto ||= now; else zona.quieto = 0;
    const lista = zona.n >= 3 && now - zona.t > 280;
    if (lista && ((zona.m.vel < 10 && zona.m.dm < 0.55) || (zona.quieto && now - zona.quieto > 450)
      || (yaw0 === null && zona.m.vel < NITIDO && now - zona.t > 900))) guarda(p, zona.m);
  }
  function sinGiro(now) {
    const med = mide(video);
    if (med.brillo < 12) return;
    ventana ||= { t: now, m: null };
    if (!ventana.m || med.nitidez > ventana.m.nitidez) ventana.m = { img: copia(video, ventana.m?.img), ...med, t: cuadro.t };
    if (now - ventana.t < 950) return;
    const m = ventana.m; ventana = null;
    if (refMini && cambio(refMini, m.mini) < 5) return; // no se ha movido
    refMini = m.mini; ultimaFoto = now;
    libres.push({ img: m.img, R: null, yaw: null, pitch: null, roll: null, t: (m.t - t0) / 1000 }); onFoto?.(libres[libres.length - 1]);
    if (exposicion === 'auto') fijaExposicion(m.brillo);
    pintaAnillo();
    if (libres.length >= SIN_GIRO_N) termina();
  }

  // Qué punto se propone ahora: el siguiente hacia la derecha; los que quedaron atrás, al final
  function siguiente(o) {
    if (yaw0 === null) return puntos[0];
    const coste = p => { const d = wrap(p.yaw - o.yaw); return d > -12 ? Math.abs(d) : Math.min(-d * 1.7, d + 360); };
    return faltan(fase).sort((a, b) => coste(a) - coste(b))[0];
  }
  function instruye(o, sig, now) {
    const largo = now - ultimaFoto > 9000;
    let m;
    if (Math.abs(o.roll) > TOL_ROLL || tumbado()) { m = T.recto; if (largo) di(m); }
    else if (rapidoDesde && now - rapidoDesde > 350) { m = T.lento; di(m); }
    else if (zona) m = T.quieto;
    else if (sig) {
      const dy = yaw0 === null ? 0 : wrap(sig.yaw - o.yaw), dp = sig.pitch - o.pitch;
      if (Math.abs(dp) > TOL_PITCH + 1) m = dp > 0 ? (fase === 'techo' ? T.techo : T.arriba) : (fase === 'abajo' && dp < -15 ? T.suelo : T.abajo);
      else m = dy < -TOL_YAW && dy > -100 ? T.izquierda : T.derecha;
    }
    if (m) { escribe(m); if (largo && m !== T.quieto) di(m); }
  }

  // ---- Guía dibujada sobre el vídeo: los puntos están «pegados» a la habitación
  function dibuja(o, sig, now) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = guia.clientWidth, h = guia.clientHeight;
    if (guia.width !== Math.round(w * dpr) || guia.height !== Math.round(h * dpr)) { guia.width = Math.round(w * dpr); guia.height = Math.round(h * dpr); }
    const g = guia.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!o) return;
    const [VW, VH] = tam(video); if (!VW) return;
    const f = Math.max(w / VW, h / VH) * Math.max(VW, VH) / 2 / Math.tan(rad(VFOV / 2)), cx = w / 2, cy = h / 2, R = rotacionDe(yaw0 === null ? 0 : o.yaw, o.pitch, o.roll);
    const aCam = p => { const d = direccion(p.yaw, p.pitch); return [0, 1, 2].map(j => R[j] * d[0] + R[3 + j] * d[1] + R[6 + j] * d[2]); };
    const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };
    g.lineCap = g.lineJoin = 'round'; g.shadowColor = '#000a'; g.shadowBlur = 5;
    for (const p of puntos) {
      if (yaw0 === null && p !== puntos[0]) continue;
      if (p.anillo === 'techo' && fase !== 'techo' && !p.foto) continue;
      const c = aCam(p); if (c[2] > -0.2) continue;
      const x = cx + f * c[0] / -c[2], y = cy - f * c[1] / -c[2];
      if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue;
      if (p.foto) {
        const k = lim((now - p.hechoT) / 260, 0, 1), r = 15 + 12 * (1 - k) ;
        g.fillStyle = '#16a34a'; circ(x, y, r); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
        g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 6, y + .5); g.lineTo(x - 1.5, y + 5); g.lineTo(x + 6.5, y - 5); g.stroke();
      } else if (p === sig) {
        g.strokeStyle = '#facc15'; g.lineWidth = 2; g.globalAlpha = .7; circ(x, y, 24 + 5 * Math.sin(now / 260)); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = '#facc15'; circ(x, y, 16); g.fill(); g.strokeStyle = '#0f172a'; g.lineWidth = 2; g.stroke();
      } else { g.fillStyle = '#fff3'; g.strokeStyle = '#fffc'; g.lineWidth = 2; circ(x, y, p.anillo === fase ? 12 : 7); g.fill(); g.stroke(); }
    }
    // mira central: se cierra en verde mientras se hace la foto
    g.strokeStyle = zona ? '#4ade80' : '#fff'; g.lineWidth = 4; circ(cx, cy, 34); g.stroke();
    if (zona) { g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * lim((now - zona.t) / 600, .08, 1)); g.stroke(); }
    // flecha hacia el siguiente punto
    if (sig && !zona) {
      const c = aCam(sig), dy = yaw0 === null ? 0 : wrap(sig.yaw - o.yaw), lejos = c[2] > -0.35;
      const x = lejos ? Math.sign(dy) * w : f * c[0] / -c[2], y = lejos ? 0 : -f * c[1] / -c[2], fuera = Math.abs(x) > w / 2 - 34 || Math.abs(y) > h / 2 - 50;
      const a = Math.atan2(y, x), d = Math.hypot(x, y);
      if (d > 74) {
        const lat = Math.min((w / 2 - 40) / Math.max(.01, Math.abs(Math.cos(a))), (h / 2 - 78) / Math.max(.01, Math.abs(Math.sin(a))));
        const r = fuera ? lat + 5 * Math.sin(now / 200) : 58;
        g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a);
        const k = fuera ? 1.7 : 1; g.scale(k, k); g.fillStyle = '#facc15'; g.strokeStyle = '#0f172a'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(14, 0); g.lineTo(-7, -13); g.lineTo(-2, 0); g.lineTo(-7, 13); g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    }
    g.shadowBlur = 0;
  }

  function bucle(now) {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
    if (abriendo || document.hidden) return;
    if (!modo) {
      if (hist.length && video.videoWidth) { modo = 'giro'; reinicia(); }
      else if (now - t0 > 1500 && video.videoWidth && !hist.length) {
        modo = 'sinGiro'; reinicia();
        aviso('Este móvil no nos dice hacia dónde apunta. Gira muy despacio, unos cuarenta segundos, y que se vean a la vez los muebles y el suelo.');
        di('Gira muy despacio hacia la derecha, unos cuarenta segundos, hasta dar la vuelta entera.', true);
      } else return;
      if (modo === 'giro') di('Mira al frente y apunta al punto amarillo. Después gira despacio hacia la derecha.', true);
    }
    // sin requestVideoFrameCallback se supone que la imagen lleva unos 60 ms de retraso
    if (!('requestVideoFrameCallback' in video) && now - ultimaMed > 70) cuadro = { t: now - 60 };
    if (cuadro && video.readyState >= 2 && now - ultimaMed > 60) { ultimaMed = now; modo === 'giro' ? conGiro(now) : sinGiro(now); cuadro = null; if (!vivo) return; }
    if (modo === 'sinGiro') { escribe(libres.length && now - ultimaFoto > 3500 ? T.sigue : T.sinGiro); if (now - ultimaFoto > 9000) di(T.sigue); return; }
    const o = oriEn(now);
    if (!o) { escribe('Mueve un poco el móvil.'); return; }
    if (vel > RAPIDO) rapidoDesde ||= now; else rapidoDesde = 0;
    const sig = siguiente(o);
    instruye(o, sig, now); dibuja(o, sig, now);
    const ag = $('.cap-aguja'); if (ag) ag.setAttribute('transform', `rotate(${(yaw0 === null ? 0 : o.yaw).toFixed(1)} 60 60)`);
  }
  const enCuadro = (now, m) => {
    if (!vivo) return;
    const c = m.captureTime; cuadro = { t: c && now - c > 0 && now - c < 400 ? c : performance.now() - 60 };
    video.requestVideoFrameCallback(enCuadro);
  };

  // Al cambiar de app el giroscopio puede volver con otro origen: las fotos de antes ya no casarían
  const alVolver = async () => {
    if (document.hidden) { ocultoT = performance.now(); return; }
    if (!vivo || !stream) return;
    const tr = stream.getVideoTracks()[0];
    if (!tr || tr.readyState === 'ended') { abriendo = true; try { await abrirCamara(camaras[camIdx]?.deviceId); } catch { aviso('La cámara se ha parado. Vuelve a empezar.'); } abriendo = false; }
    else video.play().catch(() => { });
    if (modo && ocultoT && performance.now() - ocultoT > 1000) { hist = []; reinicia(); }
    bloqueo();
  };
  const bloqueo = async () => { try { wl = await navigator.wakeLock?.request('screen'); if (acabado) wl?.release(); } catch { } };

  function para() {
    acabado = true; vivo = false; cancelAnimationFrame(raf); clearInterval(vigila);
    stream && stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
    window.removeEventListener('deviceorientation', onOri); window.removeEventListener('deviceorientationabsolute', onOri);
    document.removeEventListener('visibilitychange', alVolver);
    document.body.classList.remove('grabando'); try { wl?.release(); } catch { }
  }
  function termina() {
    if (acabado) return;
    const f = fotos().sort((a, b) => a.t - b.t);
    para(); di('Listo. Ya tengo la habitación.', true);
    onFin && onFin(f);
  }
  function cancela() {
    if (acabado) return;
    para(); if ('speechSynthesis' in window) speechSynthesis.cancel();
    onCancelar && onCancelar();
  }

  async function empieza() {
    const err = $('.cap-error'), b = $('.cap-empezar'); err.hidden = true; b.disabled = true;
    desbloquearVoz();
    // en iPhone los permisos de movimiento hay que pedirlos dentro del toque, antes de cualquier espera
    let permiso = null;
    try { permiso = typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission?.(); } catch { }
    try {
      try { await permiso; } catch { }
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCam' });
      window.addEventListener('deviceorientation', onOri);
      if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onOri);
      await abrirCamara();
      if (acabado) return;
      document.addEventListener('visibilitychange', alVolver);
      $('.cap-intro').hidden = true; $('.cap-vivo').hidden = false; document.body.classList.add('grabando');
      vivo = true; t0 = performance.now(); escribe('Preparando la cámara…'); $('.cap-fase').textContent = '';
      vigilaNegro(); bloqueo();
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(enCuadro);
      raf = requestAnimationFrame(bucle);
    } catch (e) {
      if (acabado) return;
      window.removeEventListener('deviceorientation', onOri); window.removeEventListener('deviceorientationabsolute', onOri);
      err.textContent = e.name === 'NotAllowedError' ? 'No tenemos permiso para usar la cámara. Actívalo en los ajustes del navegador y vuelve a pulsar Empezar.'
        : e.name === 'NotReadableError' ? 'Otra aplicación está usando la cámara. Ciérrala y vuelve a pulsar Empezar.' : 'No se ha podido abrir la cámara de este dispositivo.';
      err.hidden = false; b.disabled = false;
    }
  }
  $('.cap-empezar').onclick = empieza;
  $('.cap-volver').onclick = $('.cap-x').onclick = cancela;
  $('.cap-fin').onclick = termina;
  $('.cap-otra').onclick = siguienteCamara;
  $('.cap-voz').onclick = e => { voz = !voz; setVoice(voz); e.currentTarget.textContent = voz ? '🔊' : '🔇'; };
  return { parar: para };
}

// ---------- Vídeo ya grabado ----------
// Se recorre el vídeo a unas 3 imágenes por segundo y de cada tramo se queda la más nítida.
export async function deVideo(file, { onProgreso, onFoto } = {}) {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  const evento = (n, ms) => new Promise((ok, ko) => {
    const fin = f => () => { clearTimeout(t); v.removeEventListener(n, si); v.removeEventListener('error', no); f(); };
    const si = fin(ok), no = fin(() => ko(new Error('error'))), t = setTimeout(fin(() => ko(new Error('tiempo'))), ms);
    v.addEventListener(n, si); v.addEventListener('error', no);
  });
  const va = async t => {
    const p = evento('seeked', 6000); v.currentTime = t; await p;
    if (v.readyState < 2) await evento('canplay', 4000).catch(() => { });
  };
  try {
    try { const p = evento('loadeddata', 20000); v.src = url; v.load(); v.play().then(() => v.pause()).catch(() => { }); await p; }
    catch { throw new Error('Este navegador no puede leer el vídeo. Prueba con un vídeo MP4 o graba la habitación desde aquí.'); }
    if (!v.videoWidth) throw new Error('El archivo no contiene imágenes de vídeo.');
    v.pause();
    // los vídeos grabados en el navegador no traen la duración: se averigua saltando al final
    if (!isFinite(v.duration)) { const p = evento('durationchange', 8000).catch(() => { }); v.currentTime = 1e7; await p; await espera(150); }
    const dur = isFinite(v.duration) ? v.duration : v.currentTime;
    if (!(dur >= 4)) throw new Error('El vídeo es demasiado corto. Graba una vuelta entera, despacio.');
    const N = lim(Math.round(dur), 28, 40), por = lim(Math.round(3 * dur / N), 1, 4), ini = Math.min(.3, dur * .02), paso = (dur - 2 * ini) / N;
    const mide = medidor(), res = [];
    let fallos = 0;
    for (let i = 0; i < N; i++) {
      let mejor = null, libre = null;
      for (let j = 0; j < por; j++) {
        const f = (j + 0.5) / por, t = ini + (i + .15 + .7 * f) * paso;
        try { await va(t); } catch { if (++fallos > 6) throw new Error('No se ha podido leer el vídeo entero. Prueba a grabarlo otra vez.'); continue; }
        const med = mide(v), pts = med.brillo < 8 ? -1 : med.nitidez * (1 - .25 * Math.abs(2 * f - 1));
        if (pts >= 0 && (!mejor || pts > mejor.pts)) { const img = copia(v, libre); libre = mejor?.img || null; mejor = { img, pts, t: v.currentTime }; }
      }
      if (mejor) { res.push({ img: mejor.img, R: null, yaw: null, pitch: null, roll: null, t: mejor.t }); onFoto?.(res[res.length - 1]); }
      onProgreso && onProgreso((i + 1) / N);
    }
    if (res.length < 12) throw new Error('El vídeo se ve demasiado oscuro. Enciende la luz y grábalo otra vez.');
    return res;
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
