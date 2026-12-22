// De la superficie con clases a objetos con caja y medidas, puestos de trabajo y camino hasta la puerta. Módulo puro.
import { CLASES } from './fusion.js';
const C = Object.fromEntries(CLASES.map((c, i) => [c, i])), G = Math.PI / 180;
const q = (a, p) => { const s = Float64Array.from(a).sort(); return s[Math.max(0, Math.min(s.length - 1, Math.round(p * (s.length - 1))))]; };
// tamaño mínimo (lado mayor, alto), ancho típico para separar los que se tocan, distancia para unir trozos
const REG = {
  mesa: { min: 0.5, une: 0.12 }, silla: { min: 0.3, ancho: 0.75, une: 0.12 }, sillon: { min: 0.45, ancho: 1.1, une: 0.12 }, sofa: { min: 0.8, une: 0.15 }, pantalla: { min: 0.2, ancho: 0.85, une: 0.08 }, ordenador: { min: 0.18, ancho: 0.7, une: 0.08 }, tele: { min: 0.35, une: 0.12 },
  ventana: { min: 0.35, une: 0.2 }, cortina: { min: 0.4, une: 0.25 }, persiana: { min: 0.4, une: 0.2 }, puerta: { min: 0.5, une: 0.12 }, estanteria: { min: 0.35, une: 0.15 }, armario: { min: 0.35, une: 0.12 }, cajonera: { min: 0.3, une: 0.12 }, lampara: { min: 0.12, une: 0.12 }, luz_techo: { min: 0.15, une: 0.15 },
  planta: { min: 0.15, une: 0.15 }, papelera: { min: 0.15, une: 0.08 }, caja: { min: 0.15, une: 0.08 }, radiador: { min: 0.3, une: 0.15 }, ventilador: { min: 0.2, une: 0.12 }, cama: { min: 1, une: 0.2 }, cuadro: { min: 0.2, une: 0.06 }, libros: { min: 0.15, une: 0.12 }, alfombra: { min: 0.6, une: 0.25 }, persona: { min: 0.4, une: 0.15 }, escalera: { min: 0.8, une: 0.2 }, bolsa: { min: 0.2, une: 0.1 }, espejo: { min: 0.3, une: 0.1 }, columna: { min: 0.3, une: 0.15 }, cocina: { min: 0.35, une: 0.12 }
};
const PARED = /^(ventana|cortina|persiana|puerta|cuadro|espejo|radiador|tele)$/, SUELO = /^(mesa|silla|sillon|sofa|estanteria|armario|cajonera|cama|papelera|puerta|persona|columna)$/;

// Rectángulo en planta: alineado con la sala salvo que girado encaje claramente mejor
function planta(P) {
  const mide = a => { const c = Math.cos(a), s = Math.sin(a), u = P.map(p => p[0] * c - p[2] * s), v = P.map(p => p[0] * s + p[2] * c), u0 = q(u, 0.015), u1 = q(u, 0.985), v0 = q(v, 0.015), v1 = q(v, 0.985); return { a, u0, u1, v0, v1, ar: (u1 - u0 + 0.05) * (v1 - v0 + 0.05) }; };
  let m = mide(0); const m0 = m; for (let g = -45; g < 45; g += 3) { const r = mide(g * G); if (r.ar < m.ar) m = r; } if (m.ar > 0.82 * m0.ar) m = m0;
  const c = Math.cos(m.a), s = Math.sin(m.a), u = (m.u0 + m.u1) / 2, v = (m.v0 + m.v1) / 2; return { x: u * c + v * s, z: -u * s + v * c, w: m.u1 - m.u0, d: m.v1 - m.v0, ry: m.a };
}
// Los tableros se ven algo combados por el error de profundidad: se llevan a su plano (solo el dibujo; la medida no cambia)
export function aplanaMesas(M, objs) {
  const m = objs.filter(o => o.clase === 'mesa'), { pos, etiq } = M;
  for (let i = 0; i < etiq.length; i++) if (etiq[i] === C.mesa) for (const o of m) { const y = o.caja.t[1], d = pos[i * 3 + 1] - y, f = Math.abs(d) / (d < 0 ? 0.13 : 0.16); if (f < 1 && planoD([pos[i * 3], 0, pos[i * 3 + 2]], o.caja) < 0.1) { pos[i * 3 + 1] = y + d * (f < 0.6 ? 0.05 : 0.05 + 0.95 * (f - 0.6) / 0.4); break; } }
}
export function objetos(M, sit, fotos) {
  const { pos, etiq, idx } = M, n = etiq.length, { sala, cams } = sit, [a, , b] = sala.poly, out = [], nor = new Float32Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) { const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], vx = pos[k] - pos[i], vy = pos[k + 1] - pos[i + 1], vz = pos[k + 2] - pos[i + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const p of [i, j, k]) { nor[p] += x; nor[p + 1] += y; nor[p + 2] += z; } }
  const porClase = CLASES.map(() => []); for (let i = 0; i < n; i++) porClase[etiq[i]].push(i);
  CLASES.forEach((cl, k) => {
    const r = REG[cl]; if (!r || porClase[k].length < 15) return;
    // trozos conectados en una rejilla del tamaño de `une`
    const cel = new Map(), h = r.une, key = (x, y, z) => x + ',' + y + ',' + z; for (const i of porClase[k]) { const c = key(Math.floor(pos[i * 3] / h), Math.floor(pos[i * 3 + 1] / h), Math.floor(pos[i * 3 + 2] / h)); (cel.get(c) || cel.set(c, []).get(c)).push(i); }
    const visto = new Set();
    for (const c0 of cel.keys()) {
      if (visto.has(c0)) continue; const cola = [c0], g = []; visto.add(c0);
      while (cola.length) { const c = cola.pop(); for (const i of cel.get(c)) g.push(i); const [x, y, z] = c.split(',').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const c2 = key(x + dx, y + dy, z + dz); if (cel.has(c2) && !visto.has(c2)) { visto.add(c2); cola.push(c2); } } }
      if (g.length * M.v * M.v < Math.max(0.012, 0.09 * r.min * r.min)) continue; let P = g.map(i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
      if (cl === 'mesa') { // el tablero: la altura con más superficie horizontal
        const hs = g.map((i, j) => [nor[i * 3 + 1] / (Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1), P[j][1]]).filter(v => v[0] > 0.8 && v[1] > 0.35).map(v => v[1]).sort((a, b) => a - b); if (hs.length < 12) continue;
        let m = 0, y = 0, j = 0; for (let i = 0; i < hs.length; i++) { while (hs[i] - hs[j] > 0.06) j++; if (i - j > m) { m = i - j; y = hs[(i + j) >> 1]; } } const T = P.filter(p => Math.abs(p[1] - y) < 0.09); if (T.length < 0.35 * P.length && T.length * M.v * M.v < 0.25) continue; P = T; P.tapa = y;
      }
      const f = planta(P), ys = P.map(p => p[1]); let y0 = q(ys, 0.02), y1 = P.tapa ?? q(ys, 0.985); if (cl === 'mesa' || (SUELO.test(cl) && y0 < 0.45)) y0 = 0; if (cl === 'puerta' && y0 > 0.5) y0 = 0;
      const nuevo = (f, tr) => { const t = [Math.max(0.03, f.w), Math.max(0.02, y1 - y0), Math.max(0.03, f.d)]; if (Math.max(...t) < r.min) return; out.push({ clase: cl, caja: { c: [f.x, (y0 + y1) / 2, f.z], t, ry: f.ry }, pts: g.length, n: g, det: {} }); };
      const largo = Math.max(f.w, f.d), partes = r.ancho && largo > 1.5 * r.ancho ? Math.round(largo / r.ancho) : 1;
      if (partes === 1) nuevo(f); else for (let i = 0; i < partes; i++) { const e = f.w >= f.d, s = largo / partes, o = -largo / 2 + s * (i + 0.5), c = Math.cos(f.ry), sn = Math.sin(f.ry); nuevo({ ...f, w: e ? s : f.w, d: e ? f.d : s, x: f.x + (e ? o * c : o * sn), z: f.z + (e ? -o * sn : o * c) }); }
    }
  });
  // lo que cuelga de la pared se pega a ella y se orienta: t[0] = ancho, t[2] = grueso
  for (const o of out) {
    const { c, t } = o.caja; if (!PARED.test(o.clase)) { if (!/mesa|sofa|alfombra|cama/.test(o.clase)) continue; if (t[2] > t[0]) { [t[0], t[2]] = [t[2], t[0]]; o.caja.ry += Math.PI / 2; } continue; }
    const d = [[c[0] - a[0], 0], [b[0] - c[0], 0], [c[2] - a[1], 1], [b[1] - c[2], 1]].map(([x, e], i) => ({ x: Math.abs(x), e, i })).sort((p, q) => p.x - q.x)[0];
    if (Math.abs(o.caja.ry) < 0.02 && (d.x < 0.35 || (d.e ? t[0] > t[2] : t[2] > t[0]))) { if (!d.e) { [t[0], t[2]] = [t[2], t[0]]; o.caja.ry = Math.PI / 2; } if (d.x < 0.35) { t[2] = Math.min(t[2], 0.12); c[d.e ? 2 : 0] = [a[0] + t[2] / 2, b[0] - t[2] / 2, a[1] + t[2] / 2, b[1] - t[2] / 2][d.i]; } }
    else if (t[2] > t[0]) { [t[0], t[2]] = [t[2], t[0]]; o.caja.ry += Math.PI / 2; }
    o.enPared = d.x < 0.4;
  }
  // la misma cosa con dos nombres (p. ej. estantería y armario): queda la que tiene más superficie
  const sol = (p, r) => { const v = [0, 1, 2].map(k => { const m = k === 1 ? 1 : 0.95, w = o => k === 1 ? o.caja.t[1] : k === 0 ? Math.abs(o.caja.t[0] * Math.cos(o.caja.ry)) + Math.abs(o.caja.t[2] * Math.sin(o.caja.ry)) : Math.abs(o.caja.t[0] * Math.sin(o.caja.ry)) + Math.abs(o.caja.t[2] * Math.cos(o.caja.ry)), a = w(p) * m, b = w(r) * m; return Math.max(0, Math.min(p.caja.c[k] + a / 2, r.caja.c[k] + b / 2) - Math.max(p.caja.c[k] - a / 2, r.caja.c[k] - b / 2)) / Math.max(0.02, Math.min(a, b)); }); return v[0] * v[1] * v[2]; };
  const RIV = [/^(estanteria|armario|cajonera|cocina|libros)$/, /^(pantalla|ordenador|tele|cuadro)$/, /^(silla|sillon|sofa)$/, /^(ventana|puerta|espejo|cuadro)$/, /^(cortina|persiana)$/, /^(mesa|cajonera)$/];
  // tamaños creíbles: lo que no llega es un trozo mal clasificado
  const MIN = { silla: [0.32, 0.45], sillon: [0.45, 0.5], sofa: [1, 0.4], cama: [1.5, 0.2], puerta: [0.5, 1.1], ventana: [0.3, 0.3], armario: [0.35, 0.5], estanteria: [0.35, 0.4], pantalla: [0.25, 0.17], ordenador: [0.2, 0.1], tele: [0.4, 0.25], persona: [0.25, 0.8], espejo: [0.3, 0.4], cocina: [0.4, 0.3], mesa: [0.5, 0.3], lampara: [0.08, 0.15], ventilador: [0.18, 0.3], columna: [0.15, 1.5], radiador: [0.3, 0.3], planta: [0.1, 0.15], papelera: [0.15, 0.2] };
  // ventanas seguidas en la misma pared (o cristal partido por el marco o la cortina) = una ventana
  for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) { const p = out[i], r = out[j]; if (p.clase !== r.clase || !/^(ventana|cortina|persiana)$/.test(p.clase) || !p.enPared || !r.enPared || Math.abs(Math.sin(p.caja.ry - r.caja.ry)) > 0.1) continue; const e = Math.abs(Math.sin(p.caja.ry)) > 0.7 ? 2 : 0; if (Math.abs(p.caja.c[2 - e] - r.caja.c[2 - e]) > 0.25) continue;
    const g = (k, m) => Math.abs(p.caja.c[k] - r.caja.c[k]) - (p.caja.t[m] + r.caja.t[m]) / 2; if (g(e, 0) > 0.3 || g(1, 1) > 0.6) continue; for (const [k, m] of [[e, 0], [1, 1]]) { const u = Math.min(p.caja.c[k] - p.caja.t[m] / 2, r.caja.c[k] - r.caja.t[m] / 2), v = Math.max(p.caja.c[k] + p.caja.t[m] / 2, r.caja.c[k] + r.caja.t[m] / 2); p.caja.c[k] = (u + v) / 2; p.caja.t[m] = v - u; } p.pts += r.pts; out.splice(j, 1); }
  for (let i = out.length - 1; i >= 0; i--) { const o = out[i], m = MIN[o.clase], t = o.caja.t; if ((m && (Math.max(t[0], t[2]) < m[0] || t[1] < m[1])) || (o.clase === 'ventana' && o.caja.c[1] + t[1] / 2 < 1.2)) out.splice(i, 1); }
  out.sort((p, r) => r.pts - p.pts); const MUE = /^(sofa|sillon|silla|cama|armario|estanteria|cajonera|cocina|mesa)$/; let queda = []; for (const o of out) { if (queda.some(r => (r.clase === o.clase || RIV.some(e => e.test(r.clase) && e.test(o.clase))) && sol(o, r) > 0.5)) continue; if (MUE.test(o.clase) && queda.some(r => MUE.test(r.clase) && r.pts > 3 * o.pts && sol(o, r) > 0.45 && !(r.clase === 'mesa' && /silla|sillon|cajonera/.test(o.clase)))) continue; if (o.clase === 'espejo' && queda.some(r => /armario|estanteria/.test(r.clase) && sol(o, r) > 0.3)) continue; queda.push(o); }
  // cuánto se ha visto cada uno y desde dónde
  const num = {}; for (const o of queda) {
    num[o.clase] = (num[o.clase] || 0) + 1; o.id = o.clase + num[o.clase]; const { c, t } = o.caja; let ang = new Set(), d = 99, borde = 0, vistas = 0, mejor = null, mp = 0;
    cams.forEach((k, i) => { const x = [0, 1, 2].map(j => c[j] - k.t[j]), R = k.R, z = R[2] * x[0] + R[5] * x[1] + R[8] * x[2], l = Math.hypot(...x); if (z < 0.2) return; const F = fotos[i], u = (R[0] * x[0] + R[3] * x[1] + R[6] * x[2]) / z * sit.f / F.w + 0.5, w = (R[1] * x[0] + R[4] * x[1] + R[7] * x[2]) / z * sit.f / F.h + 0.5; if (u < 0 || w < 0 || u > 1 || w > 1) return; vistas++; d = Math.min(d, l); ang.add(Math.round(Math.atan2(x[0], -x[2]) / 0.35)); const tam = Math.max(t[0], t[1], t[2]) / z * sit.f / F.w, p = (1 - Math.hypot(u - 0.5, w - 0.5)) * Math.min(1, tam * 1.5) / Math.max(1, tam); if (p > mp) { mp = p; mejor = i; } if (tam > 1.1) borde++; });
    o.dist = +(d === 99 ? 0 : d).toFixed(2); o.vista = mejor; const area = o.pts * M.v * M.v, esp = o.clase === 'mesa' ? t[0] * t[2] : PARED.test(o.clase) ? t[0] * t[1] : 0.9 * (t[0] * t[1] + t[2] * t[1]) / 1.3; o.tapado = area < 0.45 * esp; o.conf = +Math.max(0.2, Math.min(0.98, 0.35 + 0.35 * Math.min(1, area / Math.max(0.05, esp)) + 0.07 * Math.min(4, vistas))).toFixed(2); delete o.n; delete o.pts;
  }
  return queda;
}
function planoD(p, c) { // distancia en planta de un punto a una caja
  const dx = p[0] - c.c[0], dz = p[2] - c.c[2], co = Math.cos(c.ry), s = Math.sin(c.ry); return Math.hypot(Math.max(0, Math.abs(dx * co - dz * s) - c.t[0] / 2), Math.max(0, Math.abs(dx * s + dz * co) - c.t[2] / 2)); }
export function puestos(objs) {
  const mesas = objs.filter(o => o.clase === 'mesa' && o.caja.t[1] > 0.55 && o.caja.t[1] < 1.2), P = [], libres = new Set(objs.filter(o => /^(silla|sillon)$/.test(o.clase)));
  const enMesa = o => mesas.map(m => ({ m, d: planoD(o.caja.c, m.caja) })).filter(x => x.d < 0.3 && o.caja.c[1] > x.m.caja.t[1] - 0.15 && o.caja.c[1] < x.m.caja.t[1] + 0.9).sort((a, b) => a.d - b.d)[0]?.m;
  for (const m of mesas) {
    const pan = objs.filter(o => /^(pantalla|ordenador)$/.test(o.clase) && enMesa(o) === m), sil = [...libres].filter(s => planoD(s.caja.c, m.caja) < 0.75).sort((a, b) => planoD(a.caja.c, m.caja) - planoD(b.caja.c, m.caja)); if (!pan.length && !sil.length) continue;
    const largo = Math.max(m.caja.t[0], m.caja.t[2]), D = (p, r) => Math.hypot(p.caja.c[0] - r.caja.c[0], p.caja.c[2] - r.caja.c[2]);
    // grupos de pantallas a menos de 80 cm = una persona; sin pantallas, una por silla (como mucho una cada 80 cm de mesa)
    const gr = []; for (const p of pan) { const g = gr.find(g => g.some(x => D(x, p) < 0.8)); g ? g.push(p) : gr.push([p]); } if (!gr.length) for (let i = 0; i < Math.min(sil.length, Math.max(1, Math.floor(largo / 0.8))); i++) gr.push([]);
    // más grupos de pantallas que sillas: dos pantallas algo separadas suelen ser de la misma persona
    while (gr.length > Math.max(1, sil.length)) { let m = 1.5, a = -1, b = -1; for (let i = 0; i < gr.length; i++) for (let j = i + 1; j < gr.length; j++) for (const p of gr[i]) for (const r of gr[j]) if (D(p, r) < m) { m = D(p, r); a = i; b = j; } if (a < 0) break; gr[a].push(...gr[b]); gr.splice(b, 1); }
    for (const g of gr) {
      const c = g.length ? [0, 1, 2].map(k => g.reduce((s, p) => s + p.caja.c[k] / g.length, 0)) : null, s = sil.filter(s => libres.has(s)).sort((a, b) => c ? Math.hypot(a.caja.c[0] - c[0], a.caja.c[2] - c[2]) - Math.hypot(b.caja.c[0] - c[0], b.caja.c[2] - c[2]) : 0)[0]; if (s) libres.delete(s);
      // hacia dónde mira: perpendicular al borde de la mesa del lado de la silla (o del lado contrario al que está pegada la pantalla)
      const { ry } = m.caja, ejes = [0, 1, 2, 3].map(i => ry + i * Math.PI / 2).map(a => [-Math.sin(a), -Math.cos(a)]), ref = s ? [m.caja.c[0] - s.caja.c[0], m.caja.c[2] - s.caja.c[2]] : c ? [c[0] - m.caja.c[0], c[2] - m.caja.c[2]] : null; let fr = null;
      if (ref) { const v = s && c ? [c[0] - s.caja.c[0], c[2] - s.caja.c[2]] : ref, e = ejes.map(e => ({ e, k: (e[0] * v[0] + e[1] * v[1]) / (Math.hypot(...v) || 1) })).sort((a, b) => b.k - a.k)[0]; if (Math.hypot(...v) > 0.08) fr = Math.round(Math.atan2(e.e[0], -e.e[1]) / G); }
      P.push({ id: P.length + 1, mesa: m.id, silla: s?.id || null, pantallas: g.map(p => p.id), frente: fr });
    }
  }
  return P;
}
// Camino más ancho desde el puesto (o el centro) hasta la puerta, sobre una rejilla del suelo
export function camino(M, sit, objs, P) {
  const puerta = objs.filter(o => o.clase === 'puerta' && o.enPared !== false).sort((a, b) => b.conf - a.conf)[0]; if (!puerta) return null;
  const { sala } = sit, [a, , b] = sala.poly, h = 0.06, nx = Math.ceil((b[0] - a[0]) / h), nz = Math.ceil((b[1] - a[1]) / h), oc = new Uint8Array(nx * nz), cel = (x, z) => [Math.max(0, Math.min(nx - 1, Math.floor((x - a[0]) / h))), Math.max(0, Math.min(nz - 1, Math.floor((z - a[1]) / h)))];
  const cu = new Uint16Array(nx * nz); for (let i = 0; i < M.etiq.length; i++) { const y = M.pos[i * 3 + 1], e = CLASES[M.etiq[i]]; const [x, z] = cel(M.pos[i * 3], M.pos[i * 3 + 2]), k = z * nx + x; if (/suelo|alfombra/.test(e) && y < 0.1) { if (!oc[k]) oc[k] = 1; continue; } if (y < 0.12 || y > 1.7 || /suelo|techo|pared|puerta|ventana|cortina|persiana|luz_techo|cuadro|persona/.test(e)) continue; if (++cu[k] >= 2) oc[k] = 2; }
  for (const o of objs) if (/^(mesa|sofa|cama|armario|estanteria|cajonera|silla|sillon)$/.test(o.clase)) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) if (planoD([a[0] + (x + 0.5) * h, 0, a[1] + (z + 0.5) * h], o.caja) === 0) oc[z * nx + x] = 2;
  const d = new Float32Array(nx * nz).fill(9); for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const k = z * nx + x; if (oc[k] === 2) d[k] = 0; else d[k] = Math.min(x + 0.5, z + 0.5, nx - x - 0.5, nz - z - 0.5) + 0.0; }
  for (const s of [1, -1]) for (let z = s > 0 ? 0 : nz - 1; z >= 0 && z < nz; z += s) for (let x = s > 0 ? 0 : nx - 1; x >= 0 && x < nx; x += s) { const k = z * nx + x; for (const [dx, dz, w] of [[-s, 0, 1], [0, -s, 1], [-s, -s, 1.414], [s, -s, 1.414]]) { const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < nx && Z < nz) d[k] = Math.min(d[k], d[Z * nx + X] + w); } }
  const sill = objs.find(o => o.id === P[0]?.silla), mesa = objs.find(o => o.id === P[0]?.mesa), ini = sill ? sill.caja.c : mesa ? mesa.caja.c : [0, 0, 0], [ix, iz] = cel(ini[0], ini[2]), [fx, fz] = cel(puerta.caja.c[0], puerta.caja.c[2]);
  // Dijkstra «el paso más estrecho, lo más ancho posible»; cerca del origen y de la puerta no se penaliza
  const val = new Float32Array(nx * nz).fill(-1), pre = new Int32Array(nx * nz).fill(-1), cerca = (x, z) => Math.hypot(x - ix, z - iz) * h < 0.65 || Math.hypot(x - fx, z - fz) * h < 0.5, anc = (x, z) => cerca(x, z) ? 30 : d[z * nx + x], cola = [[1e9, iz * nx + ix]]; val[iz * nx + ix] = 1e9;
  const mete = e => { cola.push(e); let i = cola.length - 1; while (i) { const p = (i - 1) >> 1; if (cola[p][0] >= cola[i][0]) break; [cola[p], cola[i]] = [cola[i], cola[p]]; i = p; } }, saca = () => { const r = cola[0], u = cola.pop(); if (cola.length) { cola[0] = u; let i = 0; for (; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < cola.length && cola[c][0] > cola[m][0]) m = c; if (m === i) break; [cola[m], cola[i]] = [cola[i], cola[m]]; i = m; } } return r; };
  while (cola.length) { const [v, k] = saca(); if (v < val[k]) continue; const x = k % nx, z = (k - x) / nx; if (x === fx && z === fz) break; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue; const w = Math.min(v, anc(X, Z)) - 0.001, q = Z * nx + X; if (w > val[q] && w > 0.4) { val[q] = w; pre[q] = k; mete([w, q]); } } }
  const kf = fz * nx + fx; if (val[kf] < 0) return { libre: null, puntos: [] };
  const pts = []; let des = 0, n = 0, mn = 99; for (let k = kf; k >= 0; k = pre[k]) { const x = k % nx, z = (k - x) / nx; pts.push([+(a[0] + (x + 0.5) * h).toFixed(2), +(a[1] + (z + 0.5) * h).toFixed(2)]); n++; if (!oc[k]) des++; if (!cerca(x, z)) mn = Math.min(mn, d[k]); }
  return { libre: des > 0.45 * n || mn === 99 ? null : +(2 * mn * h).toFixed(2), puntos: pts.reverse().filter((_, i, v) => i % 4 === 0 || i === v.length - 1) };
}
