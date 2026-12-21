// Ventanas y orientación del puesto: con el móvil a la altura de los ojos, el trabajador da una
// vuelta sentado en su sitio. La orientación del móvil (giroscopio/brújula) dice hacia dónde
// apunta la cámara en cada imagen; en cada sector se reconoce si hay una ventana (MobileCLIP +
// luminosidad). Comparando con la dirección en la que mira la pantalla (toma "desde tu silla")
// sale el ángulo ventana–línea de visión: el RD 488/1997 (anexo 2.c) pide pantalla perpendicular
// a las ventanas, es decir, ventana a un lado; ni delante ni detrás.

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
export const wrap180 = a => ((a + 540) % 360) - 180;
export const wrap360 = a => ((a % 360) + 360) % 360;

// Dirección (rumbo, grados) hacia la que apunta la cámara trasera, a partir de alpha/beta/gamma
// (W3C DeviceOrientation, R = Rz(α)·Rx(β)·Ry(γ); la cámara mira hacia −z del dispositivo).
// Funciona con el móvil vertical (donde alpha sola falla). Si alpha es relativa (no brújula),
// el rumbo también lo es, pero es coherente durante la sesión, que es lo que necesitamos.
export function cameraHeading(alpha, beta, gamma) {
  if (alpha === null || alpha === undefined || beta === null || beta === undefined) return null;
  const a = rad(alpha), b = rad(beta), g = rad(gamma || 0);
  const vx = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const vy = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  if (Math.hypot(vx, vy) < 0.2) return null; // móvil casi horizontal: rumbo poco fiable
  return wrap360(deg(Math.atan2(vx, vy)));
}

// Media circular de rumbos con pesos
export function circMean(list) {
  let x = 0, y = 0, w = 0;
  for (const [h, p] of list) { x += p * Math.cos(rad(h)); y += p * Math.sin(rad(h)); w += p; }
  if (!w) return null;
  return { heading: wrap360(deg(Math.atan2(y, x))), spread: 1 - Math.hypot(x, y) / w };
}

// Cobertura de la vuelta en sectores de `step` grados
export class Vuelta {
  constructor(step = 30) { this.step = step; this.n = 360 / step; this.sect = new Array(this.n).fill(null); this.bins = new Set(); }
  idx(h) { return Math.floor(wrap360(h + this.step / 2) / this.step) % this.n; }
  add(h, sample) {
    this.bins.add(Math.floor(wrap360(h) / 15));
    const i = this.idx(h), cur = this.sect[i];
    // nos quedamos con la imagen más centrada en el sector
    const off = Math.abs(wrap180(h - i * this.step));
    if (!cur || off < cur.off) this.sect[i] = { ...sample, h, off };
  }
  cobertura() { return this.bins.size / 24; }
}

// Probabilidad de ventana en un sector a partir de CLIP y de la luz
export function pVentana(clip, luz) {
  const p = clip ? (clip.ventana_dia || 0) + (clip.balcon || 0) + 0.4 * (clip.ventana_cerrada || 0) : 0;
  const brillo = luz ? Math.min(0.25, luz.brillantes * 1.2) + (luz.cielo > 0.08 ? 0.1 : 0) : 0;
  return Math.min(1, p + brillo);
}

// Agrupa sectores contiguos con ventana y calcula su ángulo respecto a la pantalla
export function analizar(sectores, rumboPantalla, { umbral = 0.5 } = {}) {
  const sel = sectores.map((s, i) => s && s.p >= umbral ? i : -1).filter(i => i >= 0);
  if (!sel.length) return { ventanas: [], posicion: null };
  const n = sectores.length, grupos = [];
  const usado = new Set();
  for (const i of sel) {
    if (usado.has(i)) continue;
    const g = [i]; usado.add(i);
    for (let j = (i + 1) % n; sel.includes(j) && !usado.has(j); j = (j + 1) % n) { g.push(j); usado.add(j); }
    for (let j = (i - 1 + n) % n; sel.includes(j) && !usado.has(j); j = (j - 1 + n) % n) { g.unshift(j); usado.add(j); }
    grupos.push(g);
  }
  // un 'grupo' de más de 150° no es una ventana (imagen uniforme, poca luz…): se descarta
  const ventanas = grupos.filter(g => g.length * (360 / n) <= 150).map(g => {
    const m = circMean(g.map(i => [sectores[i].h, sectores[i].p]));
    const rel = rumboPantalla === null || rumboPantalla === undefined ? null : wrap180(m.heading - rumboPantalla);
    const abs = rel === null ? null : Math.abs(rel);
    const posicion = abs === null ? null : abs <= 45 ? 'delante' : abs >= 135 ? 'detras' : 'lateral';
    const lado = rel === null || posicion !== 'lateral' ? null : rel < 0 ? 'izquierda' : 'derecha';
    return { rumbo: Math.round(m.heading), angulo: rel === null ? null : Math.round(rel), posicion, lado, p: +Math.max(...g.map(i => sectores[i].p)).toFixed(2), anchura: g.length * (360 / n) };
  }).sort((a, b) => b.p - a.p);
  // la peor posición manda (delante > detrás > lateral)
  const orden = { delante: 3, detras: 2, lateral: 1 };
  const peor = ventanas.filter(v => v.posicion).sort((a, b) => orden[b.posicion] - orden[a.posicion])[0];
  return { ventanas, posicion: peor ? peor.posicion : null, dudoso: grupos.length > ventanas.length };
}

// Estadística de luz de una imagen pequeña: proporción de píxeles muy brillantes y de "cielo"
export function luzImagen(source, work = document.createElement('canvas')) {
  const SW = source.videoWidth || source.width, SH = source.videoHeight || source.height;
  const w = 96, h = Math.max(1, Math.round(96 * SH / SW));
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  let br = 0, sky = 0, sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2], y = 0.299 * r + 0.587 * gg + 0.114 * b;
    sum += y;
    if (y > 235) br++;
    if (b > 150 && b > r + 15 && b >= gg) sky++;
  }
  const n = d.length / 4;
  return { brillantes: br / n, cielo: sky / n, media: sum / n };
}
