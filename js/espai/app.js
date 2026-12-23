// Página del escaneo 3D: elegir cómo grabar → calcular (en este dispositivo) → habitación en 3D, objetos, qué mejorar y material.
import { carga as cargaIdioma, observa, lang, setLang, falta } from '../i18n.js';
import { captura, deVideo } from './captura.js';
import { analiza, pinta } from './normes.js';
import { monta, NOMBRES } from './visor.js';
import { PRIVADO } from './fusion.js';
import { ordenador, movil } from './enlace.js';

const $ = (s, el = document) => el.querySelector(s), main = $('#main'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const m2 = v => v.toLocaleString(lang === 'ca' ? 'ca' : 'es', { maximumFractionDigits: 1 }), MAX = 40;
let obrero = null, visor = null, cap = null, union = null, reloj = 0, est = { lugar: 'oficina', medida: null }, espera = null, vela = null;

// ---------- Trabajador en segundo plano ----------
function trabajador() {
  if (obrero) return obrero; obrero = new Worker(new URL('./obrero.js', import.meta.url), { type: 'module' });
  obrero.onmessage = e => espera?.(e.data); obrero.onerror = e => espera?.({ tipo: 'error', mensaje: 'Este navegador no puede hacer el cálculo. Prueba con Chrome o Safari actualizados.' }); return obrero;
}
const limpia = () => { visor?.parar(); visor = null; cap?.parar?.(); cap = null; union?.parar(); union = null; clearInterval(reloj); };
const PC = matchMedia('(hover: hover) and (pointer: fine)').matches && !/Android|iPhone|iPad/i.test(navigator.userAgent);
async function despierto(si) { try { if (si) vela = await navigator.wakeLock?.request('screen'); else { await vela?.release(); vela = null; } } catch { } }

// ---------- Inicio ----------
function inicio(error = '') {
  limpia(); espera = null; despierto(false);
  main.innerHTML = `<section class="esp-ini">
    <h1>Escanea tu espacio de trabajo en 3D</h1>
    <p class="esp-lead">Graba la habitación con el móvil. La web hace el mapa en 3D, reconoce los objetos, los mide y te dice qué hay que mejorar y cómo.</p>
    ${error ? `<p class="esp-err" role="alert">${esc(error)}</p>` : ''}
    <div class="esp-lugar" role="radiogroup" aria-label="Tipo de espacio">
      <label><input type="radio" name="lug" value="oficina" ${est.lugar === 'oficina' ? 'checked' : ''}><span>Oficina o sala</span></label>
      <label><input type="radio" name="lug" value="casa" ${est.lugar === 'casa' ? 'checked' : ''}><span>Teletrabajo en casa</span></label></div>
    ${PC ? '<button type="button" id="conmovil">Grabar con el móvil y calcular aquí</button>' : '<button type="button" id="grabar">Grabar con la cámara</button>'}
    <div class="esp-otros"><label class="btn"><input type="file" id="fich" accept="video/*,image/*" multiple hidden><span>Usar un vídeo o fotos</span></label><button type="button" id="ejemplo">Ver un ejemplo</button><label class="btn"><input type="file" id="abrir" accept=".espai" hidden><span>Abrir un escaneo guardado</span></label></div>
    <p class="esp-nota">No hay que instalar nada y las imágenes no salen de este dispositivo. La primera vez se descargan unos 70 MB: mejor con wifi.</p>
  </section>`;
  main.querySelectorAll('[name=lug]').forEach(r => r.onchange = () => { est.lugar = r.value; });
  if (PC) $('#conmovil').onclick = conMovil; else $('#grabar').onclick = () => { trabajador().postMessage({ tipo: 'prepara' }); vacia(); limpia(); main.innerHTML = '<div id="cap"></div>'; cap = captura($('#cap'), { onFoto: manda, onReinicio: vacia, onFin: f => { cap = null; calcula(f); }, onCancelar: () => { cap = null; vacia(); inicio(); } }); };
  $('#ejemplo').onclick = () => ejemplo().catch(() => inicio('No se ha podido abrir el ejemplo. Comprueba la conexión.'));
  $('#abrir').onchange = async e => { try { muestra(await lee(await e.target.files[0].arrayBuffer())); } catch { inicio('Este archivo no es un escaneo guardado con esta web.'); } };
  $('#fich').onchange = e => { const l = [...e.target.files]; if (l.length) archivos(l); }; window.scrollTo(0, 0);
}
async function archivos(l) {
  trabajador().postMessage({ tipo: 'prepara' }); vacia(); pantallaCalculo(true); let f = [];
  try {
    const v = l.filter(x => x.type.startsWith('video') || /\.(mp4|mov|webm|m4v)$/i.test(x.name)), i = l.filter(x => !v.includes(x)); let k = 0;
    for (const x of v) { f.push(...await deVideo(x, { onFoto: manda, onProgreso: p => fase('leer', (k + p) / (v.length + (i.length ? 1 : 0))) })); k++; }
    for (const x of i) { const b = await createImageBitmap(x, { imageOrientation: 'from-image' }), e = Math.min(1, 960 / Math.max(b.width, b.height)), c = lienzo(Math.round(b.width * e), Math.round(b.height * e)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.(); f.push({ img: c, R: null }); manda(f[f.length - 1]); }
    if (f.length < 6) throw new Error('Hacen falta al menos 6 fotos que se solapen, o un vídeo de unos 40 segundos.');
    calcula(f, true);
  } catch (e) { vacia(); inicio(e.message); }
}

// ---------- Cálculo ----------
const FASES = [['leer', 'Leer el vídeo'], ['modelos', 'Descargar los modelos'], ['fotos', 'Medir la profundidad y reconocer objetos'], ['posiciones', 'Situar cada imagen en el espacio'], ['mapa', 'Construir el mapa 3D']];
const PESO = { leer: 10, modelos: 15, fotos: 60, posiciones: 7, mapa: 8 };
let paso = null; // {k, p, t, m}: último avance recibido
function pantallaCalculo(leer) {
  clearInterval(reloj); const t0 = Date.now(), hay = FASES.filter(f => leer || f[0] !== 'leer'), suma = hay.reduce((a, f) => a + PESO[f[0]], 0); let max = 0; paso = null;
  main.innerHTML = `<section class="esp-cal"><h2>Calculando el mapa 3D</h2>
    <div class="esp-total"><b id="pct" data-notr>0 %</b><span id="lleva" data-notr>0:00</span></div><div class="esp-barra gran viva" role="progressbar" aria-label="Progreso" aria-valuemin="0" aria-valuemax="100"><i id="tot"></i></div>
    <p id="queda" aria-live="polite">Preparando las imágenes…</p>
    <ol>${hay.map(([k, t]) => `<li data-f="${k}"><b>${t}</b><div class="esp-barra"><i></i></div></li>`).join('')}</ol>
    ${htmlMesa()}<p class="hint">${PC ? 'No cierres esta pantalla.' : 'No cierres esta pantalla ni bloquees el móvil: el cálculo se pararía.'}</p><button type="button" class="sec" id="cancela">Cancelar</button></section>`;
  ponMesa(true); $('#cancela').onclick = () => { obrero?.terminate(); obrero = null; inicio(); }; despierto(true); window.scrollTo(0, 0);
  // Cada foto tarda unos segundos: entre aviso y aviso la barra avanza según lo que ha tardado la anterior
  const pinta = () => {
    const s = Math.floor((Date.now() - t0) / 1000), q = $('#lleva'); if (!q) return clearInterval(reloj); q.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!paso) return;
    const { k, m } = paso, dt = Date.now() - paso.t; let p = paso.p; if (k === 'fotos' && m?.media) p = Math.min(1, p + Math.min(0.5, dt / m.media) / m.total);
    let v = 0; for (const [f] of hay) { if (f === k) { v += PESO[f] * p; break; } v += PESO[f]; } max = Math.max(max, Math.min(99, 100 * v / suma)); $('#pct').textContent = `${Math.floor(max)} %`; $('#tot').style.width = `${max}%`; $('.gran').setAttribute('aria-valuenow', Math.floor(max)); const i = $(`[data-f=${k}] i`); if (i) i.style.width = `${p * 100}%`;
    if (dt > 90000) $('#queda').textContent = PC ? 'Está tardando más de lo normal. Sigue calculando.' : 'Está tardando más de lo normal. Si no avanza, abre esta web en un ordenador y graba con el código QR: allí va mucho más rápido.';
  };
  reloj = setInterval(pinta, 500);
}
const DICE = { modelos: 'Descargando los modelos (solo la primera vez)…', posiciones: 'Encajando las fotos entre sí…', mapa: 'Construyendo la habitación…' };
function fase(k, p, m) {
  paso = { k, p, t: Date.now(), m }; const i = FASES.findIndex(f => f[0] === k); FASES.forEach(([q], j) => { const li = $(`[data-f=${q}]`); if (!li) return; const v = j < i ? 1 : j === i ? p : 0; li.classList.toggle('hecho', v >= 1); li.classList.toggle('ya', j === i && v < 1); $('i', li).style.width = `${v * 100}%`; });
  const q = $('#queda'); if (!q || k === 'leer') return;
  q.textContent = k !== 'fotos' ? DICE[k] : `Foto ${Math.min(m.total, m.n + 1)} de ${m.total}.` + (m.queda > 5 ? m.queda > 90 ? ` Faltan unos ${Math.round(m.queda / 60)} minutos para esta parte.` : ` Faltan unos ${Math.round(m.queda / 10) * 10 || 10} segundos para esta parte.` : '');
}
// La altura de la mesa se pide mientras se espera: con ese dato las medidas pasan de ±15 % a ±6 %
const htmlMesa = () => `<section class="esp-escala"><b>Mientras tanto: ¿cuánto mide de alto la mesa?</b><p class="hint">Mídela con una cinta, del suelo al tablero. Es opcional, pero con ese dato todas las medidas salen más exactas.</p><div class="esp-fila"><label for="mesa">Altura de la mesa</label><input id="mesa" inputmode="decimal" autocomplete="off" value="${est.medida?.mesa ? Math.round(est.medida.mesa * 100) : ''}"><span>cm</span><b id="mesaok" class="esp-ok" role="status"></b></div></section>`;
function ponMesa(calculando) {
  $('#mesa').oninput = e => { const v = parseFloat(e.target.value.replace(',', '.')), ok = v >= 40 && v <= 130; est.medida = ok ? { mesa: v / 100 } : null; $('#mesaok').textContent = ok ? 'Apuntado' : ''; if (calculando) trabajador().postMessage({ tipo: 'medida', medida: est.medida }); };
}

// ---------- Ordenador + móvil ----------
async function conMovil() {
  limpia(); vacia(); trabajador().postMessage({ tipo: 'prepara' }); let F = [], cerrado = false;
  main.innerHTML = `<section class="esp-qr"><h2>Graba con el móvil</h2><p id="uestado" role="status">Preparando el código…</p><div id="ucaja"></div><button type="button" class="sec" id="cancela">Cancelar</button></section>`;
  $('#cancela').onclick = () => { cerrado = true; vacia(); inicio(); }; window.scrollTo(0, 0); const di = t => { const q = $('#uestado'); if (q) q.textContent = t; };
  const cuenta = () => { const q = $('#ucuenta'); if (q) q.textContent = F.length === 1 ? '1 foto recibida' : `${F.length} fotos recibidas`; };
  const grabando = () => {
    di('Móvil conectado. Sigue las instrucciones del móvil: las fotos llegan aquí solas y ya se van calculando.'); if ($('#ufotos')) return;
    $('#ucaja').innerHTML = `<p><b id="ucuenta"></b></p><div id="ufotos" class="esp-fotos"></div>${htmlMesa()}`; ponMesa(false); cuenta(); despierto(true);
  };
  try {
    const [u] = await Promise.all([ordenador({
      onEstado: e => e === 'conectado' ? grabando() : di('Se ha cortado la conexión con el móvil. Esperando a que vuelva…'),
      onFoto: f => { F.push(f); manda(f); const c = lienzo(66, Math.round(66 * f.img.height / f.img.width)); c.getContext('2d').drawImage(f.img, 0, 0, c.width, c.height); $('#ufotos')?.append(c); cuenta(); },
      onVacia: () => { F = []; vacia(); $('#ufotos')?.replaceChildren(); cuenta(); },
      onFin: () => { const u = union; union = null; setTimeout(() => u?.parar(), 4000); calcula(F); } // margen para que el móvil reciba el último aviso
    }), cargaQR()]);
    if (cerrado) return u.parar(); union = u; const url = new URL('./', location.href).href + '#m=' + u.id, q = window.qrcode(0, 'M'); q.addData(url); q.make(); di('Escanea este código con la cámara del móvil.');
    $('#ucaja').innerHTML = `<div class="esp-codigo">${q.createSvgTag(6, 8, 'Código QR', '')}</div><p class="hint">Mejor con el móvil y el ordenador en la misma wifi. No cierres esta página.</p><p class="hint">Las fotos pasan directamente del móvil al ordenador, cifradas. No se guardan en ningún servidor.</p>`; window.__union = url;
  } catch (e) { console.warn(e); if (!cerrado) inicio('No se ha podido preparar la conexión con el móvil. Comprueba internet, o graba desde el móvil y calcula allí.'); }
}
const cargaQR = () => window.qrcode ? null : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode/qrcode.js', import.meta.url); s.onload = ok; s.onerror = ko; document.head.append(s); });
async function desdeMovil(id) {
  limpia(); let F = [], u = null, fin = false, estado = '';
  const pag = (t, x, b = '') => { main.innerHTML = `<section class="esp-qr"><h2>${t}</h2><p>${x}</p>${b}</section>`; };
  const aqui = () => { u?.parar(); history.replaceState(null, '', location.pathname); est.medida = null; vacia(); calcula(F); };
  const graba = () => {
    F = []; fin = false; main.innerHTML = '<div id="cap"></div>';
    cap = captura($('#cap'), { onFoto: f => { F.push(f); u.foto(f); }, onReinicio: () => { F = []; u.vacia(); }, onCancelar: () => { cap = null; u.vacia(); F = []; pag('Grabación cancelada', 'El ordenador sigue esperando.', '<button type="button" id="otra">Grabar otra vez</button>'); $('#otra').onclick = graba; }, onFin: f => { cap = null; F = f; enviando(); u.fin().then(() => { fin = true; prog(...ult); }); if (estado === 'fallo') fallo(); } });
  };
  const enviando = () => { pag('Enviando las fotos al ordenador', 'No cierres esta pantalla.', '<div class="esp-barra gran viva"><i id="env"></i></div>'); prog(...ult); };
  let ult = [0, 1]; const prog = (a, b) => { ult = [a, b]; const i = $('#env'); if (i) i.style.width = `${100 * a / b}%`; if (fin && a >= b) { fin = false; u.parar(); pag('Listo', 'Ya puedes dejar el móvil. El resultado sale en el ordenador.'); } };
  const fallo = () => {
    pag('No se ha podido conectar con el ordenador', 'Comprueba que los dos están en la misma wifi y que la página del ordenador sigue abierta.', `<button type="button" id="rein">Volver a intentarlo</button> ${F.length ? '<button type="button" class="sec" id="aqui">Calcular en este móvil</button>' : '<button type="button" class="sec" id="solo">Usar solo el móvil</button>'}`);
    $('#rein').onclick = () => { F.length ? enviando() : pag('Conectando con el ordenador…', 'Tarda unos segundos.'); u.reintenta(); }; if ($('#aqui')) $('#aqui').onclick = aqui; if ($('#solo')) $('#solo').onclick = () => { u.parar(); history.replaceState(null, '', location.pathname); inicio(); };
  };
  pag('Conectando con el ordenador…', 'Tarda unos segundos.');
  u = await movil(id, { onProgreso: prog, onEstado: e => {
    estado = e; if (e === 'ocupado') return pag('Este código ya se ha usado', 'Pide un código nuevo en el ordenador.');
    if (e === 'conectado' && !cap && !fin && !F.length) graba(); if (e === 'fallo' && !cap) fallo(); // si se corta grabando, se sigue y se avisa al final
  } });
}
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function saca(img, w, h) { const c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }
function nitidez(g, w, h) { let s = 0, q = 0, n = 0; for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) { const k = y * w + x, l = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w]; s += l; q += l * l; n++; } return q / n - (s / n) ** 2; }

// Cada imagen se manda a analizar en cuanto existe: así el cálculo avanza mientras se graba
let numero = 0, medidas = null; // {w, h}: todas con la misma cámara y orientación
const vacia = () => { medidas = null; trabajador().postMessage({ tipo: 'vacia' }); };
function manda(f) {
  const w0 = f.img.width, h0 = f.img.height; medidas ||= { w: w0, h: h0 }; if (w0 !== medidas.w || h0 !== medidas.h) return;
  const L = Math.max(w0, h0), e = 640 / L, w = Math.round(w0 * e), h = Math.round(h0 * e), d = saca(f.img, w, h), gris = new Uint8Array(w * h); for (let i = 0; i < gris.length; i++) gris[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  // 420 px de lado para la profundidad: la mitad de tiempo que a 518 con solo un 1,5 % de diferencia
  const pw = Math.round(w0 * 420 / L / 14) * 14, ph = Math.round(h0 * 420 / L / 14) * 14, s = 384 / Math.min(w0, h0), sw = Math.round(w0 * s / 32) * 32, sh = Math.round(h0 * s / 32) * 32;
  const foto = { w, h, gris, R: f.R ? [...f.R] : null, paraProf: { data: saca(f.img, pw, ph), w: pw, h: ph }, paraClas: { data: saca(f.img, sw, sh), w: sw, h: sh } };
  f.id = ++numero; f.nitidez = nitidez(gris, w, h); trabajador().postMessage({ tipo: 'foto', id: f.id, foto }, [gris.buffer, foto.paraProf.data.buffer, foto.paraClas.data.buffer]);
}
function calcula(fotogramas, leido = false) {
  if (!leido) pantallaCalculo(false);
  fotogramas.forEach(f => { if (!f.id) manda(f); });
  let F = fotogramas.filter(f => f.id); if (F.length > MAX) { const T = F; F = Array.from({ length: MAX }, (_, i) => T[Math.round(i * (T.length - 1) / (MAX - 1))]); }
  import('../clip.js').then(C => C.preloadClip()).catch(() => { }); // se necesita al final
  const mx = F.map(f => f.nitidez).sort((a, b) => a - b)[F.length >> 1] || 1;
  espera = async m => {
    if (m.tipo === 'progreso') return fase(m.fase, m.p, m);
    if (m.tipo === 'error') return inicio(m.mensaje);
    if (m.tipo === 'listo') { try { await acaba(m, F); } catch (e) { console.error(e); inicio('No se ha podido dibujar el mapa 3D.'); } }
  };
  trabajador().postMessage({ tipo: 'calcula', ids: F.map(f => f.id), nitidez: F.map(f => Math.max(0.25, Math.min(1, f.nitidez / mx))), medida: est.medida });
}

// Atlas con todos los fotogramas, ya con lo privado pixelado (pantallas, fotos, carteles, libros y personas)
function atlas(m, F) {
  const { col, fil } = m.malla.atlas, w0 = F[0].img.width, h0 = F[0].img.height, tw = Math.floor(Math.min(576, 4096 / col, 4096 / fil * w0 / h0)), th = Math.round(tw * h0 / w0), A = lienzo(tw * col, th * fil), x = A.getContext('2d'), B = Math.max(8, Math.round(tw / 26));
  m.usadas.forEach((k, i) => {
    const X = (i % col) * tw, Y = Math.floor(i / col) * th, c = lienzo(tw, th), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(F[k].img, 0, 0, tw, th); const { d, w, h } = m.etiq[i], nx = Math.ceil(tw / B), ny = Math.ceil(th / B), p = lienzo(nx, ny), q = p.getContext('2d'); q.drawImage(c, 0, 0, nx * B, ny * B, 0, 0, nx, ny);
    // media de cada bloque reduciendo en dos pasos; se tapa el bloque entero si toca algo privado
    const mt = lienzo(nx * 4, ny * 4), z = mt.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(c, 0, 0, nx * B, ny * B, 0, 0, nx * 4, ny * 4); q.imageSmoothingQuality = 'high'; q.drawImage(mt, 0, 0, nx, ny); const pd = q.getImageData(0, 0, nx, ny).data;
    for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) { let si = false; const x0 = Math.floor((bx * B - 3) / tw * w), x1 = Math.ceil((bx * B + B + 3) / tw * w), y0 = Math.floor((by * B - 3) / th * h), y1 = Math.ceil((by * B + B + 3) / th * h); for (let v = Math.max(0, y0); v < Math.min(h, y1) && !si; v += 2) for (let u = Math.max(0, x0); u < Math.min(w, x1); u += 2) if (PRIVADO.has(d[v * w + u])) { si = true; break; } if (si) { const o = (by * nx + bx) * 4; g.fillStyle = `rgb(${pd[o]},${pd[o + 1]},${pd[o + 2]})`; g.fillRect(bx * B, by * B, B, B); } }
    x.drawImage(c, X, Y);
  });
  return A;
}
// Más detalle de sillas y pantallas con MobileCLIP, sobre el fotograma en el que mejor se ven
async function detalles(m, F) {
  const C = await import('../clip.js');
  for (const o of m.espacio.objetos) {
    if (!/^(silla|ordenador|pantalla)$/.test(o.clase)) continue; const v = m.vistas[o.id]; if (!v || v.X - v.x < 0.06 || v.Y - v.y < 0.05) continue; const img = F[m.usadas[v.foto]].img, W = img.width, H = img.height, silla = o.clase === 'silla';
    const r = await C.classify(img, { originX: v.x * W, originY: v.y * H, width: (v.X - v.x) * W, height: (v.Y - v.y) * H }, silla ? ['tipo', 'reposabrazos', 'respaldo'] : ['pantalla']);
    if (silla) o.det = { tipo: r.tipo.label, p: +r.tipo.p.toFixed(2), ...(r.reposabrazos.p > 0.7 ? { reposabrazos: r.reposabrazos.label } : {}), ...(r.respaldo.p > 0.7 ? { respaldo: r.respaldo.label } : {}) };
    else { o.det = { tipo: r.pantalla.label, p: +r.pantalla.p.toFixed(2) }; if (o.clase === 'ordenador' && /^monitor/.test(o.det.tipo)) o.clase = 'pantalla'; }
  }
}
let origen = null; // fotogramas del escaneo actual (solo en memoria) para poder corregir la escala
async function acaba(m, F) {
  origen = { F }; try { await detalles(m, F); } catch (e) { console.warn(e); }
  const color = atlas(m, F), d = { v: 1, lugar: est.lugar, espacio: m.espacio, malla: { ...m.malla, color }, usadas: m.usadas.length, todas: m.todas, haySuelo: m.haySuelo, editable: true }; muestra(d);
}

// ---------- Resultado ----------
function muestra(d) {
  limpia(); despierto(false); est.lugar = d.lugar || est.lugar; const E = d.espacio, S = E.sala, an = analiza(E, { a: respuestas(), m: {}, lugar: d.lugar }), pocas = d.todas && d.usadas < 0.6 * d.todas, mesa = E.objetos.some(o => o.clase === 'mesa');
  main.innerHTML = `<div class="esp-cab"><h2>${d.ejemplo ? 'Ejemplo de espacio escaneado' : 'Tu espacio en 3D'}</h2></div>
    <p class="esp-datos"><span><b>${m2(S.ancho)} × ${m2(S.largo)} m</b></span><span><b>${m2(S.area)} m²</b></span>${S.alto ? `<span>Altura del techo: <b>${m2(S.alto)} m</b></span>` : ''}<span>Objetos: <b>${E.objetos.length}</b></span><span>Puestos de trabajo: <b>${E.puestos.length}</b></span></p>
    ${pocas ? `<p class="box warnbox">No se han podido enlazar todas las imágenes y falta una parte de la habitación. Para verla entera, graba más despacio y sin saltos.</p>` : ''}
    <div id="visor"></div>
    ${d.editable && mesa ? `<section class="esp-escala"><b>¿Quieres medidas más exactas?</b><p class="hint">Mide con una cinta la altura de una mesa y escríbela aquí. Con ese dato se ajusta todo el mapa.</p><form id="esc"><label for="alt">Altura de la mesa</label><input id="alt" inputmode="decimal" autocomplete="off" value="${est.medida?.mesa ? Math.round(est.medida.mesa * 100) : ''}"><span>cm</span><button type="submit" class="small">Ajustar</button></form><p id="eerr" class="warn" role="alert"></p></section>` : ''}
    <section id="norm"></section>
    <details class="box priv"><summary><b>Todos los objetos y sus medidas</b></summary><table class="esp-tabla"><thead><tr><th>Objeto</th><th>Ancho × fondo × alto</th></tr></thead><tbody>${filas(E)}</tbody></table></details>
    <p class="esp-nota">Las medidas salen de la cámara y tienen un margen de ± ${Math.round(E.escala.error * 100)} %. El servicio de prevención tiene que validar el resultado.</p>
    <p class="esp-nota">Las pantallas, fotos, carteles, libros y personas se pixelan automáticamente. Revisa el mapa antes de compartirlo, porque se puede escapar algo.</p>
    ${d.ejemplo ? '<p class="esp-nota">Imágenes del ejemplo: despacho en casa, licencia CC0 (BlenderKit).</p>' : ''}
    <div class="esp-pie"><button type="button" id="otra">${d.ejemplo ? 'Escanear mi espacio' : 'Escanear otra vez'}</button>${d.ejemplo ? '' : '<button type="button" class="sec" id="guarda">Guardar el escaneo</button>'}</div>`;
  visor = monta($('#visor'), { espacio: E, malla: d.malla, analisis: an }); const ver = id => { visor.selecciona(id); $('#visor').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  pinta($('#norm'), an, { onSelecciona: ver }); main.querySelectorAll('[data-o]').forEach(b => b.onclick = () => ver(b.dataset.o)); $('#otra').onclick = () => { est.medida = null; inicio(); };
  if ($('#guarda')) $('#guarda').onclick = async e => { const b = e.currentTarget; b.disabled = true; const a = document.createElement('a'); a.href = URL.createObjectURL(await escribe(d)); a.download = `espacio-${new Date().toISOString().slice(0, 10)}.espai`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); b.disabled = false; };
  if ($('#esc')) $('#esc').onsubmit = e => { e.preventDefault(); const v = parseFloat($('#alt').value.replace(',', '.')); if (!(v >= 40 && v <= 130)) { $('#eerr').textContent = 'Escribe la altura en centímetros, entre 40 y 130.'; return; } est.medida = { mesa: v / 100 }; const { F } = origen; pantallaCalculo(false); trabajador().postMessage({ tipo: 'escala', medida: est.medida }); origen = { F }; };
  window.__espai = d; window.scrollTo(0, 0);
}
function filas(E) { const n = {}, t = {}; E.objetos.forEach(o => t[o.clase] = (t[o.clase] || 0) + 1); return E.objetos.map(o => { n[o.clase] = (n[o.clase] || 0) + 1; const c = o.caja.t.map(v => Math.round(v * 100)); return `<tr><td><button type="button" data-o="${o.id}">${NOMBRES[o.clase] || 'Objeto'}${t[o.clase] > 1 ? ' ' + n[o.clase] : ''}</button></td><td>${c[0]} × ${c[2]} × ${c[1]} cm${o.tapado ? ' <span class="hint">Visto solo en parte</span>' : ''}</td></tr>`; }).join(''); }
// Si hay una evaluación abierta en este dispositivo, se aprovechan sus respuestas (lámpara, cortinas, teclado…)
function respuestas() { try { const c = sessionStorage.getItem('tt-actual'), e = JSON.parse(localStorage.getItem('tt-evaluaciones-v2') || '{}'); return (c && e[c]?.data?.a) || {}; } catch { return {}; } }

// ---------- Guardar y abrir: un solo archivo ----------
// «ESP1» · longitud de la cabecera · cabecera JSON · bloques binarios seguidos (posiciones en milímetros y uv en 16 bits)
async function escribe(d) {
  const M = d.malla, jpg = new Uint8Array(await (await new Promise(r => M.color.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer()), P = Int16Array.from(M.pos, v => Math.max(-32767, Math.min(32767, Math.round(v * 1000)))), U = Uint16Array.from(M.uv, v => Math.round(Math.max(0, Math.min(1, v)) * 65535)), b = [P, U, M.idx, M.etiq, jpg];
  const cab = new TextEncoder().encode(JSON.stringify({ v: 1, lugar: d.lugar, espacio: d.espacio, usadas: d.usadas, todas: d.todas, clases: M.clases, atlas: M.atlas, n: b.map(x => x.byteLength) })), pre = new Uint8Array(8); pre.set([69, 83, 80, 49]); new DataView(pre.buffer).setUint32(4, cab.length, true);
  return new Blob([pre, cab, ...b.map(x => new Uint8Array(x.buffer, x.byteOffset, x.byteLength))], { type: 'application/octet-stream' });
}
async function lee(buf) {
  const v = new DataView(buf); if (v.getUint32(0, false) !== 0x45535031) throw new Error('formato'); const n = v.getUint32(4, true), c = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))); let o = 8 + n; const b = c.n.map(l => { const s = buf.slice(o, o + l); o += l; return s; });
  const im = await createImageBitmap(new Blob([b[4]], { type: 'image/jpeg' })), color = lienzo(im.width, im.height); color.getContext('2d').drawImage(im, 0, 0);
  return { ...c, malla: { pos: Float32Array.from(new Int16Array(b[0]), v => v / 1000), uv: Float32Array.from(new Uint16Array(b[1]), v => v / 65535), idx: new Uint32Array(b[2]), etiq: new Uint8Array(b[3]), clases: c.clases, atlas: c.atlas, color } };
}
async function ejemplo() { main.innerHTML = '<p>Abriendo el ejemplo…</p>'; const r = await fetch(new URL('../../espai/exemple.espai', import.meta.url)); if (!r.ok) throw new Error(); const d = await lee(await r.arrayBuffer()); d.ejemplo = true; muestra(d); }

// ---------- Arranque ----------
window.__sinTraducir = falta; window.__calcula = calcula; window.__manda = manda; window.__escribe = escribe;
document.querySelectorAll('.langsw button').forEach(b => { b.classList.toggle('on', b.dataset.l === lang); b.onclick = () => setLang(b.dataset.l); });
(async () => {
  // La primera vez se recarga la página una vez para que el service worker active el cálculo con varios núcleos
  if (!location.hash.startsWith('#m=') && 'serviceWorker' in navigator && !window.crossOriginIsolated) {
    try { await navigator.serviceWorker.register(new URL('../../espai/sw.js', import.meta.url)); await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 4000))]); if (!sessionStorage.getItem('esp-sw')) { sessionStorage.setItem('esp-sw', '1'); location.reload(); return; } } catch { }
  }
  await cargaIdioma(); observa(); const con = location.hash.match(/^#m=(espai-[0-9a-f]{32})$/); if (con) desdeMovil(con[1]); else if (/[?#]ejemplo|[?#]exemple/.test(location.href)) ejemplo().catch(() => inicio()); else inicio();
})();
