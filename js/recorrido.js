// Recorrido guiado con el móvil (≈1 minuto). Una sola sesión de cámara con varias tomas que
// avanzan solas. Mientras tanto se mide el ruido de fondo y, con el folio, la luz.
// Todo se analiza en el dispositivo: no se guarda ni se envía ninguna imagen.
import * as V from './vision.js';
import * as Noise from './noise.js';
import * as Light from './light.js';
import { preloadClip, classify } from './clip.js';
import { figure } from './illus.js';

const FIG = { arriba: 'toma-arriba', silla_vista: 'toma-vista', altura: 'toma-altura', silla: 'toma-silla' };

const TOMAS = [
  {
    id: 'arriba', titulo: 'La mesa desde arriba',
    prep: 'Pon el folio <b>apaisado</b> sobre la mesa, <b>pegado al borde</b> que queda hacia ti, delante del teclado. Ponte de pie detrás de la silla y enfoca la mesa desde arriba.',
    voz: 'Primera toma. Enfoca la mesa desde arriba. Que se vean el folio, el teclado y la pantalla.'
  },
  {
    id: 'silla_vista', titulo: 'Desde tu silla',
    prep: 'Siéntate como trabajas. Sujeta el móvil delante de tus ojos y apunta la <b>cruz</b> al <b>borde superior</b> de la pantalla.',
    voz: 'Segunda toma. Siéntate como trabajas, pon el móvil delante de tus ojos y apunta la cruz al borde de arriba de la pantalla.'
  },
  {
    id: 'altura', titulo: 'La altura de la mesa',
    prep: 'Pon el folio <b>de pie</b> contra la pata o el lateral de la mesa, <b>tocando el suelo</b>. Agáchate a un lado y enfoca: que se vean el suelo, el folio y el tablero.',
    voz: 'Tercera toma. Pon el folio de pie contra la pata de la mesa, tocando el suelo, y enfoca la mesa de lado.'
  },
  {
    id: 'silla', titulo: 'La silla',
    prep: 'Separa la silla de la mesa y enfócala <b>entera, de lado</b>: de las ruedas o patas hasta el respaldo.',
    voz: 'Última toma. Separa la silla de la mesa y enfócala entera, de lado.'
  }
];

export function recorrido(el, ctx) {
  const { state, save, status, esc, cleanup, setAnswer } = ctx;
  state.m.rec ||= {};
  const R = state.m.rec;
  el.innerHTML = `
    <div class="rec-intro">
      <p>Necesitas <b>un folio A4 blanco</b>. Son 4 tomas guiadas por voz y se hacen solas cuando la imagen es buena. Mientras tanto medimos el ruido y la luz.</p>
      <ol class="tomas">${TOMAS.map(t => `<li data-t="${t.id}"><b>${t.titulo}</b> <span class="ok-mark">${R[t.id] ? '✅' : ''}</span></li>`).join('')}</ol>
      <button type="button" id="rstart">${Object.keys(R).length ? '🔁 Repetir el recorrido' : '🎥 Empezar el recorrido'}</button>
      <p class="hint">Si una toma no sale, puedes saltarla. Al final verás lo que se ha detectado.</p>
    </div>
    <div class="live" hidden>
      <div class="toma-head"><span class="paso"></span><b class="titulo"></b></div>
      <div class="prep"></div>
      <div class="cam"><video playsinline muted></video><canvas class="overlay"></canvas><div class="cross" hidden>+</div></div>
      <ul class="checks"></ul><p class="say"></p>
      <div class="row-btns"><button type="button" class="sec small" id="rskip">Saltar esta toma</button><button type="button" class="sec small" id="rvoice">🔊 Voz: sí</button><button type="button" class="sec small" id="rstop">Parar</button></div>
    </div>
    <div class="status"></div>
    <div class="tapzone"><canvas class="out" hidden></canvas></div>
    <div class="res"></div>`;

  const $ = s => el.querySelector(s);
  const video = $('video'), ov = $('canvas.overlay'), out = $('canvas.out');
  const work = document.createElement('canvas');
  let stream, running = false, raf, idx = 0, voice = true, lastSaid = '', lastSayT = 0, tilt = null, live = null, noise = null, speaking = false;
  let luxVals = [];

  const say = msg => {
    $('.say').textContent = msg;
    const now = performance.now();
    if (!voice || !('speechSynthesis' in window)) return;
    if ((msg === lastSaid && now - lastSayT < 7000) || now - lastSayT < 2800) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(msg); u.lang = 'es-ES';
    u.onstart = () => { speaking = true; if (noise) noise.paused = true; };
    u.onend = () => { speaking = false; setTimeout(() => { if (noise && !speaking) noise.paused = false; }, 400); };
    speechSynthesis.speak(u);
    lastSaid = msg; lastSayT = now;
  };
  const onTilt = e => { if (e.beta !== null) tilt = e.beta; };

  const stopAll = () => {
    running = false; cancelAnimationFrame(raf);
    stream && stream.getTracks().forEach(t => t.stop());
    window.removeEventListener('deviceorientation', onTilt);
    if (noise && noise.running) finishNoise();
    $('.live').hidden = true; $('.rec-intro').hidden = false;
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

  $('#rvoice').onclick = e => { voice = !voice; e.target.textContent = voice ? '🔊 Voz: sí' : '🔇 Voz: no'; if (!voice) speechSynthesis.cancel(); };
  $('#rstop').onclick = () => { stopAll(); summary(); };
  $('#rskip').onclick = () => next();

  $('#rstart').onclick = async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { await DeviceOrientationEvent.requestPermission(); } catch { } }
      window.addEventListener('deviceorientation', onTilt);
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
      video.srcObject = stream; await video.play();
      $('.rec-intro').hidden = true; $('.live').hidden = false; out.hidden = true; $('.res').innerHTML = '';
      status(el, 'Preparando el análisis de imagen…');
      live = await V.createLive();
      preloadClip().catch(e => console.warn(e)); // se carga en segundo plano para la toma de la silla
      status(el, '');
      // ruido en segundo plano durante todo el recorrido
      try { noise = new Noise.NoiseMeter({}); await noise.start(); } catch (e) { noise = null; console.warn('Sin micrófono', e); }
      if ('wakeLock' in navigator) try { const wl = await navigator.wakeLock.request('screen'); cleanup.push(() => wl.release()); } catch { }
      idx = 0; startToma();
    } catch (err) { status(el, 'No se ha podido usar la cámara: ' + esc(err.message), 'warn'); stopAll(); }
  };

  const next = () => {
    idx++;
    if (idx >= TOMAS.length) { stopAll(); summary(); say('Recorrido terminado. Gracias.'); return; }
    startToma();
  };

  function startToma() {
    const t = TOMAS[idx];
    $('.paso').textContent = `Toma ${idx + 1} de ${TOMAS.length} · `;
    $('.titulo').textContent = t.titulo;
    $('.prep').innerHTML = `<span class="prep-fig">${figure(FIG[t.id])}</span><span>${t.prep}</span>`;
    $('.cross').hidden = t.id !== 'silla_vista';
    lastSaid = ''; lastSayT = 0; say(t.voz);
    running = true;
    let okSince = 0, lastT = 0, prev = null;
    const loop = now => {
      if (!running) return;
      if (now - lastT > 300 && video.readyState >= 2) {
        lastT = now;
        const r = check(t, now, prev);
        prev = r.prev;
        $('.checks').innerHTML = r.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✅' : '⬜'} ${esc(c.msg)}</li>`).join('');
        drawOverlay(r);
        const fail = r.checks.find(c => !c.ok);
        if (fail) { okSince = 0; if (now - lastSayT > 3500) say(fail.msg); }
        else {
          okSince ||= now;
          if (now - okSince > 1200) { running = false; capture(t, r).then(next); return; }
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
    }
    return live.dets || [];
  }
  const best = (dets, names) => dets.filter(d => names.includes(d.categories[0].categoryName)).sort((a, b) => b.categories[0].score - a.categories[0].score)[0];

  function check(t, now, prev) {
    const checks = [], W = video.videoWidth, H = video.videoHeight;
    const add = (ok, msg) => checks.push({ ok, msg });
    const r = { checks };
    if (t.id === 'arriba' || t.id === 'altura') {
      const det = V.detectA4(video, work);
      r.det = det;
      if (!det) add(false, 'No veo el folio. Que se vea entero, sin sombras ni objetos encima.');
      else if (det.fill < 0.012) add(false, 'El folio se ve muy pequeño. Acércate un poco.');
      else add(true, 'Folio detectado');
      if (t.id === 'arriba') {
        if (det && !det.landscape) add(false, 'Gira el folio para que quede apaisado, a lo largo del borde de la mesa.');
        const dets = objects(now);
        const kb = best(dets, ['keyboard', 'laptop']);
        add(!!kb, kb ? 'Teclado visible' : 'No veo el teclado. Aléjate un poco para que se vea también.');
        if (tilt !== null) add(Math.abs(tilt) < 65, Math.abs(tilt) < 65 ? 'Móvil mirando a la mesa' : 'Inclina el móvil para mirar la mesa desde arriba.');
        if (det) luxVals.push(Light.meanLinInQuad(video, det.corners, document.createElement('canvas')));
      } else {
        if (det && det.landscape) add(false, 'Pon el folio de pie, en vertical, tocando el suelo.');
        if (tilt !== null) add(Math.abs(Math.abs(tilt) - 90) < 25, Math.abs(Math.abs(tilt) - 90) < 25 ? 'Móvil recto' : 'Pon el móvil recto, en vertical.');
        if (det) add(det.corners[2][1] < H * 0.92, det.corners[2][1] < H * 0.92 ? 'Se ve el suelo' : 'Baja un poco el móvil para que se vea el suelo bajo el folio.');
        if (det) add(det.corners[0][1] > H * 0.25, det.corners[0][1] > H * 0.25 ? 'Se ve el tablero' : 'Aléjate un poco para que se vea también el tablero de la mesa.');
      }
      let still = false;
      if (det && prev) still = Math.max(...det.corners.map((c, i) => Math.hypot(c[0] - prev[i][0], c[1] - prev[i][1]))) < W * 0.01;
      r.prev = det ? det.corners : null;
      add(still, still ? 'Imagen estable' : 'Mantén el móvil quieto un momento.');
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
      add(still, still ? 'Móvil quieto' : 'Mantén el móvil quieto delante de tus ojos.');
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
        add(!!still, still ? 'Imagen estable' : 'Mantén el móvil quieto un momento.');
      }
      r.prev = r.chair;
    }
    return r;
  }

  function drawOverlay(r) {
    ov.width = video.clientWidth; ov.height = video.clientHeight;
    const g = ov.getContext('2d'), k = ov.width / video.videoWidth;
    g.clearRect(0, 0, ov.width, ov.height);
    g.lineWidth = 3;
    if (r.det) { g.strokeStyle = '#22c55e'; g.beginPath(); r.det.corners.forEach((c, i) => i ? g.lineTo(c[0] * k, c[1] * k) : g.moveTo(c[0] * k, c[1] * k)); g.closePath(); g.stroke(); }
    const box = r.screen || r.chair;
    if (box) { g.strokeStyle = '#3b82f6'; g.strokeRect(box.originX * k, box.originY * k, box.width * k, box.height * k); }
  }

  function frame() {
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0); return c;
  }

  async function capture(t, r) {
    say('Hecho.');
    const img = frame();
    try {
      if (t.id === 'arriba') await capArriba(img, r.det);
      else if (t.id === 'silla_vista') capVista(img, r.screen);
      else if (t.id === 'altura') await capAltura(img, r.det);
      else if (t.id === 'silla') await capSilla(img, r.chair);
    } catch (e) { console.warn(e); }
    R[t.id] = R[t.id] || { hecho: true };
    save();
    el.querySelector(`.tomas li[data-t="${t.id}"] .ok-mark`).textContent = '✅';
  }

  async function capArriba(img, det) {
    const H = V.homography(det.corners, V.a4Plane(det));
    const sc = await V.scene(img);
    const res = { hecho: true };
    const kb = sc.objs.find(o => o.name === 'keyboard') || sc.objs.find(o => o.name === 'laptop');
    if (kb) {
      const b = kb.box, near = V.applyH(H, [b.originX + b.width / 2, b.originY + b.height]);
      const d = Math.round((210 - near[1]) / 10);
      if (d > -5 && d < 80) { res.tecladoBorde = d; state.a.m_espacio_teclado = d >= 10 ? 'si' : 'no'; }
    }
    // pantallas: distancia del borde de la mesa a la base de la pantalla (en el plano de la mesa)
    const screens = sc.objs.filter(o => o.name === 'tv' || o.name === 'laptop');
    if (screens.length) {
      const main = screens.find(o => o.name === 'tv') || screens[0];
      const b = main.box, base = V.applyH(H, [b.originX + b.width / 2, b.originY + b.height]);
      const d = Math.round((210 - base[1]) / 10);
      if (d > 10 && d < 150) {
        res.bordePantalla = d;
        // los ojos quedan, de media, unos 15 cm por detrás del borde de la mesa
        state.a.pa_dist = d + 15;
      }
      try {
        const cl = await classify(img, b, ['pantalla']);
        res.pantalla = cl.pantalla;
        if (cl.pantalla.p > 0.4) {
          const l = cl.pantalla.label;
          state.a.pa_orientable = l === 'monitor_ajustable' || l === 'portatil' || l === 'portatil_soporte' ? 'si' : state.a.pa_orientable;
          if (l === 'portatil_soporte') state.a.pa_soporte = 'si';
          if (l === 'portatil') state.a.pa_soporte = 'no';
        }
      } catch (e) { console.warn(e); }
    }
    res.equipo = { monitor: sc.monitor, portatil: sc.portatil, kbExterno: sc.kbExterno, raton: sc.raton, objetos: [...new Set(sc.objs.map(o => o.es))] };
    state.m.scene = res.equipo;
    if (sc.monitor && sc.portatil) state.a.p_equipo = 'portatil_monitor';
    else if (sc.portatil) state.a.p_equipo = 'portatil';
    else if (sc.monitor) state.a.p_equipo ||= 'sobremesa';
    if (sc.kbExterno === true || (sc.monitor && sc.objs.some(o => o.name === 'keyboard'))) state.a.pa_teclado_ext = 'si';
    else if (sc.portatil && !sc.objs.some(o => o.name === 'keyboard')) state.a.pa_teclado_ext = 'no';
    state.a.pa_raton_ext = sc.raton ? 'si' : (state.a.pa_raton_ext || undefined);
    // brillos de la mesa sin contar el folio
    const xs = det.corners.map(p => p[0] / img.width), ys = det.corners.map(p => p[1] / img.height);
    const ex = { x: Math.min(...xs) - 0.02, y: Math.min(...ys) - 0.02, w: Math.max(...xs) - Math.min(...xs) + 0.04, h: Math.max(...ys) - Math.min(...ys) + 0.04 };
    const gr = V.analyzeGlare(img, document.createElement('canvas'), 'mesa', { x: 0.05, y: 0.3, w: 0.9, h: 0.65 }, ex);
    state.m.glareDesk = { fraction: gr.fraction, glare: gr.glare };
    // luz sobre la mesa a partir del folio
    const track = stream && stream.getVideoTracks()[0];
    const ml = luxVals.length ? luxVals.sort((a, b) => a - b)[luxVals.length >> 1] : null;
    const lux = ml ? Light.luxFromTrack(ml, track) : null;
    if (lux) { res.lux = Math.round(lux); state.a.i_lux_m = Math.round(lux); }
    R.arriba = res;
  }

  function capVista(img, screen) {
    const res = { hecho: true };
    if (tilt !== null) {
      // con el móvil en vertical, beta = 90° mirando al frente; menos de 90° = mirando hacia abajo
      res.anguloBorde = Math.round(90 - Math.abs(tilt));
      state.m.vista = { gazeTop: res.anguloBorde };
    }
    // fuentes de luz intensas delante (ventana o lámpara detrás de la pantalla)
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
    res.luzDelante = n ? bright / n : 0;
    state.m.vista = { ...(state.m.vista || {}), luzDelante: res.luzDelante, ventanaDelante: res.luzDelante > 0.08 };
    R.silla_vista = res;
  }

  function capAltura(img, det) {
    return new Promise(resolve => {
      const H = V.homography(det.corners, V.a4Plane(det));
      const sc = Math.min(1, 1600 / img.width);
      out.width = img.width * sc; out.height = img.height * sc; out.hidden = false;
      const g = out.getContext('2d'); g.drawImage(img, 0, 0, out.width, out.height);
      $('.live').hidden = true;
      say('Toca en la imagen el borde de arriba de la mesa.');
      status(el, '<b>Toca en la imagen el borde de arriba del tablero.</b> <button type="button" class="small sec" id="tskip">Saltar</button>', 'info');
      const res = { hecho: true };
      let taps = 0;
      const hgt = (x, y) => Math.round((297 - V.applyH(H, [x, y])[1]) / 10);
      const done = () => { out.removeEventListener('click', onTap); R.altura = res; status(el, ''); out.hidden = true; $('.live').hidden = false; resolve(); };
      const onTap = e => {
        const b = out.getBoundingClientRect();
        const x = (e.clientX - b.left) * out.width / b.width / sc, y = (e.clientY - b.top) * out.height / b.height / sc;
        g.fillStyle = taps ? '#a855f7' : '#f97316'; g.beginPath(); g.arc(x * sc, y * sc, out.width / 90, 0, 7); g.fill();
        if (taps === 0) {
          res.mesa = hgt(x, y);
          if (res.mesa > 50 && res.mesa < 110) state.a.m_altura = res.mesa;
          taps++;
          say('Si sale la silla, toca la parte de arriba del asiento.');
          status(el, `Mesa: <b>${res.mesa} cm</b>. Si sale la silla, <b>toca la parte de arriba del asiento</b>. <button type="button" class="small sec" id="tskip">Terminar</button>`, 'info');
          el.querySelector('#tskip').onclick = done;
        } else {
          res.asiento = hgt(x, y);
          if (res.asiento > 25 && res.asiento < 75) state.a.s_asiento_alt = res.asiento;
          done();
        }
        save();
      };
      out.addEventListener('click', onTap);
      el.querySelector('#tskip').onclick = done;
    });
  }

  async function capSilla(img, box) {
    status(el, 'Analizando la silla…');
    const cl = await classify(img, box, ['tipo', 'reposabrazos', 'reposabrazos_reg', 'respaldo', 'lumbar', 'tapizado']);
    status(el, '');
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
  }

  function summary() {
    const a = state.a, li = [];
    const yn = v => v === 'si' ? 'sí' : v === 'no' ? 'no' : '—';
    if (R.arriba) {
      if (R.arriba.tecladoBorde !== undefined) li.push(`Teclado a <b>${R.arriba.tecladoBorde} cm</b> del borde de la mesa`);
      if (a.pa_dist) li.push(`Distancia aproximada ojos–pantalla: <b>${a.pa_dist} cm</b>`);
      if (R.arriba.equipo) li.push(`Equipo: ${esc(R.arriba.equipo.objetos.join(', '))}`);
      if (R.arriba.lux) li.push(`Luz sobre la mesa: <b>${R.arriba.lux} lux</b>`);
      if (state.m.glareDesk) li.push(state.m.glareDesk.glare ? 'Se ven brillos en la mesa' : 'Sin brillos en la mesa');
    }
    if (state.m.vista && state.m.vista.gazeTop !== undefined) li.push(`Borde de la pantalla: <b>${Math.abs(state.m.vista.gazeTop)}° ${state.m.vista.gazeTop >= 0 ? 'por debajo' : 'por encima'}</b> de los ojos`);
    if (state.m.vista && state.m.vista.ventanaDelante) li.push('Hay una luz intensa delante (¿ventana detrás de la pantalla?)');
    if (R.altura && R.altura.mesa) li.push(`Altura de la mesa: <b>${R.altura.mesa} cm</b>${R.altura.asiento ? `, asiento: <b>${R.altura.asiento} cm</b>` : ''}`);
    if (R.silla && R.silla.tipoTexto) li.push(`Silla: ${R.silla.tipoTexto}; reposabrazos ${yn(a.s_reposabrazos)}; apoyo lumbar ${yn(a.s_lumbar)}`);
    if (R.ruido) li.push(`Ruido de fondo: <b>${R.ruido.leq} dB(A)</b> (${R.ruido.seconds} s)`);
    $('.res').innerHTML = li.length ? `<h4>Lo que se ha detectado</h4><ul>${li.map(x => `<li>${x}</li>`).join('')}</ul><p class="hint">En el paso siguiente puedes revisarlo y corregir lo que no esté bien.</p>` : '';
    save();
  }
  if (Object.keys(R).length) summary();
}
