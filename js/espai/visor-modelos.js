// Modelos sencillos (low-poly) para el visor: el material del catálogo (con acento verde) y los muebles que se mueven.
// Todos: base en y = 0, centrados en x/z, frente hacia +z, metros. t = [ancho, alto, fondo].
import * as THREE from '../../vendor/three/three.module.min.js';

export const NUEVO = 0x22c55e;
const C = { metal: 0x64748b, oscuro: 0x1f2937, negro: 0x111827, claro: 0xe2e8f0, blanco: 0xf8fafc, madera: 0xc99a62, tela: 0x475569, luz: 0x93c5fd };
// tamaño por defecto si la acción no lo trae
export const TAM = {
  silla_ergo: [0.66, 1.1, 0.66], mesa_regulable: [1.4, 0.73, 0.8], reposapies: [0.45, 0.12, 0.33], brazo_monitor: [0.55, 0.52, 0.3], soporte_portatil: [0.28, 0.15, 0.24], teclado_raton: [0.62, 0.03, 0.16],
  estor: [1.2, 1.3, 0.06], flexo: [0.2, 0.5, 0.35], auriculares: [0.18, 0.2, 0.1], anclaje_mueble: [0.3, 0.12, 0.12], mueble_bajo: [0.8, 0.75, 0.4]
};
const mat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.05, ...o });
const mete = (g, geo, c, x, y, z, o) => { const m = new THREE.Mesh(geo, mat(c, o)); m.position.set(x, y, z); g.add(m); return m; };
const caja = (g, w, h, d, c, x, y, z, o) => mete(g, new THREE.BoxGeometry(w, h, d), c, x, y, z, o);
const cil = (g, r1, r2, h, c, x, y, z, o) => mete(g, new THREE.CylinderGeometry(r1, r2, h, 20), c, x, y, z, o);
// placa con las esquinas redondeadas (tumbada: w × d, grosor h)
function placa(g, w, h, d, c, x, y, z, r = 0.04) {
  r = Math.min(r, w / 2.2, d / 2.2); const s = new THREE.Shape(), a = w / 2, b = d / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const m = mete(g, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -h / 2), c, x, y, z); m.rotation.x = -Math.PI / 2; return m;
}
function barra(g, r, c, p, q) {
  const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), m = mete(g, new THREE.CylinderGeometry(r, r, Math.max(0.005, a.distanceTo(b)), 12), c, 0, 0, 0);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); return m;
}
const pantallaLuz = (g, w, h, x, y, z) => mete(g, new THREE.PlaneGeometry(w, h), C.luz, x, y, z, { emissive: 0x3b82f6, emissiveIntensity: 0.45 });

function sillaOficina(g, [w, h, d], tela, acento) {
  const s = Math.min(0.48, h * 0.48), a = Math.min(w, 0.7), r = Math.min(a, d, 0.68) / 2 - 0.03;
  for (let i = 0; i < 5; i++) { const q = i * 2 * Math.PI / 5; barra(g, 0.016, C.metal, [0, 0.11, 0], [Math.sin(q) * r, 0.07, Math.cos(q) * r]); mete(g, new THREE.SphereGeometry(0.03, 12, 8), C.negro, Math.sin(q) * r, 0.03, Math.cos(q) * r); }
  cil(g, 0.025, 0.03, s - 0.13, C.metal, 0, (s + 0.05) / 2, 0); placa(g, a * 0.74, 0.07, Math.min(d, 0.6) * 0.8, tela, 0, s - 0.03, 0.02, 0.08);
  const z = -Math.min(d, 0.62) * 0.37, hb = h - s - 0.1; barra(g, 0.018, C.metal, [0, s - 0.05, z * 0.6], [0, s + 0.16, z - 0.03]);
  const b = placa(g, a * 0.68, 0.05, hb, tela, 0, s + 0.1 + hb / 2, z, 0.09); b.rotation.x = -0.1;
  const l = placa(g, a * 0.56, 0.03, 0.11, acento ?? C.negro, 0, s + 0.2, z + 0.035, 0.04); l.rotation.x = -0.1;
  for (const k of [-1, 1]) { barra(g, 0.014, C.metal, [k * a * 0.4, s - 0.03, 0], [k * a * 0.43, s + 0.2, 0]); placa(g, 0.07, 0.03, 0.25, acento ?? C.negro, k * a * 0.43, s + 0.215, 0.02, 0.03); }
}
function mesaSimple(g, [w, h, d], c) { placa(g, w, 0.03, d, c, 0, h - 0.015, 0, 0.02); for (const x of [-1, 1]) for (const z of [-1, 1]) caja(g, 0.045, h - 0.03, 0.045, C.metal, x * (w / 2 - 0.05), (h - 0.03) / 2, z * (d / 2 - 0.05)); }
function monitor(g, [w, h, d], sinPie, c = C.oscuro) {
  const pie = sinPie ? 0 : Math.min(0.14, h * 0.28), hp = h - pie; caja(g, w, hp, 0.03, c, 0, pie + hp / 2, 0); pantallaLuz(g, w - 0.03, hp - 0.03, 0, pie + hp / 2, 0.017);
  if (!sinPie) { caja(g, 0.05, pie + hp * 0.4, 0.03, C.metal, 0, (pie + hp * 0.4) / 2, -0.03); placa(g, Math.min(0.26, w * 0.5), 0.015, Math.max(0.14, Math.min(d, 0.22)), C.metal, 0, 0.008, -0.01); }
}
function portatil(g, [w, h, d]) { const p = Math.max(0.2, Math.min(d, 0.26)); placa(g, w, 0.018, p, 0x94a3b8, 0, 0.01, 0, 0.015); const t = new THREE.Group(); t.position.set(0, 0.018, -p / 2); t.rotation.x = -0.2; const hp = Math.max(0.16, h - 0.02); caja(t, w, hp, 0.012, C.oscuro, 0, hp / 2, 0); pantallaLuz(t, w - 0.025, hp - 0.03, 0, hp / 2, 0.008); g.add(t); }

// ---------- Muebles existentes (al moverlos) ----------
const SOLIDOS = {
  mesa: (g, t, c) => mesaSimple(g, t, c ?? C.madera),
  silla: (g, t, c, det) => {
    if (!det.tipo || /oficina|gaming/.test(det.tipo)) return sillaOficina(g, t, c ?? C.tela);
    const [w, h, d] = t, s = Math.min(0.47, det.tipo === 'taburete' ? h : h * 0.52), k = c ?? C.madera; placa(g, w, 0.04, d, k, 0, s - 0.02, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) caja(g, 0.03, s - 0.03, 0.03, C.metal, x * (w / 2 - 0.03), (s - 0.03) / 2, z * (d / 2 - 0.03)); if (det.tipo !== 'taburete') caja(g, w, (h - s) * 0.7, 0.03, k, 0, s + (h - s) * 0.65, -d / 2 + 0.02);
  },
  sofa: (g, [w, h, d], c) => { const k = c ?? C.tela, b = 0.14; caja(g, w - 2 * b, h * 0.5, d, k, 0, h * 0.25, 0); caja(g, w, h, 0.18, k, 0, h / 2, -d / 2 + 0.09); for (const x of [-1, 1]) caja(g, b, h * 0.7, d, k, x * (w / 2 - b / 2), h * 0.35, 0); },
  pantalla: (g, t, c, det) => /portatil/.test(det.tipo || '') ? portatil(g, t) : monitor(g, t, det.sinPie),
  tele: (g, t) => monitor(g, t, true), ordenador: (g, t) => { caja(g, ...t, C.oscuro, 0, t[1] / 2, 0); caja(g, t[0] * 0.6, 0.01, 0.005, C.luz, 0, t[1] * 0.8, t[2] / 2); },
  estanteria: (g, [w, h, d], c) => { const k = c ?? C.madera, n = Math.max(2, Math.round(h / 0.38)); for (const x of [-1, 1]) caja(g, 0.025, h, d, k, x * (w / 2 - 0.012), h / 2, 0); caja(g, w, h, 0.012, k, 0, h / 2, -d / 2 + 0.006); for (let i = 0; i <= n; i++) caja(g, w - 0.03, 0.022, d, k, 0, 0.012 + i * (h - 0.024) / n, 0); },
  armario: (g, [w, h, d], c) => { const k = c ?? C.claro, n = Math.max(1, Math.round(w / 0.5)); caja(g, w, h, d - 0.02, k, 0, h / 2, -0.01); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; caja(g, w / n - 0.012, h - 0.05, 0.018, k, x, h / 2, d / 2 - 0.01); caja(g, 0.012, 0.12, 0.02, C.metal, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), h / 2, d / 2 + 0.01); } },
  cajonera: (g, [w, h, d], c) => { const k = c ?? C.claro, n = Math.max(2, Math.round(h / 0.2)); caja(g, w, h, d - 0.02, k, 0, h / 2, -0.01); for (let i = 0; i < n; i++) { const y = (i + 0.5) * h / n; caja(g, w - 0.02, h / n - 0.012, 0.018, k, 0, y, d / 2 - 0.01); caja(g, w * 0.35, 0.012, 0.02, C.metal, 0, y + h / n * 0.25, d / 2 + 0.008); } },
  lampara: (g, [w, h, d]) => { const r = Math.min(w, d) / 2; cil(g, r * 0.6, r * 0.6, 0.02, C.metal, 0, 0.01, 0); barra(g, 0.012, C.metal, [0, 0, 0], [0, h - 0.1, 0]); cil(g, r * 0.6, r, Math.min(0.25, h * 0.3), 0xfef3c7, 0, h - Math.min(0.25, h * 0.3) / 2, 0, { emissive: 0xfde68a, emissiveIntensity: 0.4 }); },
  planta: (g, [w, h, d]) => { const r = Math.min(w, d) / 2; cil(g, r * 0.55, r * 0.42, h * 0.3, 0xb45309, 0, h * 0.15, 0); for (let i = 0; i < 7; i++) { const a = i * 2.4, m = mete(g, new THREE.IcosahedronGeometry(r * 0.5, 0), i % 2 ? 0x3f8f4f : 0x2f7a45, Math.sin(a) * r * 0.42, h * (0.45 + 0.06 * i), Math.cos(a) * r * 0.42); m.scale.y = 1.3; } },
  papelera: (g, [w, h, d], c) => cil(g, Math.min(w, d) / 2, Math.min(w, d) * 0.4, h, c ?? C.metal, 0, h / 2, 0),
  cama: (g, [w, h, d], c) => { const k = w > d; caja(g, w, h * 0.45, d, C.madera, 0, h * 0.22, 0); caja(g, w - 0.04, h * 0.35, d - 0.04, c ?? C.blanco, 0, h * 0.6, 0); caja(g, k ? 0.4 : w * 0.7, 0.1, k ? d * 0.7 : 0.4, C.blanco, k ? -w / 2 + 0.28 : 0, h * 0.82, k ? 0 : -d / 2 + 0.28); }
};
SOLIDOS.sillon = SOLIDOS.sofa;
export function solido(clase, t, color, det = {}) {
  const g = new THREE.Group(), f = SOLIDOS[clase]; t = t.map(v => Math.max(0.02, v));
  if (f) f(g, t, color, det); else caja(g, ...t, color ?? C.claro, 0, t[1] / 2, 0);
  return g;
}

// ---------- Material del catálogo ----------
const PROD = {
  silla_ergo: (g, t) => sillaOficina(g, t, C.oscuro, NUEVO),
  mesa_regulable: (g, [w, h, d]) => { placa(g, w, 0.028, d, 0xe7d3b3, 0, h - 0.014, 0, 0.04); caja(g, w - 0.08, 0.012, 0.012, NUEVO, 0, h - 0.034, d / 2 - 0.012); for (const x of [-1, 1]) { const X = x * (w / 2 - 0.2); caja(g, 0.09, h * 0.55, 0.06, C.claro, X, h * 0.3, 0); caja(g, 0.065, h * 0.45, 0.04, NUEVO, X, h * 0.75, 0); placa(g, 0.08, 0.03, d * 0.85, C.claro, X, 0.016, 0); } caja(g, w - 0.4, 0.04, 0.05, C.claro, 0, h - 0.055, 0); caja(g, 0.1, 0.02, 0.03, C.negro, w / 2 - 0.2, h - 0.045, d / 2 - 0.03); },
  reposapies: (g, [w, h, d]) => { for (const x of [-1, 1]) caja(g, 0.025, h * 0.6, d * 0.7, C.oscuro, x * (w / 2 - 0.05), h * 0.3, 0); const p = new THREE.Group(); p.position.y = h * 0.62; p.rotation.x = Math.atan2(h * 0.7, d); placa(p, w, 0.025, d, NUEVO, 0, 0, 0); for (let i = -2; i <= 2; i++) caja(p, w * 0.8, 0.006, 0.012, 0x15803d, 0, 0.015, i * d * 0.16); g.add(p); },
  // la pantalla la dibuja el visor (es la del cliente); aquí solo el brazo, hasta la altura «alto» de su centro
  brazo_monitor: (g, [w, h, d], { alto }) => { const y = Math.max(0.12, alto ?? h * 0.65), z = -Math.max(0.12, d / 2); caja(g, 0.1, 0.025, 0.1, NUEVO, 0, 0.012, z); barra(g, 0.02, NUEVO, [0, 0, z], [0, y + 0.03, z]); barra(g, 0.017, NUEVO, [0, y, z], [0, y, -0.03]); caja(g, 0.11, 0.11, 0.02, C.oscuro, 0, y, -0.025); if (alto === undefined) monitorEn(g, w, h, y); },
  soporte_portatil: (g, [w, h, d], { alto }) => { h = Math.min(h, 0.2); const a = Math.atan2(h * 0.35, d); for (const x of [-1, 1]) { caja(g, 0.025, 0.012, d, NUEVO, x * w * 0.36, 0.006, 0); barra(g, 0.01, NUEVO, [x * w * 0.36, 0.01, d * 0.42], [x * w * 0.36, h - 0.01, -d * 0.35]); } const p = placa(g, w, 0.012, d, NUEVO, 0, h - 0.012, 0); if (alto === undefined) { const l = new THREE.Group(); portatil(l, [0.33, 0.22, 0.23]); l.position.y = h; g.add(l); } },
  teclado_raton: (g, [w, , d]) => { const k = Math.min(w * 0.72, 0.45), kd = Math.min(d, 0.16), x = -w / 2 + k / 2; placa(g, k, 0.018, kd, C.oscuro, x, 0.01, 0, 0.015); for (let f = 0; f < 4; f++) for (let c = 0; c < 12; c++) caja(g, k / 13.5, 0.008, kd / 5.6, f === 3 && c > 3 && c < 8 ? NUEVO : C.claro, x - k * 0.45 + (c + 0.5) * k * 0.9 / 12, 0.022, -kd * 0.36 + f * kd * 0.24); const r = mete(g, new THREE.SphereGeometry(0.032, 16, 10), NUEVO, w / 2 - 0.05, 0.012, 0.01); r.scale.set(1, 0.65, 1.6); },
  estor: (g, [w, h, d]) => { cil(g, 0.03, 0.03, w, NUEVO, 0, h - 0.03, 0).rotation.z = Math.PI / 2; const b = h * 0.62; caja(g, w - 0.03, b, 0.008, 0xf1f5e9, 0, h - 0.03 - b / 2, 0.015, { transparent: true, opacity: 0.93 }); for (let i = 1; i < 6; i++) caja(g, w - 0.03, 0.004, 0.01, 0xcbd5c0, 0, h - 0.03 - b * i / 6, 0.016); caja(g, w - 0.03, 0.03, 0.02, NUEVO, 0, h - 0.03 - b, 0.015); barra(g, 0.004, C.metal, [w / 2 - 0.03, h - 0.05, 0.03], [w / 2 - 0.03, h * 0.2, 0.03]); },
  flexo: (g, [w, h, d]) => { cil(g, 0.075, 0.08, 0.02, NUEVO, 0, 0.01, -d * 0.25); const c = [0, h * 0.55, -d * 0.42], q = [0, h * 0.95, d * 0.1]; barra(g, 0.009, C.metal, [0, 0.02, -d * 0.25], c); barra(g, 0.009, C.metal, c, q); mete(g, new THREE.SphereGeometry(0.016, 10, 8), NUEVO, ...c); const p = cil(g, 0.028, 0.07, 0.09, NUEVO, 0, h * 0.93, d * 0.17); p.rotation.x = -0.45; const l = mete(g, new THREE.CircleGeometry(0.062, 20), 0xfff7cc, 0, h * 0.93 - 0.042, d * 0.17 + 0.021, { emissive: 0xfde68a, emissiveIntensity: 1, side: THREE.DoubleSide }); l.rotation.x = Math.PI / 2 - 0.45; },
  anclaje_mueble: (g, [w, h, d]) => { for (const x of [-1, 1]) { const X = x * (w / 2 - 0.02); caja(g, 0.04, h, 0.006, NUEVO, X, h / 2, -d / 2 + 0.003); caja(g, 0.04, 0.006, d, NUEVO, X, 0.003, 0); for (const y of [0.35, 0.75]) mete(g, new THREE.SphereGeometry(0.007, 8, 6), C.oscuro, X, h * y, -d / 2 + 0.007); } },
  mueble_bajo: (g, [w, h, d]) => { SOLIDOS.armario(g, [w, h - 0.03, d], C.claro); placa(g, w + 0.02, 0.03, d + 0.02, NUEVO, 0, h - 0.015, 0, 0.02); },
  auriculares: (g, [w, h]) => { const r = Math.min(w, h) * 0.42, y = Math.max(r + 0.04, h * 0.5); mete(g, new THREE.TorusGeometry(r, 0.01, 10, 24, Math.PI), C.oscuro, 0, y, 0); for (const x of [-1, 1]) { const m = cil(g, 0.036, 0.036, 0.03, NUEVO, x * r, y - 0.01, 0); m.rotation.z = Math.PI / 2; } barra(g, 0.004, C.oscuro, [-r, y - 0.02, 0], [-r * 0.5, y - 0.09, 0.06]); mete(g, new THREE.SphereGeometry(0.01, 8, 6), NUEVO, -r * 0.5, y - 0.09, 0.06); }
};
function monitorEn(g, w, h, y) { const m = new THREE.Group(); const hp = Math.min(0.36, w * 0.6); monitor(m, [w, hp, 0.05], true); m.position.y = y - hp / 2; g.add(m); }
// Otros ids que se añadan al catálogo: se reconocen por palabras; si no, una caja verde con aristas marcadas.
const PARECIDOS = [[/silla/, PROD.silla_ergo], [/mesa/, PROD.mesa_regulable], [/estor|cortina|persiana|lamina/, PROD.estor], [/teclado|raton/, PROD.teclado_raton], [/reposap/, PROD.reposapies], [/auricular/, PROD.auriculares], [/brazo/, PROD.brazo_monitor],
  [/monitor|pantalla/, (g, t) => { monitor(g, t); caja(g, t[0], 0.012, 0.034, NUEVO, 0, t[1] * 0.29, 0); }],
  [/techo|panel_led|luminaria/, (g, [w, h, d]) => { caja(g, w, h, d, NUEVO, 0, h / 2, 0); caja(g, w * 0.94, 0.006, d * 0.9, 0xffffff, 0, -0.002, 0, { emissive: 0xffffff, emissiveIntensity: 0.9 }); }],
  [/acustic|biombo|mampara/, (g, [w, h, d]) => { caja(g, w, h, d, 0xbbe7c8, 0, h / 2, 0); for (let i = 1; i < 4; i++) caja(g, 0.008, h, d + 0.006, NUEVO, -w / 2 + i * w / 4, h / 2, 0); }],
  [/canaleta|cable|regleta|bandeja/, (g, [w, h, d]) => { caja(g, w, h, d, C.blanco, 0, h / 2, 0); caja(g, w, h * 0.25, d + 0.006, NUEVO, 0, h * 0.85, 0); }],
  [/planta/, (g, t) => SOLIDOS.planta(g, t)], [/estanter/, (g, t) => SOLIDOS.estanteria(g, t, 0xbbe7c8)], [/armario/, (g, t) => SOLIDOS.armario(g, t, 0xbbe7c8)], [/cajon/, (g, t) => SOLIDOS.cajonera(g, t, 0xbbe7c8)],
  [/lampara|flexo/, (g, t) => t[1] > 1 ? SOLIDOS.lampara(g, t) : PROD.flexo(g, t)]];
export function producto(id, t, op = {}) {
  const g = new THREE.Group(), f = PROD[id] || PARECIDOS.find(([re]) => re.test(id))?.[1]; t = t.map(v => Math.max(0.01, v));
  if (f) f(g, t, op); else {
    caja(g, ...t, 0xbbf7d0, 0, t[1] / 2, 0); const a = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...t)), new THREE.LineBasicMaterial({ color: 0x15803d })); a.position.y = t[1] / 2; g.add(a);
    caja(g, t[0] + 0.004, Math.min(0.03, t[1] * 0.3), t[2] + 0.004, NUEVO, 0, t[1] * 0.8, 0);
  }
  return g;
}
