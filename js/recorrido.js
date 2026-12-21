// Recorrido guiado con el móvil (≈1 minuto). Una sola sesión de cámara con varias tomas que
// avanzan solas. Mientras tanto se mide el ruido de fondo y, con el folio, la luz.
// Todo se analiza en el dispositivo: no se guarda ni se envía ninguna imagen.
import * as V from './vision.js';
import * as Noise from './noise.js';
import * as Light from './light.js';
import { preloadClip, classify } from './clip.js';
import { figure } from './illus.js';
import { robustMean, averageProbs, median } from './robust.js';
import { Dialogo, BLOQUES, dolorACampos } from './dialogo.js';
import { setVoice, speak, desbloquearVoz } from './voz.js';
import * as VT from './ventana.js';
import * as AN from './anota.js';

const FIG = { arriba: 'toma-arriba', silla_vista: 'toma-vista', vuelta: 'toma-vuelta', altura: 'toma-altura', silla: 'toma-silla' };

const TOMAS = [
  {
    id: 'arriba', titulo: 'La mesa desde arriba',
    prep: 'Pon el folio o la libreta <b>apaisado</b> sobre la mesa, <b>pegado al borde</b> que queda hacia ti, delante del teclado. Ponte de pie detrás de la silla y enfoca la mesa desde arriba.',
    voz: 'Primera toma. Enfoca la mesa desde arriba. Que se vean el folio o la libreta, el teclado y la pantalla.'
  },
  {
    id: 'silla_vista', titulo: 'Desde tu silla',
    prep: 'Siéntate como trabajas. Sujeta el móvil delante de tus ojos y apunta la <b>cruz</b> al <b>borde superior</b> de la pantalla.',
    voz: 'Segunda toma. Siéntate como trabajas, pon el móvil delante de tus ojos y apunta la cruz al borde de arriba de la pantalla.'
  },
  {
    id: 'vuelta', titulo: 'Una vuelta a la habitación',
    prep: 'Sin moverte de tu sitio, sujeta el móvil <b>de pie, delante de los ojos</b>, y <b>gira despacio</b> (con la silla o de pie) hasta dar <b>una vuelta entera</b>. Así vemos dónde están las ventanas respecto a tu pantalla.',
    voz: 'Ahora, sin moverte de tu sitio, sujeta el móvil delante de los ojos y gira despacio hasta dar una vuelta entera.'
  },
  {
    id: 'altura', titulo: 'La altura de la mesa',
    prep: 'Pon el folio o la libreta <b>de pie</b> contra la pata o el lateral de la mesa, <b>tocando el suelo</b>. Agáchate a un lado y enfoca: que se vean el suelo, el folio y el tablero.',
    voz: 'Cuarta toma. Pon el folio de pie contra la pata de la mesa, tocando el suelo, y enfoca la mesa de lado.'
  },
  {
    id: 'silla', titulo: 'La silla',
    prep: 'Separa la silla de la mesa y enfócala <b>entera, de lado</b>: de las ruedas o patas hasta el respaldo.',
    voz: 'Última toma. Separa la silla de la mesa y enfócala entera, de lado.'
  }
];


// Ayuda de cada toma (botón «¿Problemas?»)
const AYUDA = {
  arriba: ['Comprueba que el folio tiene el marco negro bien marcado y cerrado en las cuatro esquinas.', 'Sube el móvil hasta que quepan el folio, el teclado y la pantalla.', 'Que el folio se vea entero y blanco: sin sombras fuertes ni objetos encima.', 'Si hay poca luz, enciende la luz de la habitación.'],
  silla_vista: ['Siéntate como trabajas normalmente y no te inclines hacia la pantalla.', 'Sube o baja un poco el móvil hasta que la cruz quede sobre el borde de arriba de la pantalla.', 'Si la pantalla se ve muy brillante, inclina un poco el móvil.'],
  vuelta: ['Gira más despacio: una vuelta entera debería durar unos 15 segundos.', 'Sujeta el móvil de pie y a la altura de los ojos.', 'Si tu móvil no detecta el giro, salta esta toma: te preguntaremos por la ventana.'],
  altura: ['El folio tiene que estar de pie y tocando el suelo, pegado a la pata o al lateral de la mesa.', 'Agáchate hasta que veas el suelo, el folio y el tablero a la vez.', 'Si la mesa tiene un faldón que tapa la pata, apoya el folio en la pared de debajo de la mesa.'],
  silla: ['Aléjate un poco: tiene que verse la silla entera, de las ruedas al respaldo.', 'Enfócala de lado, no de frente.', 'Quita la chaqueta u objetos que la tapen.']
};

// Preguntas habladas que se hacen mientras se graba cada toma (solo las imprescindibles para ROSA y salud)
const PREG = { arriba: ['horas', 'seguido'], silla_vista: ['pies', 'profundidad', 'codos', 'respaldo', 'munecas', 'raton'], vuelta: ['telefono'], silla: 'dolor' };
const TODAS = Object.fromEntries(Object.values(BLOQUES).flat().map(q => [q.id, q]));

const LIMITE_MS = 30000;  // tiempo máximo de cámara por toma
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function recorrido(el, ctx) {
  const { state, save, status, esc, cleanup } = ctx;
  state.m.rec ||= {};
  const R = state.m.rec;
  const hecha = id => !!(R[id] && R[id].hecho);
  el.innerHTML = `
    <div class="rec-intro">
      <p>Necesitas <b>un folio o una libreta de tamaño A4</b>, mejor de color (si es un folio blanco, con el marco negro). Antes de empezar le harás una foto para que la cámara sepa qué buscar. Son 5 tomas con la cámara; cada una se guarda sola en cuanto la cámara ve todo lo que necesita, no hace falta estarse quieto. Mientras grabas te haremos algunas preguntas en voz alta: contesta hablando o tocando la respuesta.</p>
      <ol class="tomas">${TOMAS.map(t => `<li data-t="${t.id}"><b>${t.titulo}</b> <span class="ok-mark">${hecha(t.id) ? '✅' : (R[t.id] ? '⚠️ falta' : '')}</span></li>`).join('')}</ol>
      <button type="button" id="rstart">${Object.keys(R).length ? '🔁 Repetir el recorrido entero' : '🎥 Empezar el recorrido'}</button>
      <p class="hint">🔊 Sube el volumen del móvil y quita el modo silencio: te iremos hablando. <button type="button" class="sec small" id="rprueba">Probar el sonido</button></p>
      <p class="hint">Si una toma tarda más de 30 segundos, pasamos a la siguiente y al final podrás repetirla o contestar unas preguntas.</p>
    </div>
    <div class="live" hidden>
      <div class="live-cam"><video playsinline muted></video><canvas class="overlay"></canvas><div class="cross" hidden>+</div>
        <div class="cam-top"><span class="paso"></span><b class="titulo"></b><span class="reloj"></span></div>
        <div class="hold" hidden></div>
      </div>
      <div class="live-panel">
        <div class="prep"></div>
        <ul class="checks"></ul>
        <p class="say"></p>
        <div class="dialogo" hidden></div>
        <div class="ayuda" hidden></div>
        <div class="row-btns"><button type="button" id="rfoto" hidden>📸 Hacer foto</button><button type="button" class="sec small" id="rseguir" hidden>Seguir igualmente</button><button type="button" class="sec small" id="rhelp">❓ ¿Problemas?</button><button type="button" class="sec small" id="rskip">Saltar esta toma</button><button type="button" class="sec small" id="rcam">🔄 Cambiar cámara</button><button type="button" class="sec small" id="rvoice">🔊 Voz: sí</button><button type="button" class="sec small" id="rstop">Parar</button></div>
      </div>
    </div>
    <div class="status"></div>
    <div class="tapzone"><canvas class="out" hidden></canvas></div>
    <div class="res"></div>`;

  const $ = s => el.querySelector(s);
  const video = $('video'), ov = $('canvas.overlay'), out = $('canvas.out');
  const work = document.createElement('canvas');
  let stream, running = false, raf, idx = 0, voice = true, lastSaid = '', lastSayT = 0, tilt = null, ori = null, oriAbs = false, oriT = 0, vuelta = null, rumboPantalla = null, live = null, noise = null, speaking = false;
  let equipoVisto = { n: 0, laptop: 0, tv: 0 }, luxVals = [], repetidas = new Set(), dlg = null, hablando = false, orden = [], tok = null, qChain = Promise.resolve(), pend = {};
  const cur = () => TOMAS[orden[idx]];
  const aviso = msg => { $('.say').textContent = msg; };

  // Indicaciones de la cámara. Mientras hay una pregunta en marcha solo se escriben, no se dicen.
  const say = (msg, forzar = false) => {
    $('.say').textContent = msg;
    const now = performance.now();
    if (!voice || !('speechSynthesis' in window) || hablando) return;
    if (!forzar && ((msg === lastSaid && now - lastSayT < 7000) || now - lastSayT < 2800)) return;
    speaking = true; if (noise) noise.paused = true;
    speak(msg).then(() => { speaking = false; setTimeout(() => { if (noise && !speaking && !hablando) noise.paused = false; }, 400); });
    lastSaid = msg; lastSayT = now;
  };
  const onTilt = e => {
    if (e.beta !== null) tilt = e.beta;
    // para el rumbo preferimos la orientación absoluta (brújula) si el navegador la da
    if (e.type === 'deviceorientationabsolute' && e.alpha !== null) oriAbs = true;
    if (e.alpha !== null && (e.type === 'deviceorientationabsolute' || !oriAbs)) { ori = { a: e.alpha, b: e.beta, g: e.gamma }; oriT = performance.now(); }
  };
  const rumbo = () => ori && performance.now() - oriT < 1500 ? VT.cameraHeading(ori.a, ori.b, ori.g) : null;

  const stopAll = () => {
    running = false; cancelAnimationFrame(raf); tok = null;
    stream && stream.getTracks().forEach(t => t.stop()); stream = null;
    window.removeEventListener('deviceorientation', onTilt);
    window.removeEventListener('deviceorientationabsolute', onTilt);
    if (noise && noise.running) finishNoise();
    if (dlg) { dlg.cancelado = true; dlg.cerrar(); dlg = null; }
    hablando = false; $('#rfoto').hidden = true; $('#rseguir').hidden = true;
    $('.live').hidden = true; $('.rec-intro').hidden = false;
    document.body.classList.remove('grabando');
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  };
  cleanup.push(stopAll);

  const finishNoise = () => {
    noise.stop();
    if (noise.samples.length > 40) {
      const leq = noise.leq();
      R.ruido = { leq: +leq.toFixed(1), l90: +noise.lN(90).toFixed(1), seconds: Math.round(noise.samples.length / 8), calibrated: Noise.isCalibrated() };
      state.m.noise = R.ruido;
      state.a.r_laeq = +leq.toFixed(1);
      save();
    }
  };

  const marca = (id, txt) => { const s = el.querySelector(`.tomas li[data-t="${id}"] .ok-mark`); if (s) s.textContent = txt; };
  // Deja constancia de que falta una toma (si no estaba ya hecha de antes)
  const marcaFalta = (t, motivo) => { if (!hecha(t.id)) { R[t.id] = { hecho: false, motivo }; marca(t.id, '⚠️ falta'); } save(); };

  // ---- Cámara: algunos móviles tienen varias traseras (gran angular, profundidad, macro…) y el navegador
  // a veces abre una que da imagen negra. Si la imagen sale negra unos segundos, se prueba la siguiente.
  let camaras = [], camIdx = -1, negroDesde = 0, vigila = null, probadas = 0;
  async function abrirCamara(deviceId) {
    stream && stream.getTracks().forEach(t => t.stop());
    const base = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    const v = deviceId ? { ...base, deviceId: { exact: deviceId } } : { ...base, facingMode: { ideal: 'environment' } };
    try { stream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); }
    catch (e) { if (!deviceId) throw e; stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    video.srcObject = stream; await video.play().catch(() => { });
    // con el permiso ya dado, los nombres de las cámaras están disponibles
    try {
      const todas = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const traseras = todas.filter(d => /back|rear|trase|environment|posterior/i.test(d.label));
      camaras = traseras.length ? traseras : todas;
      const actual = stream.getVideoTracks()[0]?.getSettings().deviceId;
      camIdx = Math.max(0, camaras.findIndex(c => c.deviceId === actual));
    } catch { }
    $('#rcam').hidden = camaras.length < 2;
    negroDesde = 0;
  }
  async function siguienteCamara() {
    if (camaras.length < 2) return false;
    camIdx = (camIdx + 1) % camaras.length;
    await abrirCamara(camaras[camIdx].deviceId);
    return true;
  }
  const brilloMedio = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d', { willReadFrequently: true });
    return () => { if (video.readyState < 2) return 0; g.drawImage(video, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; }; })();
  function vigilaNegro() {
    clearInterval(vigila); probadas = 0;
    vigila = setInterval(async () => {
      if (!stream) { clearInterval(vigila); return; }
      const b = brilloMedio(), now = performance.now();
      if (b > 12) { negroDesde = 0; probadas = 0; return; }
      negroDesde ||= now;
      if (now - negroDesde < 2500) return;
      negroDesde = 0;
      if (probadas < camaras.length - 1) { probadas++; aviso('La imagen sale negra: pruebo otra cámara…'); await siguienteCamara(); }
      else aviso('La imagen sale negra. Comprueba que no tapas la cámara y que hay luz, o pulsa «Cambiar cámara».');
    }, 700);
  }
  cleanup.push(() => clearInterval(vigila));
  // al volver a la pestaña (o tras una llamada) el vídeo se queda parado: se reanuda o se reabre
  const alVolver = async () => {
    if (document.hidden || !stream) return;
    const tr = stream.getVideoTracks()[0];
    if (!tr || tr.readyState === 'ended') { try { await abrirCamara(camaras[camIdx]?.deviceId); } catch { } }
    else video.play().catch(() => { });
  };
  document.addEventListener('visibilitychange', alVolver);
  cleanup.push(() => document.removeEventListener('visibilitychange', alVolver));
  $('#rcam').onclick = async () => { await siguienteCamara(); };

  $('#rvoice').onclick = e => { voice = !voice; setVoice(voice); e.target.textContent = voice ? '🔊 Voz: sí' : '🔇 Voz: no'; if (!voice) speechSynthesis.cancel(); };
  $('#rstop').onclick = () => { stopAll(); summary(); };
  $('#rskip').onclick = () => {
    const k = tok; if (!k || k.capt) return;
    running = false; cancelAnimationFrame(raf);
    marcaFalta(k.t, 'saltada'); k.capt = true; fin(k);
  };
  $('#rhelp').onclick = () => {
    const t = cur(), box = $('.ayuda'); if (!t) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.innerHTML = `<b>Si no sale:</b><ul>${AYUDA[t.id].map(x => `<li>${x}</li>`).join('')}</ul>
      <p>Si aun así no hay manera, pulsa <b>Saltar esta toma</b>: al final podrás repetirla o contestar unas preguntas en su lugar.</p>`;
    box.hidden = false;
  };

  async function empezar(lista) {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { await DeviceOrientationEvent.requestPermission(); } catch { } }
      window.addEventListener('deviceorientation', onTilt);
      if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onTilt);
      await abrirCamara();
      vigilaNegro();
      $('.rec-intro').hidden = true; $('.live').hidden = false; out.hidden = true; $('.res').innerHTML = '';
      document.body.classList.add('grabando');
      $('.prep').innerHTML = ''; $('.checks').innerHTML = ''; $('.paso').textContent = ''; $('.titulo').textContent = 'Preparando la cámara…';
      aviso('Cargando el análisis de imagen, un momento…');
      live ||= await V.createLive();
      preloadClip().catch(e => console.warn(e)); // se carga en segundo plano para la toma de la silla
      // ruido en segundo plano durante todo el recorrido
      try { noise = new Noise.NoiseMeter({}); await noise.start(); } catch (e) { noise = null; console.warn('Sin micrófono', e); }
      if ('wakeLock' in navigator) try { const wl = await navigator.wakeLock.request('screen'); cleanup.push(() => wl.release()); } catch { }
      dlg = new Dialogo($('.dialogo'), {
        onStart: () => { hablando = true; if (noise) noise.paused = true; },
        onEnd: () => { hablando = false; if (noise) noise.paused = false; }
      });
      await dlg.abrir();
      equipoVisto = { n: 0, laptop: 0, tv: 0 }; orden = lista; idx = 0; repetidas = new Set(); luxVals = []; qChain = Promise.resolve(); pend = {};
      const necesita = orden.some(i => ['arriba', 'altura'].includes(TOMAS[i].id));
      if (necesita && (!state.m.ref || orden.length === TOMAS.length)) { await referencia(); if (!dlg) return; }
      startToma();
    } catch (err) { stopAll(); status(el, 'No se ha podido usar la cámara: ' + esc(err.message), 'warn'); }
  }
  $('#rprueba').onclick = () => desbloquearVoz('Hola. Si me oyes bien, ya puedes empezar.');
  $('#rstart').onclick = () => { desbloquearVoz(); empezar(TOMAS.map((_, i) => i)); };

  // Foto inicial del objeto de referencia (folio, libreta…): aprende qué tiene que buscar
  function referencia() {
    return new Promise(done => {
      const SW = video.videoWidth, SH = video.videoHeight;
      let bw = 0.62, bh = bw * SW * (210 / 297) / SH;
      if (bh > 0.7) { bw *= 0.7 / bh; bh = 0.7; }
      const box = { x: (1 - bw) / 2, y: (1 - bh) / 2, w: bw, h: bh };
      $('.paso').textContent = 'Antes de empezar'; $('.titulo').textContent = 'Tu folio o libreta'; $('.reloj').textContent = '';
      $('.prep').innerHTML = `<span class="prep-fig">${figure('folio-marco')}</span><span>Pon sobre la mesa el <b>folio o la libreta tamaño A4</b> que vas a usar. Encuádralo <b>dentro del recuadro amarillo</b> y pulsa <b>Hacer foto</b>.</span>`;
      $('.checks').innerHTML = ''; $('.cross').hidden = true;
      say('Antes de empezar, encuadra el folio o la libreta dentro del recuadro y pulsa hacer foto.', true);
      const fb = $('#rfoto'), sb = $('#rseguir');
      fb.hidden = false; sb.hidden = true;
      let vivo = true;
      const pinta = () => {
        if (!vivo) return;
        const cw = ov.clientWidth, ch = ov.clientHeight; ov.width = cw; ov.height = ch;
        const g = ov.getContext('2d'), k = Math.min(cw / SW, ch / SH), ox = (cw - SW * k) / 2, oy = (ch - SH * k) / 2;
        g.clearRect(0, 0, cw, ch); g.strokeStyle = '#facc15'; g.lineWidth = 4; g.setLineDash([14, 8]);
        g.strokeRect(ox + box.x * SW * k, oy + box.y * SH * k, box.w * SW * k, box.h * SH * k); g.setLineDash([]);
        raf = requestAnimationFrame(pinta);
      };
      pinta();
      const acaba = ref => {
        vivo = false; cancelAnimationFrame(raf); fb.hidden = true; sb.hidden = true;
        state.m.ref = ref; save(); done();
      };
      sb.onclick = () => acaba(state.m.ref || { tipo: 'auto' });
      fb.onclick = () => {
        const img = frame();
        const ref = V.aprendeColor(img, box, work);
        let msg = '';
        if (ref.color && ref.sirve) { say('Perfecto, ya sé qué buscar.', true); return acaba(ref); }
        if (!ref.color) {
          const m = V.detectMarco(img, work);
          if (m) { say('Perfecto, folio con marco.', true); return acaba({ tipo: 'marco' }); }
          if (ref.fondo < 0.12) { say('Perfecto.', true); return acaba({ tipo: 'blanco' }); }
          msg = 'Es blanco como lo que hay alrededor y no se distingue. Usa una libreta de color, o un folio con el marco negro.';
        } else if (ref.dentro <= 0.6) msg = 'No lo veo bien. Que quede dentro del recuadro, ocupándolo casi entero, y vuelve a hacer la foto.';
        else msg = 'Su color se parece mucho a lo que hay alrededor. Prueba con otro de otro color, o ponlo sobre otra superficie.';
        say(msg, true); sb.hidden = false;
      };
    });
  }

  // Preguntas habladas: se guardan en state.m.voz (ROSA) y state.m.dolor (salud, confidencial)
  async function preguntasToma(t) {
    const p = PREG[t.id];
    if (!p || !dlg) return;
    // primero se deja terminar la indicación de la toma
    await sleep(700);
    for (let i = 0; i < 40 && 'speechSynthesis' in window && speechSynthesis.speaking; i++) await sleep(200);
    if (!dlg || dlg.cancelado) return;
    state.m.voz = state.m.voz || {};
    if (p === 'dolor') {
      if (state.m.dolor) return;
      const d = {};
      await dlg.dolor(d);
      if (dlg && !dlg.cancelado) { state.m.dolor = d; dolorACampos(d, state.a); }
    } else {
      const falta = p.filter(id => state.m.voz[id] === undefined).map(id => TODAS[id]);
      if (!falta.length) return;
      await dlg.bloque(falta, state.m.voz);
      if (state.m.voz.horas !== undefined) state.a.p_horas = state.m.voz.horas;
      if (state.m.voz.pies) state.a.s_pies = state.m.voz.pies;
    }
    save();
  }

  // Una toma termina cuando la cámara ha acabado (bien, por tiempo o saltada) y sus preguntas están contestadas
  // Portátil solo, portátil + monitor, o monitor sin portátil (se asume torre + monitor)
  function decideEquipo() {
    const v = equipoVisto; if (v.n < 6) return;
    const portatil = v.laptop / v.n >= 0.15, monitor = v.tv / v.n >= 0.15;
    if (!portatil && !monitor) return;
    state.a.p_equipo = portatil && monitor ? 'portatil_monitor' : portatil ? 'portatil' : 'sobremesa';
    state.a._equipo_auto = true;
    state.m.equipoVisto = { ...v };
    save();
  }

  function fin(k) {
    if (k !== tok) return;
    if (k.capt && (k.t.id === 'arriba' || k.t.id === 'silla_vista')) decideEquipo();
    if (k.capt && k.q) { tok = null; next(); }
    else if (k.capt) {
      $('.checks').innerHTML = ''; $('.reloj').textContent = ''; $('.hold').hidden = true;
      $('.prep').innerHTML = hecha(k.t.id) ? '<b>✅ Toma hecha.</b> Contesta las preguntas y seguimos.' : '<b>Esta toma queda pendiente.</b> Contesta las preguntas y seguimos.';
    }
  }

  const next = () => {
    idx++;
    if (!dlg) return; // se ha parado
    if (idx >= orden.length) { stopAll(); summary(); say('Recorrido terminado. Gracias.', true); return; }
    startToma();
  };

  function startToma() {
    const t = cur();
    const k = tok = { t, capt: false, q: false };
    if (t.id === 'vuelta') vuelta = null;
    $('.paso').textContent = `Toma ${idx + 1} de ${orden.length}`;
    $('.titulo').textContent = t.titulo;
    $('.prep').innerHTML = `<span class="prep-fig">${figure(FIG[t.id])}</span><span>${t.prep}</span>`;
    $('.ayuda').hidden = true; $('.hold').hidden = true;
    $('.cross').hidden = t.id !== 'silla_vista';
    lastSaid = ''; lastSayT = 0; say(t.voz, true);
    // las preguntas van en cola: nunca se pisan dos bloques
    if (!pend[t.id]) pend[t.id] = qChain = qChain.then(() => preguntasToma(t)).catch(e => console.warn(e));
    pend[t.id].then(() => { k.q = true; fin(k); });
    camara(k);
  }

  function camara(k) {
    const t = k.t;
    running = true;
    // No hace falta estarse quieto: se analiza cada captura y la primera que cumple todo vale.
    let lastT = 0, prev = null, antes = performance.now();
    k.usado ||= 0; k.buenas ||= [];
    const loop = now => {
      if (!running || tok !== k) return;
      // el tiempo solo corre mientras no hay una pregunta en marcha
      if (!hablando) k.usado += now - antes;
      antes = now;
      const queda = Math.max(0, Math.ceil((LIMITE_MS - k.usado) / 1000));
      $('.reloj').textContent = `⏱ ${queda} s`;
      if (k.usado > LIMITE_MS) {
        running = false;
        marcaFalta(t, 'tiempo');
        say('Esta toma no ha salido. Pasamos a la siguiente y luego la completamos.', true);
        k.capt = true; fin(k); return;
      }
      if (now - lastT > 300 && video.readyState >= 2) {
        lastT = now;
        const r = check(t, now, prev);
        prev = r.prev;
        $('.checks').innerHTML = r.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✅' : '⬜'} ${esc(c.msg)}</li>`).join('');
        drawOverlay(r);
        const fail = r.checks.find(c => !c.ok);
        if (fail) { if (now - lastSayT > 3500) say(fail.msg); }
        else {
          // esta captura cumple todo: se guarda y se mide ya (junto con las buenas de los últimos segundos)
          if (t.id !== 'vuelta') k.buenas.push({ img: frame(), det: r.det, tilt, rumbo: rumbo(), t: now });
          k.buenas = k.buenas.filter(b => now - b.t < 6000).slice(-N_MUESTRAS);
          running = false;
          $('.hold').hidden = false; $('.hold').textContent = '📸 ¡Captura!';
          capture(t, r, k.buenas).then(ok => {
            if (tok !== k) return;
            $('.hold').hidden = true;
            if (ok) { k.capt = true; say('Toma hecha.', true); fin(k); }
            // la medida ha salido rara: se descarta esa captura y se sigue buscando (el reloj sigue)
            else { aviso('Esa captura no ha valido. Sigo buscando…'); if (tok === k) camara(k); }
          });
          return;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function objects(now) {
    if (live.objects && (live.n = (live.n || 0) + 1) % 2 === 1) {
      const od = live.objects.detectForVideo(video, now);
      live.dets = od.detections || [];
      // equipo: se cuenta en cuántas imágenes aparece un portátil y en cuántas un monitor
      const t = cur();
      if (t && (t.id === 'arriba' || t.id === 'silla_vista')) {
        const v = equipoVisto, ns = new Set(live.dets.filter(d => d.categories[0].score > 0.4).map(d => d.categories[0].categoryName));
        v.n++; if (ns.has('laptop')) v.laptop++; if (ns.has('tv')) v.tv++;
      }
    }
    return live.dets || [];
  }
  const best = (dets, names) => dets.filter(d => names.includes(d.categories[0].categoryName)).sort((a, b) => b.categories[0].score - a.categories[0].score)[0];

  function check(t, now, prev) {
    const checks = [], W = video.videoWidth, H = video.videoHeight;
    const add = (ok, msg) => checks.push({ ok, msg });
    const r = { checks };
    if (t.id === 'arriba' || t.id === 'altura') {
      const det = V.detectA4(video, work, state.m.ref);
      r.det = det;
      if (!det) add(false, 'No veo el folio o la libreta. Que se vea entero, sin sombras ni objetos encima.');
      else if (det.fill < 0.012) add(false, 'Se ve muy pequeño. Acércate un poco.');
      else add(true, det.color ? 'Libreta o folio detectado' : 'Folio detectado');
      if (t.id === 'arriba') {
        if (det && !det.landscape) add(false, 'Gíralo para que quede apaisado, a lo largo del borde de la mesa.');
        const dets = objects(now);
        const kb = best(dets, ['keyboard', 'laptop']);
        add(!!kb, kb ? 'Teclado visible' : 'No veo el teclado. Aléjate un poco para que se vea también.');
        if (tilt !== null) add(Math.abs(tilt) < 65, Math.abs(tilt) < 65 ? 'Móvil mirando a la mesa' : 'Inclina el móvil para mirar la mesa desde arriba.');
        // la luz solo se puede medir sobre papel blanco (con un objeto de color no)
        if (det && !det.color) luxVals.push(Light.meanLinInQuad(video, det.blanco || det.corners, document.createElement('canvas')));
      } else {
        if (det && det.landscape) add(false, 'Ponlo de pie, en vertical, tocando el suelo.');
        if (tilt !== null) add(Math.abs(Math.abs(tilt) - 90) < 25, Math.abs(Math.abs(tilt) - 90) < 25 ? 'Móvil recto' : 'Pon el móvil recto, en vertical.');
        if (det) add(det.corners[2][1] < H * 0.92, det.corners[2][1] < H * 0.92 ? 'Se ve el suelo' : 'Baja un poco el móvil para que se vea el suelo bajo el folio.');
        if (det) add(det.corners[0][1] > H * 0.25, det.corners[0][1] > H * 0.25 ? 'Se ve el tablero' : 'Aléjate un poco para que se vea también el tablero de la mesa.');
      }
      let still = false;
      if (det && prev) still = Math.max(...det.corners.map((c, i) => Math.hypot(c[0] - prev[i][0], c[1] - prev[i][1]))) < W * 0.01;
      r.prev = det ? det.corners : null;
      void still;
    } else if (t.id === 'silla_vista') {
      const dets = objects(now);
      const scr = best(dets, ['tv', 'laptop']);
      r.screen = scr ? scr.boundingBox : null;
      add(!!scr, scr ? 'Pantalla detectada' : 'No veo la pantalla. Apunta el móvil hacia ella.');
      if (scr) {
        const b = scr.boundingBox, cx = W / 2, cy = H / 2;
        const onTop = Math.abs(cy - b.originY) < H * 0.08 && cx > b.originX && cx < b.originX + b.width;
        add(onTop, onTop ? 'Cruz en el borde superior' : (cy < b.originY ? 'Baja un poco el móvil: la cruz está por encima de la pantalla.' : 'Sube un poco el móvil hasta el borde de arriba de la pantalla.'));
      }
      if (tilt === null) add(true, 'Sin sensor de inclinación (se omitirá el ángulo)');
      const still = prev !== null && tilt !== null ? Math.abs(tilt - prev) < 2 : tilt === null;
      r.prev = tilt;
      void still;
    } else if (t.id === 'vuelta') {
      const h = rumbo();
      if (!vuelta) { vuelta = new VT.Vuelta(30); vuelta.t0 = now; vuelta.last = null; }
      r.vuelta = vuelta;
      if (!ori && now - vuelta.t0 > 3000) add(false, 'Este móvil no nos dice hacia dónde apunta. Puedes saltar esta toma.');
      else if (h === null) add(false, 'Pon el móvil de pie, delante de los ojos.');
      else {
        if (vuelta.last !== null && Math.abs(VT.wrap180(h - vuelta.last)) > 35) add(false, 'Más despacio, por favor.');
        else {
          const c = document.createElement('canvas'), sc = 320 / video.videoWidth;
          c.width = 320; c.height = Math.round(video.videoHeight * sc);
          c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
          vuelta.add(h, { img: c, luz: VT.luzImagen(c, work) });
        }
        vuelta.last = h;
        const cov = vuelta.cobertura();
        add(cov >= 0.85, cov >= 0.85 ? 'Vuelta completa' : `Sigue girando despacio: llevas un ${Math.round(cov * 100)} %`);
      }
    } else if (t.id === 'silla') {
      const dets = objects(now);
      const ch = best(dets, ['chair', 'couch', 'bench']);
      r.chair = ch ? ch.boundingBox : null;
      if (!ch) add(false, 'No veo la silla. Enfócala entera.');
      else {
        const b = ch.boundingBox, area = (b.width * b.height) / (W * H);
        const cut = b.originX < W * 0.01 || b.originY < H * 0.01 || b.originX + b.width > W * 0.99 || b.originY + b.height > H * 0.99;
        if (cut) add(false, 'La silla sale cortada. Aléjate un poco.');
        else if (area < 0.12) add(false, 'La silla se ve pequeña. Acércate un poco.');
        else add(true, 'Silla entera visible');
        const still = prev && Math.abs(prev.originX - b.originX) < W * 0.02 && Math.abs(prev.originY - b.originY) < H * 0.02;
        void still;
      }
      r.prev = r.chair;
    }
    return r;
  }

  // El vídeo se muestra entero (object-fit: contain): se calcula dónde cae dentro del recuadro
  function drawOverlay(r) {
    const cw = ov.clientWidth, ch = ov.clientHeight;
    ov.width = cw; ov.height = ch;
    const g = ov.getContext('2d'), k = Math.min(cw / video.videoWidth, ch / video.videoHeight);
    const ox = (cw - video.videoWidth * k) / 2, oy = (ch - video.videoHeight * k) / 2;
    g.clearRect(0, 0, cw, ch);
    g.save(); g.translate(ox, oy);
    g.lineWidth = 3;
    if (r.det) { g.strokeStyle = '#22c55e'; g.beginPath(); r.det.corners.forEach((c, i) => i ? g.lineTo(c[0] * k, c[1] * k) : g.moveTo(c[0] * k, c[1] * k)); g.closePath(); g.stroke(); }
    const box = r.screen || r.chair;
    if (box) { g.strokeStyle = '#3b82f6'; g.strokeRect(box.originX * k, box.originY * k, box.width * k, box.height * k); }
    g.restore();
    if (r.vuelta) {
      const cx = cw / 2, cy = ch / 2, Rr = Math.min(cx, cy) * 0.6;
      g.lineWidth = 10;
      for (let b = 0; b < 24; b++) {
        g.strokeStyle = r.vuelta.bins.has(b) ? '#22c55e' : 'rgba(255,255,255,.35)';
        g.beginPath(); g.arc(cx, cy, Rr, (b * 15 - 90) * Math.PI / 180, ((b + 1) * 15 - 91) * Math.PI / 180); g.stroke();
      }
    }
  }


  function frame() {
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0); return c;
  }

  // Límites de lo "muy exagerado": fuera de aquí la medida no se acepta y se repite la toma.
  const LIM = { tecladoBorde: [-3, 60], bordePantalla: [10, 120], mesa: [50, 110], gazeTop: [-45, 75] };
  const fuera = (k, v) => v === null || v === undefined || v < LIM[k][0] || v > LIM[k][1];
  const N_MUESTRAS = 5;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Modo demostración: guarda la imagen con las medidas dibujadas (state.m.fotos)
  const foto = (id, img, dibuja, pie) => {
    if (!state.a.demo_img) return;
    try {
      const L = AN.lienzo(img); dibuja(L);
      state.m.fotos = state.m.fotos || {};
      state.m.fotos[id] = { src: AN.jpeg(L.c), pie };
    } catch (e) { console.warn('No se ha podido anotar la imagen', e); }
  };

  // Toma varias imágenes seguidas (el móvil ya está quieto) para medir varias veces.
  async function muestras(t) {
    const list = [];
    if (t.id === 'vuelta') return list;
    for (let i = 0; i < N_MUESTRAS; i++) {
      if (i) await sleep(220);
      const img = frame();
      const det = (t.id === 'arriba' || t.id === 'altura') ? V.detectA4(img, work, state.m.ref) : null;
      list.push({ img, det, tilt, rumbo: rumbo() });
    }
    return list;
  }

  // Devuelve true si la toma es válida; false si algo ha salido muy exagerado (se repite).
  async function capture(t, r, S = []) {
    aviso('Midiendo…');
    let ok = true;
    try {
      if (t.id === 'arriba') ok = await capArriba(S);
      else if (t.id === 'silla_vista') ok = capVista(S, r.screen);
      else if (t.id === 'vuelta') ok = await capVuelta();
      else if (t.id === 'altura') ok = capAltura(S);
      else if (t.id === 'silla') ok = await capSilla(S, r.chair);
    } catch (e) { console.warn(e); }
    aviso('');
    if (ok) {
      R[t.id] = R[t.id] || { hecho: true };
      el.querySelector(`.tomas li[data-t="${t.id}"] .ok-mark`).textContent = '✅';
    }
    save();
    return ok;
  }

  async function capArriba(S) {
    const res = { hecho: true };
    const tb = [], bp = [], scenes = [];
    for (const s of S) {
      if (!s.det) continue;
      const H = V.homography(s.det.corners, V.a4Plane(s.det));
      const sc = await V.scene(s.img);
      scenes.push({ s, sc });
      const kb = sc.objs.find(o => o.name === 'keyboard') || sc.objs.find(o => o.name === 'laptop');
      if (kb) { const b = kb.box; tb.push((210 - V.applyH(H, [b.originX + b.width / 2, b.originY + b.height])[1]) / 10); }
      const scr = sc.objs.find(o => o.name === 'tv') || sc.objs.find(o => o.name === 'laptop');
      if (scr) { const b = scr.box; bp.push((210 - V.applyH(H, [b.originX + b.width / 2, b.originY + b.height])[1]) / 10); }
    }
    if (!scenes.length) return false;
    const T = robustMean(tb), P = robustMean(bp);
    res.muestras = { tecladoBorde: T && T.weights, bordePantalla: P && P.weights };
    // muy exagerado → repetir
    if (T && fuera('tecladoBorde', T.value)) return false;
    if (P && fuera('bordePantalla', P.value)) return false;
    if (T) { res.tecladoBorde = Math.round(T.value); state.a.m_espacio_teclado = res.tecladoBorde >= 10 ? 'si' : 'no'; }
    // los ojos quedan, de media, unos 15 cm por detrás del borde de la mesa
    if (P) { res.bordePantalla = Math.round(P.value); state.a.pa_dist = res.bordePantalla + 15; }
    // equipo: lo que aparece en la mayoría de imágenes
    const mayoria = f => scenes.filter(x => f(x.sc)).length > scenes.length / 2;
    const sc = { monitor: mayoria(x => x.monitor), portatil: mayoria(x => x.portatil), kbExterno: mayoria(x => x.kbExterno === true), raton: mayoria(x => x.raton), teclado: mayoria(x => x.objs.some(o => o.name === 'keyboard')) };
    const mid = scenes[scenes.length >> 1];
    res.equipo = { ...sc, objetos: [...new Set(mid.sc.objs.map(o => o.es))] };
    state.m.scene = res.equipo;
    if (sc.monitor && sc.portatil) state.a.p_equipo = 'portatil_monitor';
    else if (sc.portatil) state.a.p_equipo = 'portatil';
    else if (sc.monitor) state.a.p_equipo = 'sobremesa';
    if (sc.kbExterno || (sc.monitor && sc.teclado)) state.a.pa_teclado_ext = 'si';
    else if (sc.portatil && !sc.teclado) state.a.pa_teclado_ext = 'no';
    state.a.pa_raton_ext = sc.raton ? 'si' : 'no';
    // tipo de pantalla con CLIP (media de dos imágenes)
    const scrObj = mid.sc.objs.find(o => o.name === 'tv') || mid.sc.objs.find(o => o.name === 'laptop');
    if (scrObj) {
      try {
        const cls = [await classify(mid.s.img, scrObj.box, ['pantalla'])];
        const other = scenes[0] !== mid && scenes[0].sc.objs.find(o => o.name === scrObj.name);
        if (other) cls.push(await classify(scenes[0].s.img, other.box, ['pantalla']));
        const cl = averageProbs(cls);
        res.pantalla = { label: cl.pantalla.label, p: +cl.pantalla.p.toFixed(2) };
        if (cl.pantalla.p > 0.4) {
          const l = cl.pantalla.label;
          state.a.pa_orientable = l === 'monitor_fijo' ? 'no' : 'si';
          if (l === 'portatil_soporte') state.a.pa_soporte = 'si';
          if (l === 'portatil') state.a.pa_soporte = 'no';
        }
      } catch (e) { console.warn(e); }
    }
    // imagen anotada: folio, teclado, pantalla y distancias al borde de la mesa
    foto('arriba', mid.s.img, L => {
      const det = mid.s.det, k = L.k;
      const Hm = V.homography(det.corners, V.a4Plane(det)), Hi = V.homography(V.a4Plane(det), det.corners);
      const toImg = p => { const q = V.applyH(Hi, p); return [q[0] * k, q[1] * k]; };
      AN.poligono(L, det.corners, AN.COL.ok);
      const e1 = toImg([-400, 210]), e2 = toImg([700, 210]);
      AN.linea(L, e1[0], e1[1], e2[0], e2[1], '#facc15', true);
      AN.etiqueta(L, (det.corners[2][0] + det.corners[3][0]) / 2 * k, Math.max(det.corners[2][1], det.corners[3][1]) * k + 16 * L.u, 'Borde de la mesa', '#a16207');
      const cotaA = (box, cm, txt, okv) => {
        const near = [box.originX + box.width / 2, box.originY + box.height];
        const pl = V.applyH(Hm, near), e = toImg([pl[0], 210]);
        const col = okv ? AN.COL.ok : AN.COL.mal;
        AN.caja(L, box, col);
        AN.cota(L, e[0], e[1], near[0] * k, near[1] * k, col);
        AN.etiqueta(L, (e[0] + near[0] * k) / 2, (e[1] + near[1] * k) / 2, txt, col);
      };
      const kb = mid.sc.objs.find(o => o.name === 'keyboard') || mid.sc.objs.find(o => o.name === 'laptop');
      if (kb && res.tecladoBorde !== undefined) cotaA(kb.box, res.tecladoBorde, `Teclado: ${res.tecladoBorde} cm del borde`, res.tecladoBorde >= 10);
      const scr = mid.sc.objs.find(o => o.name === 'tv') || mid.sc.objs.find(o => o.name === 'laptop' && o !== kb);
      if (scr && res.bordePantalla !== undefined) cotaA(scr.box, res.bordePantalla, `Pantalla: ~${state.a.pa_dist} cm de los ojos`, state.a.pa_dist >= 40);
      const ley = [['Folio A4 (regla de referencia)', AN.COL.ok]];
      if (res.tecladoBorde !== undefined) ley.push([`Espacio delante del teclado: ${res.tecladoBorde} cm (mín. 10)`, res.tecladoBorde >= 10 ? AN.COL.ok : AN.COL.mal]);
      if (state.a.pa_dist) ley.push([`Distancia ojos–pantalla: ~${state.a.pa_dist} cm (mín. 40)`, state.a.pa_dist >= 40 ? AN.COL.ok : AN.COL.mal]);
      AN.leyenda(L, ley);
    }, 'La mesa desde arriba: el folio A4 sirve de regla para medir en centímetros.');
    // brillos de la mesa sin contar el folio (en la imagen central)
    const det = mid.s.det, img = mid.s.img;
    const xs = det.corners.map(p => p[0] / img.width), ys = det.corners.map(p => p[1] / img.height);
    const ex = { x: Math.min(...xs) - 0.02, y: Math.min(...ys) - 0.02, w: Math.max(...xs) - Math.min(...xs) + 0.04, h: Math.max(...ys) - Math.min(...ys) + 0.04 };
    const gr = V.analyzeGlare(img, document.createElement('canvas'), 'mesa', { x: 0.05, y: 0.3, w: 0.9, h: 0.65 }, ex);
    state.m.glareDesk = { fraction: gr.fraction, glare: gr.glare };
    // luz sobre la mesa a partir del folio (todas las lecturas durante la toma)
    const track = stream && stream.getVideoTracks()[0];
    const ml = robustMean(luxVals, { minSpread: 0.002 });
    const lux = ml ? Light.luxFromTrack(ml.value, track) : null;
    if (lux && lux > 5 && lux < 20000) { res.lux = Math.round(lux); state.a.i_lux_m = res.lux; }
    R.arriba = res;
    return true;
  }

  function capVista(S, screen) {
    const res = { hecho: true };
    const tilts = S.map(s => s.tilt).filter(x => x !== null);
    if (tilts.length) {
      // con el móvil en vertical, beta = 90° mirando al frente; menos de 90° = mirando hacia abajo
      const g = robustMean(tilts.map(b => 90 - Math.abs(b)));
      if (fuera('gazeTop', g.value)) return false;
      res.anguloBorde = Math.round(g.value);
      state.m.vista = { gazeTop: res.anguloBorde };
    }
    // fuentes de luz intensas delante (ventana o lámpara detrás de la pantalla)
    const rs = S.map(s => s.rumbo).filter(x => x !== null && x !== undefined);
    if (rs.length) { rumboPantalla = VT.circMean(rs.map(h => [h, 1])).heading; res.rumboPantalla = Math.round(rumboPantalla); }
    const fr = S.map(s => brillantesFuera(s.img, screen));
    foto('silla_vista', S[S.length >> 1].img, L => {
      const { c, u } = L, cx = c.width / 2, cy = c.height / 2;
      const g0 = res.anguloBorde, okv = g0 === undefined || (g0 >= -5 && g0 <= 25);
      if (screen) AN.caja(L, screen, okv ? AN.COL.ok : AN.COL.ambar);
      AN.linea(L, cx - 30 * u, cy, cx + 30 * u, cy, '#fff'); AN.linea(L, cx, cy - 30 * u, cx, cy + 30 * u, '#fff');
      if (g0 !== undefined) AN.etiqueta(L, cx, cy - 44 * u, `Borde superior: ${Math.abs(g0)}° ${g0 >= 0 ? 'por debajo' : 'por encima'} de los ojos`, okv ? AN.COL.ok : AN.COL.ambar);
      const delante = median(fr) > 0.08;
      AN.leyenda(L, [[g0 === undefined ? 'Sin sensor de inclinación' : `Altura de la pantalla ${okv ? 'adecuada' : 'a corregir'}`, okv ? AN.COL.ok : AN.COL.ambar], [delante ? 'Luz intensa delante: posible ventana tras la pantalla' : 'Sin luz intensa delante', delante ? AN.COL.ambar : AN.COL.ok]]);
    }, 'Desde la silla, a la altura de los ojos: ángulo del borde superior de la pantalla.');
    res.luzDelante = median(fr);
    state.m.vista = { ...(state.m.vista || {}), luzDelante: res.luzDelante, ventanaDelante: res.luzDelante > 0.08 };
    R.silla_vista = res;
    return true;
  }

  function brillantesFuera(img, screen) {
    const w = 160, h = Math.round(160 * img.height / img.width);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let bright = 0, n = 0;
    const k = w / img.width;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (screen && x >= screen.originX * k && x <= (screen.originX + screen.width) * k && y >= screen.originY * k && y <= (screen.originY + screen.height) * k) continue;
      const i = (y * w + x) * 4; n++;
      if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) bright++;
    }
    return n ? bright / n : 0;
  }

  // Altura de la mesa: se busca sola el canto del tablero encima del folio, en cada imagen.
  function capAltura(S) {
    const lect = S.filter(s => s.det).map(s => ({ s, e: V.deskEdgeHeight(s.img, s.det, work) })).filter(x => x.e);
    const hs = lect.map(x => x.e.cm);
    const res = { hecho: true, lecturas: hs.map(x => +x.toFixed(1)) };
    if (hs.length < 1) return false; // no se ha encontrado el tablero: repetir
    const M = robustMean(hs);
    if (fuera('mesa', M.value) || M.consistent < 0.5) return false;
    res.mesa = Math.round(M.value);
    state.a.m_altura = res.mesa;
    const ref = lect[lect.length >> 1];
    foto('altura', ref.s.img, L => {
      const det = ref.s.det, k = L.k, okv = res.mesa >= 70 && res.mesa <= 75, col = okv ? AN.COL.ok : AN.COL.ambar;
      AN.poligono(L, det.corners, AN.COL.ok);
      const yE = ref.e.y * k, yF = (det.corners[2][1] + det.corners[3][1]) / 2 * k;
      const x = (Math.max(det.corners[1][0], det.corners[2][0]) * k) + 30 * L.u;
      AN.linea(L, 0, yE, L.c.width, yE, '#facc15', true);
      AN.linea(L, 0, yF, L.c.width, yF, '#94a3b8', true);
      AN.cota(L, x, yF, x, yE, col);
      AN.etiqueta(L, x, (yE + yF) / 2, `Mesa: ${res.mesa} cm`, col, { centro: false });
      AN.leyenda(L, [['Folio A4 de pie (29,7 cm de alto)', AN.COL.ok], ['Canto del tablero (detectado)', '#facc15'], [`Altura: ${res.mesa} cm (referencia 70–75 cm)`, col]]);
    }, 'Altura de la mesa: el folio de pie da la escala y la web localiza sola el canto del tablero.');
    R.altura = res;
    return true;
  }

  async function capVuelta() {
    const v = vuelta; vuelta = null;
    if (!v) return true;
    aviso('Buscando ventanas…');
    const sect = [];
    for (const s of v.sect) {
      if (!s) { sect.push(null); continue; }
      let clip = null;
      try { clip = (await classify(s.img, null, ['escena'])).escena.probs; } catch (e) { console.warn(e); }
      sect.push({ h: s.h, p: VT.pVentana(clip, s.luz), escena: clip && Object.entries(clip).sort((a, b) => b[1] - a[1])[0][0] });
    }
    aviso('');
    if (rumboPantalla === null && R.silla_vista && R.silla_vista.rumboPantalla !== undefined) rumboPantalla = R.silla_vista.rumboPantalla;
    const an = VT.analizar(sect, rumboPantalla);
    const res = { hecho: true, cobertura: +v.cobertura().toFixed(2), ventanas: an.ventanas, posicion: an.posicion, sinPantalla: rumboPantalla === null, sectores: sect.map(x => x && { h: Math.round(x.h), p: +x.p.toFixed(2), escena: x.escena }) };
    if (an.posicion) { state.a.e_ventana = an.posicion; state.a._ventana_auto = true; }
    else if (!an.ventanas.length) res.ninguna = true;
    state.m.ventana = res; R.vuelta = res;
    const best = an.ventanas[0] && v.sect.map((s, i) => [s, sect[i]]).filter(([s, x]) => s && x).sort((a, b) => b[1].p - a[1].p)[0];
    if (best) {
      const w = an.ventanas[0];
      const col = w.posicion === 'lateral' ? AN.COL.ok : w.posicion ? AN.COL.ambar : AN.COL.info;
      foto('vuelta', best[0].img, L => {
        AN.etiqueta(L, L.c.width / 2, 22 * L.u, 'Ventana detectada', col);
        AN.leyenda(L, [[w.angulo === null ? `Rumbo ${w.rumbo}° (sin dirección de la pantalla)` : `${Math.abs(w.angulo)}° ${w.angulo < 0 ? 'a la izquierda' : 'a la derecha'} de la línea de visión`, col], [w.posicion === 'lateral' ? 'Queda a un lado: correcto' : w.posicion === 'delante' ? 'Queda delante (detrás de la pantalla)' : w.posicion === 'detras' ? 'Queda detrás del trabajador' : 'Posición sin determinar', col]]);
      }, 'Vuelta a la habitación: ventana encontrada y su posición respecto a la pantalla.');
    }
    return true;
  }

  async function capSilla(S, box) {
    aviso('Analizando la silla…');
    const groups = ['tipo', 'reposabrazos', 'reposabrazos_reg', 'respaldo', 'lumbar', 'tapizado'];
    const list = [];
    for (const s of [S[0], S[S.length >> 1], S[S.length - 1]]) list.push(await classify(s.img, box, groups));
    const cl = averageProbs(list);
    aviso('');
    const res = { hecho: true, ...Object.fromEntries(Object.entries(cl).map(([k, v]) => [k, { label: v.label, p: +v.p.toFixed(2) }])) };
    const tipo = cl.tipo.label, oficina = tipo === 'oficina' || tipo === 'gaming';
    const conf = x => x.p >= 0.45;
    if (conf(cl.tipo)) {
      state.a.s_ruedas = oficina ? 'si' : 'no';
      state.a.s_altura_reg = oficina ? 'si' : 'no';
      state.a.s_respaldo_reg = oficina ? (cl.respaldo.label === 'alto' ? 'si' : state.a.s_respaldo_reg) : 'no';
    }
    if (conf(cl.reposabrazos)) state.a.s_reposabrazos = cl.reposabrazos.label;
    if (state.a.s_reposabrazos === 'si' && conf(cl.reposabrazos_reg)) state.a.s_reposabrazos_reg = cl.reposabrazos_reg.label;
    if (conf(cl.lumbar)) state.a.s_lumbar = cl.lumbar.label;
    if (conf(cl.tapizado)) state.a.s_transpirable = ['malla', 'tela'].includes(cl.tapizado.label) ? 'si' : 'no';
    res.tipoTexto = { oficina: 'silla de oficina con ruedas', gaming: 'silla tipo gaming con ruedas', comedor: 'silla de comedor o cocina', plegable: 'silla plegable', taburete: 'taburete', sillon: 'sofá o sillón' }[tipo];
    R.silla = res;
    state.m.silla = res;
    const a = state.a, yn = v => v === 'si' ? 'sí' : v === 'no' ? 'no' : '¿?';
    const col = v => v === 'si' ? AN.COL.ok : v === 'no' ? AN.COL.mal : AN.COL.info;
    foto('silla', S[S.length >> 1].img, L => {
      AN.caja(L, box, AN.COL.info);
      AN.etiqueta(L, (box.originX + box.width / 2) * L.k, box.originY * L.k - 14 * L.u, res.tipoTexto || 'silla', AN.COL.info);
      AN.leyenda(L, [[`5 ruedas o patas: ${yn(a.s_ruedas)}`, col(a.s_ruedas)], [`Altura regulable: ${yn(a.s_altura_reg)}`, col(a.s_altura_reg)], [`Reposabrazos: ${yn(a.s_reposabrazos)}${a.s_reposabrazos === 'si' ? ` (regulables: ${yn(a.s_reposabrazos_reg)})` : ''}`, col(a.s_reposabrazos)], [`Apoyo lumbar: ${yn(a.s_lumbar)}`, col(a.s_lumbar)]]);
    }, 'La silla: tipo y elementos reconocidos por la cámara (a confirmar por el técnico).');
    return true;
  }


  function summary() {
    const fallo = TOMAS.map((t, i) => [t, i]).filter(([t]) => !hecha(t.id));
    TOMAS.forEach(t => marca(t.id, hecha(t.id) ? '✅' : (R[t.id] ? '⚠️ falta' : '')));
    const algo = TOMAS.some(t => R[t.id]);
    if (!algo) { $('.res').innerHTML = ''; return; }
    $('.res').innerHTML = fallo.length
      ? `<div class="faltan-box"><h4>Faltan ${fallo.length} ${fallo.length === 1 ? 'toma' : 'tomas'}</h4>
          <p>No se ha podido medir: <b>${fallo.map(([t]) => t.titulo.toLowerCase()).join(', ')}</b>. Puedes repetirlas con la cámara o contestar unas preguntas en su lugar.</p>
          <div class="row-btns"><button type="button" id="rrepite">🎥 Repetir con la cámara las que faltan</button><button type="button" class="sec" id="rmano">✍️ Contestar a mano</button></div></div>`
      : `<h4>✅ Recorrido completado</h4><p>Ya tenemos todas las medidas. Pulsa <b>Siguiente</b>.</p>`;
    if (fallo.length) {
      $('#rrepite').onclick = () => desbloquearVoz() || empezar(fallo.map(([, i]) => i));
      $('#rmano').onclick = () => { const b = document.querySelector('#next'); if (b) b.click(); };
    }
    save();
  }
  summary();
}
