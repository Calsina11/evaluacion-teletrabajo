import { STEPS } from './steps.js';
import { carga as cargaIdioma, observa, lang, setLang, falta as sinTraducir } from './i18n.js';
import { evaluate, verdict, companyList } from './evaluate.js';
import { figure, pair, loadPhotos } from './illus.js';
import * as Noise from './noise.js';
import * as Light from './light.js';
import * as V from './vision.js';
import { recorrido } from './recorrido.js';
import { rosa } from './rosa.js';
import { datosPlano, planta, lateral, LEYENDA } from './plano.js';
import { ZONAS, FRECS, intTexto } from './interpreta.js';

// ---------------- Evaluaciones con código ----------------
// Cada evaluación se guarda en este dispositivo con su propio código. Se puede salir y volver
// a entrar con el código hasta que se cierre. Varias personas pueden hacerla a la vez,
// cada una en su móvil (o varias en el mismo dispositivo, cada una con su código).
const STORE = 'tt-evaluaciones-v2';
let current = null; // código activo
const state = { step: 0, a: {}, m: {} };
let cleanup = [];

function allEvals() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
function writeEvals(e) { localStorage.setItem(STORE, JSON.stringify(e)); }
function save() {
  if (!current) return;
  const e = allEvals();
  e[current] = { ...(e[current] || { creada: new Date().toISOString() }), actualizada: new Date().toISOString(), data: state };
  writeEvals(e);
}
function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c; const e = allEvals();
  do { c = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => abc[b % abc.length]).join(''); } while (e[c]);
  return c.slice(0, 3) + '-' + c.slice(3);
}
function openEval(code) {
  const e = allEvals();
  if (!e[code]) return false;
  current = code;
  Object.assign(state, { step: 0, a: {}, m: {} }, e[code].data || {});
  sessionStorage.setItem('tt-actual', code);
  return true;
}
function closeEval() {
  const e = allEvals();
  if (e[current]) { e[current].cerrada = new Date().toISOString(); writeEvals(e); }
}
function isClosed() { const e = allEvals(); return !!(current && e[current] && e[current].cerrada); }
function leave() { document.body.classList.add('en-inicio'); current = null; sessionStorage.removeItem('tt-actual'); Object.assign(state, { step: 0, a: {}, m: {} }); renderHome(); }

// ---------- Pantalla de inicio ----------
const BASE_URL = location.origin + location.pathname;
const esOrdenador = () => matchMedia('(pointer: fine)').matches && innerWidth >= 820;
const DEMO_KEY = 'tt-demo';
const demoOn = () => localStorage.getItem(DEMO_KEY) !== '0'; // en el prototipo, activado por defecto
function qrSvg(url, cell = 4) {
  try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag(cell, 8, 'Código QR', ''); }
  catch { return ''; }
}
function crearEval(code = newCode()) {
  const e = allEvals();
  if (!e[code]) { e[code] = { creada: new Date().toISOString(), data: { step: 0, a: { demo_img: demoOn() }, m: {} } }; writeEvals(e); }
  openEval(code); confirmed = new Set();
  return code;
}

function renderHome(msg = '') {
  cleanup.forEach(f => { try { f(); } catch { } }); cleanup = [];
  $('#progress-bar').style.width = '0';
  $('#progress-label').textContent = '';
  document.body.classList.add('en-inicio');
  const pc = esOrdenador();
  $('#main').innerHTML = `
    <section class="hero">
      <div class="hero-txt">
        <p class="kicker">Prevención de riesgos laborales · Teletrabajo</p>
        <h1>Evalúa tu puesto de teletrabajo con el móvil</h1>
        <p class="lead">En unos 10 minutos, la cámara mide tu mesa, pantalla, silla, luz y ruido, y te hace unas preguntas. El servicio de prevención recibe un informe sin tener que ir a tu casa.</p>
        <ul class="pasos3">
          <li><span>1</span><div><b>Prepárate</b><small>Móvil y un folio A4</small></div></li>
          <li><span>2</span><div><b>Recorrido guiado</b><small>Cámara y voz, 5 tomas</small></div></li>
          <li><span>3</span><div><b>Preguntas cortas</b><small>Y ves tu informe</small></div></li>
        </ul>
        <div class="sellos"><span>🔒 Nada sale del móvil</span><span>⚖️ Ley 10/2021 · RD 488/1997</span><span>🧾 Método ROSA</span></div>
      </div>
      <div class="hero-card">
        <h3>Empezar</h3>
        <button type="button" id="hnew" class="grande">Crear evaluación nueva</button>
        <p class="hint">Te daremos un código para poder salir y continuar después.</p>
        <div class="sep"><span>o continúa una evaluación</span></div>
        <div class="num"><input type="text" id="hcode" placeholder="ABC-123" autocomplete="off" autocapitalize="characters" aria-label="Código de evaluación"><button type="button" id="hgo" class="sec">Continuar</button></div>
        <p class="warn">${esc(msg)}</p>
        <p class="hint">Se continúa desde el mismo móvil y navegador donde se empezó.</p>
      </div>
    </section>
    <div class="home-grid">
      ${pc ? `<section class="home-card qr-card">
        <div>${qrSvg(BASE_URL)}</div>
        <div><h3>📱 Hazlo desde el móvil</h3><p>Estás en un ordenador. La evaluación se hace con la cámara del móvil: escanea este código para abrir la web allí.</p></div>
      </section>` : ''}
      <section class="home-card demo-card">
        <h3>🎓 Modo demostración (TFG)</h3>
        <label class="switch"><input type="checkbox" id="hdemo" ${demoOn() ? 'checked' : ''}><span></span> Guardar imágenes con las medidas dibujadas para el informe</label>
        <p class="hint">Solo en este dispositivo. En un uso real estaría desactivado: no se guardaría ninguna imagen.</p>
        <button type="button" class="sec" id="hdemoej">Ver un informe de ejemplo</button>
      </section>
      <section class="home-card demo-card">
        <h3>🧊 Escaneo 3D de la habitación</h3>
        <p>Graba una oficina o una habitación con el móvil y obtén un mapa en 3D con los objetos medidos, lo que no cumple y cómo mejorarlo.</p>
        <a class="btn" href="espai/">Escanear un espacio</a>
        <a class="btn sec" href="espai/?ejemplo">Ver un ejemplo</a>
      </section>
    </div>`;
  $('#hnew').onclick = () => {
    const c = crearEval();
    if (!pc) { document.body.classList.remove('en-inicio'); return render(true); }
    // En ordenador: elegir entre pasar al móvil (QR con el código) o seguir aquí
    $('#main').innerHTML = `
      <section class="elegir">
        <h2>¿Dónde quieres hacer la evaluación?</h2>
        <p class="lead">Tu código es <b class="code">${c}</b>. La evaluación necesita la cámara y el micrófono, por eso es mejor hacerla con el móvil.</p>
        <div class="elegir-grid">
          <div class="home-card opcion recomendada">
            <span class="badge">Recomendado</span>
            <h3>📱 Pasar al móvil</h3>
            <div class="qr-big">${qrSvg(BASE_URL + '?c=' + c, 5)}</div>
            <p>Abre la <b>cámara del móvil</b> y apunta a este código. Se abrirá la evaluación <b>${c}</b> directamente en el móvil.</p>
          </div>
          <div class="home-card opcion">
            <h3>💻 Seguir en este dispositivo</h3>
            <p>Solo si este ordenador tiene cámara y lo puedes mover hasta la mesa y la silla. Sirve para probar la herramienta o ver cómo funciona.</p>
            <button type="button" id="aqui" class="sec grande">Seguir aquí</button>
            <p class="hint">También puedes salir y continuar más tarde con el código ${c}.</p>
            <button type="button" class="link" id="volver">← Volver al inicio</button>
          </div>
        </div>
      </section>`;
    $('#aqui').onclick = () => { document.body.classList.remove('en-inicio'); render(true); };
    $('#volver').onclick = () => leave();
  };
  const go = () => {
    const code = $('#hcode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{3})(.{3})$/, '$1-$2');
    if (openEval(code)) { confirmed = new Set(); document.body.classList.remove('en-inicio'); render(); } else renderHome('No hay ninguna evaluación con ese código en este dispositivo.');
  };
  $('#hgo').onclick = go;
  $('#hcode').onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#hdemo').onchange = e => localStorage.setItem(DEMO_KEY, e.target.checked ? '1' : '0');
  $('#hdemoej').onclick = () => { crearEval(); document.body.classList.remove('en-inicio'); loadDemo(); };
}

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- Render ----------------
function render(justCreated = false) {
  if (!current) return renderHome();
  if (isClosed()) state.step = STEPS.length - 1;
  cleanup.forEach(f => { try { f(); } catch { } });
  cleanup = [];
  const step = STEPS[state.step];
  const main = $('#main');
  $('#progress-bar').style.width = `${(state.step / (STEPS.length - 1)) * 100}%`;
  $('#progress-label').innerHTML = `Paso ${state.step + 1} de ${STEPS.length} · Código <b>${current}</b> · <button type="button" class="link light" id="salir">Salir</button>`;
  $('#salir').onclick = () => { save(); leave(); };

  if (step.id === 'informe') {
    main.innerHTML = renderReport(); bindReport(); window.scrollTo(0, 0);
    const mq = $('#maqueta3d');
    if (mq) import('./maqueta3d.js').then(M => { const v = M.monta(mq, state.a, state.m); cleanup.push(v.parar); }).catch(e => { console.warn(e); mq.innerHTML = '<p class="small">No se ha podido mostrar la maqueta 3D en este navegador.</p>'; });
    return;
  }

  main.innerHTML = `
    <h2>${esc(step.title)}</h2>
    ${step.why ? `<p class="why"><b>Para qué sirve:</b> ${esc(step.why)}</p>` : ''}
    ${justCreated ? `<div class="box code-box"><div>Tu código es <b class="code">${current}</b>. Apúntalo: lo necesitarás para continuar si sales.</div></div>` : ''}
    ${step.html || ''}
    <div class="widgets">${(step.widgets || []).map(w => `<section class="widget" id="w-${w}"></section>`).join('')}</div>
    <form id="qs">${step.questions.map(renderQ).join('')}</form>
    <nav class="nav">
      ${state.step > 0 ? '<button type="button" class="sec" id="prev">← Anterior</button>' : '<span></span>'}
      <button type="button" id="next">${state.step === STEPS.length - 2 ? 'Ver resultado' : 'Siguiente →'}</button>
    </nav>
`;

  bindQuestions(step);
  (step.widgets || []).forEach(w => WIDGETS[w]($(`#w-${w}`)));
  $('#next').onclick = () => next(step);
  const prev = $('#prev'); if (prev) prev.onclick = () => go(state.step - 1);
  const demo = $('#demo'); if (demo) demo.onclick = loadDemo;
  window.scrollTo(0, 0);
}

function visible(q) { return !q.showIf || q.showIf(state.a, state.m); }

function renderQ(q) {
  if (!visible(q)) return '';
  const v = state.a[q.id];
  const ref = ''; // las referencias normativas no se muestran para no condicionar las respuestas
  const hint = q.hint ? `<span class="hint">${esc(q.hint)}</span>` : '';
  let input = '';
  switch (q.type) {
    case 'check':
      return `<label class="q check"><input type="checkbox" name="${q.id}" ${v ? 'checked' : ''}> ${esc(q.label)}</label>`;
    case 'yesno':
      input = `<div class="opts row">${[['si', 'Sí'], ['no', 'No'], ['np', 'No procede']].map(([k, l]) =>
        `<label class="opt ${v === k ? 'on' : ''}"><input type="radio" name="${q.id}" value="${k}" ${v === k ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
      break;
    case 'radio':
      input = `<div class="opts">${q.options.map(([k, l]) =>
        `<label class="opt ${v === k ? 'on' : ''}"><input type="radio" name="${q.id}" value="${k}" ${v === k ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div>`;
      break;
    case 'imgchoice':
      input = `<div class="opts imgs">${q.options.map(([k, l, img]) =>
        `<label class="opt img ${v === k ? 'on' : ''}"><input type="radio" name="${q.id}" value="${k}" ${v === k ? 'checked' : ''}>${figure(img, '')}<span>${esc(l)}</span></label>`).join('')}</div>`;
      break;
    case 'multi': {
      const arr = Array.isArray(v) ? v : [];
      input = `<div class="opts">${q.options.map(([k, l]) =>
        `<label class="opt ${arr.includes(k) ? 'on' : ''}"><input type="checkbox" name="${q.id}" value="${k}" ${arr.includes(k) ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div>`;
      break;
    }
    case 'scale':
      input = `<div class="opts row scale">${Array.from({ length: q.max - q.min + 1 }, (_, i) => q.min + i).map(n =>
        `<label class="opt ${+v === n ? 'on' : ''}"><input type="radio" name="${q.id}" value="${n}" ${+v === n ? 'checked' : ''}>${n}</label>`).join('')}</div>
        <div class="scale-labels"><span>${esc(q.labels[0])}</span><span>${esc(q.labels[1])}</span></div>`;
      break;
    case 'number':
      input = `<div class="num"><input type="number" inputmode="decimal" name="${q.id}" value="${v ?? ''}" min="${q.min}" max="${q.max}" step="any"><span>${esc(q.unit)}</span></div>`;
      break;
  }
  if (q.auto) {
    // Dato automático: no se pide; se muestra lo detectado y se puede corregir si hace falta
    const has = v !== undefined && v !== '';
    const txt = !has ? '' : q.type === 'number' ? `${Math.round(v)} ${q.unit}` : q.type === 'yesno' ? ({ si: 'Sí', no: 'No', np: 'No procede' }[v] || v) : v;
    const shown = has ? `<b>${esc(txt)}</b> <span class="det">detectado</span>` : '<i class="nd">no detectado: indícalo tú</i>';
    return `<details class="q auto" data-q="${q.id}" ${has ? '' : 'open'}><summary>${esc(q.label)}: ${shown}</summary><p class="hint">Solo si quieres corregirlo o la medición no ha funcionado:</p>${input}</details>`;
  }
  return `<div class="q" data-q="${q.id}"><div class="label">${esc(q.label)}${q.optional ? ' <i>(opcional)</i>' : ''}</div>${ref}${hint}${input}</div>`;
}

function bindQuestions(step) {
  const form = $('#qs');
  form.addEventListener('change', e => {
    const t = e.target, q = step.questions.find(x => x.id === t.name);
    if (!q) return;
    if (q.type === 'check') state.a[q.id] = t.checked;
    else if (q.type === 'multi') state.a[q.id] = [...form.querySelectorAll(`input[name="${q.id}"]:checked`)].map(i => i.value);
    else if (q.type === 'number') state.a[q.id] = t.value === '' ? undefined : +t.value;
    else if (q.type === 'scale') state.a[q.id] = +t.value;
    else state.a[q.id] = t.value;
    save();
    // re-render solo si alguna pregunta depende de otra
    if (step.questions.some(x => x.showIf)) {
      const y = window.scrollY; $('#qs').innerHTML = step.questions.map(renderQ).join(''); window.scrollTo(0, y);
    } else {
      form.querySelectorAll(`input[name="${q.id}"]`).forEach(i => i.closest('.opt')?.classList.toggle('on', i.checked));
    }
  });
}

function setAnswer(id, val) {
  state.a[id] = val; save();
  const inp = document.querySelector(`input[name="${id}"]`);
  if (inp) { inp.value = val; inp.classList.add('flash'); setTimeout(() => inp.classList.remove('flash'), 900); }
  const sum = document.querySelector(`details[data-q="${id}"] summary b`);
  if (sum) sum.textContent = `${Math.round(val)} ${sum.textContent.split(' ').slice(1).join(' ')}`;
  else { const d = document.querySelector(`details[data-q="${id}"] summary`); const q = STEPS[state.step].questions.find(x => x.id === id);
    if (d && q) d.innerHTML = `${esc(q.label)}: <b>${esc(Math.round(val))} ${esc(q.unit)}</b> (calculado automáticamente)`; }
}

function next(step) {
  if (step.id === 'inicio' && !state.a.consent) { alertBox('Marca la casilla para continuar.'); return; }
  const pending = step.questions.filter(q => visible(q) && !q.optional && !q.auto && q.type !== 'check' &&
    (state.a[q.id] === undefined || state.a[q.id] === '' || (Array.isArray(state.a[q.id]) && !state.a[q.id].length)));
  if (pending.length && !state._skipWarn) {
    pending.forEach(q => document.querySelector(`[data-q="${q.id}"]`)?.classList.add('missing'));
    if (!confirmBox(`Quedan ${pending.length} preguntas sin responder (marcadas en rojo). Las que falten no se tendrán en cuenta en el resultado.`)) return;
  }
  go(state.step + 1);
}

function go(i) {
  const dir = i >= state.step ? 1 : -1;
  i = Math.max(0, Math.min(STEPS.length - 1, i));
  // los pasos marcados como skipIfEmpty se saltan si no tienen ninguna pregunta visible
  while (STEPS[i] && STEPS[i].skipIfEmpty && !STEPS[i].questions.some(visible) && i > 0 && i < STEPS.length - 1) i += dir;
  state.step = i; save(); render();
}

let confirmed = new Set();
function confirmBox(msg) {
  // primer clic avisa; segundo clic en "Siguiente" continúa
  const k = state.step;
  if (confirmed.has(k)) return true;
  confirmed.add(k);
  alertBox(msg + ' Pulsa otra vez «Siguiente» para continuar.');
  return false;
}
function alertBox(msg) {
  let el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 5000);
}

// ---------------- Widgets ----------------
function photoInput(label, capture = 'environment') {
  return `<label class="btn file">${label}<input type="file" accept="image/*" capture="${capture}" hidden></label>`;
}
function loadImage(file) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = URL.createObjectURL(file); });
}
function status(el, msg, cls = '') { const s = $('.status', el); s.className = 'status ' + cls; s.innerHTML = msg; }

const WIDGETS = {
  recorrido(el) { recorrido(el, { state, save, status, esc, cleanup, setAnswer }); },
  glareDesk(el) {
    el.innerHTML = `<h3>Foto de la superficie de la mesa</h3>
      <p>Siéntate en tu sitio, con las luces como las tienes al trabajar, y haz una foto de la mesa <b>desde tu posición, mirando hacia la pantalla</b>.</p>
      ${photoInput('📷 Hacer foto de la mesa')}
      <div class="status"></div><canvas class="out" hidden></canvas>`;
    $('input', el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const img = await loadImage(f);
      const cv = $('canvas', el); cv.hidden = false;
      const r = V.analyzeGlare(img, cv, 'mesa');
      state.m.glareDesk = { fraction: r.fraction, glare: r.glare }; save();
      status(el, r.glare
        ? `Foto analizada: se han detectado brillos (en rojo).`
        : `Foto analizada.`, 'ok');
      URL.revokeObjectURL(img.src);
    };
  },

  deskA4(el) {
    el.innerHTML = `<h3>Opcional: medir la mesa con un folio A4</h3>
      <div class="pair-wrap">${figure('a4-bien', 'Folio apaisado, entero y plano sobre la mesa')}${figure('a4-mal', 'Folio cortado o doblado')}</div>
      <p>Pon un folio A4 <b>apaisado</b> sobre la mesa y haz una foto de toda la mesa desde delante, de pie. Después toca en la foto: las 4 esquinas del folio (arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda), luego los dos extremos del <b>ancho</b> de la mesa y los dos del <b>fondo</b>.</p>
      ${photoInput('📷 Foto de la mesa con el A4')}
      <div class="status"></div><div class="tapzone"><canvas class="out" hidden></canvas></div>
      <button type="button" class="sec small" id="a4reset" hidden>Volver a marcar</button>`;
    let img, pts = [];
    const cv = $('canvas', el);
    const names = ['esquina 1 del folio (arriba-izq.)', 'esquina 2 (arriba-der.)', 'esquina 3 (abajo-der.)', 'esquina 4 (abajo-izq.)', 'extremo izquierdo del ancho de la mesa', 'extremo derecho del ancho', 'borde delantero de la mesa (fondo)', 'borde trasero de la mesa (fondo)'];
    const draw = () => {
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0, cv.width, cv.height);
      g.lineWidth = Math.max(2, cv.width / 300);
      pts.forEach((p, i) => {
        g.fillStyle = i < 4 ? '#22c55e' : i < 6 ? '#3b82f6' : '#f97316';
        g.beginPath(); g.arc(p[0], p[1], cv.width / 120, 0, 7); g.fill();
      });
      if (pts.length >= 4) { g.strokeStyle = '#22c55e'; g.beginPath(); pts.slice(0, 4).forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); }
      if (pts.length >= 6) { g.strokeStyle = '#3b82f6'; g.beginPath(); g.moveTo(...pts[4]); g.lineTo(...pts[5]); g.stroke(); }
      if (pts.length >= 8) { g.strokeStyle = '#f97316'; g.beginPath(); g.moveTo(...pts[6]); g.lineTo(...pts[7]); g.stroke(); }
    };
    const prompt = () => {
      if (pts.length < 8) return status(el, `Toca: <b>${names[pts.length]}</b>`);
      const H = V.homography(pts.slice(0, 4), V.A4);
      const d = (a, b) => { const p = V.applyH(H, a), q = V.applyH(H, b); return Math.hypot(p[0] - q[0], p[1] - q[1]) / 10; };
      const w = d(pts[4], pts[5]), f = d(pts[6], pts[7]);
      state.m.deskA4 = { ancho: Math.round(w), fondo: Math.round(f) }; save();
      status(el, `Medida estimada: <b>${Math.round(w)} × ${Math.round(f)} cm</b>. <button type="button" class="small" id="usea4">Usar estas medidas</button><br><small>Solo es fiable en el plano de la mesa. Si difiere mucho de la cinta, usa la cinta.</small>`, 'ok');
      $('#usea4', el).onclick = () => { setAnswer('m_ancho', Math.round(w)); setAnswer('m_fondo', Math.round(f)); };
    };
    cv.addEventListener('click', e => {
      if (!img || pts.length >= 8) return;
      const r = cv.getBoundingClientRect();
      pts.push([(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]);
      draw(); prompt();
    });
    $('#a4reset', el).onclick = () => { pts = []; draw(); prompt(); };
    $('input', el).onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      img = await loadImage(file);
      const s = Math.min(1, 1600 / img.naturalWidth);
      cv.width = img.naturalWidth * s; cv.height = img.naturalHeight * s; cv.hidden = false;
      pts = []; draw(); prompt(); $('#a4reset', el).hidden = false;
      // Detección de elementos del puesto
      try {
        const objs = await V.detectObjects(img);
        const found = [...new Set(objs.map(o => o.es))];
        state.m.objects = found; save();
        const g = cv.getContext('2d');
        objs.forEach(o => {
          g.strokeStyle = '#eab308'; g.lineWidth = 3;
          g.strokeRect(o.box.originX * s, o.box.originY * s, o.box.width * s, o.box.height * s);
          g.fillStyle = '#eab308'; g.font = `${Math.round(cv.width / 40)}px sans-serif`;
          g.fillText(o.es, o.box.originX * s + 4, o.box.originY * s + cv.width / 35);
        });
        const extra = document.createElement('p');
        extra.className = 'found';
        extra.innerHTML = found.length ? `Elementos reconocidos: <b>${found.join(', ')}</b>` : 'No se han reconocido elementos.';
        el.appendChild(extra);
      } catch (err) { console.warn(err); }
    };
  },

  faceDistance(el) {
    el.innerHTML = `<h3>Medir la distancia a la pantalla con la webcam</h3>
      ${figure('webcam', '')}
      <p><b>Abre esta página en el ordenador con el que trabajas</b> (no en el móvil), siéntate como siempre y mira la pantalla. La cámara mide el tamaño de tu iris (unos 11,7 mm en casi todas las personas) y calcula a qué distancia estás.</p>
      <button type="button" id="fstart">▶️ Activar la webcam</button>
      <div class="status"></div>
      <div class="cam" hidden><video playsinline muted></video><div class="big" id="fdist">—</div></div>
      <details><summary>Calibrar (más precisión)</summary><p>Con una cinta métrica, colócate con los ojos exactamente a 50 cm de la pantalla y pulsa:</p><button type="button" class="sec small" id="fcal">Estoy a 50 cm</button></details>
      <button type="button" id="fsave" hidden>Guardar distancia</button>`;
    let tracker, video = $('video', el), raf, last = [], canvas = document.createElement('canvas');
    const focalKey = 'tt-cal-webcam';
    const stop = () => { cancelAnimationFrame(raf); video.srcObject && video.srcObject.getTracks().forEach(t => t.stop()); };
    cleanup.push(stop);
    $('#fstart', el).onclick = async () => {
      try {
        status(el, 'Cargando el modelo de detección facial…');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
        video.srcObject = stream; await video.play();
        tracker = await V.createFaceTracker();
        $('.cam', el).hidden = false; $('#fsave', el).hidden = false; status(el, 'Mira a la pantalla y quédate quieto unos segundos.');
        const loop = () => {
          if (video.readyState >= 2) {
            const r = V.measureFaceFrame(tracker, video, canvas);
            if (r) {
              last.push(r); if (last.length > 30) last.shift();
              const iris = median(last.map(x => x.iris));
              const f = parseFloat(localStorage.getItem(focalKey)) || V.focalFromFov(r.W);
              const d = V.distanceCm(iris, f);
              $('#fdist', el).textContent = `${Math.round(d)} cm`;
              el._d = d; el._iris = iris; el._r = r;
            } else $('#fdist', el).textContent = 'Cara no detectada';
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (err) { status(el, 'No se ha podido acceder a la cámara: ' + esc(err.message), 'warn'); }
    };
    $('#fcal', el).onclick = () => {
      if (!el._iris) return alertBox('Activa primero la webcam.');
      localStorage.setItem(focalKey, V.focalFromKnown(el._iris, 50));
      alertBox('Webcam calibrada.');
    };
    $('#fsave', el).onclick = () => {
      if (!el._d) return;
      const faces = last.map(x => x.face), bgs = last.map(x => x.bg);
      const face = median(faces), bg = median(bgs);
      const backlight = bg > 170 && bg > face * 1.6;
      state.m.face = { distCm: Math.round(el._d), calibrated: !!localStorage.getItem(focalKey), backlight }; save();
      setAnswer('pa_dist', Math.round(el._d));
      status(el, `Guardado: ${Math.round(el._d)} cm${localStorage.getItem(focalKey) ? '' : ' (sin calibrar: margen aproximado ±15 %)'}.` +
        (backlight ? '<br>⚠️ Hay una luz fuerte detrás de ti (¿una ventana?). Se reflejará en la pantalla.' : ''), backlight ? 'warn' : 'ok');
      stop();
    };
  },

  glareScreen(el) {
    el.innerHTML = `<h3>Foto de la pantalla apagada</h3>
      <p>Apaga la pantalla (o pon una imagen negra) y hazle una foto <b>desde tu posición de trabajo, a la altura de tus ojos</b>, que la pantalla ocupe casi toda la foto.</p>
      ${photoInput('📷 Foto de la pantalla apagada')}
      <div class="status"></div><canvas class="out" hidden></canvas>`;
    $('input', el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const img = await loadImage(f); const cv = $('canvas', el); cv.hidden = false;
      const r = V.analyzeGlare(img, cv, 'pantalla');
      state.m.glareScreen = { fraction: r.fraction, glare: r.glare }; save();
      status(el, r.glare ? 'Foto analizada: se han detectado reflejos (en rojo).' : 'Foto analizada.', 'ok');
    };
  },

  posture(el) {
    el.innerHTML = `<h3>Opción A · Con el móvil apoyado o con ayuda</h3>
      <p>La más completa: también analiza tu postura. Apoya el móvil a tu lado (en una estantería, una silla o una pila de libros) o pide a alguien que lo sostenga.</p>
      ${pair('foto-lateral-bien', 'foto-lateral-mal', 'De lado, a 2–3 m, con el móvil en vertical a la altura de la mesa', 'Desde arriba o con el cuerpo cortado')}
      <div class="num"><label for="estatura">¿Cuánto mides? <i>(opcional)</i>&nbsp;</label><input type="number" id="estatura" inputmode="numeric" min="120" max="220" value="${state.a.u_estatura ?? ''}"><span>cm</span></div>
      <p class="hint">Si nos dices tu estatura, las medidas son más exactas.</p>
      <button type="button" id="livestart">🎥 Empezar con la cámara (recomendado)</button>
      <div class="live" hidden><div class="cam"><video playsinline muted></video><canvas class="overlay"></canvas></div>
        <ul class="checks"></ul><p class="say"></p>
        <div class="row-btns"><button type="button" class="sec small" id="livestop">Parar</button><button type="button" class="sec small" id="voice">🔊 Voz: sí</button></div></div>
      <p class="hint">Apoya el móvil en una estantería o silla a tu lado, a la altura de la mesa. La web te irá diciendo en voz alta qué ajustar y hará la captura sola cuando todo esté bien.</p>
      <details><summary>Prefiero subir una foto</summary>${photoInput('📷 Hacer o subir la foto lateral')}</details>
      <div class="status"></div><div class="tapzone"><canvas class="out" hidden></canvas></div><div class="res"></div>`;
    const cv = $('canvas', el);
    let img, res, s, meas, waitingTop = false;
    $('#estatura', el).onchange = e => { state.a.u_estatura = +e.target.value || undefined; save(); };
    const draw = () => {
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0, cv.width, cv.height);
      if (!res || !res.ok) return;
      const P = res.points, sc = p => [p.x * s, p.y * s];
      g.strokeStyle = '#22c55e'; g.lineWidth = Math.max(3, cv.width / 200);
      [['ear', 'sh'], ['sh', 'hip'], ['hip', 'knee'], ['knee', 'ank'], ['sh', 'el'], ['el', 'wr']].forEach(([a, b]) => {
        g.beginPath(); g.moveTo(...sc(P[a])); g.lineTo(...sc(P[b])); g.stroke();
      });
      g.fillStyle = '#facc15';
      Object.values(P).forEach(p => { g.beginPath(); g.arc(...sc(p), cv.width / 150, 0, 7); g.fill(); });
      if (meas && meas.screenBox) { const b = meas.screenBox; g.strokeStyle = '#3b82f6'; g.strokeRect(b.originX * s, b.originY * s, b.width * s, b.height * s); }
      const top = res.top || (meas && meas.top);
      if (top) {
        g.strokeStyle = '#3b82f6'; g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(...sc(P.eye)); g.lineTo(top.x * s, top.y * s); g.stroke(); g.setLineDash([]);
      }
    };
    const show = () => {
      const r = res, m = meas || {};
      const row = (n, v) => v === undefined || v === null || Number.isNaN(v) ? '' : `<tr><td>${n}</td><td>${v}</td></tr>`;
      $('.res', el).innerHTML = `<table class="angles"><tr><th>Medida calculada</th><th>Valor</th></tr>
        ${row('Altura de la mesa', m.mesa !== undefined ? `${m.mesa} cm` : null)}
        ${row('Altura del asiento', m.asiento !== undefined ? `${m.asiento} cm` : null)}
        ${row('Distancia ojos–pantalla', m.distPantalla !== undefined ? `${m.distPantalla} cm` : null)}
        ${row('Borde superior de la pantalla', r.gazeTop !== undefined ? `${Math.round(r.gazeTop)}° ${r.gazeTop >= 0 ? 'bajo' : 'sobre'} los ojos` : null)}
        ${row('Ángulo de rodilla', `${Math.round(r.rodilla)}°`)}
        ${row('Ángulo de codo', `${Math.round(r.codo)}°`)}
        ${row('Ángulo tronco–muslo', `${Math.round(r.cadera)}°`)}
        ${row('Inclinación del cuello', `${Math.round(r.cuello)}°`)}
      </table>
      <p class="hint">Estimación a partir de la foto (margen aproximado de ±5 cm en las alturas).${m.ok && !m.plausible ? ' Algún valor parece raro: repite la foto con el cuerpo entero y los pies visibles.' : ''}</p>
      ${r.missing.length ? `<p class="warn">Algunos puntos del cuerpo se ven poco. Si puedes, repite la foto con el cuerpo entero visible.</p>` : ''}`;
    };
    const commit = () => {
      state.m.posture = { ok: true, rodilla: res.rodilla, codo: res.codo, cadera: res.cadera, cuello: res.cuello, tronco: res.tronco, gazeTop: res.gazeTop, missing: res.missing };
      if (meas && meas.ok) {
        state.m.photoMeasures = { mesa: meas.mesa, asiento: meas.asiento, distPantalla: meas.distPantalla, plausible: meas.plausible };
        if (meas.plausible) { state.a.m_altura = meas.mesa; state.a.s_asiento_alt = meas.asiento; }
        if (meas.distPantalla && !state.m.face) state.a.pa_dist = meas.distPantalla;
      }
      save();
    };
    cv.addEventListener('click', e => {
      if (!waitingTop) return;
      const b = cv.getBoundingClientRect();
      const x = (e.clientX - b.left) * cv.width / b.width / s, y = (e.clientY - b.top) * cv.height / b.height / s;
      res.top = { x, y };
      res.gazeTop = V.gazeToScreenTop(res.points.eye, res.top, res.facing);
      if (meas && meas.ok) meas.distPantalla = Math.round(Math.abs(x - res.points.eye.x) / meas.pxPerCm);
      waitingTop = false;
      commit(); draw(); show();
      status(el, '✅ Foto analizada. Puedes repetirla si quieres.', 'ok');
    });
    const getH = () => {
      const H = +$('#estatura', el).value;
      if (H && H >= 120 && H <= 220) { state.a.u_estatura = H; state.m.estaturaSupuesta = false; save(); return H; }
      state.m.estaturaSupuesta = true; save();
      return 170; // estatura media aproximada: medidas menos exactas
    };
    $('input[type=file]', el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const H = getH(); if (!H) { e.target.value = ''; return; }
      await analyze(await loadImage(f), H);
    };
    // ---- modo en directo ----
    const video = $('.live video', el), ov = $('.live canvas.overlay', el);
    let live, raf, okSince = 0, lastSaid = '', lastSayT = 0, tilt = null, voice = true, running = false;
    const say = msg => {
      $('.say', el).textContent = msg;
      const now = performance.now();
      if (!voice || !('speechSynthesis' in window)) return;
      if (msg === lastSaid && now - lastSayT < 6000) return;
      if (now - lastSayT < 2500) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(msg); u.lang = 'es-ES'; speechSynthesis.speak(u);
      lastSaid = msg; lastSayT = now;
    };
    const onTilt = e => { if (e.beta !== null) tilt = Math.abs(e.beta); };
    const stopLive = () => {
      running = false; cancelAnimationFrame(raf);
      video.srcObject && video.srcObject.getTracks().forEach(t => t.stop());
      window.removeEventListener('deviceorientation', onTilt);
      $('.live', el).hidden = true;
    };
    cleanup.push(stopLive);
    $('#voice', el).onclick = e => { voice = !voice; e.target.textContent = voice ? '🔊 Voz: sí' : '🔇 Voz: no'; if (!voice) speechSynthesis.cancel(); };
    $('#livestop', el).onclick = stopLive;
    $('#livestart', el).onclick = async () => {
      const H = getH(); if (!H) return;
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
          try { await DeviceOrientationEvent.requestPermission(); } catch { }
        }
        window.addEventListener('deviceorientation', onTilt);
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
        video.srcObject = stream; await video.play();
        $('.live', el).hidden = false;
        status(el, 'Cargando el análisis de imagen…');
        live = await V.createLive();
        status(el, '');
        running = true; okSince = 0;
        say('Colócate de lado y que se vea todo tu cuerpo y la pantalla.');
        let lastT = 0;
        const loop = t => {
          if (!running) return;
          if (t - lastT > 250 && video.readyState >= 2) {
            lastT = t;
            const r = V.liveCheck(live, video, tilt);
            $('.checks', el).innerHTML = r.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✅' : '⬜'} ${esc(c.msg)}</li>`).join('');
            drawLive(r);
            const fail = r.checks.find(c => !c.ok);
            if (fail) { okSince = 0; say(fail.msg); }
            else {
              okSince ||= t;
              if (t - okSince < 1500) say('Perfecto. No te muevas.');
              else { captureLive(H); return; }
            }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (err) { status(el, 'No se ha podido usar la cámara: ' + esc(err.message), 'warn'); stopLive(); }
    };
    const drawLive = r => {
      ov.width = video.clientWidth; ov.height = video.clientHeight;
      const g = ov.getContext('2d'); g.clearRect(0, 0, ov.width, ov.height);
      if (live.lastScreen) {
        const k = ov.width / video.videoWidth, b = live.lastScreen;
        g.strokeStyle = '#3b82f6'; g.lineWidth = 3; g.strokeRect(b.originX * k, b.originY * k, b.width * k, b.height * k);
      }
      g.fillStyle = r.ready ? 'rgba(22,163,74,.25)' : 'rgba(0,0,0,0)'; g.fillRect(0, 0, ov.width, ov.height);
    };
    const captureLive = async H => {
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      say('Listo. Ya puedes coger el móvil.');
      stopLive();
      const im = new Image(); im.src = c.toDataURL('image/jpeg', 0.92); await im.decode();
      await analyze(im, H);
    };
    const analyze = async (image, H) => {
      img = image;
      s = Math.min(1, 1600 / img.naturalWidth);
      cv.width = img.naturalWidth * s; cv.height = img.naturalHeight * s; cv.hidden = false;
      res = null; meas = null; draw();
      status(el, 'Analizando la foto en tu dispositivo…');
      try {
        res = await V.analyzePosture(img);
        if (!res.ok) { status(el, res.error, 'warn'); return; }
        let box = null, sc = null;
        try { sc = await V.scene(img); box = sc.screenBox; } catch (err) { console.warn(err); }
        if (sc) {
          state.m.scene = { monitor: sc.monitor, portatil: sc.portatil, kbExterno: sc.kbExterno, raton: sc.raton, silla: sc.silla, objetos: [...new Set(sc.objs.map(o => o.es))] };
          if (sc.kbExterno === true) state.a.pa_teclado_ext = 'si';
          if (sc.raton) state.a.pa_raton_ext = 'si';
          save();
        }
        meas = V.bodyMeasures(res, H, box);
        if (meas.ok) { meas.screenBox = box; if (meas.top) { res.top = meas.top; res.gazeTop = meas.gazeTop; } }
        // Brillo de la mesa: se analiza la franja de la mesa entre la pantalla y las manos
        if (meas.ok && box) {
          const W0 = img.naturalWidth, H0 = img.naturalHeight, P = res.points;
          const x0 = Math.min(P.wr.x, box.originX + box.width / 2), x1 = Math.max(P.wr.x, box.originX + box.width / 2);
          const y0 = box.originY + box.height * 0.85, y1 = P.wr.y + 6 * meas.pxPerCm;
          if (x1 - x0 > 20 && y1 - y0 > 10) {
            const gc = document.createElement('canvas');
            const gr = V.analyzeGlare(img, gc, 'mesa', { x: x0 / W0, y: y0 / H0, w: (x1 - x0) / W0, h: (y1 - y0) / H0 });
            state.m.glareDesk = { fraction: gr.fraction, glare: gr.glare, source: 'foto lateral' };
          }
        }
        draw(); show(); commit();
        if (!box) { waitingTop = true; status(el, 'No he encontrado la pantalla en la foto. <b>Toca el borde superior de la pantalla</b>.', 'info'); }
        else status(el, '✅ Foto analizada. Si el recuadro azul no es la pantalla, repite la foto.', 'ok');
      } catch (err) { status(el, 'No se ha podido analizar: ' + esc(err.message), 'warn'); }
    };
  },

  solo(el) {
    el.innerHTML = `<h3>Opción B · Lo hago solo con un folio</h3>
      <p>Solo necesitas un folio A4 blanco. La web te guiará en dos tomas y te dirá en voz alta cómo colocar el móvil.</p>
      <div class="solo-steps"></div>
      <div class="live" hidden><div class="cam"><video playsinline muted></video><canvas class="overlay"></canvas></div>
        <ul class="checks"></ul><p class="say"></p>
        <div class="row-btns"><button type="button" class="sec small" id="sstop">Parar</button><button type="button" class="sec small" id="svoice">🔊 Voz: sí</button></div></div>
      <div class="status"></div><div class="tapzone"><canvas class="out" hidden></canvas></div><div class="res"></div>`;
    const TOMAS = [
      { id: 'arriba', title: '1. La mesa desde arriba',
        prep: 'Pon el folio <b>apaisado</b> sobre la mesa, <b>pegado al borde</b> que queda hacia ti, justo delante del teclado. Ponte de pie detrás de la silla y enfoca la mesa desde arriba.',
        voz: 'Enfoca la mesa desde arriba. Que se vean el folio, el teclado y la pantalla.' },
      { id: 'lado', title: '2. La altura de la mesa',
        prep: 'Pon el folio <b>de pie</b>, apoyado en la pata o el lateral de la mesa y <b>tocando el suelo</b>. Acerca la silla a la mesa. Agáchate a un lado y enfoca de lado: que se vean el suelo, el folio y el tablero.',
        voz: 'Enfoca la mesa de lado. Que se vean el suelo, el folio y el tablero de la mesa.' }
    ];
    const done = state.m.solo || {};
    const renderSteps = () => {
      $('.solo-steps', el).innerHTML = TOMAS.map(t => `<div class="toma"><div><b>${t.title}</b> ${done[t.id] ? '✅' : ''}<p>${t.prep}</p></div>
        <button type="button" class="small" data-toma="${t.id}">${done[t.id] ? 'Repetir' : 'Empezar'}</button></div>`).join('');
      el.querySelectorAll('[data-toma]').forEach(b => b.onclick = () => start(TOMAS.find(t => t.id === b.dataset.toma)));
    };
    renderSteps();
    const video = $('video', el), ov = $('canvas.overlay', el), cv = $('canvas.out', el);
    const work = document.createElement('canvas');
    let running = false, raf, voice = true, lastSaid = '', lastSayT = 0, tilt = null, live = null;
    const say = msg => {
      $('.say', el).textContent = msg;
      const now = performance.now();
      if (!voice || !('speechSynthesis' in window)) return;
      if ((msg === lastSaid && now - lastSayT < 6000) || now - lastSayT < 2500) return;
      speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(msg); u.lang = 'es-ES'; speechSynthesis.speak(u);
      lastSaid = msg; lastSayT = now;
    };
    const onTilt = e => { if (e.beta !== null) tilt = Math.abs(e.beta); };
    const stop = () => {
      running = false; cancelAnimationFrame(raf);
      video.srcObject && video.srcObject.getTracks().forEach(t => t.stop());
      window.removeEventListener('deviceorientation', onTilt);
      $('.live', el).hidden = true;
    };
    cleanup.push(stop);
    $('#sstop', el).onclick = stop;
    $('#svoice', el).onclick = e => { voice = !voice; e.target.textContent = voice ? '🔊 Voz: sí' : '🔇 Voz: no'; if (!voice) speechSynthesis.cancel(); };

    const start = async toma => {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { await DeviceOrientationEvent.requestPermission(); } catch { } }
        window.addEventListener('deviceorientation', onTilt);
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
        video.srcObject = stream; await video.play();
        $('.live', el).hidden = false; cv.hidden = true; $('.res', el).innerHTML = '';
        status(el, 'Preparando…');
        if (toma.id === 'arriba' && !live) live = await V.createLive();
        status(el, '');
        running = true; say(toma.voz);
        let okSince = 0, lastT = 0, prev = null;
        const loop = t => {
          if (!running) return;
          if (t - lastT > 300 && video.readyState >= 2) {
            lastT = t;
            const checks = [];
            const det = V.detectA4(video, work);
            if (!det) checks.push({ ok: false, msg: 'No veo el folio. Que se vea entero, sin sombras ni objetos encima.' });
            else if (det.fill < 0.012) checks.push({ ok: false, msg: 'El folio se ve muy pequeño. Acércate un poco.' });
            else checks.push({ ok: true, msg: 'Folio detectado' });
            if (toma.id === 'arriba') {
              if (det && !det.landscape) checks.push({ ok: false, msg: 'Gira el folio para que quede apaisado, a lo largo del borde de la mesa.' });
              if (live && (live.n = (live.n || 0) + 1) % 3 === 1) {
                const od = live.objects.detectForVideo(video, t);
                live.kb = (od.detections || []).find(d => d.categories[0].categoryName === 'keyboard' || d.categories[0].categoryName === 'laptop');
                live.dets = od.detections || [];
              }
              checks.push(live && live.kb ? { ok: true, msg: 'Teclado visible' } : { ok: false, msg: 'No veo el teclado. Aléjate un poco para que se vea también.' });
              if (tilt !== null) checks.push(tilt < 65 ? { ok: true, msg: 'Móvil inclinado hacia la mesa' } : { ok: false, msg: 'Inclina el móvil para mirar la mesa desde arriba.' });
            } else {
              if (det && det.landscape) checks.push({ ok: false, msg: 'Pon el folio de pie, en vertical, tocando el suelo.' });
              if (tilt !== null) checks.push(Math.abs(tilt - 90) < 25 ? { ok: true, msg: 'Móvil recto' } : { ok: false, msg: 'Pon el móvil recto, en vertical, a la altura de la mesa.' });
              if (det) checks.push(det.corners[2][1] < video.videoHeight * 0.92 ? { ok: true, msg: 'Se ve el suelo' } : { ok: false, msg: 'Baja un poco el móvil para que se vea el suelo bajo el folio.' });
            }
            // estabilidad
            let still = false;
            if (det && prev) still = Math.max(...det.corners.map((c, i) => Math.hypot(c[0] - prev[i][0], c[1] - prev[i][1]))) < video.videoWidth * 0.01;
            prev = det ? det.corners : null;
            checks.push(still ? { ok: true, msg: 'Imagen estable' } : { ok: false, msg: 'Mantén el móvil quieto un momento.' });
            $('.checks', el).innerHTML = checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✅' : '⬜'} ${esc(c.msg)}</li>`).join('');
            ov.width = video.clientWidth; ov.height = video.clientHeight;
            const g = ov.getContext('2d'); g.clearRect(0, 0, ov.width, ov.height);
            if (det) { const k = ov.width / video.videoWidth; g.strokeStyle = '#22c55e'; g.lineWidth = 3; g.beginPath(); det.corners.forEach((c, i) => i ? g.lineTo(c[0] * k, c[1] * k) : g.moveTo(c[0] * k, c[1] * k)); g.closePath(); g.stroke(); }
            const fail = checks.find(c => !c.ok);
            if (fail) { okSince = 0; say(fail.msg); }
            else { okSince ||= t; if (t - okSince < 1200) say('Perfecto. No te muevas.'); else { capture(toma, det); return; } }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (err) { status(el, 'No se ha podido usar la cámara: ' + esc(err.message), 'warn'); stop(); }
    };

    const capture = async (toma, det) => {
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const dets = live && live.dets ? live.dets : [];
      say('Listo.'); stop();
      const img = new Image(); img.src = c.toDataURL('image/jpeg', 0.92); await img.decode();
      const sc = Math.min(1, 1600 / img.naturalWidth);
      cv.width = img.naturalWidth * sc; cv.height = img.naturalHeight * sc; cv.hidden = false;
      const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
      const H = V.homography(det.corners, V.a4Plane(det));
      if (toma.id === 'arriba') {
        // objetos en la imagen capturada (más fiable que en vídeo)
        let sceneR = null; try { sceneR = await V.scene(img); } catch (e) { console.warn(e); }
        const kb = sceneR && (sceneR.objs.find(o => o.name === 'keyboard') || sceneR.objs.find(o => o.name === 'laptop'));
        const out = {};
        if (kb) {
          const b = kb.box;
          const near = V.applyH(H, [b.originX + b.width / 2, b.originY + b.height]); // borde del teclado más cercano
          out.tecladoBorde = Math.round((210 - near[1]) / 10);
          g.strokeStyle = '#3b82f6'; g.lineWidth = 3; g.strokeRect(b.originX * sc, b.originY * sc, b.width * sc, b.height * sc);
        }
        if (sceneR) {
          state.m.scene = { ...(state.m.scene || {}), monitor: sceneR.monitor, portatil: sceneR.portatil, kbExterno: sceneR.kbExterno, raton: sceneR.raton, objetos: [...new Set(sceneR.objs.map(o => o.es))] };
          if (sceneR.kbExterno === true) state.a.pa_teclado_ext = 'si';
          if (sceneR.raton) state.a.pa_raton_ext = 'si';
        }
        // brillos de la mesa, sin contar el folio
        const xs = det.corners.map(p => p[0] / img.naturalWidth), ys = det.corners.map(p => p[1] / img.naturalHeight);
        const ex = { x: Math.min(...xs) - 0.02, y: Math.min(...ys) - 0.02, w: Math.max(...xs) - Math.min(...xs) + 0.04, h: Math.max(...ys) - Math.min(...ys) + 0.04 };
        const gr = V.analyzeGlare(img, document.createElement('canvas'), 'mesa', { x: 0.05, y: 0.35, w: 0.9, h: 0.6 }, ex);
        state.m.glareDesk = { fraction: gr.fraction, glare: gr.glare, source: 'toma desde arriba' };
        if (out.tecladoBorde !== undefined && out.tecladoBorde > -5 && out.tecladoBorde < 80) {
          state.m.tecladoBorde = out.tecladoBorde;
          state.a.m_espacio_teclado = out.tecladoBorde >= 10 ? 'si' : 'no';
        }
        done.arriba = true; state.m.solo = done; save();
        $('.res', el).innerHTML = out.tecladoBorde !== undefined
          ? `<p>Distancia del teclado al borde de la mesa: <b>${out.tecladoBorde} cm</b>.</p>`
          : '<p class="warn">No he encontrado el teclado en la imagen. Puedes repetir la toma.</p>';
        status(el, '✅ Toma guardada.', 'ok'); renderSteps();
      } else {
        status(el, '<b>Toca en la imagen el borde de arriba del tablero de la mesa.</b>', 'info');
        let taps = [];
        const onTap = e => {
          const r = cv.getBoundingClientRect();
          const x = (e.clientX - r.left) * cv.width / r.width / sc, y = (e.clientY - r.top) * cv.height / r.height / sc;
          taps.push([x, y]);
          g.fillStyle = taps.length === 1 ? '#f97316' : '#a855f7'; g.beginPath(); g.arc(x * sc, y * sc, cv.width / 100, 0, 7); g.fill();
          const hgt = p => Math.round((297 - V.applyH(H, p)[1]) / 10 + 0); // el borde inferior del folio está en el suelo
          if (taps.length === 1) {
            const mesa = hgt(taps[0]);
            state.m.mesaSolo = mesa;
            if (mesa > 50 && mesa < 110) state.a.m_altura = mesa;
            save();
            status(el, `Altura de la mesa: <b>${mesa} cm</b>. Si la silla sale en la imagen, <b>toca ahora la parte de arriba del asiento</b>. Si no, ya has terminado.`, 'info');
          } else if (taps.length === 2) {
            const asiento = hgt(taps[1]);
            if (asiento > 25 && asiento < 75) { state.a.s_asiento_alt = asiento; }
            state.m.asientoSolo = asiento; save();
            cv.removeEventListener('click', onTap);
            status(el, `✅ Mesa ${state.m.mesaSolo} cm · asiento ${asiento} cm (aproximado: la silla no está en el mismo plano que el folio).`, 'ok');
          }
          done.lado = true; state.m.solo = done; save(); renderSteps();
        };
        cv.addEventListener('click', onTap);
      }
    };
  },

  light(el) {
    el.innerHTML = `<h3>Medir la luz</h3>
      <ol class="steps-list"><li>Pon un folio blanco donde apoyas las manos.</li><li>Activa la cámara y sostén el móvil a unos 20 cm por encima, sin hacer sombra. El folio debe llenar el recuadro.</li><li>Pulsa «Guardar» cuando el valor sea estable.</li></ol>
      <button type="button" id="lstart">▶️ Activar la cámara</button>
      <div class="status"></div>
      <div class="cam" hidden><video playsinline muted></video><div class="frame"></div><div class="big" id="lux">—</div></div>
      <div class="row-btns" hidden><button type="button" id="lsave-m">Guardar (mañana)</button><button type="button" id="lsave-t" class="sec">Guardar (tarde)</button></div>
      <details><summary>Calibrar con un luxómetro</summary><p>Si tienes un luxómetro, mide en el mismo punto y escribe su valor:</p><div class="num"><input type="number" id="lref" inputmode="decimal"><span>lux</span></div><button type="button" class="sec small" id="lcal">Calibrar</button></details>
      <p class="hint">El navegador no da acceso al sensor de luz del móvil, así que la luz se estima con la cámara. Si tu navegador no informa de la exposición (por ejemplo, Safari en iPhone), mide con un luxómetro o una app de luxómetro y escribe el valor abajo.</p>`;
    const video = $('video', el), canvas = document.createElement('canvas');
    const meter = new Light.LightMeter(video, canvas);
    let timer, vals = [];
    cleanup.push(() => { clearInterval(timer); meter.stop(); });
    $('#lstart', el).onclick = async () => {
      try {
        await meter.start();
        $('.cam', el).hidden = false; $('.row-btns', el).hidden = false;
        timer = setInterval(() => {
          const r = meter.read();
          if (r.lux === null) {
            $('#lux', el).textContent = '—';
            status(el, 'Este navegador no informa de la exposición de la cámara: no se puede estimar la luz. Usa un luxómetro y escribe el valor abajo.', 'warn');
            return;
          }
          vals.push(r.lux); if (vals.length > 10) vals.shift();
          const v = median(vals);
          el._lux = v;
          $('#lux', el).textContent = `${Math.round(v)} lux`;
          status(el, r.warnings.length ? '⚠️ ' + r.warnings.join(' ') : (Light.isCalibrated() ? 'Calibrado.' : 'Estimación sin calibrar.'), r.warnings.length ? 'warn' : '');
        }, 400);
      } catch (err) { status(el, 'No se ha podido acceder a la cámara: ' + esc(err.message), 'warn'); }
    };
    const saveAs = id => () => { if (el._lux) { setAnswer(id, Math.round(el._lux)); state.m.lightAuto = { calibrated: Light.isCalibrated() }; save(); } };
    $('#lsave-m', el).onclick = saveAs('i_lux_m');
    $('#lsave-t', el).onclick = saveAs('i_lux_t');
    $('#lcal', el).onclick = () => {
      const ref = +$('#lref', el).value;
      if (!ref || !el._lux) return alertBox('Activa la cámara y escribe el valor del luxómetro.');
      Light.setFactor(Light.getFactor() * ref / el._lux); vals = [];
      alertBox('Luxómetro calibrado para este móvil.');
    };
  },

  noise(el) {
    el.innerHTML = `<h3>Medir el ruido</h3>
      <div class="num"><label>Duración&nbsp;</label><select id="ndur"><option value="600">10 minutos (recomendado)</option><option value="300">5 minutos</option><option value="60">1 minuto (demostración)</option></select></div>
      <button type="button" id="nstart">▶️ Empezar a medir</button>
      <div class="status"></div>
      <div class="meter" hidden><div class="big" id="nleq">—</div><div class="sub" id="ninfo"></div><canvas id="nchart" height="80"></canvas></div>
      <details><summary>Calibrar con un sonómetro</summary><p>Mide a la vez con un sonómetro, al lado del móvil, y escribe su LAeq al terminar:</p><div class="num"><input type="number" id="nref" inputmode="decimal"><span>dB(A)</span></div><button type="button" class="sec small" id="ncal">Calibrar</button></details>
      <p class="hint">${Noise.isCalibrated() ? 'Este móvil está calibrado.' : 'Este móvil no está calibrado: el valor es orientativo (el error puede ser de varios dB).'}</p>`;
    let meter, endT, hist = [];
    const chart = $('#nchart', el);
    const stop = () => { meter && meter.running && meter.stop(); };
    cleanup.push(stop);
    const finish = () => {
      stop();
      const leq = meter.leq();
      el._leq = leq;
      state.m.noise = { leq: +leq.toFixed(1), l90: +meter.lN(90).toFixed(1), max: +meter.max.toFixed(1), seconds: Math.round(meter.samples.length / 8), calibrated: Noise.isCalibrated() }; save();
      setAnswer('r_laeq', +leq.toFixed(1));
      status(el, `✅ Medición terminada: <b>LAeq ${leq.toFixed(1)} dB(A)</b>, máximo ${meter.max.toFixed(1)}, fondo (L90) ${meter.lN(90).toFixed(1)}.`, 'ok');
      $('#nstart', el).textContent = '🔁 Repetir medición';
    };
    $('#nstart', el).onclick = async () => {
      if (meter && meter.running) { finish(); return; }
      const dur = +$('#ndur', el).value;
      hist = [];
      meter = new Noise.NoiseMeter({
        onTick: ({ inst, leq, seconds }) => {
          hist.push(inst); if (hist.length > 400) hist.shift();
          $('#nleq', el).textContent = `${leq.toFixed(1)} dB(A)`;
          const rest = Math.max(0, dur - seconds);
          $('#ninfo', el).textContent = `Instantáneo ${inst.toFixed(0)} dB(A) · quedan ${Math.floor(rest / 60)}:${String(Math.floor(rest % 60)).padStart(2, '0')}`;
          drawChart(chart, hist);
          if (seconds >= dur) finish();
        }
      });
      try {
        await meter.start();
        $('.meter', el).hidden = false;
        $('#nstart', el).textContent = '⏹ Terminar ya';
        status(el, 'Midiendo… deja el móvil quieto y no hables cerca. Mantén la pantalla encendida.');
        if ('wakeLock' in navigator) try { const wl = await navigator.wakeLock.request('screen'); cleanup.push(() => wl.release()); } catch { }
      } catch (err) { status(el, 'No se ha podido acceder al micrófono: ' + esc(err.message), 'warn'); }
    };
    $('#ncal', el).onclick = () => {
      const ref = +$('#nref', el).value;
      if (!ref || !el._leq) return alertBox('Haz primero una medición y escribe el valor del sonómetro.');
      Noise.setOffset(Noise.getOffset() + (ref - el._leq));
      setAnswer('r_laeq', ref);
      alertBox('Micrófono calibrado para este móvil.');
    };
  }
};

function drawChart(cv, data) {
  cv.width = cv.clientWidth || 300;
  const g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  const y = v => h - (Math.min(Math.max(v, 20), 100) - 20) / 80 * h;
  g.strokeStyle = '#2563eb'; g.beginPath();
  data.forEach((v, i) => { const x = i / Math.max(data.length - 1, 1) * w; i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v)); });
  g.stroke();
}

function median(a) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

// ---------------- Informe ----------------
function renderReport() {
  const items = evaluate(state.a, state.m);
  const v = verdict(items, state.a);
  const list = companyList(items);
  const byBlock = {};
  items.forEach(i => (byBlock[i.bloque] ||= []).push(i));
  const icon = { ok: '🟢', ambar: '🟠', rojo: '🔴', info: 'ℹ️' };
  const worker = [...new Set(items.filter(i => i.trabajador && i.nivel !== 'ok').map(i => i.trabajador))];
  const a = state.a;
  const salud = [
    Array.isArray(a.h_zonas) && a.h_zonas.length && !a.h_voz ? `Molestias musculoesqueléticas: ${a.h_zonas.join(', ')}` : '',
    a.h_impide === 'si' ? 'Las molestias le han impedido trabajar' : '',
    Array.isArray(a.h_visual) && a.h_visual.length ? `Síntomas visuales: ${a.h_visual.join(', ')}` : ''
  ].filter(Boolean);
  const meas = state.m;
  const R = rosa(a, meas.voz || {}, meas);
  const dol = meas.dolor && meas.dolor.zonas ? Object.entries(meas.dolor.zonas).map(([z, d]) => `${ZONAS[z]}: ${intTexto(d.intensidad)} (${d.intensidad}/10), ${FRECS[d.frecuencia] || '—'}`) : [];
  const rosaHtml = meas.voz ? `<h4>Método ROSA</h4>
      <div class="rosa ${R.nivel}"><b>Puntuación ROSA: ${R.final}</b> — ${R.nivel === 'actuacion' ? 'nivel de actuación (≥ 5): hay que modificar el puesto' : R.nivel === 'mejorable' ? 'riesgo bajo-moderado, mejorable' : 'riesgo bajo'}</div>
      <table class="rosa-t small"><tr><th>Silla</th><td>altura ${R.det.a1} · profundidad ${R.det.a2} · reposabrazos ${R.det.a3} · respaldo ${R.det.a4} → tabla A ${R.det.tablaA}, con duración ${R.det.silla}</td></tr>
      <tr><th>Pantalla y teléfono</th><td>teléfono ${R.det.b1} · pantalla ${R.det.b2} → tabla B ${R.det.tablaB}</td></tr>
      <tr><th>Ratón y teclado</th><td>ratón ${R.det.c1} · teclado ${R.det.c2} → tabla C ${R.det.tablaC}</td></tr>
      <tr><th>Periféricos</th><td>tabla D ${R.det.perifericos} (duración ${R.det.duracion > 0 ? '+1' : R.det.duracion})</td></tr></table>
      ${R.falta.length ? `<p class="small">Sin dato (se ha puntuado como correcto, a confirmar por el técnico): ${esc(R.falta.join(', '))}.</p>` : ''}` : '';
  if (dol.length) salud.unshift(...dol.map(x => 'Molestias — ' + x));
  // Informe del trabajador organizado sobre los planos del puesto (①–⑤) + fotos anotadas como prueba
  const dp = datosPlano(a, meas);
  const usados = new Set();
  const porMarca = LEYENDA.map(([n, nombre, bloques]) => {
    const prob = items.filter(i => bloques.includes(i.bloque) && (i.nivel === 'ambar' || i.nivel === 'rojo') && !usados.has(i.texto));
    prob.forEach(i => usados.add(i.texto));
    return `<div class="marca-bloque"><h4><span class="num">${n}</span> ${nombre}</h4>${prob.length ? `<ul class="items">${prob.map(i => `<li class="${i.nivel}">${icon[i.nivel]} <b>${esc(i.texto)}</b>${i.trabajador ? `<br><span class="small">Qué puedes hacer: ${esc(i.trabajador)}</span>` : ''}${i.empresa ? `<br><span class="small">Lo que aporta la empresa: ${esc(i.empresa)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="ok-line">🟢 Correcto.</p>'}</div>`;
  }).join('');
  const fotos = meas.fotos || {};
  const fotosLista = ['arriba', 'silla_vista', 'vuelta', 'altura', 'silla'].filter(k => fotos[k]);
  const fotosHtml = `<section class="report-part visual">
      <h3>2. Tu puesto en plano</h3>
      <p class="small">Planos dibujados a escala con las medidas de la cámara y tus respuestas. <span style="color:#16a34a">■</span> cumple · <span style="color:#d97706">■</span> mejorable · <span style="color:#dc2626">■</span> no cumple · <span style="color:#94a3b8">■</span> sin medir.</p>
      <h4>Maqueta 3D: ahora y cómo debería quedar</h4>
      <div id="maqueta3d" class="maqueta"><p class="small">Cargando la maqueta 3D…</p></div>
      <p class="small">También puedes grabar la habitación entera y verla en 3D. <a href="espai/">Escanear el espacio</a>.</p>
      <div class="planos">${planta(dp)}${lateral(dp)}</div>
      ${porMarca}
      ${fotosLista.length ? `<h4>Lo que ha visto la cámara</h4><div class="fotos-grid">${fotosLista.map(k => `<figure class="foto-inf"><img src="${fotos[k].src}" alt="${esc(fotos[k].pie)}"><figcaption>${esc(fotos[k].pie)}</figcaption></figure>`).join('')}</div>` : ''}
    </section>`;
  return `
    <h2>Resultado</h2>
    <div class="verdict ${v.code}"><div class="v-label">${v.label}</div><p>${v.text}</p><p class="small">Propuesta automática. La valida el técnico de prevención antes de comunicarla (el INSST no admite la autoevaluación).</p></div>

    <section class="report-part">
      <h3>1. Lo que recibe la empresa</h3>
      <p>Sin fotos, sin mediciones en bruto y sin datos de salud.</p>
      ${list.length ? `<h4>Medios y medidas a cargo de la empresa</h4><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>No se requieren medios adicionales.</p>'}
      <p class="small">Revisión: cuando cambie el lugar de trabajo o, como propuesta, al cabo de un año.</p>
    </section>

    ${fotosHtml}
    <section class="report-part">
      <h3>${fotosHtml ? '3' : '2'}. Detalle para el técnico y el trabajador</h3>
      ${Object.entries(byBlock).map(([b, arr]) => `<h4>${esc(b)}</h4><ul class="items">${arr.map(i =>
        `<li class="${i.nivel}">${icon[i.nivel]} ${esc(i.texto)}${i.ref ? ` <span class="ref">${esc(i.ref)}</span>` : ''}</li>`).join('')}</ul>`).join('') || '<p>No hay datos suficientes.</p>'}
      ${rosaHtml}
      ${worker.length ? `<h4>Recomendaciones para ti</h4><ul>${worker.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h4>Mediciones</h4>
      <ul class="small">
        ${meas.noise ? `<li>Ruido: LAeq ${meas.noise.leq} dB(A), L90 ${meas.noise.l90}, máx. ${meas.noise.max}, ${meas.noise.seconds} s${meas.noise.calibrated ? ', calibrado' : ', sin calibrar'}</li>` : ''}
        ${a.i_lux_m ? `<li>Iluminación: ${a.i_lux_m} lux (mañana)${a.i_lux_t ? `, ${a.i_lux_t} lux (tarde)` : ''}</li>` : ''}
        ${meas.face ? `<li>Distancia a la pantalla (webcam): ${meas.face.distCm} cm${meas.face.calibrated ? ', calibrada' : ', sin calibrar'}</li>` : ''}
        ${meas.posture ? `<li>Postura: rodilla ${Math.round(meas.posture.rodilla)}°, codo ${Math.round(meas.posture.codo)}°, cuello ${Math.round(meas.posture.cuello)}°</li>` : ''}
        ${meas.ventana ? `<li>Ventanas (vuelta con la cámara, cobertura ${Math.round(meas.ventana.cobertura * 100)} %): ${meas.ventana.ventanas.length ? meas.ventana.ventanas.map(v => v.angulo === null ? `ventana a rumbo ${v.rumbo}°` : `ventana a ${Math.abs(v.angulo)}° ${v.angulo < 0 ? 'a la izquierda' : 'a la derecha'} de la línea de visión (${v.posicion === 'lateral' ? 'lateral' : v.posicion === 'delante' ? 'delante del trabajador' : 'detrás del trabajador'})`).join('; ') : 'no se ha detectado ninguna ventana'}</li>` : ''}
        ${meas.glareDesk ? `<li>Brillos en la mesa: ${(meas.glareDesk.fraction * 100).toFixed(1)} % de la superficie</li>` : ''}
        ${meas.glareScreen ? `<li>Reflejos en la pantalla: ${(meas.glareScreen.fraction * 100).toFixed(1)} %</li>` : ''}
        ${meas.objects ? `<li>Elementos reconocidos en la foto: ${meas.objects.join(', ')}</li>` : ''}
        ${meas.scene ? `<li>Elementos reconocidos con la cámara: ${esc(meas.scene.objetos.join(', '))}</li>` : ''}
      </ul>
    </section>

    <section class="report-part conf">
      <h3>${fotosHtml ? '4' : '3'}. Confidencial: vigilancia de la salud</h3>
      <p class="small">Solo para el servicio de vigilancia de la salud (art. 22.4 Ley 31/1995). No se incluye en lo que recibe la empresa.</p>
      ${salud.length ? `<ul>${salud.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Sin datos.</p>'}
    </section>

    <nav class="nav no-print">
      ${isClosed() ? '<span></span>' : '<button type="button" class="sec" id="prev">← Revisar respuestas</button>'}
      <button type="button" id="print">Imprimir / guardar PDF</button>
    </nav>
    <p class="no-print"><button type="button" class="link" id="export">Descargar datos para el técnico (JSON)</button> · ${isClosed() ? '<b>Evaluación cerrada.</b>' : '<button type="button" class="link" id="reset">Cerrar la evaluación</button>'} · <button type="button" class="link" id="exit2">Salir</button></p>`;
}

function bindReport() {
  const pv = $('#prev'); if (pv) pv.onclick = () => go(state.step - 1);
  $('#exit2').onclick = () => { save(); leave(); };
  $('#print').onclick = () => window.print();
  const rs = $('#reset'); if (rs) rs.onclick = () => { if (confirmReset()) { save(); closeEval(); render(); } };
  $('#export').onclick = () => {
    const { h_zonas, h_impide, h_visual, ...noHealth } = state.a;
    const data = { generado: new Date().toISOString(), respuestas: noHealth, mediciones: state.m, hallazgos: evaluate(state.a, state.m), veredicto: verdict(evaluate(state.a, state.m), state.a).label };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'evaluacion-teletrabajo.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}
let resetArmed = false;
function confirmReset() {
  if (resetArmed) { resetArmed = false; return true; }
  resetArmed = true; alertBox('Pulsa otra vez «Cerrar la evaluación». Después ya no se podrán cambiar las respuestas.');
  setTimeout(() => resetArmed = false, 5000);
  return false;
}

// ---------------- Ejemplo de demostración ----------------
function loadDemo() {
  state.a = {
    consent: true, p_tarea: 'oficina', p_horas: 7, p_pct: 'mas30', p_equipo: 'portatil', p_visita: 'no',
    e_tipo: 'dormitorio', e_exclusivo: 'no', e_puerta: 'si', e_superficie: 11, e_espacio_silla: 'si', e_orden: 'si', e_ventana: 'detras', e_cortinas: 'si',
    u_estatura: 172, m_altura: 74, m_cabe: 'no', m_piernas: 'si', m_espacio_teclado: 'si',
    s_altura_reg: 'no', s_respaldo_reg: 'no', s_lumbar: 'no', s_ruedas: 'no', s_reposabrazos: 'no', s_transpirable: 'si', s_asiento_alt: 46, s_pies: 'si',
    pa_orientable: 'si', pa_brillo: 'si', pa_estable: 'si', pa_teclado_ext: 'no', pa_raton_ext: 'si', pa_soporte: 'no', pa_dist: 52,
    i_lux_m: 620, i_lux_t: 310, i_natural: 'si', i_artificial: 'si', i_flexo: 'no', i_deslumbra: 'no',
    r_laeq: 58, r_fuentes: ['trafico', 'convivientes'], r_molesta: 3, r_llamadas: 'no',
    t_temp: 22, t_hum: 48, t_calef: 'si', t_aire: 'no', t_ventila: 'si', t_inv: 'bien', t_ver: 'calor',
    sg_enchufes: 'no', sg_instal: 'si', sg_paso: 'si', sg_luz_paso: 'si', sg_detector: 'no',
    o_cargo: 'menores', o_cargo_horario: 'si', o_interrup: 'frecuentes', o_pausas: 'si', o_desconexion: 'no', o_aislamiento: 3, o_dp1: 4, o_dp2: 4,
    h_zonas: ['cuello', 'lumbar'], h_impide: 'no', h_visual: ['secos', 'cabeza']
  };
  state.m = {
    posture: { ok: true, rodilla: 96, codo: 104, cadera: 98, cuello: 31, tronco: -4, gazeTop: 38, missing: [] }, glareDesk: { fraction: 0.034, glare: true },
    rec: { arriba: { hecho: true, tecladoBorde: 6, bordePantalla: 37 }, altura: { hecho: true, mesa: 74 } },
    vista: { gazeTop: 34, luzDelante: 0.01, ventanaDelante: false },
    ventana: { cobertura: 0.92, ventanas: [{ rumbo: 200, angulo: 168, posicion: 'detras', lado: null, p: 0.82, anchura: 60 }], posicion: 'detras' },
    silla: { tipoTexto: 'silla de comedor o cocina' },
    voz: { horas: 7, seguido: 'mas1h', telefono: 'mano', pies: 'si', rodillas: 'igual', profundidad: 'ok', codos: 'sin_apoyo', respaldo: 'sin_lumbar', munecas: 'dobladas', raton: 'ok', girar: 'no', reflejos: 'si', documentos: 'sin_atril' },
    noise: { leq: 58, l90: 49, max: 71, seconds: 240, calibrated: false }
  };
  go(STEPS.length - 1);
}

// ---------------- Inicio ----------------
// Selector de idioma (català / castellano)
document.querySelectorAll('.langsw [data-l]').forEach(b => {
  b.classList.toggle('on', b.dataset.l === lang);
  b.onclick = () => { if (b.dataset.l !== lang) setLang(b.dataset.l); };
});
window.__sinTraducir = sinTraducir; // para revisar textos sin traducción desde la consola

Promise.all([loadPhotos(), cargaIdioma()]).then(() => {
  observa();
  const qp = new URLSearchParams(location.search).get('c');
  if (qp && /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(qp.toUpperCase())) {
    history.replaceState(null, '', location.pathname);
    crearEval(qp.toUpperCase()); render(true); return;
  }
  const c = sessionStorage.getItem('tt-actual');
  if (c && openEval(c)) render(); else renderHome();
});
