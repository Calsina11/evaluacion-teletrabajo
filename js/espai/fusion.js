// Une los fotogramas en un solo mapa 3D: gravedad y suelo, escala real, forma de la sala, superficie, foto por encima y objetos.
// Módulo puro (sin DOM). Sale en los ejes del visor: metros, y hacia arriba, suelo en y = 0.
import { mm, tr, mv, azar } from './poses.js';

export const CLASES = ['otro', 'pared', 'suelo', 'techo', 'mesa', 'silla', 'sillon', 'sofa', 'pantalla', 'ordenador', 'tele', 'ventana', 'cortina', 'persiana', 'puerta', 'estanteria', 'armario', 'cajonera', 'lampara', 'luz_techo', 'planta', 'papelera', 'caja', 'radiador', 'ventilador', 'cama', 'cuadro', 'libros', 'alfombra', 'persona', 'escalera', 'bolsa', 'espejo', 'columna', 'cocina'];
const C = Object.fromEntries(CLASES.map((c, i) => [c, i]));
// Clases de ADE20K (150) → las nuestras
export const ADE = (() => {
  const t = new Uint8Array(150), pon = (c, ...n) => n.forEach(i => t[i] = C[c]);
  pon('pared', 0, 1, 25, 32, 48); pon('suelo', 3, 6, 11, 13, 29, 52); pon('techo', 5); pon('mesa', 15, 33, 45, 64, 70, 73, 77, 99); pon('silla', 19, 31, 69, 75, 110); pon('sillon', 30, 97); pon('sofa', 23); pon('pantalla', 141, 143); pon('ordenador', 74);
  pon('tele', 89, 130); pon('ventana', 2, 4, 8, 16); pon('cortina', 18); pon('persiana', 63, 86); pon('puerta', 14, 58); pon('estanteria', 24, 62); pon('armario', 10, 35, 55); pon('cajonera', 44); pon('lampara', 36, 134); pon('luz_techo', 82, 85); pon('planta', 17, 66, 72, 125, 135);
  pon('papelera', 112, 138, 111); pon('caja', 41); pon('radiador', 146); pon('ventilador', 139); pon('cama', 7, 117); pon('cuadro', 22, 43, 100, 144); pon('libros', 67); pon('alfombra', 28); pon('persona', 12); pon('escalera', 53, 59, 121); pon('bolsa', 115); pon('espejo', 27); pon('columna', 42); pon('cocina', 47, 50, 71, 107, 118, 124, 129, 133);
  return t;
})();
// Lo que se pixela siempre: pantallas, fotos, carteles, libros y personas
export const PRIVADO = new Set(['pantalla', 'ordenador', 'tele', 'cuadro', 'libros', 'persona', 'espejo'].map(c => C[c]));
const EN_PARED = new Set(['ventana', 'cortina', 'persiana', 'puerta', 'cuadro', 'espejo', 'radiador'].map(c => C[c]));

const cuantil = (a, q) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.max(0, Math.min(s.length - 1, Math.round(q * (s.length - 1))))]; };
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], pto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uni = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

// Nube ligera: un punto de cada `paso` con su normal, clase y fotograma
function nube(fotos, cams, f, paso) {
  const P = [], N = [], K = [], Q = [];
  fotos.forEach((F, i) => {
    const { pw, ph, prof, etiq } = F, c = cams[i], s = Math.exp(c.ls), e = pw / F.w, fx = f * e, R = c.R, pt = (x, y) => { const z = prof[y * pw + x] * s; return [(x + 0.5 - pw / 2) / fx * z, (y + 0.5 - ph / 2) / fx * z, z]; };
    for (let y = 4; y < ph - 5; y += paso) for (let x = 4; x < pw - 5; x += paso) {
      const z = prof[y * pw + x]; if (!(z > 0.05) || z * s > 12) continue; const p = pt(x, y), a = pt(x + 4, y), b = pt(x, y + 4), a2 = pt(x - 4, y), b2 = pt(x, y - 4);
      if (Math.abs(a[2] - a2[2]) > 0.25 * p[2] || Math.abs(b[2] - b2[2]) > 0.25 * p[2]) continue;
      let n = uni(cruz([a[0] - a2[0], a[1] - a2[1], a[2] - a2[2]], [b[0] - b2[0], b[1] - b2[1], b[2] - b2[2]])); if (pto(n, p) > 0) n = n.map(v => -v);
      const w = mv(R, p); P.push([w[0] + c.t[0], w[1] + c.t[1], w[2] + c.t[2]]); N.push(mv(R, n)); K.push(etiq[y * pw + x]); Q.push(i);
    }
  });
  return { P, N, K, Q };
}
// Dirección «arriba» a partir de superficies horizontales (suelo, mesas, techo) y de cómo se sujeta el móvil
function arriba(nb, cams) {
  const g = uni(cams.reduce((s, c) => [s[0] - c.R[1], s[1] - c.R[4], s[2] - c.R[7]], [0, 0, 0])), hor = [];
  nb.K.forEach((k, i) => { const s = k === C.suelo || k === C.alfombra ? 1 : k === C.mesa ? 0.7 : k === C.techo ? -1 : 0; if (s && pto(nb.N[i], g) * s > 0.55) hor.push([nb.N[i].map(v => v * Math.sign(s)), Math.abs(s)]); });
  // y las paredes: su normal es horizontal
  const par = nb.K.map((k, i) => k === C.pared || k === C.puerta || k === C.armario ? i : -1).filter(i => i >= 0 && Math.abs(pto(nb.N[i], g)) < 0.5);
  let u = g; if (hor.length + par.length < 150) return { u, seguro: false };
  for (let it = 0; it < 12; it++) { // mínimos cuadrados robustos
    const s = [0, 0, 0]; for (const [n, w] of hor) { const c = pto(n, u), p = w * Math.exp(-((1 - c) / 0.03)); for (let k = 0; k < 3; k++) s[k] += p * n[k]; }
    for (const i of par) { const c = pto(nb.N[i], u), p = 0.35 * Math.exp(-((c / 0.2) ** 2)); for (let k = 0; k < 3; k++) s[k] += p * (u[k] - c * nb.N[i][k] * 2); } u = uni(s);
  }
  return { u, seguro: hor.length > 80 };
}
// Altura con más superficie horizontal en una lista (moda)
function moda(v, ancho = 0.04) { if (!v.length) return null; const s = Float64Array.from(v).sort(); let m = 0, r = 0, j = 0; for (let i = 0; i < s.length; i++) { while (s[i] - s[j] > ancho) j++; if (i - j > m) { m = i - j; r = (s[i] + s[j]) / 2; } } return { v: r, n: m + 1 }; }

// Coloca el mapa: gravedad, suelo, escala, giro de la sala y paredes
export function situa(fotos, r, { medida = null, vertical = false } = {}) {
  let cams = r.cams.map(c => ({ ...c })); const f = r.f, paso = Math.max(3, Math.round(fotos[0].pw / 70)); let nb = nube(fotos, cams, f, paso);
  const { u, seguro } = vertical ? { u: [0, 1, 0], seguro: true } : arriba(nb, cams), ex = uni(cruz(Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], u)), ez = cruz(ex, u); let W = [...ex, ...u, ...ez]; // filas = ejes nuevos (x, arriba, z)
  const gira = (M, s, d) => { cams = cams.map(c => ({ R: mm(M, c.R), t: mv(M, c.t).map((v, k) => v * s + d[k]), ls: c.ls + Math.log(s) })); nb.P = nb.P.map(p => mv(M, p).map((v, k) => v * s + d[k])); nb.N = nb.N.map(n => mv(M, n)); };
  gira(W, 1, [0, 0, 0]);
  // suelo: la moda de los puntos «suelo» que miran hacia arriba; si no se ha visto, lo más bajo
  const hy = (cl, s) => nb.P.filter((p, i) => cl.includes(nb.K[i]) && nb.N[i][1] * s > 0.8).map(p => p[1]);
  const ysuelo = hy([C.suelo, C.alfombra], 1), ms = moda(ysuelo, 0.08), y0 = ms && ms.n > 25 ? cuantil(ysuelo.filter(y => Math.abs(y - ms.v) < 0.15), 0.5) : cuantil(nb.P.map(p => p[1]), 0.01), haySuelo = !!(ms && ms.n > 25);
  // escala: la medida conocida (mesa o folio), la puerta, o la del modelo de profundidad corregida por la focal
  // la escala del modelo se calibró a 518 px; con imágenes más pequeñas da distancias algo mayores (medido: 8 % a 420 px, 12 % a 364 px)
  const G = fotos[0], lado = Math.max(G.pw, G.ph), fe = f * 518 / Math.max(G.w, G.h), kModelo = fe / 598 * (1 - Math.max(0, 518 - lado) * 0.0008), mesas = hy([C.mesa], 1).map(y => y - y0), mt = moda(mesas.filter(y => y > 0.2), 0.05); let s = kModelo, fuente = 'modelo', error = 0.15;
  if (medida?.mesa && mt && mt.n > 15 && haySuelo) { const s1 = medida.mesa / mt.v; if (s1 / kModelo > 0.6 && s1 / kModelo < 1.6) { s = s1; fuente = 'mesa'; error = 0.06; } }
  else if (medida?.escala) { s = medida.escala; fuente = 'folio'; error = 0.06; }
  gira([1, 0, 0, 0, 1, 0, 0, 0, 1], s, [0, -y0 * s, 0]);
  // giro de la sala: las paredes y los cantos de los muebles son casi siempre perpendiculares
  const h = new Float64Array(180); nb.K.forEach((k, i) => { const n = nb.N[i], l = Math.hypot(n[0], n[2]); if (l < 0.85) return; const w = k === C.pared ? 1 : EN_PARED.has(k) || k === C.armario || k === C.estanteria ? 0.6 : 0.1; h[Math.floor((((Math.atan2(n[2], n[0]) * 180 / Math.PI) % 90 + 90) % 90) * 2)] += w; });
  let mj = 0, mv2 = -1; for (let i = 0; i < 180; i++) { let v = 0; for (let d = -9; d <= 9; d++) v += h[(i + d + 180) % 180] * (1 - Math.abs(d) / 10); if (v > mv2) { mv2 = v; mj = i; } }
  const a = (mj + 0.5) / 2 * Math.PI / 180, co = Math.cos(a), si = Math.sin(a); gira([co, 0, si, 0, 1, 0, -si, 0, co], 1, [0, 0, 0]);
  const cx = cuantil(cams.map(c => c.t[0]), 0.5), cz = cuantil(cams.map(c => c.t[2]), 0.5); gira([1, 0, 0, 0, 1, 0, 0, 0, 1], 1, [-cx, 0, -cz]);
  // paredes: en cada uno de los 4 sentidos, el plano vertical con más superficie de pared; si hay varios, el de más afuera con peso
  const lados = [[0, 1], [0, -1], [2, 1], [2, -1]].map(([k, s]) => {
    const v = [], w = []; nb.K.forEach((q, i) => { if ((q === C.pared || EN_PARED.has(q)) && nb.N[i][k] * s < -0.8) { const d = nb.P[i][k] * s; if (d > 0.3) { v.push(d); w.push(q === C.pared ? 1 : 0.5); } } });
    const lim = cuantil(nb.P.filter((_, i) => nb.K[i] !== C.ventana).map(p => p[k] * s), 0.985); if (v.length < 25) return { d: lim, visto: false };
    const b = new Float64Array(300); v.forEach((d, i) => { const j = Math.floor(d / 0.05); if (j < 300) b[j] += w[i]; }); const sua = i => (b[i - 2] || 0) * 0.5 + (b[i - 1] || 0) + b[i] + (b[i + 1] || 0) + (b[i + 2] || 0) * 0.5; let mx = 0; for (let i = 0; i < 300; i++) mx = Math.max(mx, sua(i));
    let j = 299; while (j > 0 && !(sua(j) > 0.35 * mx && sua(j) >= sua(j - 1))) j--; const d = cuantil(v.filter(x => Math.abs(x - (j + 0.5) * 0.05) < 0.15), 0.5); return { d: isFinite(d) ? d : lim, visto: true, n: v.length };
  });
  const [xp, xm, zp, zm] = lados.map(l => Math.max(0.5, l.d)), yt = nb.P.filter((p, i) => nb.K[i] === C.techo && nb.N[i][1] < -0.8).map(p => p[1]), mTecho = moda(yt, 0.12), alto = mTecho && mTecho.n > 25 && mTecho.v > 1.9 ? cuantil(yt.filter(y => Math.abs(y - mTecho.v) < 0.2), 0.5) : null;
  const poly = [[-xm, -zm], [xp, -zm], [xp, zp], [-xm, zp]], ancho = xp + xm, largo = zp + zm;
  return { cams, f, s, sala: { poly, ancho, largo, area: ancho * largo, alto, volumen: alto ? ancho * largo * alto : null, vistas: lados.map(l => l.visto) }, escala: { fuente, error, modelo: kModelo, mesaCruda: mt?.v ?? null }, seguro, haySuelo };
}

// ---------- Superficie ----------
// Paredes, suelo, techo y lo que cuelga de ellos se ajustan a su plano; el resto queda como lo ve la cámara.
function alisa(F, c, f, sala) {
  const { pw, ph, prof, etiq } = F, o = new Float32Array(pw * ph), s = Math.exp(c.ls), fx = f * pw / F.w, R = c.R, [a, , b] = sala.poly, x0 = a[0], z0 = a[1], x1 = b[0], z1 = b[1];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const k = y * pw + x; let z = prof[k] * s; if (!(z > 0.05)) continue; const e = etiq[k]; if (e === C.persona) continue; /* las personas no salen en el mapa */ const rx = (x + 0.5 - pw / 2) / fx, ry = (y + 0.5 - ph / 2) / fx, d = [R[0] * rx + R[1] * ry + R[2], R[3] * rx + R[4] * ry + R[5], R[6] * rx + R[7] * ry + R[8]];
    let zp = Infinity; if (d[0] > 1e-4) zp = Math.min(zp, (x1 - c.t[0]) / d[0]); else if (d[0] < -1e-4) zp = Math.min(zp, (x0 - c.t[0]) / d[0]); if (d[2] > 1e-4) zp = Math.min(zp, (z1 - c.t[2]) / d[2]); else if (d[2] < -1e-4) zp = Math.min(zp, (z0 - c.t[2]) / d[2]);
    const zs = d[1] < -1e-4 ? -c.t[1] / d[1] : Infinity, zt = sala.alto && d[1] > 1e-4 ? (sala.alto - c.t[1]) / d[1] : Infinity;
    if (e === C.ventana || e === C.espejo) z = Math.min(zp, zs, zt); // el cristal engaña a la profundidad: va en el plano de la pared
    else if (e === C.suelo || e === C.alfombra) { if (Math.abs(z / zs - 1) < 0.3) z = zs; }
    else if (e === C.techo) { if (Math.abs(z / zt - 1) < 0.3) z = zt; }
    else if (e === C.pared || EN_PARED.has(e)) { if (Math.abs(z / zp - 1) < 0.14) z = zp; }
    const tope = Math.min(zp, zs, zt); if (z > tope) { if (z > tope * 1.6 + 0.4 && e !== C.ventana) { continue; } z = tope; }
    o[k] = z;
  }
  return o;
}
export function superficie(fotos, sit, { maxVox = 5e6, progreso = () => { } } = {}) {
  const { cams, f, sala } = sit, [a, , b] = sala.poly, m = 0.18, x0 = a[0] - m, z0 = a[1] - m, y0 = -m, Lx = b[0] - a[0] + 2 * m, Lz = b[1] - a[1] + 2 * m, Ly = (sala.alto || 2.6) + 2 * m;
  const v = Math.max(0.025, Math.cbrt(Lx * Ly * Lz / maxVox)), nx = Math.ceil(Lx / v), ny = Math.ceil(Ly / v), nz = Math.ceil(Lz / v), N = nx * ny * nz, T = Math.max(0.1, 3.5 * v);
  const D = new Float32Array(N), W = new Float32Array(N), L = new Uint8Array(N), V = new Float32Array(N), Z = fotos.map((F, i) => alisa(F, cams[i], f, sala));
  fotos.forEach((F, i) => {
    const { pw, ph, etiq } = F, z = Z[i], c = cams[i], R = c.R, fx = f * pw / F.w, w0 = new Float32Array(pw * ph); // peso: menos lejos, nada en los bordes
    for (let y = 2; y < ph - 2; y++) for (let x = 2; x < pw - 2; x++) { const k = y * pw + x, q = z[k]; if (!q) continue; const dx = Math.abs(z[k + 2] - z[k - 2]), dy = Math.abs(z[k + 2 * pw] - z[k - 2 * pw]), g = Math.max(dx, dy) / q; w0[k] = g > 0.12 ? 0 : (1 - g / 0.14) / (0.4 + q * q) * Math.min(1, (Math.min(x, pw - x, y, ph - y)) / 14); }
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const wy = y0 + (j + 0.5) * v - c.t[1], wz = z0 + (k + 0.5) * v - c.t[2]; let wx = x0 + 0.5 * v - c.t[0];
      let X = R[0] * wx + R[3] * wy + R[6] * wz, Y = R[1] * wx + R[4] * wy + R[7] * wz, Zc = R[2] * wx + R[5] * wy + R[8] * wz, o = (k * ny + j) * nx; const ax = R[0] * v, ay = R[1] * v, az = R[2] * v;
      for (let q = 0; q < nx; q++, o++, X += ax, Y += ay, Zc += az) {
        if (Zc < 0.15) continue; const u = X / Zc * fx + pw / 2, t = Y / Zc * fx + ph / 2; if (u < 0 || t < 0 || u >= pw || t >= ph) continue; const p = (t | 0) * pw + (u | 0), w = w0[p]; if (!w) continue;
        const s = z[p] - Zc; if (s < -T) continue; const d = s > T ? 1 : s / T, n = W[o] + w; D[o] = (D[o] * W[o] + d * w) / n; W[o] = n;
        if (s < T) { const e = etiq[p], q2 = w * (1 - Math.abs(d) * 0.6); if (L[o] === e) V[o] += q2; else if (V[o] > q2) V[o] -= q2; else { L[o] = e; V[o] = q2 - V[o]; } }
      }
    }
    progreso((i + 1) / fotos.length);
  });
  // «surface nets»: un vértice por cubo que cruza la superficie
  const id = new Int32Array(N).fill(-1), pos = [], et = [], es = [], sx = 1, sy = nx, sz = nx * ny, esq = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy], ar = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], min = 0.02;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = k * sz + j * sy + i; let neg = 0, ok = true; for (let q = 0; q < 8; q++) { const p = o + esq[q]; if (W[p] < min) { ok = false; break; } if (D[p] < 0) neg++; } if (!ok || !neg || neg === 8) continue;
    let X = 0, Y = 0, Zz = 0, n = 0; for (const [p, q] of ar) { const a = D[o + esq[p]], b = D[o + esq[q]]; if ((a < 0) === (b < 0)) continue; const t = a / (a - b); X += (p & 1) + ((q & 1) - (p & 1)) * t; Y += (p >> 1 & 1) + ((q >> 1 & 1) - (p >> 1 & 1)) * t; Zz += (p >> 2) + ((q >> 2) - (p >> 2)) * t; n++; }
    let me = 0, mv = 0; for (let q = 0; q < 8; q++) { const p = o + esq[q]; if (Math.abs(D[p]) < 0.9 && V[p] > mv) { mv = V[p]; me = L[p]; } }
    id[o] = et.length; pos.push(x0 + (i + 0.5 + X / n) * v, y0 + (j + 0.5 + Y / n) * v, z0 + (k + 0.5 + Zz / n) * v); et.push(me); es.push(o);
  }
  const tri = [], cara = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? tri.push(a, b, c, a, c, d) : tri.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = k * sz + j * sy + i; if (W[o] < min) continue; const n = D[o] < 0;
    if (W[o + sx] >= min && n !== D[o + sx] < 0) cara(id[o - sy - sz], id[o - sz], id[o], id[o - sy], n);
    if (W[o + sy] >= min && n !== D[o + sy] < 0) cara(id[o - sx - sz], id[o - sx], id[o], id[o - sz], n);
    if (W[o + sz] >= min && n !== D[o + sz] < 0) cara(id[o - sx - sy], id[o - sy], id[o], id[o - sx], n);
  }
  return limpia({ pos: Float32Array.from(pos), etiq: Uint8Array.from(et), idx: Uint32Array.from(tri), v, Z });
}
// Quita los trocitos que flotan y suaviza (Taubin) lo que no es plano
function limpia(M) {
  const n = M.etiq.length, uf = new Uint32Array(n); for (let i = 0; i < n; i++) uf[i] = i; const r = i => { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; };
  for (let t = 0; t < M.idx.length; t += 3) { const a = r(M.idx[t]); uf[r(M.idx[t + 1])] = a; uf[r(M.idx[t + 2])] = r(a); }
  const c = new Uint32Array(n); for (let i = 0; i < n; i++) c[r(i)]++; const minimo = 0.03 / (M.v * M.v), mapa = new Int32Array(n).fill(-1); let k = 0;
  for (let i = 0; i < n; i++) if (c[r(i)] >= minimo) mapa[i] = k++;
  const pos = new Float32Array(k * 3), etiq = new Uint8Array(k); for (let i = 0; i < n; i++) if (mapa[i] >= 0) { etiq[mapa[i]] = M.etiq[i]; for (let q = 0; q < 3; q++) pos[mapa[i] * 3 + q] = M.pos[i * 3 + q]; }
  const idx = M.idx.filter((_, t) => mapa[M.idx[t - t % 3]] >= 0).map(i => mapa[i]), s = new Float32Array(k * 3), g = new Uint16Array(k);
  for (const l of [0.5, -0.53, 0.5, -0.53, 0.5, -0.53]) {
    s.fill(0); g.fill(0); for (let t = 0; t < idx.length; t += 3) for (let q = 0; q < 3; q++) { const a = idx[t + q], b = idx[t + (q + 1) % 3]; g[a]++; g[b]++; for (let d = 0; d < 3; d++) { s[a * 3 + d] += pos[b * 3 + d]; s[b * 3 + d] += pos[a * 3 + d]; } }
    for (let i = 0; i < k; i++) if (g[i]) for (let d = 0; d < 3; d++) pos[i * 3 + d] += l * (s[i * 3 + d] / g[i] - pos[i * 3 + d]);
  }
  return { ...M, pos, etiq, idx };
}
// Foto por encima: a cada triángulo le toca el fotograma que mejor lo ve. Devuelve vértices duplicados con uv de un atlas en rejilla.
export function viste(M, fotos, sit, { nitidez = null } = {}) {
  const { cams, f } = sit, { pos, idx, etiq, Z } = M, nt = idx.length / 3, n = pos.length / 3, nf = fotos.length, col = Math.ceil(Math.sqrt(nf * fotos[0].h / fotos[0].w)), fil = Math.ceil(nf / col);
  const best = new Int16Array(nt).fill(-1), sc = new Float32Array(nt), pr = new Float32Array(n * 3);
  const nor = new Float32Array(nt * 3); for (let t = 0; t < nt; t++) { const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3], u = uni(cruz([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]])); nor.set(u, t * 3); }
  const proy = i => { const F = fotos[i], c = cams[i], R = c.R, fx = f * F.pw / F.w; for (let k = 0; k < n; k++) { const x = pos[k * 3] - c.t[0], y = pos[k * 3 + 1] - c.t[1], w = pos[k * 3 + 2] - c.t[2], z = R[2] * x + R[5] * y + R[8] * w; pr[k * 3 + 2] = z; if (z > 0.1) { pr[k * 3] = (R[0] * x + R[3] * y + R[6] * w) / z * fx + F.pw / 2; pr[k * 3 + 1] = (R[1] * x + R[4] * y + R[7] * w) / z * fx + F.ph / 2; } } };
  const nota = new Float32Array(nt * nf); // puntuación de cada vista; luego se suaviza entre vecinos para que haya pocas costuras
  for (let i = 0; i < nf; i++) {
    proy(i); const { pw, ph, etiq: E } = fotos[i], z = Z[i], c = cams[i], nit = nitidez ? nitidez[i] : 1;
    for (let t = 0; t < nt; t++) {
      let x = 0, y = 0, q = 0, ok = true; for (let k = 0; k < 3; k++) { const p = idx[t * 3 + k] * 3, u = pr[p], w = pr[p + 1]; if (pr[p + 2] < 0.15 || u < 2 || w < 2 || u > pw - 3 || w > ph - 3) { ok = false; break; } x += u / 3; y += w / 3; q += pr[p + 2] / 3; } if (!ok) continue;
      const p = (y | 0) * pw + (x | 0), d = z[p]; if (d && q > d + 0.08 + 0.05 * q) continue; const a = idx[t * 3] * 3, vx = c.t[0] - pos[a], vy = c.t[1] - pos[a + 1], vz = c.t[2] - pos[a + 2], l = Math.hypot(vx, vy, vz), cs = Math.abs(nor[t * 3] * vx + nor[t * 3 + 1] * vy + nor[t * 3 + 2] * vz) / l;
      const cen = 1 - 0.5 * Math.hypot(x / pw - 0.5, y / ph - 0.5); nota[t * nf + i] = nit * cen * (0.15 + cs) / (0.5 + l) * (E[p] === etiq[idx[t * 3]] ? 1.4 : 1) * (d && Math.abs(d - q) < 0.06 + 0.03 * q ? 1.2 : 0.8);
    }
  }
  let vn = new Float32Array(n * nf); const cu = new Uint16Array(n); for (let it = 0; it < 5; it++) { vn.fill(0); cu.fill(0); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const p = idx[t * 3 + k]; cu[p]++; for (let i = 0; i < nf; i++) vn[p * nf + i] += nota[t * nf + i]; } for (let t = 0; t < nt; t++) for (let i = 0; i < nf; i++) if (nota[t * nf + i] > 0) { let s = 0; for (let k = 0; k < 3; k++) { const p = idx[t * 3 + k]; s += vn[p * nf + i] / cu[p]; } nota[t * nf + i] = 0.3 * nota[t * nf + i] + 0.7 * s / 3; } }
  for (let t = 0; t < nt; t++) for (let i = 0; i < nf; i++) if (nota[t * nf + i] > sc[t]) { sc[t] = nota[t * nf + i]; best[t] = i; }
  // vértices nuevos por (vértice, fotograma)
  const mapa = new Map(), P = [], UV = [], E = [], I = new Uint32Array(nt * 3); let nI = 0;
  const us = fotos.map((F, i) => { proy(i); return i; });
  const listas = us.map(() => []); for (let t = 0; t < nt; t++) if (best[t] >= 0) listas[best[t]].push(t);
  for (const i of us) { proy(i); mapa.clear(); const F = fotos[i], cx = i % col, cy = Math.floor(i / col); for (const t of listas[i]) for (let k = 0; k < 3; k++) { const p = idx[t * 3 + k]; let q = mapa.get(p); if (q === undefined) { q = E.length; mapa.set(p, q); P.push(pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2]); UV.push((cx + pr[p * 3] / F.pw) / col, 1 - (cy + pr[p * 3 + 1] / F.ph) / fil); E.push(etiq[p]); } I[nI++] = q; } }
  return { pos: Float32Array.from(P), uv: Float32Array.from(UV), etiq: Uint8Array.from(E), idx: I.slice(0, nI), atlas: { col, fil }, clases: CLASES };
}
