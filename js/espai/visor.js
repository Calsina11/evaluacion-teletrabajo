// Visor 3D de la habitación escaneada: malla con la foto real + cajas de los objetos + «Cómo debería quedar».
// monta(el, {espacio, malla, analisis}) → { parar(), selecciona(id|null), modo('ahora'|'despues'), captura() }
// Ejes y formatos: metros, y hacia arriba, suelo en y = 0, móvil en (0, cam.h, 0). Solo dibuja cuando algo cambia (batería).
import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { CATALOGO } from '../catalogo.js';
import { solido, producto, TAM, NUEVO } from './visor-modelos.js';

const NIV = {
  mal: { c: 0xdc2626, css: '#dc2626', s: '✕', t: 'No cumple' }, amb: { c: 0xf59e0b, css: '#b45309', s: '!', t: 'Mejorable' },
  ok: { c: 0x16a34a, css: '#15803d', s: '✓', t: 'Correcto' }, info: { c: 0x64748b, css: '#64748b', s: '·', t: 'Información' }
};
const PESO = { mal: 3, amb: 2, ok: 1, info: 0 };
export const NOMBRES = {
  mesa: 'Mesa', silla: 'Silla', sillon: 'Sillón', sofa: 'Sofá', pantalla: 'Pantalla', ordenador: 'Ordenador', tele: 'Televisor', ventana: 'Ventana', cortina: 'Cortina',
  persiana: 'Persiana', puerta: 'Puerta', estanteria: 'Estantería', armario: 'Armario', cajonera: 'Cajonera', lampara: 'Lámpara', luz_techo: 'Luz de techo', planta: 'Planta',
  papelera: 'Papelera', caja: 'Caja', radiador: 'Radiador', ventilador: 'Ventilador', cama: 'Cama', cuadro: 'Cuadro', libros: 'Libros', alfombra: 'Alfombra', persona: 'Persona',
  escalera: 'Escalera', bolsa: 'Bolsa', espejo: 'Espejo', columna: 'Columna', cocina: 'Cocina', otro: 'Objeto'
};
const CORTO = { silla_ergo: 'Silla ergonómica', mesa_regulable: 'Mesa regulable', reposapies: 'Reposapiés', brazo_monitor: 'Brazo de monitor', soporte_portatil: 'Soporte de portátil', teclado_raton: 'Teclado y ratón', estor: 'Estor', auriculares: 'Auriculares', anclaje_mueble: 'Anclaje de mueble', mueble_bajo: 'Mueble bajo' };
const PLANOS = /^(ventana|cortina|persiana|puerta|cuadro|espejo|tele|pantalla)$/; // interesa ancho × alto
const RAD = Math.PI / 180, cm = v => Math.round(v * 100);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const suave = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const plano = ([x, z], p) => p.reduce((d, a, i) => { // ¿dentro del polígono? (lanzando un rayo)
  const b = p[(i + 1) % p.length]; return (a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] ? !d : d;
}, false);

// ---------- Malla a partir del panorama con profundidad ----------
// cambian: objetos que se quitan o se mueven en «Cómo debería quedar» → sus triángulos van en mallas aparte.
function construyeMalla(malla, espacio, cambian, fina, fin) {
  if (malla.idx) return construyeLibre(malla, espacio, cambian, fin);
  const { w, h, prof, etiq, clases = [] } = malla, H = espacio.cam.h, sala = espacio.sala || {}, poly = sala.poly || [], alto = sala.alto;
  const gw = Math.min(w, fina ? 1024 : 768), gh = Math.max(2, Math.round(gw / 2)), n = (gw + 1) * gh;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), D = new Float32Array(n), L = new Uint8Array(n), P = new Int8Array(n);
  const es = re => clases.map(c => re.test(c || ''));
  const suelo = es(/suelo|floor|alfombra/), esMesa = es(/^mesa$/), objeto = clases.map(c => !!c && !/^(otro|nada|fondo|suelo|floor|alfombra|pared|wall|techo|ceiling)/.test(c)), techo = es(/techo$|ceiling/), pared = es(/^pared|wall/), enPared = es(/ventana|cortina|persiana|puerta|cuadro|espejo/),
    soloFrente = es(/^pared|wall|techo|ceiling|ventana|cortina|persiana|puerta|cuadro|espejo|estanteria|armario|columna|cocina|tele/);
  const cls = etiq ? k => etiq[k] : () => 255;
  const dentro = poly.length > 2 && plano([0, 0], poly);
  // color medio del suelo, de cada pared y de los objetos que cambian: para rellenar lo que no se ha visto
  const med = Array.from({ length: 1 + poly.length }, () => [0, 0, 0, 0]), medO = cambian.map(() => [0, 0, 0, 0]);
  const suma = (m, u, v) => { const o = (Math.min(ch - 1, Math.floor(v * ch)) * cw + Math.floor((u % 1) * cw)) * 4; m[0] += px[o]; m[1] += px[o + 1]; m[2] += px[o + 2]; m[3]++; };
  let px = null; const cw = 128, ch = 64;
  try { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.drawImage(malla.color, 0, 0, cw, ch); px = x.getImageData(0, 0, cw, ch).data; } catch { }

  for (let gi = 0; gi <= gw; gi++) {
    const i = Math.min(w - 1, Math.floor(((gi % gw) + 0.5) * w / gw)), yaw = ((i + 0.5) / w * 360 - 180) * RAD, sx = Math.sin(yaw), sz = -Math.cos(yaw);
    // distancia en planta hasta la pared en esta dirección
    let dp = 0, np = 0;
    if (dentro) for (let e = 0; e < poly.length; e++) {
      const a = poly[e], b = poly[(e + 1) % poly.length], ex = b[0] - a[0], ez = b[1] - a[1], q = sx * ez - sz * ex;
      if (Math.abs(q) < 1e-9) continue;
      const t = (a[0] * ez - a[1] * ex) / q, s = (a[0] * sz - a[1] * sx) / q;
      if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6 && (!dp || t < dp)) { dp = t; np = e; }
    }
    for (let gj = 0; gj < gh; gj++) {
      const j = Math.min(h - 1, Math.floor((gj + 0.5) * h / gh)), k = gj * (gw + 1) + gi, pit = (90 - (j + 0.5) / h * 180) * RAD, sp = Math.sin(pit), cp = Math.cos(pit);
      uv[k * 2] = (i + 0.5) / w + (gi === gw ? 1 : 0); uv[k * 2 + 1] = 1 - (j + 0.5) / h;
      let d = prof[j * w + i]; const c = cls(j * w + i); L[k] = c;
      if (!(d > 0.05) || !isFinite(d)) continue;
      // Suelo, techo y paredes se alisan sobre su plano (el ruido de la profundidad los abolla); nada queda fuera de la sala.
      const pega = (dr, tol, mas, pl) => {
        const e = d - dr; if (e > 0 && mas) { d = dr; P[k] = pl; return; }
        const f = Math.abs(e) / tol; if (f < 1) { const m = f < 0.5 ? 1 : 2 - 2 * f; d += (dr - d) * m; if (m === 1) P[k] = pl; }
      };
      if (sp < -0.02) { const df = H / -sp; if (objeto[c] && d > 1.05 * df) continue; /* borde de un objeto difuminado: caería como una mancha en el suelo */ pega(df, suelo[c] ? 0.2 * df : 0.03 * df, true, 1); }
      if (sp > 0.02 && alto > H) { const dt = (alto - H) / sp; pega(dt, techo[c] ? 0.25 * dt : 0.02 * dt, true, 2); }
      if (dp && !P[k]) { const dw = dp / Math.max(cp, 1e-3); if (pared[c] || enPared[c]) pega(dw, 0.06 + 0.12 * dw, enPared[c], 3 + np); else if (d > dw && d < dw + 0.25) d = dw; }
      D[k] = d; pos[k * 3] = sx * cp * d; pos[k * 3 + 1] = H + sp * d; pos[k * 3 + 2] = sz * cp * d;
      if (px && (gi & 3) === 0) { if (P[k] === 1 && pit > -65 * RAD && (!etiq || suelo[c])) suma(med[0], i / w, j / h); else if (P[k] >= 3 && (!etiq || pared[c])) suma(med[P[k] - 2], i / w, j / h); }
    }
  }
  // triángulos: se corta donde la profundidad salta (borde de un objeto) según la distancia y lo rasante que se ve
  const dV = Math.PI / gh, quads = (gh - 1) * gw, tri = new Uint32Array(quads * 6); let nt = 0;
  const roto = (a, b, ang) => {
    const da = D[a], db = D[b]; if (!da || !db) return true;
    if (P[a] && P[a] === P[b]) return false;
    const m = Math.min(da, db), dd = Math.abs(da - db); if (dd < 0.015 + 0.006 * m) return false;
    return dd > m * ang * (P[a] && P[b] ? 25 : L[a] === L[b] ? 9 : 4.5);
  };
  // piezas sueltas: se agrupan los vértices unidos y se descartan los trocitos que flotan
  const uf = new Uint32Array(n); for (let i = 0; i < n; i++) uf[i] = i;
  const raiz = i => { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; };
  const pon = (a, b, c) => { tri[nt++] = a; tri[nt++] = b; tri[nt++] = c; const r = raiz(a); uf[raiz(b)] = r; uf[raiz(c)] = raiz(a); };
  for (let j = 0; j < gh - 1; j++) {
    const dH = 2 * Math.PI / gw * Math.max(0.15, Math.cos((90 - (j + 1) / gh * 180) * RAD)), dg = Math.hypot(dH, dV);
    for (let i = 0; i < gw; i++) {
      const a = j * (gw + 1) + i, b = a + 1, c = a + gw + 1, d = c + 1;
      const ab = !roto(a, b, dH), cd = !roto(c, d, dH), ac = !roto(a, c, dV), bd = !roto(b, d, dV);
      // caras vistas desde dentro: a-c-b / b-c-d (antihorario visto desde el móvil)
      if (Math.abs(D[a] - D[d]) < Math.abs(D[b] - D[c])) { if (!roto(a, d, dg)) { if (ac && cd) pon(a, c, d); if (ab && bd) pon(a, d, b); } }
      else if (!roto(b, c, dg)) { if (ac && ab) pon(a, c, b); if (bd && cd) pon(b, c, d); }
    }
  }
  const cuenta = new Uint32Array(n); for (let t = 0; t < nt; t += 3) cuenta[raiz(tri[t])]++;
  const minimo = Math.round(gw / 14);
  return reparte({ pos, uv, L, P, tri, nt, clases, malo: a => cuenta[raiz(a)] < minimo, med, medO, suma, px, es: { enPared, soloFrente, suelo, esMesa } }, espacio, cambian, fin);
}
// Malla general (varios puntos de vista): ya viene con vértices, uv y clases; falta saber qué está pegado al suelo, al techo o a una pared
function construyeLibre(malla, espacio, cambian, fin) {
  const { pos, uv, etiq: L, idx: tri, clases = [] } = malla, n = L.length, nt = tri.length, sala = espacio.sala || {}, poly = sala.poly || [], alto = sala.alto, P = new Int8Array(n);
  const es = re => clases.map(c => re.test(c || '')), suelo = es(/suelo|alfombra/), pared = es(/^pared/), enPared = es(/ventana|cortina|persiana|puerta|cuadro|espejo/), med = Array.from({ length: 1 + poly.length }, () => [0, 0, 0, 0]), medO = cambian.map(() => [0, 0, 0, 0]);
  const cw = 512, ch = 512; let px = null; try { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.drawImage(malla.color, 0, 0, cw, ch); px = x.getImageData(0, 0, cw, ch).data; } catch { }
  const suma = (m, u, v) => { const o = (Math.max(0, Math.min(ch - 1, Math.floor(v * ch))) * cw + Math.max(0, Math.min(cw - 1, Math.floor(u * cw)))) * 4; m[0] += px[o]; m[1] += px[o + 1]; m[2] += px[o + 2]; m[3]++; };
  const ejes = poly.map((a, i) => { const b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l }; });
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (Math.abs(y) < 0.05) P[i] = 1; else if (alto && Math.abs(y - alto) < 0.07) P[i] = 2;
    else for (let e = 0; e < ejes.length; e++) if (Math.abs((x - ejes[e].a[0]) * ejes[e].nx + (z - ejes[e].a[1]) * ejes[e].nz) < 0.07) { P[i] = 3 + e; break; }
    if (px && i % 5 === 0) { if (P[i] === 1 && suelo[L[i]]) suma(med[0], uv[i * 2], 1 - uv[i * 2 + 1]); else if (P[i] >= 3 && pared[L[i]]) suma(med[P[i] - 2], uv[i * 2], 1 - uv[i * 2 + 1]); }
  }
  return reparte({ pos, uv, L, P, tri, nt, clases, malo: () => false, med, medO, suma, px, es: { enPared, soloFrente: es(/^pared|techo|ventana|cortina|persiana|cuadro|espejo/), suelo, esMesa: es(/^mesa$/) } }, espacio, cambian, fin);
}
function reparte({ pos, uv, L, P, tri, nt, clases, malo, med, medO, suma, px, es: { enPared, soloFrente, suelo, esMesa } }, espacio, cambian, fin) {
  const alto = espacio.sala?.alto;
  // reparto: 0 = se ve por las dos caras (muebles), 1 = solo desde dentro (paredes, techo: desde arriba desaparecen), 2+ = objetos que cambian
  const grupo = new Uint8Array(nt / 3), tot = new Uint32Array(2 + cambian.length); 
  const zonas = [], quietos = []; const zona = o => {
    const { c, t, ry } = o.caja, tapa = c[1] + t[1] / 2; // lo que hay encima de una mesa se va con ella, salvo si la nueva queda igual de alta
    const enc = o.clase === 'mesa' && !(fin.poses.get(o.id)?.fuera && fin.nuevos.some(n => n.modelo === 'mesa_regulable' && Math.hypot(n.c[0] - c[0], n.c[2] - c[2]) < 0.8 && Math.abs(n.c[1] + n.t[1] / 2 - tapa) < 0.1)) ? 0.55 : 0;
    return { c, co: Math.cos(ry), si: Math.sin(ry), a: t[0] / 2 + 0.06, b: t[2] / 2 + 0.06, y0: c[1] - t[1] / 2 + (c[1] - t[1] / 2 > 0.3 ? 0.015 : -0.05), y1: c[1] + t[1] / 2 + 0.05 + enc, k: clases.indexOf(o.clase), mesa: o.clase === 'mesa', tapa };
  };
  cambian.forEach(o => zonas.push(zona(o))); (espacio.objetos || []).forEach(o => { if (o.clase !== 'mesa' && !cambian.includes(o)) quietos.push(zona(o)); });
  const en = (z, x, y, zz, m) => { const dx = x - z.c[0], dz = zz - z.c[2]; return y > z.y0 - m && y < z.y1 + m && Math.abs(dx * z.co - dz * z.si) < z.a + m && Math.abs(dx * z.si + dz * z.co) < z.b + m; };
  for (let t = 0; t < nt; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2], q = t / 3;
    if (malo(a)) { grupo[q] = 255; continue; }
    const y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    let g = (P[a] >= 2 && P[b] >= 2) || soloFrente[L[a]] || (alto && y > alto - 0.3) ? 1 : 0;
    if (zonas.length && !(P[a] && P[b] && P[c] && !enPared[L[a]]) && !suelo[L[a]])
      for (let i = 0; i < zonas.length; i++) if (!(esMesa[L[a]] && !zonas[i].mesa) && (en(zonas[i], x, y, z, 0) || (L[a] === zonas[i].k && en(zonas[i], x, y, z, 0.15)))) { if (zonas[i].mesa && y > zonas[i].tapa + 0.015 && quietos.some(q => en(q, x, y, z, 0))) continue; g = 2 + i; if (px && L[a] === zonas[i].k) suma(medO[i], uv[a * 2], 1 - uv[a * 2 + 1]); break; }
    grupo[q] = g; tot[g]++;
  }
  const idx = [...tot].map(k => new Uint32Array(k * 3)), ii = new Uint32Array(tot.length);
  for (let q = 0; q < grupo.length; q++) { const g = grupo[q]; if (g === 255) continue; const o = idx[g]; o[ii[g]++] = tri[q * 3]; o[ii[g]++] = tri[q * 3 + 1]; o[ii[g]++] = tri[q * 3 + 2]; }
  const aPos = new THREE.BufferAttribute(pos, 3), aUv = new THREE.BufferAttribute(uv, 2);
  const geos = idx.map(ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', aPos); g.setAttribute('uv', aUv); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; });
  const color = (m, def) => { if (!m[3]) return new THREE.Color(def); const c = new THREE.Color(); return c.setRGB(m[0] / m[3] / 255, m[1] / m[3] / 255, m[2] / m[3] / 255, THREE.SRGBColorSpace).lerp(new THREE.Color(def), 0.05); };
  return { geos, suelo: color(med[0], 0xcfc6b6), paredes: med.slice(1).map(m => color(m, 0xe8ebef)), colores: medO.map(m => m[3] > 20 ? color(m, 0xffffff).getHex() : null) };
}

// Las 12 aristas de una caja como barras finas (las líneas de WebGL siempre miden 1 píxel)
function aristas(t, r) {
  const ps = [], ix = [];
  const barra = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d).translate(x, y, z), o = ps.length / 3; ps.push(...b.attributes.position.array); for (const i of b.index.array) ix.push(i + o); };
  const [w, h, d] = t;
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    barra(w + r, r, r, 0, s * h / 2, q * d / 2); barra(r, h + r, r, s * w / 2, 0, q * d / 2); barra(r, r, d + r, s * w / 2, q * h / 2, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setIndex(ix); return g;
}

// ---------- Acciones → estado final de cada objeto ----------
// Devuelve { poses: Map id → {c, ry, fuera}, nuevos: [{modelo, c, ry, t, h: hallazgo}], resueltos: Set de hallazgos }
export function estadoFinal(espacio, analisis) {
  const objs = espacio.objetos || [], poses = new Map(), nuevos = [], resueltos = new Set(), vistos = new Set(), H = analisis?.hallazgos || [];
  const de = id => { const o = objs.find(o => o.id === id); if (!o) return null; if (!poses.has(id)) poses.set(id, { c: [...o.caja.c], ry: o.caja.ry || 0, fuera: false }); return poses.get(id); };
  const cada = (tipo, f) => H.forEach(h => (h.despues || []).filter(a => a?.tipo === tipo).forEach(a => {
    resueltos.add(h); const k = JSON.stringify(a); if (vistos.has(k)) return; vistos.add(k); f(a, h); // la misma acción en dos hallazgos solo se hace una vez
  }));
  cada('quita', a => { const p = de(a.objeto); if (p) p.fuera = true; });
  cada('mueve', a => {
    const c = a.c || [0, 0], [dx, dy, dz] = c.length > 2 ? c : [c[0], 0, c[1]], g = a.giro || 0, co = Math.cos(g), si = Math.sin(g);
    for (const id of a.objetos || []) {
      const p = de(id); if (!p) continue; const [px, pz] = a.pivote || [p.c[0], p.c[2]], x = p.c[0] - px, z = p.c[2] - pz;
      p.c = [px + x * co + z * si + dx, p.c[1] + dy, pz - x * si + z * co + dz]; p.ry += g; if (dy) p.altura = true;
    }
  });
  cada('anade', (a, h) => { if (a.c) nuevos.push({ ...a, t: a.t || TAM[a.modelo] || [0.4, 0.3, 0.3], ry: a.ry || 0, h }); });
  const enPlanta = (o, c) => { const p = poses.get(o.id) || o.caja; return Math.hypot(p.c[0] - c[0], p.c[2] - c[2]); };
  // mesa cambiada por otra: lo que estaba encima se apoya en la nueva
  for (const n of nuevos.filter(n => n.modelo === 'mesa_regulable')) {
    const vieja = objs.filter(o => o.clase === 'mesa' && poses.get(o.id)?.fuera).sort((a, b) => enPlanta(a, n.c) - enPlanta(b, n.c))[0]; if (!vieja) continue;
    const v = vieja.caja, y0 = v.c[1] + v.t[1] / 2, dy = n.c[1] + n.t[1] / 2 - y0; if (Math.abs(dy) < 0.02) continue;
    for (const o of objs) if (o !== vieja && Math.abs(o.caja.c[1] - o.caja.t[1] / 2 - y0) < 0.12 && Math.hypot(o.caja.c[0] - v.c[0], o.caja.c[2] - v.c[2]) < Math.max(v.t[0], v.t[2]) / 2 && !poses.get(o.id)?.fuera) de(o.id).c[1] += dy;
  }
  // brazo o soporte: la pantalla que toca sube con él
  for (const n of nuevos.filter(n => /^(brazo_monitor|soporte_portatil)$/.test(n.modelo))) {
    const cerca = objs.filter(o => (o.id === n.h.objeto || enPlanta(o, n.c) < 0.6) && /pantalla|ordenador/.test(o.clase) && !poses.get(o.id)?.fuera)
      .sort((a, b) => (b.id === n.h.objeto) - (a.id === n.h.objeto) || enPlanta(a, n.c) - enPlanta(b, n.c))[0];
    n.pantalla = cerca?.id; if (!cerca) continue;
    const p = de(cerca.id), t = cerca.caja.t, techo = n.c[1] + n.t[1] / 2;
    if (p.altura) { } // la norma ya dice a qué altura queda
    else if (n.modelo === 'soporte_portatil') p.c[1] = Math.max(p.c[1], (n.t[1] < 0.3 ? techo : techo - t[1]) + t[1] / 2);
    else p.c[1] = Math.max(p.c[1], n.t[1] >= 0.35 ? techo - t[1] / 2 : p.c[1] + 0.1);
    n.brazo = { arriba: p.c[1], sinPie: true };
  }
  return { poses, nuevos, resueltos };
}

// ---------- Visor ----------
export function monta(el, { espacio, malla, analisis }) {
  const objs = espacio.objetos || [], hall = analisis?.hallazgos || [], sala = espacio.sala || {}, H = espacio.cam?.h || 1.5, X0 = espacio.cam?.x || 0, Z0 = espacio.cam?.z || 0;
  const poly = sala.poly?.length > 2 ? sala.poly : [[-2, -2], [2, -2], [2, 2], [-2, 2]], alto = sala.alto || 2.5;
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const fin = estadoFinal(espacio, analisis), hayCambios = fin.poses.size + fin.nuevos.length > 0;
  el.innerHTML = `<div class="vis">
    <div class="vis-barra">
      <div class="vis-seg" data-g="modo" role="group" aria-label="Estado de la habitación"><button type="button" data-v="ahora">Ahora</button><button type="button" data-v="despues">Cómo debería quedar</button></div>
      <div class="vis-seg" data-g="cam" role="group" aria-label="Punto de vista"><button type="button" data-v="arriba">Desde arriba</button><button type="button" data-v="dentro">Desde dentro</button></div>
      <button type="button" class="vis-cajas" aria-pressed="true">Cajas</button>
    </div>
    <div class="vis-lienzo"><div class="vis-etqs"></div><div class="vis-ficha" hidden></div><p class="vis-ayuda"></p></div>
    <p class="vis-leyenda"></p></div>`;
  const $ = s => el.querySelector(s), cont = $('.vis-lienzo'), capa = $('.vis-etqs'), ficha = $('.vis-ficha');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true }); }
  catch { cont.innerHTML = '<p class="vis-error">Este navegador no puede mostrar la habitación en 3D. El resto del informe sí está disponible.</p>'; return { parar() { el.innerHTML = ''; }, selecciona() { }, modo() { }, captura: () => null }; }
  const lienzo = renderer.domElement; lienzo.tabIndex = 0; lienzo.setAttribute('aria-label', 'Habitación en 3D'); cont.prepend(lienzo);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe6ebf2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2)); const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(2, 5, 3); scene.add(sol);

  // --- habitación ---
  const cambian = objs.filter(o => fin.poses.has(o.id)), viejos = new THREE.Group(); let mSuelo = new THREE.Color(0xcfc6b6), mPared = [], tex = null; const colores = new Map();
  if (malla) {
    const fina = !matchMedia('(pointer: coarse)').matches, r = construyeMalla(malla, { ...espacio, cam: { h: H } }, cambian, fina, fin);
    mSuelo = r.suelo; mPared = r.paredes; cambian.forEach((o, i) => colores.set(o.id, r.colores[i]));
    tex = new THREE.CanvasTexture(malla.color); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const doble = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), uno = new THREE.MeshBasicMaterial({ map: tex });
    // la cara de atrás de los muebles no se ha visto: se oscurece para que se lea como sombra y no como un espejo
    doble.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;'); };
    r.geos.forEach((g, i) => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 1, cz), 60); const m = new THREE.Mesh(g, i === 1 ? uno : doble); i < 2 ? scene.add(m) : viejos.add(m); });
  } else objs.filter(o => !fin.poses.has(o.id)).forEach(o => scene.add(dibuja(o, o.caja)));
  scene.add(viejos);
  // relleno: suelo y paredes finas en color neutro, un poco por detrás de la malla
  const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0] + 0.05 * Math.sign(p[0] - cx), -p[1] - 0.05 * Math.sign(p[1] - cz)))), piso = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: mSuelo, side: THREE.DoubleSide }));
  piso.rotation.x = -Math.PI / 2; piso.position.y = -0.02; scene.add(piso);
  const muros = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) return;
    let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (nx * (cx - mx) + nz * (cz - mz) < 0) { nx = -nx; nz = -nz; }
    const g = new THREE.Group(); g.position.set(mx, 0, mz); g.rotation.y = Math.atan2(nx, nz);
    const E = 0.09, m = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.06, alto + 0.05), new THREE.MeshBasicMaterial({ color: mPared[i] || new THREE.Color(0xe8ebef).multiplyScalar(0.94 - 0.05 * (i % 2)) })); m.position.set(0, alto / 2 - 0.025, -0.03); g.add(m);
    const canto = new THREE.Mesh(new THREE.BoxGeometry(L + 2 * E, 0.02, E), new THREE.MeshBasicMaterial({ color: 0x94a3b8 })); canto.position.set(0, alto, -0.03 - E / 2); g.add(canto);
    const zoc = new THREE.Mesh(new THREE.BoxGeometry(L + 2 * E, 0.05, E), new THREE.MeshBasicMaterial({ color: 0x94a3b8 })); zoc.position.set(0, 0, -0.03 - E / 2); scene.add(zoc); zoc.applyMatrix4(g.matrix.compose(g.position, g.quaternion, g.scale));
    scene.add(g); muros.push({ g, canto, zoc, nx, nz, mx, mz });
  });

  // --- «Cómo debería quedar»: objetos movidos (macizos) y material nuevo ---
  const futuro = new THREE.Group(), piezas = []; futuro.visible = false; scene.add(futuro);
  const puestoDe = id => (espacio.puestos || []).find(p => [p.mesa, p.silla, ...(p.pantallas || [])].includes(id));
  // Hacia dónde mira cada cosa. La caja no lo dice (0/90/180/270° son la misma caja), así que se deduce del puesto o de la pared.
  function mira(clase, c, id) {
    const pos = i => fin.poses.get(i)?.c || objs.find(o => o.id === i)?.caja.c, cerca = re => objs.filter(o => re.test(o.clase) && o.id !== id).map(o => pos(o.id)).sort((a, b) => Math.hypot(a[0] - c[0], a[2] - c[2]) - Math.hypot(b[0] - c[0], b[2] - c[2]))[0];
    const p = puestoDe(id), hacia = q => q ? [q[0] - c[0], q[2] - c[2]] : null;
    if (clase === 'silla') return hacia((p?.mesa && pos(p.mesa)) || cerca(/^mesa$/));
    if (/pantalla|ordenador|teclado|reposapies|flexo/.test(clase)) { const s = (p?.silla && pos(p.silla)) || cerca(/^silla$/); if (s && Math.hypot(s[0] - c[0], s[2] - c[2]) < 2) return hacia(s); }
    // lo demás da la espalda a la pared más cercana
    const m = muros.map(m => ({ m, d: (c[0] - m.mx) * m.nx + (c[2] - m.mz) * m.nz })).sort((a, b) => a.d - b.d)[0]; return m ? [m.m.nx, m.m.nz] : [0, 1];
  }
  function orienta(ry, t, v) { // gira de 90 en 90 hasta que el frente (+z local) mire hacia v
    if (!v || Math.hypot(...v) < 0.05) return { ry, t };
    let m = -9, k = 0; for (let i = 0; i < 4; i++) { const r = ry + i * Math.PI / 2, s = Math.sin(r) * v[0] + Math.cos(r) * v[1]; if (s > m + 0.02) { m = s; k = i; } }
    return { ry: ry + k * Math.PI / 2, t: k % 2 ? [t[2], t[1], t[0]] : t };
  }
  function dibuja(o, p, op = {}) {
    const f = orienta(o.caja.ry || 0, o.caja.t, mira(o.clase, o.caja.c, o.id)), g = new THREE.Group(), m = solido(o.clase, f.t, colores.get(o.id), { ...o.det, ...op });
    m.position.y = -f.t[1] / 2; m.rotation.y = f.ry - (o.caja.ry || 0); g.add(m); g.position.set(...p.c); g.rotation.y = p.ry || 0; return g;
  }
  for (const o of cambian) {
    const p = fin.poses.get(o.id); if (p.fuera) continue; const br = fin.nuevos.find(n => n.pantalla === o.id && n.brazo && n.modelo === 'brazo_monitor');
    const g = dibuja(o, p, { sinPie: !!br }); futuro.add(g); piezas.push({ g, de: { c: o.caja.c, ry: o.caja.ry || 0 }, a: p, id: o.id });
  }
  for (const n of fin.nuevos) {
    // convenio de normes.js: la persona mira hacia -z local. La silla mira hacia allí; pantalla, teclado, lámpara… miran a la persona (+z)
    const g = new THREE.Group(), m = producto(n.modelo, n.t, n.brazo ? { alto: n.brazo.arriba - (n.c[1] - n.t[1] / 2) } : {}); if (/silla/.test(n.modelo)) m.rotation.y = Math.PI;
    m.position.y = -n.t[1] / 2; g.add(m); g.position.set(...n.c); g.rotation.y = n.ry; futuro.add(g); piezas.push({ g, nuevo: true });
  }

  // --- cajas y etiquetas ---
  const cuantos = {}; objs.forEach(o => cuantos[o.clase] = (cuantos[o.clase] || 0) + 1); const va = {};
  const peor = hs => hs.reduce((m, h) => PESO[h.nivel] > PESO[m] ? h.nivel : m, 'info');
  const items = objs.map(o => {
    va[o.clase] = (va[o.clase] || 0) + 1; const nom = NOMBRES[o.clase] || NOMBRES.otro, t = o.caja.t, p = puestoDe(o.id);
    const hs = hall.filter(h => h.objeto === o.id || (!h.objeto && h.puesto && o.clase === 'mesa' && p?.id === h.puesto)).sort((a, b) => PESO[b.nivel] - PESO[a.nivel]);
    return { id: o.id, o, t, hs, nombre: cuantos[o.clase] > 1 ? `${nom} ${va[o.clase]}` : nom, ahora: { c: o.caja.c, ry: o.caja.ry || 0, niv: peor(hs) }, despues: (q => ({ c: q?.c || o.caja.c, ry: q?.ry ?? o.caja.ry ?? 0, fuera: q?.fuera, niv: q ? 'ok' : peor(hs.filter(h => !fin.resueltos.has(h))) === 'info' && hs.some(h => fin.resueltos.has(h)) ? 'ok' : peor(hs.filter(h => !fin.resueltos.has(h))) }))(fin.poses.get(o.id)) };
  });
  fin.nuevos.forEach((n, i) => items.push({ id: 'nuevo' + i, n, t: n.t, hs: [n.h], nombre: CATALOGO.find(p => p.id === n.modelo)?.nombre || 'Material nuevo', ahora: { fuera: true }, despues: { c: n.c, ry: n.ry, niv: 'ok' } }));
  const grupoCajas = new THREE.Group(); scene.add(grupoCajas);
  for (const it of items) {
    it.g = new THREE.Group(); const geo = aristas(it.t, 0.014), geoD = aristas(it.t, 0.006); it.pon = v => { a.geometry = b.geometry = v === 'dentro' ? geoD : geo; }; it.libera = () => { geo.dispose(); geoD.dispose(); };
    it.m1 = new THREE.MeshBasicMaterial({ transparent: true }); it.m2 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthTest: false }); // lo tapado se intuye
    it.cara = new THREE.Mesh(new THREE.BoxGeometry(...it.t), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false }));
    const a = new THREE.Mesh(geo, it.m1), b = new THREE.Mesh(geo, it.m2); b.renderOrder = 3; a.renderOrder = 4; it.g.add(a, b, it.cara); grupoCajas.add(it.g);
    const e = document.createElement('button'); e.type = 'button'; e.className = 'vis-etq'; const t = it.t.map(cm);
    e.innerHTML = `<i></i><span><b>${esc(it.n ? CORTO[it.n.modelo] || it.nombre : it.nombre)}</b><small>${it.n ? 'Material nuevo' : PLANOS.test(it.o.clase) ? `${t[0]} × ${t[1]} cm` : `${t[0]} × ${t[2]} × ${t[1]} cm`}</small></span>`;
    e.onclick = () => api.selecciona(it.id === sel ? null : it.id); capa.append(e); it.e = e; it.i = e.firstChild; it.txt = e.lastChild; it.vol = Math.cbrt(it.t[0] * it.t[1] * it.t[2]);
  }

  // --- cámaras ---
  let W = 1, K = 1, vivo = true, vista = 'arriba', md = 'ahora', sel = null, cajas = true, f = 1 /* 0 = pose original, 1 = nueva */, tope = 0;
  const camA = new THREE.PerspectiveCamera(42, 1, 0.1, 100), camD = new THREE.PerspectiveCamera(68, 1, 0.03, 100); camD.position.set(X0, H, Z0); camD.rotation.order = 'YXZ';
  const cam = () => vista === 'arriba' ? camA : camD, mir = { yaw: 0, pit: -12 };
  const ctrl = new OrbitControls(camA, lienzo); ctrl.enableDamping = true; ctrl.dampingFactor = 0.12; ctrl.maxPolarAngle = Math.PI / 2 - 0.08; ctrl.addEventListener('change', () => pide()); ctrl.addEventListener('start', () => { tocada = true; quitaAyuda(); });
  let tocada = false;
  const interes = items.filter(i => i.o && i.ahora.niv !== 'info');
  { const o = (interes.length ? interes : items.filter(i => i.o)).sort((a, b) => PESO[b.ahora.niv] - PESO[a.ahora.niv])[0]; if (o) mir.yaw = Math.atan2(o.ahora.c[0] - X0, Z0 - o.ahora.c[2]) / RAD; }
  function encuadra() { // vista en la que los objetos quedan al fondo y las paredes que se quitan, delante
    const ang0 = muros.length ? Math.atan2(muros[0].nx, muros[0].nz) : 0; let mejor = 0, mm = 1e9;
    for (let i = 0; i < 4; i++) { const a = ang0 + Math.PI / 5.2 + i * Math.PI / 2, s = items.filter(i => i.o).reduce((s, it) => s + (1 + PESO[it.ahora.niv]) * it.t[1] * ((it.o.caja.c[0] - cx) * Math.sin(a) + (it.o.caja.c[2] - cz) * Math.cos(a)), 0); if (s < mm) { mm = s; mejor = a; } }
    const el2 = (W < K ? 52 : 40) * RAD, dir = new THREE.Vector3(Math.sin(mejor) * Math.cos(el2), Math.sin(el2), Math.cos(mejor) * Math.cos(el2)), obj = new THREE.Vector3(cx, alto * 0.3, cz), v = new THREE.Vector3(), ps = poly.flatMap(p => [[p[0], 0, p[1]], [p[0], alto, p[1]]]);
    ctrl.target.copy(obj);
    for (let k = 0; k < 3; k++) { // se acerca lo justo para que quepa y se centra
      let d = 1.5; for (; d < 40; d *= 1.04) { camA.position.copy(ctrl.target).addScaledVector(dir, d); camA.lookAt(ctrl.target); camA.updateMatrixWorld(); if (ps.every(p => { v.set(...p).project(camA); return Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9 && v.z < 1; })) break; }
      let y0 = 9, y1 = -9; ps.forEach(p => { v.set(...p).project(camA); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }); if (k < 2) ctrl.target.y += (y0 + y1) / 2 * d * Math.tan(21 * RAD) / Math.cos(el2);
    }
    const d = camA.position.distanceTo(ctrl.target); ctrl.minDistance = 0.8; ctrl.maxDistance = d * 1.8; ctrl.update();
  }

  // --- dibujo a petición ---
  let pend = 0; const anims = new Set();
  const pide = () => { if (!pend && vivo) pend = requestAnimationFrame(cuadro); };
  const anima = (ms, paso, clave) => { for (const a of anims) if (a.clave === clave) anims.delete(a); anims.add({ t0: 0, ms, paso, clave }); pide(); };
  function cuadro(t) {
    pend = 0; if (!vivo) return; if (!el.isConnected) { api.parar(); return; }
    for (const a of anims) { a.t0 ||= t; const k = Math.min(1, (t - a.t0) / a.ms); a.paso(suave(k)); if (k >= 1) anims.delete(a); }
    if (vista === 'arriba') ctrl.update();
    dibujaYa(); if (anims.size) pide();
  }
  const mezcla = (a, b) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * f);
  function pose(it) { const a = it.ahora, b = it.despues; return md === 'ahora' || it.n ? (it.n ? b : a) : { ...b, c: mezcla(a.c, b.c), ry: a.ry + (b.ry - a.ry) * f }; }
  function dibujaYa() {
    const c = cam(); camD.rotation.set(mir.pit * RAD, -mir.yaw * RAD, 0);
    for (const m of muros) { m.g.visible = vista === 'dentro' || (c.position.x - m.mx) * m.nx + (c.position.z - m.mz) * m.nz > 0; m.canto.visible = m.zoc.visible = vista === 'arriba'; }
    viejos.visible = md === 'ahora'; futuro.visible = md === 'despues' || !malla;
    for (const p of piezas) {
      p.g.visible = md === 'despues' || !p.nuevo; const k = md === 'despues' ? f : 0;
      if (p.nuevo) p.g.scale.setScalar(Math.max(0.001, k)); else { p.g.position.set(...[0, 1, 2].map(i => p.de.c[i] + (p.a.c[i] - p.de.c[i]) * k)); p.g.rotation.y = p.de.ry + (p.a.ry - p.de.ry) * k; }
    }
    for (const it of items) {
      const e = it[md], p = it.p = pose(it), s = it.id === sel; it.ver = !e.fuera; it.g.visible = it.ver && (cajas || s); it.g.position.set(...p.c); it.g.rotation.y = p.ry;
      it.niv = e.niv || 'ok'; const col = it.n ? NUEVO : NIV[it.niv].c; it.m1.color.set(col); it.m2.color.set(col); it.cara.material.color.set(col); it.cara.visible = s; it.m1.opacity = s || sel === null ? (it.niv === 'info' && !s ? 0.55 : 1) : 0.4; it.m2.opacity = s ? 0.6 : it.niv === 'info' ? 0.08 : 0.22;
    }
    renderer.render(scene, c); etiquetas(c);
  }
  const v3 = new THREE.Vector3();
  function etiquetas(c) { // por prioridad; la que no cabe se queda en un punto con su símbolo
    const puestas = [], puntos = [], choca = (a, l) => l.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]); c.updateMatrixWorld();
    for (const it of items) {
      it.pos = null; if (!it.ver) continue;
      const pr = y => { v3.set(it.p.c[0], y, it.p.c[2]).applyMatrix4(c.matrixWorldInverse); if (v3.z > -0.05) return null; v3.applyMatrix4(c.projectionMatrix); const x = (v3.x + 1) / 2 * W, yy = (1 - v3.y) / 2 * K; return x > 6 && x < W - 6 && yy > 8 && yy < K - tope - 8 ? [x, yy] : null; };
      it.pos = pr(it.p.c[1] + it.t[1] / 2) || pr(it.p.c[1]);
      it.pri = (it.id === sel ? 100 : 0) + (it.n ? 25 : 0) + PESO[it.niv] * 10 + (it.vio ? 1.5 : 0) + Math.min(3, it.vol) - (it.o ? 0.3 * Math.hypot(it.p.c[0], it.p.c[2]) * (vista === 'dentro') : 0);
    }
    for (const it of [...items].sort((a, b) => (b.pri || 0) - (a.pri || 0))) {
      const e = it.e; if (!it.pos) { e.style.display = 'none'; it.vio = false; it.caja = null; continue; }
      e.style.display = ''; it.tw ||= it.txt.offsetWidth; it.th ||= it.txt.offsetHeight;
      const [x, y] = it.pos, w = it.tw, h = it.th, op = [[-w / 2, -h - 11], [12, -h / 2], [-w - 12, -h / 2], [-w / 2, 11]]; let r = null;
      for (const [dx, dy] of op) { let x0 = x + dx, y0 = y + dy; if (dx === -w / 2) x0 = Math.max(4, Math.min(W - w - 4, x0)); const q = [x0 - 2, y0 - 2, x0 + w + 2, y0 + h + 2]; if (q[0] < 0 || q[2] > W || q[1] < 0 || q[3] > K - tope || (sel && !tope && q[2] > W - 340 && W > 760) || choca(q, puestas) || choca(q, puntos)) continue; r = [x0, y0]; puestas.push(q); break; }
      const pt = [x - 9, y - 9, x + 9, y + 9]; it.vio = !!r; it.caja = r;
      if (!r && (choca(pt, puestas) || choca(pt, puntos))) { e.style.display = 'none'; it.pos = null; continue; }
      it.i.style.visibility = r && choca(pt, puestas) ? 'hidden' : '';
      puntos.push(pt); const css = it.n ? NIV.ok.css : NIV[it.niv].css; if (it.css !== css) { it.css = css; e.style.setProperty('--c', css); it.i.textContent = it.n ? '+' : NIV[it.niv].s; }
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; it.txt.style.visibility = r ? '' : 'hidden'; if (r) it.txt.style.transform = `translate(${(r[0] - x).toFixed(1)}px,${(r[1] - y).toFixed(1)}px)`;
      e.classList.toggle('sel', it.id === sel); e.style.zIndex = it.id === sel ? 3 : r ? 2 : 1;
    }
  }

  // --- tocar: arrastrar para mirar (desde dentro), pellizco/rueda, toque para elegir ---
  const dedos = new Map(); let ini = null, sep = 0;
  const fov = v => { camD.fov = Math.max(28, Math.min(88, v)); camD.updateProjectionMatrix(); pide(); };
  const ev = {
    pointerdown(e) { dedos.set(e.pointerId, [e.clientX, e.clientY]); ini = dedos.size === 1 ? [e.clientX, e.clientY, performance.now()] : null; sep = 0; if (vista === 'dentro') { try { lienzo.setPointerCapture(e.pointerId); } catch { } } },
    pointermove(e) {
      const p = dedos.get(e.pointerId); if (!p) return; if (ini && Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 8) ini = null;
      if (vista === 'dentro') {
        quitaAyuda();
        if (dedos.size === 1) { const g = camD.fov / K; mir.yaw -= (e.clientX - p[0]) * g; mir.pit = Math.max(-85, Math.min(85, mir.pit + (e.clientY - p[1]) * g)); anims.forEach(a => a.clave === 'mira' && anims.delete(a)); }
        else { dedos.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (sep) fov(camD.fov * sep / d); sep = d; }
        pide();
      }
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
    },
    pointerup(e) { dedos.delete(e.pointerId); sep = 0; if (ini && performance.now() - ini[2] < 500) pica(e); ini = null; },
    pointercancel(e) { dedos.delete(e.pointerId); sep = 0; ini = null; },
    wheel(e) { if (vista !== 'dentro') return; e.preventDefault(); fov(camD.fov * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0015)); },
    keydown(e) {
      if (e.key === 'Escape') return api.selecciona(null); if (vista !== 'dentro') return;
      const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (!d) return; e.preventDefault(); mir.yaw += d[0]; mir.pit = Math.max(-85, Math.min(85, mir.pit + d[1])); pide();
    },
    webglcontextlost(e) { e.preventDefault(); }, webglcontextrestored() { pide(); }
  };
  for (const k in ev) lienzo.addEventListener(k, ev[k], { passive: false });
  const rayo = new THREE.Raycaster(), inv = new THREE.Matrix4(), rl = new THREE.Ray(), bx = new THREE.Box3(), pt = new THREE.Vector3();
  function pica(e) {
    const r = lienzo.getBoundingClientRect(); rayo.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam());
    let m = 1e9, q = null;
    for (const it of items) if (it.ver) { // gana lo cercano, y entre cosas juntas, lo pequeño (la pantalla antes que la mesa)
      it.g.updateMatrixWorld(); rl.copy(rayo.ray).applyMatrix4(inv.copy(it.g.matrixWorld).invert()); bx.min.set(...it.t.map(v => -v / 2 - 0.03)); bx.max.copy(bx.min).negate();
      if (bx.containsPoint(rl.origin) || !rl.intersectBox(bx, pt)) continue; const s = pt.distanceTo(rl.origin) + 0.9 * it.vol; if (s < m) { m = s; q = it; }
    }
    api.selecciona(q && q.id !== sel ? q.id : null);
  }

  // --- ficha, leyenda, botones ---
  let tAyuda = 0; const quitaAyuda = () => $('.vis-ayuda')?.classList.add('fuera'), ponAyuda = () => { $('.vis-ayuda').classList.remove('fuera'); clearTimeout(tAyuda); tAyuda = setTimeout(quitaAyuda, 6000); };
  function pintaFicha() {
    const it = items.find(i => i.id === sel); ficha.hidden = !it; if (!it) { tope = 0; vistaDesplazada(); return; }
    const t = it.t.map(cm), prod = id => { const p = CATALOGO.find(p => p.id === id); return p ? `<div class="vis-prod"><b>${esc(p.nombre)}</b><p>${esc(p.claves)}</p><small>${esc(p.norma)}</small></div>` : ''; };
    const err = Math.round((espacio.escala?.error || 0.1) * 100), niv = it[md].niv || 'ok';
    ficha.innerHTML = `<button type="button" class="vis-x" aria-label="Cerrar">✕</button><h3>${esc(it.nombre)}</h3>
      <span class="vis-niv" style="--c:${NIV[it.n ? 'ok' : niv].css}">${it.n ? 'Material nuevo' : niv === 'info' ? 'Sin observaciones' : md === 'despues' && it.despues.niv !== it.ahora.niv ? 'Resuelto' : NIV[niv].t}</span>
      <dl><div><dt>Ancho</dt><dd>${t[0]} cm</dd></div><div><dt>Fondo</dt><dd>${t[2]} cm</dd></div><div><dt>Alto</dt><dd>${t[1]} cm</dd></div></dl>
      ${it.n ? prod(it.n.modelo) : `<p class="vis-nota">Medidas aproximadas, con un margen de ± ${err} %.</p>${it.o.tapado ? '<p class="vis-nota">Este objeto estaba tapado en parte y puede medir algo más.</p>' : ''}`}
      ${it.hs.map(h => `<section style="--c:${(NIV[h.nivel] || NIV.info).css}"><h4>${esc(h.titulo)}</h4><p>${esc(h.texto)}</p>${h.solucion ? `<p class="vis-sol"><b>Solución</b><span>${esc(h.solucion)}</span></p>` : ''}${it.n ? '' : prod(h.producto)}${h.norma ? `<small>${esc(h.norma)}</small>` : ''}</section>`).join('') || (it.n ? '' : '<p>No se ha detectado nada que corregir en este objeto.</p>')}`;
    ficha.scrollTop = 0; ficha.querySelector('.vis-x').onclick = () => api.selecciona(null);
    tope = W < 620 ? ficha.offsetHeight : 0; vistaDesplazada();
  }
  function vistaDesplazada() { // con la ficha abierta en el móvil, la habitación sube para no quedar tapada
    for (const c of [camA, camD]) if (tope) c.setViewOffset(W, K, 0, tope * 0.45, W, K); else if (sel && W > 760) c.setViewOffset(W, K, 165, 0, W, K); else c.clearViewOffset();
  }
  const leyenda = () => {
    const q = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
    $('.vis-leyenda').innerHTML = q('#dc2626', 'No cumple') + q('#f59e0b', 'Mejorable') + q('#16a34a', md === 'ahora' ? 'Correcto' : 'Correcto o resuelto') + q('#64748b', 'Sin observaciones') + (md === 'despues' ? hayCambios ? q('#22c55e', 'Material nuevo') : '<span>No hay cambios que dibujar en la habitación.</span>' : '');
    $('.vis-ayuda').textContent = vista === 'arriba' ? 'Gira con un dedo, pellizca para acercarte y toca un objeto para ver sus medidas.' : 'Arrastra para mirar alrededor y toca un objeto para ver sus medidas.';
    el.querySelectorAll('.vis-seg button').forEach(b => { const on = b.dataset.v === (b.parentNode.dataset.g === 'cam' ? vista : md); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  };
  function giraHacia(it) {
    const [x, y, z] = it[md].c || it.despues.c, y0 = mir.yaw, p0 = mir.pit, dy = ((Math.atan2(x - X0, Z0 - z) / RAD - y0) % 360 + 540) % 360 - 180, p1 = Math.max(-60, Math.min(40, Math.atan2(y - H, Math.hypot(x - X0, z - Z0)) / RAD));
    anima(450, k => { mir.yaw = y0 + dy * k; mir.pit = p0 + (p1 - p0) * k; }, 'mira');
  }
  const ponVista = v => { vista = v; ctrl.enabled = v === 'arriba'; items.forEach(i => { i.vio = false; i.pon(v); }); ponAyuda(); leyenda(); const it = items.find(i => i.id === sel); if (v === 'dentro' && it) giraHacia(it); pide(); };
  el.querySelectorAll('.vis-seg button').forEach(b => b.onclick = () => b.parentNode.dataset.g === 'cam' ? ponVista(b.dataset.v) : api.modo(b.dataset.v));
  $('.vis-cajas').onclick = e => { cajas = !cajas; e.currentTarget.setAttribute('aria-pressed', cajas); pide(); };

  function mide() {
    const w = cont.clientWidth, h = cont.clientHeight; if (!w || !h) return; const giro = (w < h) !== (W < K); W = w; K = h; renderer.setSize(w, h, false);
    for (const c of [camA, camD]) { c.aspect = w / h; c.updateProjectionMatrix(); } if (!tocada || giro) encuadra(); if (sel) pintaFicha();
    if (pend) cancelAnimationFrame(pend); pend = 0; pide();
  }
  const ro = new ResizeObserver(mide); ro.observe(cont);

  const api = {
    parar() {
      if (!vivo) return; vivo = false; clearTimeout(tAyuda); cancelAnimationFrame(pend); ro.disconnect(); ctrl.dispose(); for (const k in ev) lienzo.removeEventListener(k, ev[k]);
      items.forEach(i => i.libera()); scene.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); }); tex?.dispose(); renderer.dispose(); renderer.forceContextLoss(); el.innerHTML = '';
    },
    selecciona(id) {
      if (!vivo) return; const it = items.find(i => i.id === id); sel = it ? id : null; if (it?.n && md === 'ahora') api.modo('despues');
      pintaFicha(); if (it && vista === 'dentro') giraHacia(it); pide();
    },
    modo(m) {
      if (!vivo || (m !== 'ahora' && m !== 'despues')) return; const cambia = m !== md; md = m;
      if (items.find(i => i.id === sel)?.[md].fuera) sel = null;
      if (cambia && md === 'despues') { f = 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches) f = 1; else anima(900, k => { f = k; }, 'modo'); }
      if (cambia && md === 'despues' && vista === 'dentro' && !sel) { const it = items.find(i => i.o && fin.poses.has(i.id) && !i.despues.fuera && Math.hypot(i.despues.c[0] - X0, i.despues.c[2] - Z0) > 0.6) || items.find(i => i.n); if (it) giraHacia(it); } // que se vea el cambio
      leyenda(); pintaFicha(); pide();
    },
    captura() { // imagen de lo que se ve, con las etiquetas
      if (!vivo) return null; if (W < 2) mide(); dibujaYa(); const e = lienzo.width / W, c = document.createElement('canvas'); c.width = lienzo.width; c.height = lienzo.height; const x = c.getContext('2d'); x.drawImage(lienzo, 0, 0); x.scale(e, e);
      for (const it of items) if (it.pos) {
        x.fillStyle = it.css; x.beginPath(); x.arc(it.pos[0], it.pos[1], 6, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); if (!it.caja) continue;
        const [a, b] = it.caja; x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.roundRect ? x.roundRect(a, b, it.tw, it.th, 6) : x.rect(a, b, it.tw, it.th); x.fill(); x.strokeStyle = it.css; x.stroke();
        const [n, s] = it.txt.children; x.textAlign = 'center'; x.fillStyle = '#0f172a'; x.font = '700 12px system-ui,sans-serif'; x.fillText(n.textContent, a + it.tw / 2, b + 14, it.tw - 6); x.fillStyle = '#475569'; x.font = '11px system-ui,sans-serif'; x.fillText(s.textContent, a + it.tw / 2, b + 27, it.tw - 6);
      }
      return c.toDataURL('image/jpeg', 0.88);
    }
  };
  leyenda(); ponAyuda(); mide();
  return api;
}
