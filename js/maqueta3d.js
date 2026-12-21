// Maqueta 3D del puesto generada con las medidas (no es un escaneo): se puede girar con el dedo.
// Dos versiones: «Ahora» (tal como se ha medido, con lo que falla en color) y «Cómo debería quedar»
// (con las correcciones y el material del catálogo). Unidades: centímetros.
// Ejes: x a la derecha del trabajador, y hacia arriba, z hacia el trabajador (borde de la mesa en z = 0).
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { datosPlano } from './plano.js';
import { CATALOGO } from './catalogo.js';

const COL = { ok: 0x16a34a, amb: 0xf59e0b, mal: 0xdc2626, nd: 0x94a3b8, mesa: 0xc08a4b, metal: 0x475569, tela: 0x334155, piel: 0xf2c6a0, ropa: 0x3b82f6, pared: 0xeef2f7, suelo: 0xd6cbb8, vidrio: 0x7dd3fc, nuevo: 0x22c55e };

// ---------- Datos del puesto: medidos y corregidos ----------
export function puesto(a, m) {
  const d = datosPlano(a, m);
  const mesa = d.mesa ?? 73;
  const ventana = d.ventanas.length ? d.ventanas[0].angulo : d.ventanaRespuesta && d.ventanaRespuesta !== 'ninguna' ? { lateral: -90, delante: 0, detras: 180 }[d.ventanaRespuesta] : null;
  const ahora = {
    mesa, ancho: d.ancho || 120, fondo: d.fondo || 70,
    teclado: d.teclado ?? 12,
    dist: d.dist ?? 55,
    gaze: d.gaze ?? 10, // grados que queda el borde superior de la pantalla por debajo de los ojos
    asiento: d.asiento ?? Math.max(38, mesa - 27),
    sillaErgo: a.s_ruedas === 'si' && a.s_altura_reg !== 'no',
    lumbar: a.s_lumbar !== 'no', reposabrazos: a.s_reposabrazos === 'si',
    portatil: d.portatil, monitor: d.monitor || (!d.portatil && a.p_equipo === 'sobremesa'),
    tecladoExt: a.pa_teclado_ext !== 'no' || !d.portatil, ratonExt: a.pa_raton_ext !== 'no',
    pies: d.pies !== 'no' && a.s_pies !== 'no', reposapies: false,
    ventana, estor: false, flexo: a.i_flexo === 'si'
  };
  // estado de cada elemento (para colorear la versión «Ahora»)
  const est = {
    mesa: d.mesa === null ? 'nd' : mesa >= 70 && mesa <= 75 ? 'ok' : 'amb',
    pantalla: d.gaze === null && d.dist === null ? 'nd' : (d.dist !== null && d.dist < 40) ? 'mal' : (d.gaze !== null && (d.gaze < -5 || d.gaze > 25)) ? 'amb' : 'ok',
    teclado: d.teclado === null ? 'nd' : d.teclado >= 10 ? 'ok' : 'mal',
    silla: a.s_ruedas === undefined && a.s_altura_reg === undefined ? 'nd' : ahora.sillaErgo && ahora.lumbar ? 'ok' : 'mal',
    pies: ahora.pies ? 'ok' : 'amb',
    ventana: ventana === null ? 'nd' : Math.abs(Math.abs(ventana) - 90) <= 45 ? 'ok' : 'amb'
  };
  if (ahora.portatil && !ahora.monitor && !ahora.tecladoExt) est.pantalla = est.pantalla === 'mal' ? 'mal' : 'amb';

  // correcciones → versión «Cómo debería quedar» y material necesario
  const despues = { ...ahora }, cambios = [];
  const pide = (id, texto) => cambios.push({ id, texto, producto: CATALOGO.find(p => p.id === id) });
  if (est.mesa === 'amb') {
    if (mesa > 75) { pide('reposapies', 'La mesa es alta: sube la silla hasta que los codos queden a la altura de la mesa y apoya los pies en un reposapiés.'); despues.reposapies = true; despues.asiento = mesa - 27; }
    else { pide('mesa_regulable', 'La mesa es baja: una mesa regulable permite dejarla a unos 72 cm.'); despues.mesa = 72; despues.asiento = 45; }
  }
  if (est.silla === 'mal') { pide('silla_ergo', 'Cambiar la silla por una ergonómica: 5 ruedas, altura regulable, apoyo lumbar y reposabrazos.'); Object.assign(despues, { sillaErgo: true, lumbar: true, reposabrazos: true }); }
  if (ahora.portatil && !ahora.monitor) {
    pide('soporte_portatil', 'Elevar el portátil con un soporte hasta que el borde de arriba de la pantalla quede a la altura de los ojos.');
    if (!ahora.tecladoExt || !ahora.ratonExt) pide('teclado_raton', 'Con el portátil elevado hacen falta un teclado y un ratón independientes.');
    Object.assign(despues, { gaze: 3, tecladoExt: true, ratonExt: true, elevado: true });
  } else if (est.pantalla === 'amb' || (d.gaze !== null && (d.gaze < -5 || d.gaze > 25))) {
    pide('brazo_monitor', 'Ajustar la altura del monitor con un brazo o elevador: el borde de arriba a la altura de los ojos o un poco por debajo.');
    despues.gaze = 3;
  }
  if (d.dist !== null && d.dist < 40) { pide(null, 'Alejar la pantalla hasta unos 50–60 cm de los ojos.'); despues.dist = 55; }
  if (est.teclado === 'mal') { pide(null, 'Dejar al menos 10 cm entre el borde de la mesa y el teclado para apoyar las muñecas y los antebrazos.'); despues.teclado = 12; }
  if (!ahora.pies && !despues.reposapies) { pide('reposapies', 'Los pies no llegan bien al suelo: un reposapiés.'); despues.reposapies = true; }
  if (est.ventana === 'amb') { pide('estor', ventana !== null && Math.abs(ventana) < 90 ? 'La ventana queda delante: girar la mesa para tenerla a un lado o poner un estor.' : 'La ventana queda detrás y se refleja en la pantalla: girar la mesa o poner un estor.'); despues.estor = true; }
  if (a.i_flexo === 'no' && a.i_deslumbra !== 'si') { pide('flexo', 'Una lámpara de mesa para leer documentos.'); despues.flexo = true; }
  return { ahora, despues, est, cambios };
}

// ---------- Construcción de la escena ----------
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0.05, ...o });
function caja(g, w, h, dpt, c, x, y, z, o) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dpt), mat(c, o)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function cil(g, r1, r2, h, c, x, y, z, o) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 20), mat(c, o)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
function esfera(g, r, c, x, y, z) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
// barra entre dos puntos (brazos, piernas)
function barra(g, r, c, p1, p2) {
  const a = new THREE.Vector3(...p1), b = new THREE.Vector3(...p2), len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, len - 2 * r), 6, 12), mat(c));
  m.position.copy(a.clone().add(b).multiplyScalar(0.5));
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true; g.add(m); return m;
}

function escena(p, modo, est) {
  const g = new THREE.Group();
  const marca = k => modo === 'ahora' ? (est[k] === 'ok' ? null : est[k] === 'nd' ? null : COL[est[k]]) : null;
  const H = p.mesa, W = p.ancho, F = p.fondo;
  // suelo y paredes
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mat(COL.suelo)); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; g.add(suelo);
  caja(g, 420, 250, 4, COL.pared, 0, 125, -F - 40);
  // ventana en la dirección medida (0 = delante, ±90 = a un lado, 180 = detrás)
  if (p.ventana !== null && p.ventana !== undefined) {
    const ang = p.ventana, ojosZ = 15;
    let pos, rotY;
    if (Math.abs(ang) <= 45) { pos = [Math.tan(ang * Math.PI / 180) * (F + 55), 140, -F - 37]; rotY = 0; }
    else if (Math.abs(ang) >= 135) { caja(g, 420, 250, 4, COL.pared, 0, 125, 200, { transparent: true, opacity: 0.25 }); pos = [0, 140, 197]; rotY = Math.PI; }
    else { const s = Math.sign(ang); caja(g, 4, 250, 420, COL.pared, s * 205, 125, 0); pos = [s * 202, 140, ojosZ - Math.tan((90 - Math.abs(ang)) * Math.PI / 180) * 0]; rotY = -s * Math.PI / 2; }
    const v = new THREE.Mesh(new THREE.PlaneGeometry(110, 120), new THREE.MeshStandardMaterial({ color: COL.vidrio, emissive: 0xbfe7ff, emissiveIntensity: 0.9 }));
    v.position.set(...pos); v.rotation.y = rotY; g.add(v);
    const borde = marca('ventana');
    if (borde) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(116, 126)), new THREE.LineBasicMaterial({ color: borde })); e.position.copy(v.position); e.rotation.y = rotY; g.add(e); }
    if (p.estor) { const e = new THREE.Mesh(new THREE.PlaneGeometry(112, 80), mat(0xf8fafc, { transparent: true, opacity: 0.85, side: THREE.DoubleSide })); e.position.copy(v.position); e.position.y += 20; e.rotation.y = rotY; e.translateZ(2); g.add(e); }
    // luz que entra por la ventana
    const l = new THREE.DirectionalLight(0xfff7e6, 0.7); l.position.set(pos[0], 180, pos[2]); l.target.position.set(0, H, -F / 2); g.add(l, l.target);
  }
  // mesa
  const cm = marca('mesa') ?? COL.mesa;
  caja(g, W, 3, F, cm, 0, H - 1.5, -F / 2);
  for (const [x, z] of [[-W / 2 + 4, -4], [W / 2 - 4, -4], [-W / 2 + 4, -F + 4], [W / 2 - 4, -F + 4]]) caja(g, 4, H - 3, 4, COL.metal, x, (H - 3) / 2, z);
  // silla
  const S = p.asiento, sz = 32, cs = marca('silla') ?? (modo === 'despues' && p.sillaErgo ? 0x1f2937 : COL.tela);
  caja(g, 46, 7, 44, cs, 0, S - 3.5, sz);
  if (p.sillaErgo) {
    cil(g, 2.5, 2.5, S - 18, COL.metal, 0, (S - 18) / 2 + 8, sz);
    for (let i = 0; i < 5; i++) { const an = i * 2 * Math.PI / 5; const x = Math.sin(an) * 28, z = sz + Math.cos(an) * 28; barra(g, 1.6, COL.metal, [0, 9, sz], [x, 6, z]); esfera(g, 3, 0x111827, x, 3, z); }
    const resp = caja(g, 44, 52, 5, cs, 0, S + 32, sz + 22); resp.rotation.x = -0.12;
    if (p.lumbar) { const lu = caja(g, 38, 9, 4, modo === 'despues' ? COL.nuevo : 0x0f172a, 0, S + 12, sz + 19); lu.rotation.x = -0.12; }
    if (p.reposabrazos) for (const s of [-1, 1]) { caja(g, 2.5, 20, 2.5, COL.metal, s * 24, S + 10, sz + 2); caja(g, 6, 2.5, 24, 0x111827, s * 24, S + 21, sz + 2); }
  } else {
    for (const [x, z] of [[-20, sz - 19], [20, sz - 19], [-20, sz + 19], [20, sz + 19]]) caja(g, 3, S - 7, 3, 0x8b5e34, x, (S - 7) / 2, z);
    caja(g, 44, 34, 3, cs, 0, S + 22, sz + 21);
  }
  // reposapiés
  if (p.reposapies) { const r = caja(g, 44, 4, 32, modo === 'despues' ? COL.nuevo : 0x475569, 0, 7, sz - 12); r.rotation.x = 0.25; }
  // persona sentada (maniquí): ojos ~ 76 cm por encima del asiento
  const ojoY = S + 76, ojoZ = 15;
  const cadera = [0, S + 6, sz + 8], hombro = [0, S + 56, sz + 10];
  barra(g, 15, COL.ropa, cadera, hombro);
  esfera(g, 11, COL.piel, 0, ojoY + 2, ojoZ + 4);
  // piernas: muslo hasta la rodilla y pierna hasta el suelo o el reposapiés
  const sueloPie = p.reposapies ? 12 : 0, rod = [0, S - 2, sz - 22];
  for (const s of [-1, 1]) {
    const pie = p.pies || p.reposapies ? [s * 10, sueloPie + 4, sz - 30] : [s * 10, Math.max(4, S - 46), sz - 30];
    barra(g, 6.5, 0x1e293b, [s * 10, S + 4, sz + 6], [s * 10, rod[1], rod[2]]);
    barra(g, 5, 0x1e293b, [s * 10, rod[1], rod[2]], pie);
    caja(g, 9, 6, 24, marca('pies') ?? 0x111827, pie[0], pie[1] - 1, pie[2] - 8);
  }
  // pantalla: el borde superior queda «gaze» grados por debajo de los ojos, a «dist» cm
  const scrZ = ojoZ - p.dist;
  const topY = Math.max(H + 18, ojoY - Math.tan((p.gaze || 0) * Math.PI / 180) * p.dist);
  const cp = marca('pantalla') ?? 0x0f172a;
  if (p.portatil && !p.monitor) {
    const baseY = p.elevado ? Math.max(H + 2, topY - 22) : H;
    if (p.elevado) { const sop = caja(g, 30, Math.max(2, baseY - H), 22, COL.nuevo, 0, H + Math.max(2, baseY - H) / 2, scrZ + 12); sop.rotation.x = 0.2; }
    caja(g, 32, 1.5, 22, 0x94a3b8, 0, baseY + 0.75, scrZ + 12);
    const tapa = caja(g, 32, 22, 1, cp, 0, baseY + 11, scrZ); tapa.rotation.x = -0.18;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(29, 18), new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x60a5fa, emissiveIntensity: 0.6 })); scr.position.set(0, baseY + 11, scrZ + 0.7); scr.rotation.x = -0.18; g.add(scr);
  } else {
    const h = 33, cy = topY - h / 2;
    caja(g, 56, h, 3, cp, 0, cy, scrZ);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(52, 29), new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x60a5fa, emissiveIntensity: 0.6 })); scr.position.set(0, cy, scrZ + 1.6); g.add(scr);
    const pieCol = modo === 'despues' && p.gaze !== undefined && p.gaze <= 5 ? COL.nuevo : COL.metal;
    cil(g, 2, 2, Math.max(1, cy - H), pieCol, 0, H + Math.max(1, cy - H) / 2, scrZ - 4);
    caja(g, 22, 1.5, 16, pieCol, 0, H + 0.75, scrZ - 4);
    if (p.portatil) { caja(g, 32, 1.5, 22, 0x94a3b8, -50, H + 0.75, scrZ + 8); }
  }
  // teclado y ratón
  const kz = -p.teclado - 7, ct = marca('teclado') ?? 0x334155;
  if (p.tecladoExt || !p.portatil || p.monitor) caja(g, 44, 2, 14, ct, 0, H + 1, kz);
  if (p.ratonExt) esfera(g, 3.2, 0x334155, 30, H + 2, kz + 2).scale.set(1, 0.6, 1.5);
  // brazos hasta el teclado
  for (const s of [-1, 1]) { const codo = [s * 20, S + 28, sz - 6]; barra(g, 4.5, COL.ropa, [s * 18, hombro[1] - 4, hombro[2]], codo); barra(g, 3.8, COL.piel, codo, [s * 8, H + 4, kz + 3]); }
  // lámpara de mesa
  if (p.flexo) { cil(g, 7, 7, 2, COL.nuevo, W / 2 - 18, H + 1, -F + 18); barra(g, 1.2, COL.metal, [W / 2 - 18, H + 2, -F + 18], [W / 2 - 22, H + 40, -F + 30]); cil(g, 2, 7, 9, COL.nuevo, W / 2 - 24, H + 38, -F + 36); }
  return g;
}

// ---------- Visor ----------
export function monta(el, a, m) {
  const p = puesto(a, m);
  el.innerHTML = `
    <div class="mq-tabs" role="tablist"><button type="button" class="on" data-v="ahora">Ahora</button><button type="button" data-v="despues">Cómo debería quedar</button></div>
    <div class="mq-lienzo"></div>
    <p class="small mq-ayuda">Gira la maqueta con el dedo o el ratón; pellizca o usa la rueda para acercarte. <span style="color:#dc2626">■</span> no cumple · <span style="color:#f59e0b">■</span> mejorable · <span style="color:#22c55e">■</span> material nuevo.</p>
    <div class="mq-cambios"></div>`;
  const cont = el.querySelector('.mq-lienzo');
  const w = cont.clientWidth || 600, h = Math.round(Math.min(460, w * 0.75));
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h); renderer.shadowMap.enabled = true;
  cont.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf8fafc);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a990, 1.2));
  const sol = new THREE.DirectionalLight(0xffffff, 1.4); sol.position.set(150, 300, 200); sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, far: 800 });
  scene.add(sol);
  const cam = new THREE.PerspectiveCamera(45, w / h, 5, 3000); cam.position.set(170, 190, 200);
  const ctrl = new OrbitControls(cam, renderer.domElement); ctrl.target.set(0, 70, -10); ctrl.enableDamping = true; ctrl.maxPolarAngle = Math.PI / 2 - 0.05; ctrl.minDistance = 80; ctrl.maxDistance = 700; ctrl.update();
  let grupo = null;
  const pon = modo => {
    if (grupo) scene.remove(grupo);
    grupo = escena(modo === 'ahora' ? p.ahora : p.despues, modo, p.est); scene.add(grupo);
    el.querySelectorAll('.mq-tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === modo));
    el.querySelector('.mq-cambios').innerHTML = modo === 'ahora'
      ? (p.cambios.length ? `<p>Hay <b>${p.cambios.length}</b> cosas que mejorar. Toca «Cómo debería quedar» para verlas resueltas.</p>` : '<p>🟢 No hace falta cambiar nada.</p>')
      : (p.cambios.length ? `<ol class="mq-lista">${p.cambios.map(c => `<li>${c.texto}${c.producto ? `<div class="prod"><b>${c.producto.nombre}</b> · ${c.producto.claves}<br><span class="ref">${c.producto.norma}</span></div>` : ''}</li>`).join('')}</ol>` : '<p>🟢 El puesto ya está bien.</p>');
  };
  el.querySelectorAll('.mq-tabs button').forEach(b => b.onclick = () => pon(b.dataset.v));
  pon('ahora');
  let vivo = true;
  const bucle = () => { if (!vivo || !el.isConnected) { renderer.dispose(); return; } ctrl.update(); renderer.render(scene, cam); requestAnimationFrame(bucle); };
  bucle();
  const ro = new ResizeObserver(() => { const w2 = cont.clientWidth; if (!w2) return; const h2 = Math.round(Math.min(460, w2 * 0.75)); renderer.setSize(w2, h2); cam.aspect = w2 / h2; cam.updateProjectionMatrix(); });
  ro.observe(cont);
  return { parar: () => { vivo = false; ro.disconnect(); }, puesto: p };
}
