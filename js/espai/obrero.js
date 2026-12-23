// Trabajo pesado fuera de la pantalla: profundidad y clases de cada fotograma (ONNX en el propio navegador), posiciones, mapa 3D y objetos.
import * as ort from '../../vendor/ort-espai/ort.wasm.min.mjs';
import { posiciones, mm } from './poses.js';
import { situa, superficie, viste, ADE, CLASES } from './fusion.js';
import { objetos, aplanaMesas, puestos, camino } from './objetos.js';

const base = new URL('../../', import.meta.url).href, MED = [0.485, 0.456, 0.406], DES = [0.229, 0.224, 0.225];
ort.env.wasm.wasmPaths = base + 'vendor/ort-espai/';
const nucleos = navigator.hardwareConcurrency || 2;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, nucleos > 4 ? nucleos >> 1 : nucleos - 1)) : 1;
const dice = (fase, p, extra = {}) => postMessage({ tipo: 'progreso', fase, p, ...extra });
let memoria = null; // lo calculado, para poder cambiar la escala sin repetirlo todo

async function baja(url, alAvanzar) {
  const r = await fetch(url); if (!r.ok) throw new Error('No se ha podido descargar el modelo.');
  const tot = +r.headers.get('content-length') || 28e6, l = r.body.getReader(), t = []; let n = 0;
  for (; ;) { const { done, value } = await l.read(); if (done) break; t.push(value); n += value.length; alAvanzar(Math.min(1, n / tot)); }
  const b = new Uint8Array(n); let o = 0; for (const x of t) { b.set(x, o); o += x.length; } return b;
}
// El cálculo ocupa el hilo entero: sin estas pausas no se atienden los mensajes de la página ni se mueve la barra
const respira = () => new Promise(r => setTimeout(r));
let modelos = null, bajado = 0;
const carga = () => modelos ||= (async () => {
  const p = [0, 0], av = i => v => { p[i] = v; bajado = (p[0] + p[1]) / 2; dice('modelos', 0.9 * bajado); };
  const [a, b] = await Promise.all([baja(base + 'vendor/models/espai/profundidad.onnx', av(0)), baja(base + 'vendor/models/espai/clases.onnx', av(1))]), op = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  await respira(); const prof = await ort.InferenceSession.create(a, op); dice('modelos', 0.95); await respira(); const clas = await ort.InferenceSession.create(b, op); dice('modelos', 1); return { prof, clas };
})().catch(e => { modelos = null; throw e; });
function tensor({ data, w, h }) { const n = w * h, o = new Float32Array(n * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) o[c * n + i] = (data[i * 4 + c] / 255 - MED[c]) / DES[c]; return new ort.Tensor('float32', o, [1, 3, h, w]); }
async function mira(F) {
  const M = await carga(), p = await M.prof.run({ pixel_values: tensor(F.paraProf) }), d = p.predicted_depth, pw = F.paraProf.w, ph = F.paraProf.h; mitad = 0.4; avanza(); await respira(); const s = (await M.clas.run({ pixel_values: tensor(F.paraClas) })).logits, [, nc, sh, sw] = s.dims, L = s.data, N = sw * sh, et = new Uint8Array(pw * ph);
  // clase de cada píxel con interpolación bilineal de las puntuaciones (bordes más limpios)
  const v = new Float32Array(nc);
  for (let y = 0; y < ph; y++) { const fy = Math.max(0, Math.min(sh - 1.001, (y + 0.5) * sh / ph - 0.5)), y0 = fy | 0, b = fy - y0; for (let x = 0; x < pw; x++) { const fx = Math.max(0, Math.min(sw - 1.001, (x + 0.5) * sw / pw - 0.5)), x0 = fx | 0, a = fx - x0, k = y0 * sw + x0; let m = -1e9, c = 0; for (let i = 0; i < nc; i++) { const o = i * N + k, q = (L[o] * (1 - a) + L[o + 1] * a) * (1 - b) + (L[o + sw] * (1 - a) + L[o + sw + 1] * a) * b; if (q > m) { m = q; c = i; } } et[y * pw + x] = ADE[c]; } }
  return { prof: Float32Array.from(d.data), etiq: et, pw, ph };
}
const PERSONA = CLASES.indexOf('persona');

function monta(medida) {
  const { fotos, r, vertical, todas } = memoria; dice('mapa', 0.05);
  const sit = situa(fotos, r, { medida, vertical }); dice('mapa', 0.15);
  const M = superficie(fotos, sit, { progreso: p => dice('mapa', 0.15 + 0.5 * p) }), objs = objetos(M, sit, fotos); aplanaMesas(M, objs); dice('mapa', 0.75);
  const X = viste(M, fotos, sit, { nitidez: fotos.map(F => F.nitidez) }), P = puestos(objs), paso = camino(M, sit, objs, P); dice('mapa', 1);
  const cs = sit.cams, med = k => cs.map(c => c.t[k]).sort((a, b) => a - b)[cs.length >> 1];
  postMessage({ tipo: 'listo', malla: { ...X, w: 0, h: 0 }, usadas: r.vale, todas, haySuelo: sit.haySuelo, etiq: fotos.map(F => ({ d: F.etiq, w: F.pw, h: F.ph })),
    vistas: Object.fromEntries(objs.filter(o => o.vista !== null).map(o => [o.id, proyecta(o, sit, fotos)])),
    espacio: { cam: { h: med(1), x: med(0), z: med(2) }, escala: sit.escala, sala: sit.sala, objetos: objs, puestos: P, paso } });
}
// Recuadro del objeto en el fotograma donde mejor se ve (0..1), para clasificarlo con más detalle
function proyecta(o, sit, fotos) {
  const F = fotos[o.vista], k = sit.cams[o.vista], R = k.R, { c, t, ry } = o.caja, co = Math.cos(ry), s = Math.sin(ry); let a = 1, b = 1, d = 0, e = 0;
  for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) for (const l of [-0.5, 0.5]) { const x = i * t[0], z = l * t[2], w = [c[0] + x * co + z * s - k.t[0], c[1] + j * t[1] - k.t[1], c[2] - x * s + z * co - k.t[2]], Z = Math.max(0.1, R[2] * w[0] + R[5] * w[1] + R[8] * w[2]), u = (R[0] * w[0] + R[3] * w[1] + R[6] * w[2]) / Z * sit.f / F.w + 0.5, v = (R[1] * w[0] + R[4] * w[1] + R[7] * w[2]) / Z * sit.f / F.h + 0.5; a = Math.min(a, u); b = Math.min(b, v); d = Math.max(d, u); e = Math.max(e, v); }
  return { foto: o.vista, x: Math.max(0, a), y: Math.max(0, b), X: Math.min(1, d), Y: Math.min(1, e) };
}

// Las imágenes se analizan de una en una según llegan (también mientras se graba o se lee el vídeo)
let cola = Promise.resolve(), hechas = new Map(), pendientes = new Map(), fallo = null, turno = 0, quiere = null, media = 0, mitad = 0, medida = null;
function analiza(id, F) {
  const t = turno; pendientes.set(id, F);
  cola = cola.then(async () => {
    await respira();
    if (t !== turno || !pendientes.has(id) || (quiere && !quiere.has(id))) return;
    await carga(); const t0 = performance.now(); Object.assign(F, await mira(F)); delete F.paraProf; delete F.paraClas;
    if (t !== turno) return;
    pendientes.delete(id); hechas.set(id, F); const ms = performance.now() - t0; media = media ? 0.7 * media + 0.3 * ms : ms; mitad = 0; avanza();
  }).catch(e => { fallo = e; }); // queda pendiente y se reintenta al calcular
}
function avanza() { if (!quiere) return; let n = 0; for (const i of quiere) if (hechas.has(i)) n++; dice('fotos', Math.min(1, (n + mitad) / quiere.size), { n, total: quiere.size, media, queda: media * (quiere.size - n - mitad) / 1000 }); }
function falla(e) { console.error(e); postMessage({ tipo: 'error', mensaje: /memory|alloc|OOM/i.test(e.message) ? 'El móvil se ha quedado sin memoria. Cierra otras pestañas y vuelve a probar.' : e.message }); }

onmessage = async ({ data }) => {
  try {
    if (data.tipo === 'prepara') { await carga().catch(() => { }); return; } // si falla, se reintenta al calcular
    if (data.tipo === 'medida') { medida = data.medida; return; }
    if (data.tipo === 'escala') { if (memoria) monta(data.medida); return; }
    if (data.tipo === 'vacia') { turno++; hechas = new Map(); pendientes = new Map(); quiere = null; return; }
    if (data.tipo === 'foto') { analiza(data.id, data.foto); return; }
    if (data.tipo !== 'calcula') return;
    const t = turno; medida = data.medida; if (!hechas.size) dice('modelos', 0.9 * bajado); await carga(); quiere = new Set(data.ids); avanza(); await cola;
    for (const i of data.ids) if (pendientes.has(i)) analiza(i, pendientes.get(i));
    await cola; if (t !== turno) return; if (data.ids.some(i => !hechas.has(i))) throw fallo;
    const F = data.ids.map((id, i) => Object.assign(hechas.get(id), { nitidez: data.nitidez[i] })); hechas = new Map(); pendientes = new Map(); quiere = null;
    // sensor (convenio three.js) → ejes internos de la cámara (y abajo, z delante)
    const con = F.every(f => f.R); for (const f of F) { f.R = con ? mm(f.R, [1, 0, 0, 0, -1, 0, 0, 0, -1]) : null; f.excluye = (x, y) => f.etiq[Math.min(f.ph - 1, Math.floor(y * f.ph)) * f.pw + Math.min(f.pw - 1, Math.floor(x * f.pw))] === PERSONA; }
    dice('posiciones', 0); await respira(); const r = posiciones(F, { progreso: p => dice('posiciones', p) });
    if (r.vale.length < Math.min(6, F.length)) throw new Error('No se han podido enlazar las imágenes. Graba otra vez más despacio y con buena luz.');
    memoria = { fotos: r.vale.map(i => F[i]), r, vertical: con, todas: F.length }; dice('mapa', 0); await respira(); monta(medida);
  } catch (e) { falla(e); }
};
