// Luxómetro aproximado con la cámara trasera enfocando un folio blanco.
// El navegador no da acceso al sensor de luz ambiente, así que se usa la ecuación del
// exposímetro de luz reflejada: L = K·N² / (t·S) para el gris medio (18 %).
// Luminancia del folio Lp = L·(Ylin/0.18); iluminancia E = π·Lp / ρ (ρ ≈ 0,8).
// Solo funciona si el navegador informa del tiempo de exposición y la ISO (Chrome en Android
// suele hacerlo). Si no, se pide el valor de un luxómetro o de una app nativa.

const CAL_KEY = 'tt-cal-luz';
const K = 12.5, N = 1.8, RHO = 0.8;

export function getFactor() {
  const v = parseFloat(localStorage.getItem(CAL_KEY));
  return Number.isFinite(v) && v > 0 ? v : 1;
}
export function setFactor(v) { localStorage.setItem(CAL_KEY, String(v)); }
export function isCalibrated() { return localStorage.getItem(CAL_KEY) !== null; }

const srgbToLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export class LightMeter {
  constructor(video, canvas) { this.video = video; this.canvas = canvas; }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.track = this.stream.getVideoTracks()[0];
  }

  exposureInfo() {
    const s = this.track && this.track.getSettings ? this.track.getSettings() : {};
    // Chrome expresa exposureTime en unidades de 100 µs
    const t = s.exposureTime ? s.exposureTime / 10000 : null;
    const iso = s.iso || null;
    return { t, iso, available: !!(t && iso) };
  }

  // Luminancia relativa lineal media del centro de la imagen (donde va el folio)
  // y fracción de píxeles saturados (sombra/folio fuera de cuadro se detecta por dispersión).
  sample() {
    const v = this.video, c = this.canvas;
    const w = 160, h = Math.round(160 * v.videoHeight / v.videoWidth) || 120;
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, w, h);
    const x0 = Math.round(w * 0.3), y0 = Math.round(h * 0.3), ww = Math.round(w * 0.4), hh = Math.round(h * 0.4);
    const d = g.getImageData(x0, y0, ww, hh).data;
    let sum = 0, sum2 = 0, sat = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.2126 * srgbToLin(d[i] / 255) + 0.7152 * srgbToLin(d[i + 1] / 255) + 0.0722 * srgbToLin(d[i + 2] / 255);
      sum += y; sum2 += y * y; n++;
      if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) sat++;
    }
    const mean = sum / n;
    const sd = Math.sqrt(Math.max(sum2 / n - mean * mean, 0));
    return { mean, cv: sd / (mean || 1), saturated: sat / n };
  }

  read() {
    const s = this.sample();
    const ex = this.exposureInfo();
    let lux = null;
    if (ex.available) {
      const lMid = (K * N * N) / (ex.t * ex.iso);
      const lp = lMid * (s.mean / 0.18);
      lux = (Math.PI * lp / RHO) * getFactor();
    }
    const warnings = [];
    if (s.cv > 0.35) warnings.push('La zona central no es uniforme: puede haber una sombra o el folio no ocupa el recuadro.');
    if (s.saturated > 0.2) warnings.push('La imagen está saturada (brillo excesivo). Aleja un poco el móvil.');
    if (s.mean < 0.03) warnings.push('La imagen es muy oscura. Comprueba que enfocas el folio.');
    return { lux, exposure: ex, warnings, raw: s };
  }

  stop() { this.stream && this.stream.getTracks().forEach(t => t.stop()); }
}

// Iluminancia a partir de la luminancia lineal media de un folio blanco y la exposición de la pista de vídeo
export function luxFromTrack(meanLin, track) {
  const st = track && track.getSettings ? track.getSettings() : {};
  const t = st.exposureTime ? st.exposureTime / 10000 : null, iso = st.iso || null;
  if (!t || !iso) return null;
  const lMid = (K * N * N) / (t * iso);
  return (Math.PI * lMid * (meanLin / 0.18) / RHO) * getFactor();
}
export function meanLinInQuad(source, corners, work = document.createElement('canvas')) {
  const W = source.videoWidth || source.naturalWidth || source.width, H = source.videoHeight || source.naturalHeight || source.height;
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
  const cx = xs.reduce((a, b) => a + b) / 4, cy = ys.reduce((a, b) => a + b) / 4;
  const bw = (Math.max(...xs) - Math.min(...xs)) * 0.4, bh = (Math.max(...ys) - Math.min(...ys)) * 0.4;
  work.width = 64; work.height = 64;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, cx - bw / 2, cy - bh / 2, bw, bh, 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.2126 * srgbToLin(d[i] / 255) + 0.7152 * srgbToLin(d[i + 1] / 255) + 0.0722 * srgbToLin(d[i + 2] / 255);
  return s / (d.length / 4);
}
