// Dónde estaba el móvil en cada fotograma, a partir de las propias imágenes (sin instalar nada y sin sensores especiales).
// 1) puntos característicos en cada imagen, 2) parejas entre imágenes, 3) con la profundidad estimada, posición relativa por
// RANSAC, 4) ajuste conjunto de todas las posiciones, la escala de profundidad de cada imagen y la focal.
// Ejes internos: x derecha, y abajo, z hacia delante. Módulo puro (sin DOM): se usa en el worker y en las pruebas con node.

// ---------- Matemáticas pequeñas ----------
export const mm = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
export const tr = A => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
export const mv = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
export function expo(w) { // vector de giro → matriz
  const t = Math.hypot(w[0], w[1], w[2]); if (t < 1e-9) return [1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1];
  const x = w[0] / t, y = w[1] / t, z = w[2] / t, c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}
export function loga(R) { // matriz → vector de giro
  const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), t = Math.acos(c), v = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
  if (t < 1e-6) return v.map(x => x / 2);
  if (Math.PI - t < 1e-3) { const d = [R[0], R[4], R[8]].map(x => Math.sqrt(Math.max(0, (x + 1) / 2))); return [d[0] * (v[0] < 0 ? -1 : 1) * t, d[1] * (v[1] < 0 ? -1 : 1) * t, d[2] * (v[2] < 0 ? -1 : 1) * t]; }
  const k = t / (2 * Math.sin(t)); return v.map(x => x * k);
}
// Giro que mejor lleva los vectores a_i sobre b_i (Horn): autovector mayor de una matriz 4×4
function horn(S) {
  const [a, b, c, d, e, f, g, h, i] = S; // S = Σ a·bᵀ
  const N = [a + e + i, f - h, g - c, b - d, f - h, a - e - i, b + d, g + c, g - c, b + d, e - a - i, f + h, b - d, g + c, f + h, i - a - e];
  const V = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let it = 0; it < 12; it++) { // Jacobi
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
      const x = N[p * 4 + q]; off += x * x; if (Math.abs(x) < 1e-14) continue;
      const th = (N[q * 4 + q] - N[p * 4 + p]) / (2 * x), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), co = 1 / Math.sqrt(t * t + 1), s = t * co;
      for (let k = 0; k < 4; k++) { const u = N[k * 4 + p], v = N[k * 4 + q]; N[k * 4 + p] = co * u - s * v; N[k * 4 + q] = s * u + co * v; }
      for (let k = 0; k < 4; k++) { const u = N[p * 4 + k], v = N[q * 4 + k]; N[p * 4 + k] = co * u - s * v; N[q * 4 + k] = s * u + co * v; }
      for (let k = 0; k < 4; k++) { const u = V[k * 4 + p], v = V[k * 4 + q]; V[k * 4 + p] = co * u - s * v; V[k * 4 + q] = s * u + co * v; }
    }
    if (off < 1e-18) break;
  }
  let m = 0; for (let k = 1; k < 4; k++) if (N[k * 5] > N[m * 5]) m = k;
  const w = V[m], x = V[4 + m], y = V[8 + m], z = V[12 + m];
  return [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z];
}
// Semejanza b ≈ s·R·a + t
function semejanza(A, B, ids) {
  const ca = [0, 0, 0], cb = [0, 0, 0], n = ids.length; for (const i of ids) for (let k = 0; k < 3; k++) { ca[k] += A[i * 3 + k] / n; cb[k] += B[i * 3 + k] / n; }
  const S = new Array(9).fill(0); let na = 0, nb = 0;
  for (const i of ids) { const a = [0, 1, 2].map(k => A[i * 3 + k] - ca[k]), b = [0, 1, 2].map(k => B[i * 3 + k] - cb[k]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r * 3 + c] += a[r] * b[c]; na += a[0] ** 2 + a[1] ** 2 + a[2] ** 2; nb += b[0] ** 2 + b[1] ** 2 + b[2] ** 2; }
  if (na < 1e-6 || nb < 1e-6) return null;
  const R = horn(S), s = Math.sqrt(nb / na), q = mv(R, ca); return { R, s, t: [0, 1, 2].map(k => cb[k] - s * q[k]) };
}
export function azar(sem = 7) { let s = sem >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Puntos característicos (esquinas + descriptor binario girado) ----------
const PAT = (() => { const r = azar(11), g = () => { let v; do v = (r() + r() + r() + r() - 2) * 13; while (Math.abs(v) > 13); return v; }, p = new Float32Array(256 * 4); for (let i = 0; i < p.length; i++) p[i] = g(); return p; })();
function reduce2(g, w, h, W, H) { // reducción por áreas (bilineal con media)
  const o = new Uint8Array(W * H), sx = w / W, sy = h / H;
  for (let y = 0; y < H; y++) { const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.min(h, Math.round((y + 1) * sy))); for (let x = 0; x < W; x++) { const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.min(w, Math.round((x + 1) * sx))); let s = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += g[j * w + i]; o[y * W + x] = s / ((y1 - y0) * (x1 - x0)); } }
  return o;
}
function suaviza(g, w, h) { // 5×5 [1 4 6 4 1]
  const a = new Uint16Array(w * h), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 2; x < w - 2; x++) { const k = y * w + x; a[k] = g[k - 2] + 4 * g[k - 1] + 6 * g[k] + 4 * g[k + 1] + g[k + 2]; }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const k = y * w + x; o[k] = (a[k - 2 * w] + 4 * a[k - w] + 6 * a[k] + 4 * a[k + w] + a[k + 2 * w]) >> 8; }
  return o;
}
export function puntos(gris, w, h, max = 1100) {
  const X = [], Y = [], D = [], niveles = 4, f = 1.35; let W = w, H = h, g = gris, grueso = 0;
  for (let n = 0; n < niveles; n++) {
    if (n === 2) grueso = X.length;
    if (n) { const e = Math.pow(f, n); W = Math.round(w / e); H = Math.round(h / e); g = reduce2(gris, w, h, W, H); }
    const s = suaviza(g, W, H), N = W * H, xx = new Float32Array(N), yy = new Float32Array(N), xy = new Float32Array(N), B = 18;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x, dx = s[k + 1] - s[k - 1], dy = s[k + W] - s[k - W]; xx[k] = dx * dx; yy[k] = dy * dy; xy[k] = dx * dy; }
    const caja = a => { const t = new Float32Array(N), o = new Float32Array(N), r = 2; for (let y = 0; y < H; y++) { let q = 0; for (let x = 0; x < W; x++) { q += a[y * W + x]; if (x > 2 * r) q -= a[y * W + x - 2 * r - 1]; if (x >= 2 * r) t[y * W + x - r] = q; } } for (let x = 0; x < W; x++) { let q = 0; for (let y = 0; y < H; y++) { q += t[y * W + x]; if (y > 2 * r) q -= t[(y - 2 * r - 1) * W + x]; if (y >= 2 * r) o[(y - r) * W + x] = q; } } return o; };
    const a = caja(xx), b = caja(yy), c = caja(xy), res = new Float32Array(N);
    for (let k = 0; k < N; k++) { const m = (a[k] + b[k]) / 2, d = (a[k] - b[k]) / 2; res[k] = m - Math.sqrt(d * d + c[k] * c[k]); }
    // los mejores de cada celda, para cubrir toda la imagen
    const cel = 28, cw = Math.ceil(W / cel), chh = Math.ceil(H / cel), cupo = max * Math.pow(1 / (f * f), n) * (1 - 1 / (f * f)) / (1 - Math.pow(1 / (f * f), niveles)), porCel = Math.max(2, Math.ceil(1.6 * cupo / (cw * chh))), todos = [];
    for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) {
      const l = [];
      for (let y = Math.max(B, cy * cel); y < Math.min(H - B, (cy + 1) * cel); y++) for (let x = Math.max(B, cx * cel); x < Math.min(W - B, (cx + 1) * cel); x++) { const k = y * W + x, v = res[k]; if (v < 250) continue; if (v >= res[k - 1] && v > res[k + 1] && v >= res[k - W] && v > res[k + W] && v >= res[k - W - 1] && v > res[k + W + 1] && v >= res[k - W + 1] && v > res[k + W - 1]) l.push([v, x, y]); }
      l.sort((p, q) => q[0] - p[0]); todos.push(...l.slice(0, porCel));
    }
    todos.sort((p, q) => q[0] - p[0]); todos.length = Math.min(todos.length, Math.round(cupo));
    for (const [, x, y] of todos) {
      let mx = 0, my = 0; for (let j = -13; j <= 13; j++) { const l = Math.floor(Math.sqrt(169 - j * j)); for (let i = -l; i <= l; i++) { const v = s[(y + j) * W + x + i]; mx += i * v; my += j * v; } }
      const an = Math.atan2(my, mx), co = Math.cos(an), si = Math.sin(an), d = new Uint32Array(8);
      for (let q = 0; q < 256; q++) { const p = q * 4, x1 = Math.round(PAT[p] * co - PAT[p + 1] * si), y1 = Math.round(PAT[p] * si + PAT[p + 1] * co), x2 = Math.round(PAT[p + 2] * co - PAT[p + 3] * si), y2 = Math.round(PAT[p + 2] * si + PAT[p + 3] * co); const L = 17; if (s[(y + Math.max(-L, Math.min(L, y1))) * W + x + Math.max(-L, Math.min(L, x1))] < s[(y + Math.max(-L, Math.min(L, y2))) * W + x + Math.max(-L, Math.min(L, x2))]) d[q >> 5] |= 1 << (q & 31); }
      X.push((x + 0.5) * w / W); Y.push((y + 0.5) * h / H); D.push(d);
    }
  }
  const n = X.length, desc = new Uint32Array(n * 8); D.forEach((d, i) => desc.set(d, i * 8));
  return { n, x: Float32Array.from(X), y: Float32Array.from(Y), desc, grueso };
}
const bits = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
// Comprobación rápida: ¿se parecen dos imágenes? Solo con los puntos de las escalas grandes
const parte = p => p.parte ||= { n: p.n - p.grueso, desc: p.desc.subarray(p.grueso * 8) };
const parecidas = (a, b) => empareja(parte(a), parte(b), 58, 0.8).length / 2;
export function empareja(a, b, tope = 70, razon = 0.86) {
  const n = a.n, m = b.n, A = a.desc, B = b.desc, mb = new Int32Array(m).fill(-1), db = new Uint16Array(m).fill(999), ia = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let d1 = 999, d2 = 999, k = -1; const o = i * 8;
    for (let j = 0; j < m; j++) { const p = j * 8; let d = bits(A[o] ^ B[p]) + bits(A[o + 1] ^ B[p + 1]) + bits(A[o + 2] ^ B[p + 2]); if (d > 40 && d >= d2) continue; d += bits(A[o + 3] ^ B[p + 3]) + bits(A[o + 4] ^ B[p + 4]) + bits(A[o + 5] ^ B[p + 5]) + bits(A[o + 6] ^ B[p + 6]) + bits(A[o + 7] ^ B[p + 7]); if (d < d1) { d2 = d1; d1 = d; k = j; } else if (d < d2) d2 = d; if (d < db[j]) { db[j] = d; mb[j] = i; } }
    if (d1 <= tope && d1 < razon * d2) ia[i] = k;
  }
  const r = []; for (let i = 0; i < n; i++) if (ia[i] >= 0 && mb[ia[i]] === i) r.push(i, ia[i]);
  return r;
}

// ---------- Posición relativa entre dos fotogramas ----------
// F = { w, h, pt:{x,y,n,desc}, z: profundidad de cada punto (0 = no vale) }
const rayo = (F, f, i, z, o, k) => { o[k] = (F.pt.x[i] - F.w / 2) / f * z; o[k + 1] = (F.pt.y[i] - F.h / 2) / f * z; o[k + 2] = z; };
export function relativa(Fa, Fb, par, f, { Rab = null, rnd = azar(3), pix = 9, minimo = 16 } = {}) {
  const ids = []; for (let k = 0; k < par.length; k += 2) if (Fa.z[par[k]] > 0 && Fb.z[par[k + 1]] > 0) ids.push(k);
  const n = ids.length; if (n < minimo) return null;
  const A = new Float64Array(n * 3), B = new Float64Array(n * 3), U = new Float64Array(n * 4);
  ids.forEach((k, i) => { rayo(Fa, f, par[k], Fa.z[par[k]], A, i * 3); rayo(Fb, f, par[k + 1], Fb.z[par[k + 1]], B, i * 3); U[i * 4] = Fb.pt.x[par[k + 1]] - Fb.w / 2; U[i * 4 + 1] = Fb.pt.y[par[k + 1]] - Fb.h / 2; U[i * 4 + 2] = Fa.pt.x[par[k]] - Fa.w / 2; U[i * 4 + 3] = Fa.pt.y[par[k]] - Fa.h / 2; });
  const cuenta = (T, lista) => {
    const { R, s, t } = T; let c = 0; if (lista) lista.length = 0; const p2 = pix * pix;
    for (let i = 0; i < n; i++) {
      const a = A[i * 3], b = A[i * 3 + 1], z = A[i * 3 + 2], X = s * (R[0] * a + R[1] * b + R[2] * z) + t[0], Y = s * (R[3] * a + R[4] * b + R[5] * z) + t[1], Z = s * (R[6] * a + R[7] * b + R[8] * z) + t[2];
      if (Z < 0.05) continue; const ex = f * X / Z - U[i * 4], ey = f * Y / Z - U[i * 4 + 1], e = ex * ex + ey * ey; if (e > p2) continue;
      // y al revés: de b hacia a
      const x = B[i * 3] - t[0], y = B[i * 3 + 1] - t[1], w = B[i * 3 + 2] - t[2], P = (R[0] * x + R[3] * y + R[6] * w) / s, Q = (R[1] * x + R[4] * y + R[7] * w) / s, S = (R[2] * x + R[5] * y + R[8] * w) / s;
      if (S < 0.05) continue; const gx = f * P / S - U[i * 4 + 2], gy = f * Q / S - U[i * 4 + 3], g = gx * gx + gy * gy; if (g > p2) continue;
      if (Math.abs(Math.log(Z / B[i * 3 + 2])) > 0.35) continue;
      c += 2 - (e + g) / p2 / 2; if (lista) lista.push(i);
    }
    return c;
  };
  let mejor = null, mc = 0; const N = Math.min(500, 60 + n * 6);
  for (let it = 0; it < N; it++) {
    const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n), k = Math.floor(rnd() * n); if (i === j || j === k || i === k) continue;
    const T = semejanza(A, B, [i, j, k]); if (!T || T.s < 0.5 || T.s > 2) continue;
    if (Rab) { const e = loga(mm(T.R, tr(Rab))); if (Math.hypot(...e) > 0.25) continue; }
    const c = cuenta(T); if (c > mc) { mc = c; mejor = T; }
  }
  if (!mejor) return null; const L = []; cuenta(mejor, L);
  for (let it = 0; it < 4 && L.length >= 6; it++) { const T = semejanza(A, B, L), c = T ? cuenta(T) : 0; if (c <= mc) break; mc = c; mejor = T; cuenta(mejor, L); }
  if (L.length < minimo) return null;
  // cuántas celdas de la imagen cubren: evita aceptar parejas concentradas en un solo objeto
  const cel = new Set(L.map(i => Math.floor(U[i * 4] / 60) * 100 + Math.floor(U[i * 4 + 1] / 60)));
  return { ...mejor, n: L.length, total: n, celdas: cel.size, inl: L.map(i => ids[i]) };
}

// ---------- Ajuste conjunto ----------
// cams[i] = {R (cámara→mundo), t, ls (log escala de la profundidad)} · aristas = [{i, j, par, inl}]
function choles(H, g, n) { // resuelve H·x = g (H simétrica, se modifica)
  for (let j = 0; j < n; j++) {
    let d = H[j * n + j]; for (let k = 0; k < j; k++) d -= H[j * n + k] ** 2; if (d <= 1e-12) return null; d = Math.sqrt(d); H[j * n + j] = d;
    for (let i = j + 1; i < n; i++) { let s = H[i * n + j]; const a = i * n, b = j * n; for (let k = 0; k < j; k++) s -= H[a + k] * H[b + k]; H[a + j] = s / d; }
  }
  const x = Float64Array.from(g); for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= H[i * n + k] * x[k]; x[i] /= H[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= H[k * n + i] * x[k]; x[i] /= H[i * n + i]; }
  return x;
}
export function ajusta(Fs, cams, aristas, f0, { iter = 25, giros = null, focal = true, sigPix = 2, sigZ = 0.1, sigD = 0.07, fPrior = f0, sigF = 0.12 } = {}) {
  const n = cams.length, D = n * 7 + 1; let f = f0, lam = 1e-3;
  const obs = []; for (const e of aristas) { const paso = Math.max(1, Math.floor(e.inl.length / 90)); for (let q = 0; q < e.inl.length; q += paso) { const k = e.inl[q]; obs.push([e.i, e.j, e.par[k], e.par[k + 1]], [e.j, e.i, e.par[k + 1], e.par[k]]); } }
  const coste = (C, f, H, g) => {
    let E = 0; const J = [new Float64Array(15), new Float64Array(15), new Float64Array(15)], ix = new Int32Array(15);
    for (const [i, j, pi, pj] of obs) {
      const Fi = Fs[i], Fj = Fs[j], a = C[i], b = C[j], s = Math.exp(a.ls), z = Fi.z[pi] * s, xi = (Fi.pt.x[pi] - Fi.w / 2) / f * z, yi = (Fi.pt.y[pi] - Fi.h / 2) / f * z, R = a.R, Q = b.R;
      const wx = R[0] * xi + R[1] * yi + R[2] * z, wy = R[3] * xi + R[4] * yi + R[5] * z, wz = R[6] * xi + R[7] * yi + R[8] * z;
      const vx = wx + a.t[0] - b.t[0], vy = wy + a.t[1] - b.t[1], vz = wz + a.t[2] - b.t[2];
      const X = Q[0] * vx + Q[3] * vy + Q[6] * vz, Y = Q[1] * vx + Q[4] * vy + Q[7] * vz, Z = Q[2] * vx + Q[5] * vy + Q[8] * vz;
      if (Z < 0.05) { E += 20; continue; }
      // La profundidad de cada punto tiene un error de un 5-10 %, que solo mueve la proyección en una dirección (la epipolar):
      // en esa dirección el error pesa menos, y en la perpendicular manda la imagen.
      const u = f * X / Z, v = f * Y / Z, px = wx, py = wy, pz = wz, gX = Q[0] * px + Q[3] * py + Q[6] * pz, gY = Q[1] * px + Q[4] * py + Q[7] * pz, gZ = Q[2] * px + Q[5] * py + Q[8] * pz;
      let gu = f / Z * gX - u / Z * gZ, gv = f / Z * gY - v / Z * gZ; const gn = Math.hypot(gu, gv) || 1e-9; gu /= gn; gv /= gn; const s1 = 1 / Math.sqrt(sigPix * sigPix + (sigD * gn) ** 2), s2 = 1 / sigPix;
      const du = u - Fj.pt.x[pj] + Fj.w / 2, dv = v - Fj.pt.y[pj] + Fj.h / 2;
      const r = [(gu * du + gv * dv) * s1, (gu * dv - gv * du) * s2, (Math.log(Z) - Math.log(Fj.z[pj]) - b.ls) / sigZ];
      const e2 = r[0] * r[0] + r[1] * r[1] + r[2] * r[2], c2 = 9, peso = 1 / (1 + e2 / c2); E += c2 * Math.log(1 + e2 / c2); if (!H) continue;
      // derivadas de (X,Y,Z) respecto a cada parámetro
      const dXYZ = (dx, dy, dz) => [Q[0] * dx + Q[3] * dy + Q[6] * dz, Q[1] * dx + Q[4] * dy + Q[7] * dz, Q[2] * dx + Q[5] * dy + Q[8] * dz];
      const cols = [dXYZ(0, -wz, wy), dXYZ(wz, 0, -wx), dXYZ(-wy, wx, 0), dXYZ(1, 0, 0), dXYZ(0, 1, 0), dXYZ(0, 0, 1), dXYZ(wx, wy, wz),
        dXYZ(0, vz, -vy), dXYZ(-vz, 0, vx), dXYZ(vy, -vx, 0), dXYZ(-1, 0, 0), dXYZ(0, -1, 0), dXYZ(0, 0, -1), [0, 0, 0],
        dXYZ(-(R[0] * xi + R[1] * yi), -(R[3] * xi + R[4] * yi), -(R[6] * xi + R[7] * yi))];
      for (let k = 0; k < 15; k++) { const [dX, dY, dZ] = cols[k]; const ju = f / Z * dX - u / Z * dZ + (k === 14 ? u : 0), jv = f / Z * dY - v / Z * dZ + (k === 14 ? v : 0); J[0][k] = (gu * ju + gv * jv) * s1; J[1][k] = (gu * jv - gv * ju) * s2; J[2][k] = (dZ / Z - (k === 13 ? 1 : 0)) / sigZ; ix[k] = k < 7 ? i * 7 + k : k < 14 ? j * 7 + k - 7 : D - 1; }
      for (let p = 0; p < 15; p++) { const a0 = J[0][p] * peso, a1 = J[1][p] * peso, a2 = J[2][p] * peso, P = ix[p]; g[P] -= a0 * r[0] + a1 * r[1] + a2 * r[2]; for (let q = 0; q < 15; q++) if (ix[q] <= P) H[P * D + ix[q]] += a0 * J[0][q] + a1 * J[1][q] + a2 * J[2][q]; }
    }
    // suavidad: escalas parecidas entre imágenes; focal cerca de la habitual
    const wl = 1 / 0.2 ** 2; for (let i = 0; i < n; i++) { E += wl * C[i].ls ** 2; if (H) { H[(i * 7 + 6) * (D + 1)] += wl; g[i * 7 + 6] -= wl * C[i].ls; } }
    const wf = focal ? 1 / sigF ** 2 : 1e12, lf = Math.log(f / fPrior); E += (focal ? wf : 0) * lf * lf; if (H) { H[D * D - 1] += wf; g[D - 1] -= focal ? wf * lf : 0; }
    if (giros) { // giroscopio: giro absoluto (salvo una rotación global, ya fijada en la inicialización) y pasos cortos entre tomas seguidas
      const wr = 1 / 0.05 ** 2, wt = 1 / 0.35 ** 2;
      for (let i = 0; i < n; i++) if (giros[i]) { const e = loga(mm(C[i].R, tr(giros[i]))); E += wr * (e[0] ** 2 + e[1] ** 2 + e[2] ** 2); if (H) for (let k = 0; k < 3; k++) { H[(i * 7 + k) * (D + 1)] += wr; g[i * 7 + k] -= wr * e[k]; } }
      for (let i = 0; i + 1 < n; i++) for (let k = 3; k < 6; k++) { const d = C[i + 1].t[k - 3] - C[i].t[k - 3]; E += wt * d * d; if (H) { const a = i * 7 + k, b = a + 7; H[a * (D + 1)] += wt; H[b * (D + 1)] += wt; H[b * D + a] -= wt; g[a] += wt * d; g[b] -= wt * d; } }
    }
    return E;
  };
  const H = new Float64Array(D * D), g = new Float64Array(D); let C = cams, E = 0;
  for (let it = 0; it < iter; it++) {
    H.fill(0); g.fill(0); E = coste(C, f, H, g); for (let k = 0; k < 6; k++) H[k * (D + 1)] += 1e8; // la primera cámara fija
    let ok = false, mejora = 0;
    for (let intento = 0; intento < 6; intento++) {
      const M = H.slice(); for (let k = 0; k < D; k++) M[k * (D + 1)] += lam * M[k * (D + 1)] + 1e-6; const x = choles(M, g, D);
      if (x) {
        const N = C.map((c, i) => ({ ...c, R: mm(expo([x[i * 7], x[i * 7 + 1], x[i * 7 + 2]]), c.R), t: [0, 1, 2].map(k => c.t[k] + x[i * 7 + 3 + k]), ls: c.ls + x[i * 7 + 6] })), nf = f * Math.exp(Math.max(-0.1, Math.min(0.1, x[D - 1]))), e = coste(N, nf);
        if (e < E) { mejora = (E - e) / E; C = N; f = nf; lam = Math.max(1e-7, lam / 4); ok = true; break; }
      }
      lam *= 6;
    }
    if (!ok || mejora < 1e-4) break;
  }
  return { cams: C, f, E: E / Math.max(1, obs.length), obs: obs.length };
}

// ---------- Todo junto ----------
// fotos: [{w, h, gris: Uint8Array, prof: Float32Array(pw×ph), pw, ph, R: giro del sensor|null (ejes internos), excluye?: (x,y)=>bool}]
export function posiciones(fotos, { f0 = null, progreso = () => { }, vecinos = null } = {}) {
  const n = fotos.length, L = Math.max(fotos[0].w, fotos[0].h), f = f0 || L / (2 * Math.tan(65 / 2 * Math.PI / 180));
  const Fs = fotos.map((F, i) => {
    const pt = puntos(F.gris, F.w, F.h), z = new Float32Array(pt.n);
    for (let k = 0; k < pt.n; k++) { // profundidad del punto; se descarta en los bordes de los objetos
      const x = pt.x[k] / F.w * F.pw - 0.5, y = pt.y[k] / F.h * F.ph - 0.5, x0 = Math.max(1, Math.min(F.pw - 3, Math.floor(x))), y0 = Math.max(1, Math.min(F.ph - 3, Math.floor(y))); let a = 1e9, b = 0;
      for (let j = -1; j <= 2; j++) for (let i2 = -1; i2 <= 2; i2++) { const v = F.prof[(y0 + j) * F.pw + x0 + i2]; if (v < a) a = v; if (v > b) b = v; }
      if (a <= 0.05 || b / a > 1.15 || b > 12 || F.excluye?.(pt.x[k] / F.w, pt.y[k] / F.h)) continue;
      const u = Math.max(0, Math.min(1, x - x0)), v = Math.max(0, Math.min(1, y - y0)), q = y0 * F.pw + x0; z[k] = (F.prof[q] * (1 - u) + F.prof[q + 1] * u) * (1 - v) + (F.prof[q + F.pw] * (1 - u) + F.prof[q + F.pw + 1] * u) * v;
    }
    progreso(0.25 * (i + 1) / n); return { w: F.w, h: F.h, pt, z };
  });
  const con = fotos.every(F => F.R), aristas = []; let hechos = 0; const tot = n * (n - 1) / 2;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    hechos++; let Rab = null;
    if (con) { Rab = mm(tr(fotos[j].R), fotos[i].R); if (Rab[8] < Math.cos(75 * Math.PI / 180)) continue; } // miran a sitios distintos
    else if (vecinos && j - i > vecinos) continue;
    if (j - i > 2 && parecidas(Fs[i].pt, Fs[j].pt) < 9) continue;
    const par = empareja(Fs[i].pt, Fs[j].pt); if (par.length < 40) continue;
    const e = relativa(Fs[i], Fs[j], par, f, { Rab, minimo: con ? 12 : 16 }); if (e && e.celdas >= 6 && (e.n >= 30 || e.n > 0.25 * e.total)) aristas.push({ i, j, par, ...e, peso: e.n * Math.min(1, e.celdas / 14) });
    if (hechos % 20 === 0) progreso(0.25 + 0.55 * hechos / tot);
  }
  // árbol de las mejores parejas → posición inicial; nos quedamos con el grupo mayor
  const uf = fotos.map((_, i) => i), raiz = i => uf[i] === i ? i : uf[i] = raiz(uf[i]), arbol = fotos.map(() => []);
  for (const e of [...aristas].sort((a, b) => b.peso - a.peso)) { const a = raiz(e.i), b = raiz(e.j); if (a === b) continue; uf[a] = b; arbol[e.i].push(e); arbol[e.j].push(e); }
  const tam = {}; fotos.forEach((_, i) => tam[raiz(i)] = (tam[raiz(i)] || 0) + 1);
  const cams = new Array(n).fill(null), inicio = r => {
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1]; cams[r] = { R: con ? fotos[r].R : I, t: [0, 0, 0], ls: 0 }; const cola = [r];
    while (cola.length) { const a = cola.shift(); for (const e of arbol[a]) { const b = e.i === a ? e.j : e.i; if (cams[b]) continue; const C = cams[a], sa = Math.exp(C.ls);
      // e: Xj = s·R·Xi + t (con las profundidades sin escalar)
      if (e.i === a) { const Rb = mm(C.R, tr(e.R)), sb = sa / e.s, q = mv(Rb, e.t.map(v => v * sb)); cams[b] = { R: Rb, t: [0, 1, 2].map(k => C.t[k] - q[k]), ls: Math.log(sb) }; }
      else { const Rb = mm(C.R, e.R), sb = sa * e.s, q = mv(C.R, e.t.map(v => v * sa)); cams[b] = { R: Rb, t: [0, 1, 2].map(k => C.t[k] + q[k]), ls: Math.log(sb) }; }
      cola.push(b); } }
  };
  const grupos = Object.entries(tam).sort((a, b) => b[1] - a[1]).map(([r]) => +r);
  const centro = r => fotos.map((_, i) => i).filter(i => raiz(i) === r).sort((a, b) => arbol[b].reduce((s, e) => s + e.peso, 0) - arbol[a].reduce((s, e) => s + e.peso, 0))[0];
  inicio(centro(grupos[0]));
  if (con) for (const g of grupos.slice(1)) { // sin parejas (pared lisa): giro del sensor y posición del vecino
    for (let i = 0; i < n; i++) if (raiz(i) === g) { let v = null; for (let d = 1; d < n && !v; d++) v = (cams[i - d]?.fija && cams[i - d]) || (cams[i + d]?.fija && cams[i + d]) || (raiz(i - d >= 0 ? i - d : i) === raiz(grupos[0]) && cams[i - d]) || (i + d < n && raiz(i + d) === raiz(grupos[0]) && cams[i + d]); cams[i] = { R: fotos[i].R, t: v ? [...v.t] : [0, 0, 0], ls: v ? v.ls : 0 }; }
  }
  const vale = fotos.map((_, i) => i).filter(i => cams[i]), nuevo = new Map(vale.map((v, k) => [v, k]));
  let ar = aristas.filter(e => nuevo.has(e.i) && nuevo.has(e.j)).map(e => ({ ...e, i: nuevo.get(e.i), j: nuevo.get(e.j) }));
  const media = vale.reduce((s, i) => s + cams[i].ls, 0) / vale.length, k = Math.exp(-media); let C = vale.map(i => ({ ...cams[i], ls: cams[i].ls - media, t: cams[i].t.map(v => v * k) }));
  const giros = con ? vale.map(i => fotos[i].R) : null, F2 = vale.map(i => Fs[i]); progreso(0.82);
  let r = ajusta(F2, C, ar, f, { giros, iter: 15 }); progreso(0.9);
  // fuera las parejas que contradicen al conjunto (dos sitios parecidos confundidos)
  const err = e => { const a = r.cams[e.i], b = r.cams[e.j], v = []; for (let q = 0; q < e.inl.length; q += 3) { const k = e.inl[q], pi = e.par[k], pj = e.par[k + 1], Fi = F2[e.i], Fj = F2[e.j], p = [0, 0, 0]; rayo(Fi, r.f, pi, Fi.z[pi] * Math.exp(a.ls), p, 0); const w = mv(a.R, p), x = mv(tr(b.R), [0, 1, 2].map(k => w[k] + a.t[k] - b.t[k])); v.push(x[2] < 0.05 ? 999 : Math.hypot(r.f * x[0] / x[2] - Fj.pt.x[pj] + Fj.w / 2, r.f * x[1] / x[2] - Fj.pt.y[pj] + Fj.h / 2)); } v.sort((a, b) => a - b); return v[v.length >> 1]; };
  const antes = ar.length; ar = ar.filter(e => err(e) < 22); r = ajusta(F2, r.cams, ar, r.f, { giros, iter: 25, fPrior: f });
  const errs = ar.map(err).sort((a, b) => a - b); progreso(1);
  return { cams: r.cams, vale, f: r.f, aristas: ar.map(e => [vale[e.i], vale[e.j], e.n]), malas: antes - ar.length, errPix: errs[errs.length >> 1] ?? null };
}
