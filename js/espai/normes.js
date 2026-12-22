// Qué cumple y qué no la habitación escaneada, y cómo resolverlo (reglas a partir de la geometría de `espacio`).
// Las medidas salen de un solo móvil (±10 % aprox.): si el límite cae dentro del margen no se da por incumplido,
// se deja como 'info' para comprobarlo con cinta. Lo que la cámara no ve nunca se da por ausente.
// Niveles, como en evaluate.js: amb = se corrige con material o recolocando; mal = no basta con eso.
// Convenio de `despues`: 'mueve' gira primero `giro` (rad, sentido de three.js) sobre `pivote` y luego desplaza c=[dx,dz] (o [dx,dy,dz] si cambia de altura);
// las posiciones de 'anade' son las finales, con los movimientos ya hechos. El frente de los modelos es su -z local (hacia la pantalla).
import { CATALOGO } from '../catalogo.js';

// ---------- Geometría en planta ----------
const G = Math.PI / 180;
const dir = yaw => [Math.sin(yaw * G), -Math.cos(yaw * G)];
const yawDe = (x, z) => Math.atan2(x, -z) / G;
const norm180 = a => ((a + 180) % 360 + 360) % 360 - 180;
const base = o => o.caja.c[1] - o.caja.t[1] / 2, tope = o => o.caja.c[1] + o.caja.t[1] / 2;
const pos = o => [o.caja.c[0], o.caja.c[2]];
const gira = ([x, z], [px, pz], g) => { const a = x - px, b = z - pz, c = Math.cos(g), s = Math.sin(g); return [px + a * c + b * s, pz - a * s + b * c]; };
const ejes = ry => [[Math.cos(ry), -Math.sin(ry)], [Math.sin(ry), Math.cos(ry)]];
const rect = (c, w, f, ry) => ({ c, w, f, ry });
const planta = o => rect(pos(o), o.caja.t[0], o.caja.t[2], o.caja.ry || 0);
const local = (r, p) => { const [u, v] = ejes(r.ry), a = p[0] - r.c[0], b = p[1] - r.c[1]; return [a * u[0] + b * u[1], a * v[0] + b * v[1]]; };
const mundo = (r, x, z) => { const [u, v] = ejes(r.ry); return [r.c[0] + u[0] * x + v[0] * z, r.c[1] + u[1] * x + v[1] * z]; };
const esquinas = (r, m = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => mundo(r, a * Math.max(0, r.w / 2 - m), b * Math.max(0, r.f / 2 - m)));
const distPunto = (r, p) => { const [x, z] = local(r, p); return Math.hypot(Math.max(0, Math.abs(x) - r.w / 2), Math.max(0, Math.abs(z) - r.f / 2)); };
// media longitud del rectángulo en una dirección
const semi = (r, d) => { const [u, v] = ejes(r.ry); return Math.abs(d[0] * u[0] + d[1] * u[1]) * r.w / 2 + Math.abs(d[0] * v[0] + d[1] * v[1]) * r.f / 2; };
// ¿se pisan dos rectángulos girados? (ejes separadores), con 3 cm de tolerancia por el ruido de la medida
function pisa(a, b, tol = 0.03) {
  const ab = [b.c[0] - a.c[0], b.c[1] - a.c[1]];
  return [...ejes(a.ry), ...ejes(b.ry)].every(e => Math.abs(ab[0] * e[0] + ab[1] * e[1]) < semi(a, e) + semi(b, e) - tol);
}
function dentro(poly, [x, z]) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, e] = poly[j];
    if ((b > z) !== (e > z) && x < (c - a) * (z - b) / (e - b) + a) d = !d;
  }
  return d;
}
const cabe = (poly, r) => esquinas(r, 0.04).every(p => dentro(poly, p));
function distSegmento(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
// normal hacia dentro de la pared más cercana a un punto
function normalPared(poly, p) {
  const m = [poly.reduce((s, q) => s + q[0], 0) / poly.length, poly.reduce((s, q) => s + q[1], 0) / poly.length];
  let mejor = null;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) return;
    const d = distSegmento(p, a, b);
    if (mejor && d >= mejor.d) return;
    let n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    if ((m[0] - a[0]) * n[0] + (m[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
    mejor = { d, n };
  });
  return mejor ? mejor.n : [0, 1];
}
const distPoli = (r, pts) => {
  let m = Infinity;
  for (let i = 0; i + 1 < pts.length || i === 0; i++) {
    const a = pts[i], b = pts[i + 1] || a, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
    for (let k = 0; k <= n; k++) m = Math.min(m, distPunto(r, [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]));
  }
  return m;
};

// ---------- Textos y márgenes ----------
const cm = v => Math.round(v * 100);
const n1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const n2 = v => v.toFixed(2).replace('.', ',');
const NOSUELO = ['alfombra', 'ventana', 'cortina', 'persiana', 'cuadro', 'luz_techo', 'puerta', 'persona', 'espejo'];
const PVD = 'Guía técnica PVD del INSST';
const R488 = p => `RD 488/1997, anexo ${p}`;
const TAM = { silla: [0.65, 1.1, 0.65], mesa: [1.2, 0.73, 0.8] };

export function analiza(espacio, ev = {}) {
  const a = ev.a || {}, objs = espacio.objetos || [], sala = espacio.sala || {}, poly = sala.poly || [];
  const puestos = espacio.puestos || [], err = espacio.escala?.error ?? 0.1, pct = Math.round(err * 100);
  const casa = ev.lugar ? ev.lugar === 'casa' : !!a.e_tipo || objs.some(o => ['cama', 'cocina'].includes(o.clase) && o.conf >= 0.5);
  const de = c => objs.filter(o => [].concat(c).includes(o.clase));
  // copia que se va recolocando, para que cada cambio tenga en cuenta los anteriores
  const fut = new Map(objs.map(o => [o.id, { ...o, caja: { ...o.caja, c: [...o.caja.c], t: [...o.caja.t], ry: o.caja.ry || 0 } }]));
  const H = [], claro = o => o.conf >= 0.5, entero = o => claro(o) && !o.tapado;
  const margen = `(margen ±${pct} %)`, CINTA = 'Hay que comprobarlo con cinta métrica.';
  const sobran = new Set(); // puestos que no caben: no se compra ni se coloca nada para ellos
  // mide(v, límite, grado): 'si' cumple seguro, 'no' incumple seguro, 'duda' dentro del margen (grado 2 = áreas, 3 = volúmenes)
  const mide = (v, min, g = 1) => v * (1 - g * err) >= min ? 'si' : v * (1 + g * err) < min ? 'no' : 'duda';
  // seguro=false: lo detectado no es fiable, así que un incumplimiento baja a 'info' y no cambia la maqueta
  const add = (id, nivel, titulo, texto, o = {}) => {
    const { seguro = true, solucion = '', producto = null, norma = '', despues = [], objeto = null, puesto = null } = o;
    const baja = !seguro && (nivel === 'mal' || nivel === 'amb');
    const h = { id, objeto, puesto, nivel: baja ? 'info' : nivel, titulo, texto: baja ? `${texto} Se ha visto solo en parte o con poca seguridad: hay que confirmarlo.` : texto, solucion, producto, norma, despues: baja || sobran.has(puesto) ? [] : despues };
    H.push(h); return h;
  };

  // ---------- Utilidades sobre el estado recolocado ----------
  const obst = (sin, sillas = true) => [...fut.values()].filter(o => !sin.has(o.id) && !NOSUELO.includes(o.clase) && base(o) < 1.2 && (sillas || o.clase !== 'silla'));
  const zonasPuerta = de('puerta').filter(claro).map(p => { const n = normalPared(poly, pos(p)), w = Math.max(p.caja.t[0], p.caja.t[2]); return rect([p.caja.c[0] + n[0] * 0.4, p.caja.c[2] + n[1] * 0.4], w, 0.8, Math.atan2(n[0], n[1])); });
  const ventanas = de('ventana').filter(v => v.conf >= 0.35).map(v => {
    const n = poly.length ? normalPared(poly, pos(v)) : ejes(v.caja.ry || 0)[1];
    const w = Math.max(v.caja.t[0], v.caja.t[2]);
    const cub = de(['cortina', 'persiana']).find(c => distPunto(rect(pos(v), w, 0.5, Math.atan2(n[0], n[1])), pos(c)) < 0.4 + Math.max(c.caja.t[0], c.caja.t[2]) / 2);
    return { v, n, w, cubierta: !!cub || a.e_cortinas === 'si' };
  });
  // dónde queda una ventana para quien mira hacia `f` desde `ojo`: cuenta el ángulo y también si su pared está de cara o de lado
  const lado = (V, ojo, f) => {
    const ang = norm180(yawDe(V.v.caja.c[0] - ojo[0], V.v.caja.c[2] - ojo[1]) - f), d = dir(f), cara = Math.abs(d[0] * V.n[0] + d[1] * V.n[1]), A = Math.abs(ang);
    if (cara < 0.5) return { ang, es: 'lateral', ideal: true };
    return { ang, es: A < 40 ? 'delante' : A > 140 ? 'detras' : A < 50 || A > 130 ? 'diagonal' : 'lateral' };
  };

  // ---------- Puestos: datos derivados ----------
  const P = puestos.map(p => {
    const get = id => id ? objs.find(o => o.id === id) || null : null;
    const mesa = get(p.mesa), silla = get(p.silla), pant = (p.pantallas || []).map(get).filter(Boolean);
    let f = p.frente ?? null;
    if (f === null && mesa) {
      if (pant.length && Math.hypot(pant[0].caja.c[0] - mesa.caja.c[0], pant[0].caja.c[2] - mesa.caja.c[2]) > 0.1) f = yawDe(pant[0].caja.c[0] - mesa.caja.c[0], pant[0].caja.c[2] - mesa.caja.c[2]);
      if (silla) f = yawDe(mesa.caja.c[0] - silla.caja.c[0], mesa.caja.c[2] - silla.caja.c[2]);
      // la persona se sienta de cara a uno de los lados de la mesa
      if (f !== null) { const r = -(mesa.caja.ry || 0) / G; f = norm180(r + Math.round((f - r) / 90) * 90); }
    }
    return { ...p, mesa, silla, pant, f };
  });
  const comparten = q => P.filter(p => p.mesa && q.mesa && p.mesa.id === q.mesa.id);
  // punto de los ojos: 15 cm por detrás del borde de la mesa
  const ojosDe = (p, m = fut.get(p.mesa.id), f = p.f) => {
    const d = dir(f), r = planta(m), s = semi(r, d) + 0.15, grupo = comparten(p);
    // en una mesa compartida cada persona está en su sitio (el de su silla), no en el centro
    const S = grupo.length > 1 && p.silla ? fut.get(p.silla.id) : null, lat = [-d[1], d[0]];
    const k = S ? (S.caja.c[0] - r.c[0]) * lat[0] + (S.caja.c[2] - r.c[1]) * lat[1] : 0;
    return [r.c[0] - d[0] * s + lat[0] * k, r.c[1] - d[1] * s + lat[1] * k];
  };
  // todo lo que se mueve con la mesa: sillas, pantallas y lo que está encima o debajo
  const grupoDe = p => {
    const ids = new Set(comparten(p).flatMap(q => [q.mesa, q.silla, ...q.pant]).filter(Boolean).map(o => o.id)), r = planta(p.mesa);
    objs.forEach(o => { if (!NOSUELO.includes(o.clase) && !['columna', 'radiador', 'mesa'].includes(o.clase) && distPunto(r, pos(o)) === 0 && tope(o) < 1.6) ids.add(o.id); });
    return ids;
  };
  const mueve = (ids, c, giro, pivote) => { for (const id of ids) { const o = fut.get(id), q = gira(pos(o), pivote, giro); o.caja.c[0] = q[0] + c[0]; o.caja.c[2] = q[1] + c[1]; o.caja.ry += giro; } };

  // Busca cómo girar la mesa con su silla para que todas las ventanas queden a un lado, sin salirse ni chocar
  function giraMesa(p, V) {
    if (poly.length < 3) return null;
    const ids = grupoDe(p), piv = pos(fut.get(p.mesa.id)), gente = comparten(p).filter(q => q.f !== null), otros = obst(ids).map(planta);
    const partes = [...ids].map(id => fut.get(id)).filter(o => ['mesa', 'silla'].includes(o.clase) || base(o) < 0.3);
    const paso = espacio.paso?.puntos?.length ? espacio.paso.puntos : null;
    // sitio para echar la silla atrás
    const sitios = gente.map(q => { const m = fut.get(q.mesa.id), d = dir(q.f), s = semi(planta(m), d) + 0.45, k = ojosDe(q), e = semi(planta(m), d) + 0.15; return rect([k[0] - d[0] * (s - e), k[1] - d[1] * (s - e)], 0.6, 0.9, -q.f * G); });
    const cand = [];
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) cand.push([i * 0.2, j * 0.2]);
    let mejor = null;
    for (const s of [90, -90]) {
      const f2 = yawDe(V.n[0], V.n[1]) + s, giro = -norm180(f2 - p.f) * G;
      for (const c of cand) {
        const mv = r => { const q = gira(r.c, piv, giro); return { ...r, c: [q[0] + c[0], q[1] + c[1]], ry: r.ry + giro }; };
        let coste = Math.hypot(...c);
        if (mejor && coste >= mejor.coste) continue;
        const cajas = [...partes.map(o => mv(planta(o))), ...sitios.map(mv)];
        if (!cajas.every(r => cabe(poly, r)) || cajas.some(r => otros.some(o => pisa(r, o)) || zonasPuerta.some(z => pisa(r, z)))) continue;
        if (paso) coste += cajas.filter(r => distPoli(r, paso) < 0.35).length * 0.5;
        if (mejor && coste >= mejor.coste) continue;
        const bien = gente.every(q => { const o = gira(ojosDe(q), piv, giro), oj = [o[0] + c[0], o[1] + c[1]]; return ventanas.every(W => lado(W, oj, q.f - giro / G).es === 'lateral'); });
        if (bien) mejor = { coste, giro, c, ids: [...ids], piv };
      }
    }
    if (!mejor) return null;
    mueve(mejor.ids, mejor.c, mejor.giro, mejor.piv);
    gente.forEach(q => { q.f = norm180(q.f - mejor.giro / G); });
    return { tipo: 'mueve', objetos: mejor.ids, c: mejor.c, giro: mejor.giro, pivote: mejor.piv };
  }

  // ---------- Sala: superficie, volumen y altura ----------
  const lim = casa ? 'En casa el RD 486/1997 no se aplica igual que en un centro de trabajo: solo se evalúa la zona habilitada para trabajar y este valor sirve de orientación.' : '';
  const con = (...t) => t.filter(Boolean).join(' ');
  const N = Math.max(puestos.length, ev.trabajadores || 0);
  // superficie libre: rejilla de 5 cm, sin contar dos veces lo que está encima de otra cosa. Las sillas no se restan.
  function libre(sin = new Set()) {
    if (poly.length < 3) return null;
    const m = objs.filter(o => !sin.has(o.id) && claro(o) && !NOSUELO.includes(o.clase) && o.clase !== 'silla' && base(o) < 1).map(planta);
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), s = 0.05; let n = 0, tot = 0;
    for (let x = Math.min(...xs) + s / 2; x < Math.max(...xs); x += s) for (let z = Math.min(...zs) + s / 2; z < Math.max(...zs); z += s) if (dentro(poly, [x, z])) { tot++; if (!m.some(r => distPunto(r, [x, z]) === 0)) n++; }
    return tot ? (sala.area || tot * s * s) * n / tot : null;
  }
  const area = sala.area ?? libre(new Set(objs.map(o => o.id))), vol = sala.volumen ?? (area && sala.alto ? area * sala.alto : null);
  const ocupado = sin => objs.filter(o => !sin.has(o.id) && claro(o) && !NOSUELO.includes(o.clase)).reduce((s, o) => s + o.caja.t[0] * o.caja.t[1] * o.caja.t[2], 0);
  const sup = libre(), volLibre = vol ? Math.max(0, vol - ocupado(new Set())) : null;
  if (N && sup !== null) {
    const est = mide(sup / N, 2, 2), eV = volLibre !== null ? mide(volLibre / N, 10, 3) : null, nada = est === 'no' || eV === 'no';
    let quita = [], cap = N;
    if (nada && N === puestos.length) {
      // cuántos puestos caben de verdad si se retiran los últimos
      const sin = new Set();
      while (cap > 0 && (mide(libre(sin) / cap, 2, 2) === 'no' || (vol && mide(Math.max(0, vol - ocupado(sin)) / cap, 10, 3) === 'no'))) {
        const p = P[--cap];
        [p.silla, ...p.pant, comparten(p).every(q => P.indexOf(q) >= cap) ? p.mesa : null].filter(Boolean).forEach(o => sin.add(o.id));
      }
      if (cap > 0) { P.slice(cap).forEach(p => sobran.add(p.id)); quita = [...sin].map(objeto => ({ tipo: 'quita', objeto })); }
    }
    const sol = cap > 0 && cap < N ? `Reducir a ${cap} los puestos de esta sala o llevar el resto a otra.` : 'Buscar otra sala más grande o retirar el mobiliario que no haga falta.';
    const fila = (id, e, tit, que, unidad, min, v, norma, desp) => add(id, e === 'no' ? (casa ? 'amb' : 'mal') : e === 'si' ? 'ok' : 'info',
      e === 'no' ? `Falta ${tit} por persona` : e === 'si' ? `Suficiente ${tit} por persona` : `Comprobar ${tit} por persona`,
      con(`${que} por persona: unos ${n1(v)} ${unidad} para ${N} ${N === 1 ? 'puesto' : 'puestos'} (margen ±${pct * (unidad === 'm²' ? 2 : 3)} %).`, `El mínimo es ${min} ${unidad}.`, e === 'duda' && 'El límite cae dentro del margen de la medida.', e !== 'si' && lim),
      { solucion: e === 'no' ? sol : e === 'duda' ? 'Medir la sala con cinta y descontar los muebles.' : '', norma, despues: desp });
    fila('superficie', est, 'superficie libre', 'Superficie libre', 'm²', 2, sup / N, 'RD 486/1997, anexo I.A, apartado 2.1', est === 'no' ? quita : []);
    if (eV) fila('volumen', eV, 'volumen de aire', 'Volumen no ocupado', 'm³', 10, volLibre / N, 'RD 486/1997, anexo I.A, apartado 2.1', est !== 'no' && eV === 'no' ? quita : []);
  }
  if (sala.alto) {
    // sin una medida real, la altura del techo sale solo de la cámara: no basta para decir que incumple
    const m = mide(sala.alto, 2.5), e = m === 'no' && espacio.escala?.fuente === 'modelo' ? 'duda' : m, norma = 'RD 486/1997, anexo I.A, apartado 2.1', t = `Altura del techo: unos ${n2(sala.alto)} m ${margen}.`, r = 'El mínimo es 3 m, o 2,5 m en oficinas y despachos.';
    if (e === 'si') add('altura', 'ok', 'Altura del techo suficiente', con(t, r), { norma });
    else if (e === 'no') add('altura', casa ? 'info' : 'mal', 'Techo demasiado bajo', con(t, r, lim), { solucion: casa ? 'Si se puede, trabajar en otra habitación con el techo más alto.' : 'No se corrige con material: usar otra sala para los puestos fijos.', norma });
    else add('altura', 'info', 'Comprobar la altura del techo', con(t, r, m === 'no' ? 'Con la cámara sola no es seguro.' : 'El límite cae dentro del margen de la medida.', lim), { solucion: 'Medir la altura del suelo al techo con cinta métrica.', norma });
  } else add('altura', 'info', 'Altura del techo sin medir', 'No se ha podido medir la altura del techo, así que tampoco el volumen de aire por persona.', { solucion: 'Medir la altura del suelo al techo con cinta métrica.', norma: 'RD 486/1997, anexo I.A, apartado 2.1' });

  // ---------- Ventanas respecto a cada puesto (antes que el resto: puede recolocar la mesa) ----------
  const giradas = new Map();
  for (const p of P) {
    if (!p.mesa) continue;
    if (p.f === null) { if (ventanas.length) add(`ventana_p${p.id}`, 'info', 'Orientación del puesto sin determinar', 'No se ha podido saber hacia dónde mira la persona, así que no se valora la posición de la ventana.', { solucion: 'La pantalla debe quedar perpendicular a la ventana, con la ventana a un lado.', objeto: p.mesa.id, puesto: p.id, norma: R488('2.c') }); continue; }
    // se valora la posición original aunque la mesa ya se haya girado por otro puesto que la comparte
    if (!giradas.has(p.mesa.id)) giradas.set(p.mesa.id, { act: null, hecho: false, orig: new Map(comparten(p).filter(q => q.f !== null).map(q => [q.id, { ojo: ojosDe(q), f: q.f }])) });
    const M = giradas.get(p.mesa.id), o = M.orig.get(p.id);
    const vs = ventanas.map(V => ({ V, ...lado(V, o.ojo, o.f) }));
    for (const x of vs) {
      const id = `ventana_p${p.id}_${x.V.v.id}`, op = { objeto: x.V.v.id, puesto: p.id, norma: `${R488('2.c')} · ${PVD}` }, gr = Math.round(Math.abs(x.ang));
      if (x.es === 'lateral') { add(id, 'ok', 'Ventana a un lado de la pantalla', x.ideal ? 'La ventana queda a un lado de la persona: es la posición recomendada.' : `La ventana queda apartada de la línea de visión, a unos ${gr}°: no deslumbra de frente.`, op); continue; }
      if (x.es === 'diagonal') { add(id, 'info', 'Ventana en diagonal', `La ventana queda en diagonal, a unos ${gr}° de la línea de visión: puede deslumbrar o reflejarse a ciertas horas.`, { ...op, solucion: 'Comprobar si hay reflejos con la pantalla apagada y girar un poco la mesa si aparecen.' }); continue; }
      let act = null;
      const fiable = x.V.v.conf >= 0.5 && claro(p.mesa);
      if (fiable && !M.hecho && !sobran.has(p.id)) { M.hecho = true; act = M.act = giraMesa(p, x.V); }
      const giro = M.act ? 'Girar la mesa, con la silla y la pantalla, para que la ventana quede a un lado (así se ve en la propuesta en 3D).' : 'Con los muebles actuales no hay sitio para girar la mesa: hay que cubrir la ventana con un estor regulable o cambiar la distribución.';
      add(id, 'amb', x.es === 'delante' ? 'Ventana delante de la persona' : 'Ventana detrás de la persona',
        x.es === 'delante' ? `La ventana queda delante, detrás de la pantalla (a unos ${gr}° de la línea de visión): deslumbra directamente.` : `La ventana queda a la espalda (a unos ${gr}° de la línea de visión): se refleja en la pantalla.`,
        { ...op, seguro: fiable, solucion: con(giro, M.act && !x.V.cubierta && 'Además, poner un estor o una cortina regulable.'), producto: x.V.cubierta ? null : 'estor', despues: act ? [act] : [] });
    }
  }
  for (const { v, n, w, cubierta } of ventanas) {
    const op = { objeto: v.id, norma: R488('2.c') };
    if (cubierta) { add(`cubierta_${v.id}`, 'ok', 'Ventana con cortina o persiana', 'La ventana tiene cortina, estor o persiana para regular la luz.', op); continue; }
    if (!puestos.length) continue;
    const h = v.caja.t[1], c = [v.caja.c[0] + n[0] * 0.08, v.caja.c[1] + 0.05, v.caja.c[2] + n[1] * 0.08];
    add(`cubierta_${v.id}`, 'amb', 'Ventana sin estor ni cortina a la vista', 'No se ve ninguna cortina, estor ni persiana en esta ventana. Si la tiene y estaba recogida, basta con confirmarlo.',
      { ...op, seguro: entero(v), solucion: 'Instalar un estor o una cortina regulable para controlar la luz del día.', producto: 'estor', despues: [{ tipo: 'anade', modelo: 'estor', c, ry: Math.atan2(n[0], n[1]), t: [w + 0.1, h + 0.1, 0.04] }] });
  }

  // ---------- Cada puesto ----------
  const libreMesa = (m, x, w, f) => { const r = rect(mundo(planta(m), x[0], x[1]), w, f, m.caja.ry); return ![...fut.values()].some(o => o.id !== m.id && base(o) > tope(m) - 0.15 && base(o) < tope(m) + 0.5 && pisa(r, planta(o))); };
  for (const p of P) {
    const q = { puesto: p.id }, m = p.mesa && fut.get(p.mesa.id), d = p.f !== null ? dir(p.f) : null, ry = d ? -p.f * G : 0, solo = comparten(p).length <= 1;
    if (!m) add(`mesa_p${p.id}`, 'info', 'Mesa no detectada', 'No se ha reconocido la mesa de este puesto: puede estar tapada o fuera del recorrido.', { ...q, solucion: 'Repetir la vuelta apuntando un momento a la mesa.', norma: R488('1.d') });
    else {
      const H0 = tope(m), W0 = Math.max(m.caja.t[0], m.caja.t[2]), F0 = Math.min(m.caja.t[0], m.caja.t[2]), grupo = comparten(p);
      // mesa compartida: cada persona tiene su parte (de ancho si están al lado, de fondo si están enfrentadas)
      const enfr = grupo.some(x => x.f !== null && p.f !== null && Math.abs(norm180(x.f - p.f)) > 120), alLado = Math.max(1, enfr ? Math.ceil(grupo.length / 2) : grupo.length);
      const W = W0 / alLado, F = F0 / (enfr ? 2 : 1), op = { ...q, objeto: m.id };
      // tamaño
      const eW = mide(W, 1.2), eF = mide(F, 0.8), peq = mide(W, 0.8) === 'no' || mide(F, 0.6) === 'no', mal = eW === 'no' || eF === 'no';
      const eH = espacio.escala?.fuente === 'mesa' ? null : mide(H0, 0.7) === 'no' ? 'baja' : H0 * (1 - err) > 0.75 ? 'alta' : 'duda';
      let desp = [], cabeNueva = false;
      if ((mal || eH === 'baja') && d && solo && entero(p.mesa) && !sobran.has(p.id) && poly.length) {
        // mesa nueva: se conserva el borde del fondo (donde está la pantalla) y crece hacia la persona, corriendo la silla
        const r = planta(m), s = semi(r, d), tras = [r.c[0] + d[0] * s, r.c[1] + d[1] * s], nw = Math.max(1.2, Math.min(W0, 1.8)), nf = 0.8, S = p.silla && fut.get(p.silla.id);
        const lat = [-d[1], d[0]], ids = grupoDe(p), otros = obst(ids).map(planta), dz = Math.max(0, nf - 2 * s);
        for (const k of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5]) {
          const c = [tras[0] - d[0] * nf / 2 + lat[0] * k, tras[1] - d[1] * nf / 2 + lat[1] * k], nueva = rect(c, nw, nf, ry);
          const R = [nueva]; if (S) R.push({ ...planta(S), c: [S.caja.c[0] - d[0] * dz, S.caja.c[2] - d[1] * dz] });
          if (!R.every(x => cabe(poly, x)) || R.some(x => otros.some(y => pisa(x, y)) || zonasPuerta.some(z => pisa(x, z)))) continue;
          cabeNueva = true;
          desp = [{ tipo: 'quita', objeto: m.id }, { tipo: 'anade', modelo: 'mesa_regulable', c: [c[0], 0.365, c[1]], ry, t: [nw, 0.73, nf] }];
          if (S && dz > 0.02) { const mv = { tipo: 'mueve', objetos: [S.id], c: [-d[0] * dz, -d[1] * dz], giro: 0, pivote: pos(S) }; mueve([S.id], mv.c, 0, mv.pivote); desp.push(mv); }
          Object.assign(m.caja, { c: [c[0], 0.365, c[1]], t: [nw, 0.73, nf], ry });
          break;
        }
      }
      const parte = grupo.length > 1 ? `La mesa se comparte entre ${grupo.length} personas y a cada una le tocan` : 'La mesa mide', med = `${parte} unos ${cm(W)} × ${cm(F)} cm ${margen}.`, rec = 'Se recomiendan 120 × 80 cm.';
      const nT = `${R488('1.d')} · ${PVD}`;
      if (mal) add(`mesa_p${p.id}`, peq ? 'mal' : 'amb', peq ? 'Mesa demasiado pequeña' : 'Mesa más pequeña de lo recomendado', con(med, rec, peq && 'No caben bien la pantalla, el teclado y los documentos.'),
        { ...op, seguro: entero(p.mesa), solucion: cabeNueva ? 'Cambiarla por una mesa mate de al menos 120 × 80 cm, regulable en altura.' : 'Cambiarla por una mesa de al menos 120 × 80 cm; antes hay que hacer sitio o buscar otra ubicación, porque aquí no se ha encontrado hueco para ella.', producto: 'mesa_regulable', norma: nT, despues: desp });
      else if (eW === 'si' && eF === 'si') add(`mesa_p${p.id}`, 'ok', 'Mesa de tamaño suficiente', con(med, rec), { ...op, norma: nT });
      else add(`mesa_p${p.id}`, 'info', 'Comprobar el tamaño de la mesa', con(med, rec, 'El límite cae dentro del margen de la medida.'), { ...op, solucion: 'Medir el ancho y el fondo de la mesa con cinta métrica.', norma: nT });
      // altura
      const hT = `La mesa está a unos ${cm(H0)} cm del suelo ${margen}.`, hR = 'Lo recomendado es entre 70 y 75 cm.';
      if (eH === null) add(`altura_mesa_p${p.id}`, 'info', 'Comprobar la altura de la mesa', 'La altura de la mesa se ha usado como referencia para calcular las demás medidas, así que no se puede valorar con este escaneo.', { ...op, solucion: 'Medir la altura de la mesa con cinta métrica: lo recomendado es entre 70 y 75 cm.', norma: PVD });
      else if (eH === 'duda') add(`altura_mesa_p${p.id}`, 'info', 'Comprobar la altura de la mesa', con(hT, hR, 'El límite cae dentro del margen de la medida.'), { ...op, solucion: 'Medir la altura de la mesa con cinta métrica.', norma: PVD });
      else if (eH === 'baja') add(`altura_mesa_p${p.id}`, 'amb', 'Mesa demasiado baja', con(hT, hR), { ...op, seguro: entero(p.mesa), solucion: 'Cambiarla por una mesa regulable en altura.', producto: 'mesa_regulable', norma: nT, despues: mal ? [] : desp });
      else {
        const r = planta(m), s = d ? semi(r, d) - 0.2 : 0;
        add(`altura_mesa_p${p.id}`, 'amb', 'Mesa demasiado alta', con(hT, hR), { ...op, seguro: entero(p.mesa), solucion: 'Subir la silla hasta que los codos queden a la altura de la mesa y apoyar los pies en un reposapiés, o cambiar la mesa por una regulable.', producto: 'reposapies', norma: `${R488('1.e')} · ${PVD}`,
          despues: d && solo ? [{ tipo: 'anade', modelo: 'reposapies', c: [r.c[0] - d[0] * s, 0.06, r.c[1] - d[1] * s], ry, t: [0.45, 0.12, 0.35] }] : [] });
      }
      // sitio detrás para echar la silla atrás
      if (d && poly.length) {
        const r = planta(m), s = semi(r, d), o = ojosDe(p), b = [o[0] + d[0] * 0.15, o[1] + d[1] * 0.15], ids = grupoDe(p), otros = obst(ids, false).map(planta); let k = 0;
        while (k < 1.5 && dentro(poly, [b[0] - d[0] * (k + 0.05), b[1] - d[1] * (k + 0.05)]) && !otros.some(x => pisa(rect([b[0] - d[0] * (k + 0.025), b[1] - d[1] * (k + 0.025)], 0.5, 0.05, ry), x, 0))) k += 0.05;
        const e = mide(k, 0.8), t = `Detrás de la mesa quedan unos ${cm(k)} cm libres ${margen}.`, g = 'Como orientación hacen falta al menos 80 cm para echar la silla atrás y levantarse.', oE = { ...q, objeto: p.silla ? p.silla.id : m.id, norma: `${R488('2.a')} · RD 486/1997, anexo I.A, apartado 2.2` };
        if (s && e === 'no') add(`detras_p${p.id}`, 'amb', 'Poco sitio para la silla', con(t, g), { ...oE, seguro: entero(p.mesa), solucion: 'Separar la mesa de lo que tiene detrás o retirar el mueble que estorba.' });
        else if (e === 'si') add(`detras_p${p.id}`, 'ok', 'Sitio suficiente para la silla', k >= 1.45 ? con('Detrás de la mesa queda más de 1,4 m libre.', g) : con(t, g), oE);
        else add(`detras_p${p.id}`, 'info', 'Comprobar el sitio para la silla', con(t, g, 'El límite cae dentro del margen de la medida.'), { ...oE, solucion: CINTA });
      }
      // hueco para las piernas
      const bajo = objs.filter(o => ['caja', 'bolsa', 'papelera'].includes(o.clase) && claro(o) && base(o) < 0.3 && tope(o) < H0 && distPunto(planta(p.mesa), pos(o)) === 0);
      if (bajo.length && comparten(p)[0] === p) add(`piernas_p${p.id}`, 'amb', 'Objetos debajo de la mesa', 'Hay cajas, bolsas u otros objetos debajo de la mesa que quitan sitio para las piernas.', { ...q, objeto: bajo[0].id, solucion: 'Retirarlos para poder estirar las piernas y cambiar de postura.', norma: R488('1.d'), despues: bajo.map(o => ({ tipo: 'quita', objeto: o.id })) });
      // luz de mesa
      const cerca = de('lampara').some(l => distPunto(planta(p.mesa), pos(l)) < 1) || a.i_flexo === 'si', lux = [a.i_lux_m, a.i_lux_t].filter(x => x !== undefined && x !== null && x !== '').map(Number);
      const nL = `${R488('2.b')} · RD 486/1997, anexo IV`, hay = lux.length ? Math.min(...lux) >= 500 : null;
      if (cerca) add(`luz_p${p.id}`, 'ok', 'Lámpara junto a la mesa', 'Hay una lámpara al alcance de la mesa. Conviene que no dé en los ojos ni se refleje en la pantalla.', { ...q, objeto: m.id, norma: nL });
      else if (hay) add(`luz_p${p.id}`, 'ok', 'Luz suficiente en la mesa', `La luz medida en la mesa es de ${Math.round(Math.min(...lux))} lux (se recomiendan 500 lux).`, { ...q, objeto: m.id, norma: nL });
      else {
        const r = planta(m), L = m.caja.t[0] / 2 - 0.12, Z = m.caja.t[2] / 2 - 0.12, e = [[-L, -Z], [L, -Z], [-L, Z], [L, Z]]
          .sort((x, y) => { const v = c => { const g = mundo(r, ...c); return d ? (g[0] - r.c[0]) * d[0] + (g[1] - r.c[1]) * d[1] : 0; }; return v(y) - v(x); }).find(c => libreMesa(m, c, 0.18, 0.18));
        const techo = de('luz_techo').length > 0, g = e && mundo(r, ...e);
        add(`luz_p${p.id}`, hay === false || !techo ? 'amb' : 'info', 'Sin lámpara en la mesa', con('No se ha detectado ninguna lámpara junto a la mesa.', techo ? 'Sí hay luz de techo, pero hay que medir si llegan 500 lux a la mesa.' : 'Tampoco se ha visto luz de techo, aunque puede haber quedado fuera del recorrido.'),
          { ...q, objeto: m.id, solucion: 'Añadir una lámpara de mesa regulable, orientada a los documentos y no a la pantalla.', producto: 'flexo', norma: nL, despues: g && (hay === false || !techo) ? [{ tipo: 'anade', modelo: 'flexo', c: [g[0], tope(m) + 0.22, g[1]], ry, t: [0.18, 0.44, 0.18] }] : [] });
      }
    }

    // silla
    const nS = `${R488('1.e')} · UNE-EN 1335`, ergo = c => ({ tipo: 'anade', modelo: 'silla_ergo', c: [c[0], TAM.silla[1] / 2, c[1]], ry, t: TAM.silla });
    if (!p.silla) {
      const seg = !!(p.mesa && entero(p.mesa) && p.mesa.conf >= 0.6), o = m && d ? ojosDe(p) : null, c = o && [o[0] - d[0] * 0.2, o[1] - d[1] * 0.2];
      add(`silla_p${p.id}`, seg ? 'amb' : 'info', seg ? 'Mesa sin silla de trabajo' : 'Silla no detectada', seg ? 'No se ha visto ninguna silla en este puesto. Si la hay y estaba en otro sitio, hay que valorarla aparte.' : 'No se ha reconocido la silla: puede estar tapada por la mesa o fuera del recorrido.',
        { ...q, objeto: p.mesa ? p.mesa.id : null, solucion: seg ? 'Poner una silla ergonómica con 5 ruedas, altura y respaldo regulables.' : 'Repetir la vuelta con la silla un poco separada de la mesa.', producto: seg ? 'silla_ergo' : null, norma: nS, despues: seg && c && solo && (!poly.length || cabe(poly, rect(c, 0.65, 0.65, ry))) ? [ergo(c)] : [] });
    } else {
      const s = p.silla, det = s.det || {}, tipo = det.tipo || (['sillon', 'sofa'].includes(s.clase) ? 'sillon' : null), op = { ...q, objeto: s.id, norma: nS }, seg = claro(s) && (det.p ?? 1) >= 0.5;
      const que = { comedor: 'La silla parece de comedor: es fija, sin regulación de altura ni de respaldo.', plegable: 'La silla parece plegable: no se regula y no sostiene bien la espalda.', taburete: 'El asiento parece un taburete: no tiene respaldo.', sillon: 'El asiento parece un sillón o sofá: no permite una postura de trabajo correcta.' }[tipo];
      if (que) add(`silla_p${p.id}`, 'amb', 'Silla no adecuada para trabajar', que, { ...op, seguro: seg, solucion: 'Cambiarla por una silla ergonómica: 5 ruedas, altura y respaldo regulables, apoyo lumbar y reposabrazos.', producto: 'silla_ergo', despues: [{ tipo: 'quita', objeto: s.id }, ergo(pos(fut.get(s.id)))] });
      else if ((tipo === 'oficina' || tipo === 'gaming') && seg) {
        const f = [det.reposabrazos === 'no' && 'No se le ven reposabrazos.', det.respaldo === 'bajo' && 'El respaldo parece bajo.'];
        add(`silla_p${p.id}`, 'ok', 'Silla de oficina', con('La silla es de tipo oficina, con base giratoria.', ...f), op);
        add(`silla_reg_p${p.id}`, 'info', 'Comprobar la regulación de la silla', 'Con la cámara no se puede saber si la altura, el respaldo y el apoyo lumbar se regulan bien.', { ...op, solucion: 'Probar las palancas: los codos a la altura de la mesa y los pies bien apoyados en el suelo.' });
      } else add(`silla_p${p.id}`, 'info', 'Tipo de silla sin confirmar', 'Se ha detectado la silla, pero no se distingue bien de qué tipo es.', { ...op, solucion: 'Confirmar que tiene 5 apoyos, altura y respaldo regulables.' });
    }

    // pantalla
    const portatil = o => /^portatil/.test(o.det?.tipo || ''), mon = p.pant.filter(o => !portatil(o)), por = p.pant.filter(portatil);
    if (!p.pant.length) add(`pantalla_p${p.id}`, 'info', 'Pantalla no detectada', 'No se ha reconocido ninguna pantalla en este puesto: puede estar tapada, guardada o ser un portátil cerrado.', { ...q, objeto: p.mesa ? p.mesa.id : null, solucion: 'Dejar el equipo puesto como cuando se trabaja y repetir la vuelta.', norma: R488('1.b') });
    else if (!mon.length) {
      const s = por[0], S = fut.get(s.id), seg = claro(s) && (s.det?.p ?? 1) >= 0.5, op = { ...q, objeto: s.id }, elevado = s.det.tipo === 'portatil_soporte', c = pos(S), al = m ? tope(m) : base(s);
      if (elevado) add(`pantalla_p${p.id}`, 'ok', 'Portátil elevado con soporte', 'El portátil está sobre un soporte que acerca la pantalla a la altura de los ojos.', { ...op, norma: R488('1.b') });
      else add(`pantalla_p${p.id}`, 'amb', 'Portátil sin monitor ni soporte', 'Se trabaja con el portátil apoyado en la mesa: la pantalla queda baja y obliga a doblar el cuello.', { ...op, seguro: seg, solucion: 'Elevar el portátil con un soporte hasta que el borde superior quede a la altura de los ojos, o conectar un monitor.', producto: 'soporte_portatil', norma: `${R488('1.b')} · ${PVD}`,
        despues: [{ tipo: 'anade', modelo: 'soporte_portatil', c: [c[0], al + 0.075, c[1]], ry, t: [0.3, 0.15, 0.25] }] });
      if (!(P.length === 1 && a.pa_teclado_ext === 'si' && a.pa_raton_ext === 'si')) {
        let t = null;
        if (m && d) { const r = planta(m), o = ojosDe(p); const k = (c[0] - o[0]) * -d[1] + (c[1] - o[1]) * d[0]; t = [o[0] + d[0] * 0.37 - d[1] * k, o[1] + d[1] * 0.37 + d[0] * k]; if (distPunto(r, t) > 0) t = null; }
        add(`teclado_p${p.id}`, elevado ? 'info' : 'amb', 'Teclado y ratón independientes', elevado ? 'Con el portátil elevado hace falta un teclado y un ratón aparte. El escaneo no los distingue.' : 'El teclado del portátil va unido a la pantalla. Al elevarlo hacen falta un teclado y un ratón aparte.', { ...op, seguro: seg, solucion: 'Usar un teclado y un ratón externos, con al menos 10 cm libres delante para apoyar las manos.', producto: 'teclado_raton', norma: R488('1.c'),
          despues: t && !elevado ? [{ tipo: 'anade', modelo: 'teclado_raton', c: [t[0], al + 0.015, t[1]], ry, t: [0.6, 0.03, 0.15] }] : [] });
      }
    } else if (p.mesa && d) {
      // distancia y altura: solo si mesa y pantalla se ven enteras; se suma el ruido de posición (10 cm en planta, 8 cm en altura)
      const s = mon.slice().sort((x, y) => y.conf - x.conf)[0], op = { ...q, objeto: s.id, norma: `${R488('1.b')} · ${PVD}` };
      const o0 = giradas.get(p.mesa.id)?.orig.get(p.id) || { ojo: ojosDe(p, p.mesa), f: p.f }, d0 = dir(o0.f), D = (s.caja.c[0] - o0.ojo[0]) * d0[0] + (s.caja.c[2] - o0.ojo[1]) * d0[1];
      if (!entero(s) || s.conf < 0.6 || !entero(p.mesa) || D < 0.1 || D > 1.6) add(`pantalla_p${p.id}`, 'info', 'Comprobar la posición de la pantalla', 'Hay un monitor, pero no se ve lo bastante bien para medir su distancia y su altura.', { ...op, solucion: 'Dejarlo a más de 40 cm de los ojos y con el borde superior a su altura o un poco por debajo.' });
      else {
        const lo = D * (1 - err) - 0.1, hi = D * (1 + err) + 0.1, t = `La pantalla queda a unos ${cm(D)} cm de los ojos, contando con la persona sentada junto a la mesa (margen ±${cm(hi - D)} cm).`, r = 'El mínimo es 40 cm.';
        if (hi < 0.4) {
          const falta = 0.55 - D, S = fut.get(s.id), c = [d[0] * falta, d[1] * falta], r2 = planta(m), ok = distPunto(r2, [S.caja.c[0] + c[0], S.caja.c[2] + c[1]]) === 0;
          add(`pantalla_p${p.id}`, 'amb', 'Pantalla demasiado cerca', con(t, r), { ...op, solucion: 'Alejar la pantalla hacia el fondo de la mesa, a unos 55 cm de los ojos o más.', despues: ok ? [{ tipo: 'mueve', objetos: [s.id], c, giro: 0, pivote: pos(S) }] : [] });
        } else if (lo >= 0.4) add(`pantalla_p${p.id}`, 'ok', 'Distancia a la pantalla correcta', con(t, r), op);
        else add(`pantalla_p${p.id}`, 'info', 'Comprobar la distancia a la pantalla', con(t, r, 'El límite cae dentro del margen de la medida.'), { ...op, solucion: CINTA });
        // ojos sentados ≈ 49 cm por encima de la mesa con la silla bien ajustada (misma referencia que maqueta3d.js)
        const sobre = tope(s) - tope(p.mesa), baja = 0.49 - sobre, tol = 0.08 + sobre * err, gz = x => Math.atan2(x, D) / G, u = `El borde superior de la pantalla queda a unos ${cm(sobre)} cm sobre la mesa.`, v = 'Con la silla bien ajustada, los ojos quedan a unos 49 cm sobre la mesa, según la persona.';
        const sube = (niv, tit, sol, dy) => add(`altura_pantalla_p${p.id}`, niv, tit, con(u, v), { ...op, solucion: sol, producto: 'brazo_monitor', despues: [{ tipo: 'mueve', objetos: [s.id], c: [0, dy, 0], giro: 0, pivote: pos(fut.get(s.id)) }, { tipo: 'anade', modelo: 'brazo_monitor', c: [fut.get(s.id).caja.c[0], tope(m) + 0.23, fut.get(s.id).caja.c[2]], ry, t: [0.55, 0.46, 0.3] }] });
        if (sobre > 0.05 && gz(baja - tol) > 25) sube('amb', 'Pantalla demasiado baja', 'Subirla con un brazo o elevador hasta que el borde superior quede a la altura de los ojos o un poco por debajo.', baja - 0.03);
        else if (gz(baja + tol) < -5) sube('amb', 'Pantalla demasiado alta', 'Bajarla con un brazo regulable hasta que el borde superior quede a la altura de los ojos o un poco por debajo.', baja - 0.03);
        else add(`altura_pantalla_p${p.id}`, 'info', 'Comprobar la altura de la pantalla', con(u, 'No se aprecia un error claro, pero depende de la persona y de la altura de su silla.'), { ...op, solucion: 'Sentado y con la vista al frente, el borde superior debe quedar a la altura de los ojos o un poco por debajo.' });
      }
    }
    // calor cerca
    const rad = p.mesa && de('radiador').find(o => claro(o) && distPunto(planta(p.mesa), pos(o)) < 0.5);
    if (rad) add(`calor_p${p.id}`, 'info', 'Radiador junto al puesto', 'Hay un radiador a menos de medio metro de la mesa: puede dar un calor molesto.', { ...q, objeto: rad.id, solucion: 'Si molesta, separar la mesa del radiador y no taparlo con muebles ni papeles.', norma: R488('2.e') });
  }

  // ---------- Sin ningún puesto ----------
  if (!puestos.length) {
    const mesas = de('mesa'), eq = de(['pantalla', 'ordenador']);
    if (mesas.length || eq.length) add('sin_puesto', 'info', 'Ningún puesto de trabajo reconocido', 'Hay mesas o equipos, pero no se ha podido reconocer un puesto de trabajo completo: puede haber cosas tapadas.', { objeto: (mesas[0] || eq[0]).id, solucion: 'Dejar la mesa, la silla y la pantalla como cuando se trabaja y repetir la vuelta.', norma: R488('1.d') });
    else {
      const s = sitioNuevo();
      add('sin_puesto', 'amb', 'No se ve ninguna mesa de trabajo', con('En esta sala no se ha detectado ninguna mesa ni pantalla.', 'Un sofá o una cama no sirven como puesto de trabajo.', 'Si hay una mesa y no ha salido, hay que repetir la vuelta.'),
        { solucion: s ? 'Si se va a trabajar aquí, poner una mesa de 120 × 80 cm con la ventana a un lado (la propuesta en 3D enseña un sitio donde cabe).' : 'Si se va a trabajar aquí, hay que hacer sitio para una mesa de 120 × 80 cm con su silla: ahora no se ha encontrado hueco.', producto: 'mesa_regulable', norma: R488('1.d'), despues: s ? [s.mesa] : [] });
      add('sin_puesto_silla', 'amb', 'Falta una silla de trabajo', 'No se ha detectado ninguna silla de trabajo junto a una mesa.', { solucion: 'Poner una silla ergonómica con 5 ruedas, altura y respaldo regulables.', producto: 'silla_ergo', norma: nSilla, despues: s ? [s.silla] : [] });
    }
  }
  // hueco para un puesto nuevo: mesa pegada a una pared, ventana a un lado y sitio para la silla
  function sitioNuevo() {
    if (poly.length < 3) return null;
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), otros = obst(new Set()).map(planta); let mejor = null;
    const yaws = new Set(poly.map((p, i) => { const b = poly[(i + 1) % poly.length], n = normalPared(poly, [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2]); return Math.round(yawDe(-n[0], -n[1])); }));
    for (const f of yaws) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.1) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.1) {
      const d = dir(f), ry = -f * G, c = [x, z], M = rect(c, 1.2, 0.8, ry), S = rect([x - d[0] * 0.85, z - d[1] * 0.85], 0.7, 0.9, ry);
      if (!cabe(poly, M) || !cabe(poly, S) || [M, S].some(r => otros.some(o => pisa(r, o)) || zonasPuerta.some(q => pisa(r, q)))) continue;
      const ojo = [x - d[0] * 0.55, z - d[1] * 0.55], fondo = [x + d[0] * 0.4, z + d[1] * 0.4]; let coste = 0;
      if (ventanas.some(V => lado(V, ojo, f).es !== 'lateral')) coste += 5;
      else if (ventanas.some(V => !lado(V, ojo, f).ideal)) coste += 3;
      if (espacio.paso?.puntos?.length && Math.min(distPoli(M, espacio.paso.puntos), distPoli(S, espacio.paso.puntos)) < 0.35) coste += 2;
      coste += Math.min(...poly.map((p, i) => distSegmento(fondo, p, poly[(i + 1) % poly.length])));
      if (ventanas.length) coste += 0.1 * Math.min(...ventanas.map(V => Math.hypot(V.v.caja.c[0] - x, V.v.caja.c[2] - z)));
      if (!mejor || coste < mejor.coste) mejor = { coste, mesa: { tipo: 'anade', modelo: 'mesa_regulable', c: [x, 0.365, z], ry, t: TAM.mesa }, silla: { tipo: 'anade', modelo: 'silla_ergo', c: [x - d[0] * 0.75, 0.55, z - d[1] * 0.75], ry, t: TAM.silla } };
    }
    return mejor;
  }

  // ---------- Paso y puertas ----------
  const paso = espacio.paso, nP = casa ? 'RD 486/1997, anexos I y II (orientativo en casa)' : 'RD 486/1997, anexo I.A, apartado 5.3, y anexo II';
  const estorbo = new Set(), suelto = ['caja', 'bolsa', 'papelera', 'planta', 'ventilador', 'libros', 'otro'];
  objs.forEach(o => {
    if (!claro(o) || NOSUELO.includes(o.clase) || base(o) > 0.3) return;
    if (zonasPuerta.some(z => pisa(planta(o), z, 0.1)) && o.clase !== 'silla') estorbo.add(o);
    else if (paso?.puntos?.length > 1 && suelto.includes(o.clase) && distPoli(planta(o), paso.puntos) < 0.35) estorbo.add(o);
  });
  for (const o of estorbo) {
    const s = suelto.includes(o.clase);
    add(`estorbo_${o.id}`, 'amb', 'Obstáculo en la zona de paso', s ? 'Hay un objeto en el suelo en medio del paso o delante de la puerta: se puede tropezar con él y estorba para salir.' : 'Hay un mueble delante de la puerta que estorba para entrar y salir.', { objeto: o.id, seguro: s || entero(o), solucion: s ? 'Quitarlo del paso y darle un sitio fijo.' : 'Correr el mueble para que quede libre el espacio delante de la puerta.', norma: 'RD 486/1997, anexo II', despues: s ? [{ tipo: 'quita', objeto: o.id }] : [] });
  }
  if (paso && paso.libre !== null && paso.libre !== undefined) {
    const min = casa ? 0.8 : 1, e = mide(paso.libre, min), t = `El camino hasta la puerta tiene unos ${cm(paso.libre)} cm en el punto más estrecho ${margen}.`, r = casa ? 'Como orientación, conviene dejar al menos 80 cm.' : 'Los pasillos deben tener al menos 1 m.';
    if (e === 'si') add('paso', 'ok', 'Camino libre hasta la puerta', con(t, r), { norma: nP });
    else if (e === 'no') add('paso', !casa && mide(paso.libre, 0.6) === 'no' ? 'mal' : 'amb', 'Paso estrecho hasta la puerta', con(t, r), { solucion: 'Retirar o recolocar lo que estrecha el paso para salir sin rodeos en una emergencia.', norma: nP });
    else add('paso', 'info', 'Comprobar el ancho del paso', con(t, r, 'El límite cae dentro del margen de la medida.'), { solucion: CINTA, norma: nP });
  } else add('paso', 'info', 'Camino hasta la puerta sin medir', de('puerta').length ? 'No se ha podido medir el camino entre el puesto y la puerta.' : 'No se ha reconocido la puerta, así que no se ha medido el camino de salida.', { solucion: 'Comprobar que se llega a la puerta sin obstáculos.', norma: nP });
  if (!casa) for (const o of de('puerta').filter(claro)) {
    const w = Math.max(o.caja.t[0], o.caja.t[2]), e = o.tapado ? 'duda' : mide(w, 0.8), t = `La puerta mide unos ${cm(w)} cm de ancho ${margen}.`, r = 'Las puertas exteriores deben tener al menos 80 cm.', op = { objeto: o.id, norma: 'RD 486/1997, anexo I.A, apartado 5.3' };
    if (e === 'si') add(`puerta_${o.id}`, 'ok', 'Puerta de ancho suficiente', con(t, r), op);
    else add(`puerta_${o.id}`, 'info', 'Comprobar el ancho de la puerta', con(t, r, e === 'no' && 'El escaneo no distingue si es exterior o interior.'), { ...op, solucion: 'Medir el paso libre con cinta métrica, con la puerta abierta.' });
  }

  // ---------- Muebles altos, cajas y orden ----------
  const altos = de(['estanteria', 'armario']).filter(o => o.conf >= 0.35);
  for (const o of altos) if (tope(o) >= 1.5 && base(o) < 0.4) add(`anclaje_${o.id}`, 'info', 'Mueble alto: comprobar que está anclado', `El mueble mide unos ${n2(tope(o))} m de alto ${margen}. Con la cámara no se ve si está fijado a la pared.`, { objeto: o.id, solucion: 'Si se mueve al empujarlo, fijarlo a la pared. Poner lo más pesado abajo.', producto: 'anclaje_mueble', norma: 'RD 486/1997, anexo I (estabilidad y solidez)' });
  const cajas = de(['caja', 'bolsa']).filter(claro);
  const encima = cajas.filter(o => base(o) >= 1.4 && altos.some(m => distPunto(planta(m), pos(o)) < 0.1 && base(o) > tope(m) - 0.2));
  encima.forEach((o, i) => add(`encima_${o.id}`, 'amb', 'Objetos encima de un mueble alto', `Hay una caja o un bulto encima de un mueble, a unos ${n2(base(o))} m del suelo: puede caerse y obliga a subirse a algo para cogerlo.`, { objeto: o.id, solucion: 'Bajarlo y guardarlo en un mueble bajo, con lo pesado abajo.', producto: i ? null : 'mueble_bajo', norma: 'RD 486/1997, anexos I y II', despues: [{ tipo: 'quita', objeto: o.id }] }));
  const suelo = cajas.filter(o => base(o) < 0.3 && !estorbo.has(o) && !P.some(p => p.mesa && distPunto(planta(p.mesa), pos(o)) === 0));
  if (suelo.length) add('orden', suelo.length >= 3 ? 'amb' : 'info', 'Cajas o bolsas en el suelo', `Hay ${suelo.length} ${suelo.length === 1 ? 'caja o bolsa' : 'cajas o bolsas'} en el suelo. No están en el paso, pero quitan sitio y pueden acabar estorbando.`, { objeto: suelo[0].id, solucion: 'Guardarlas en un mueble bajo o retirarlas.', producto: suelo.length >= 3 && !encima.length ? 'mueble_bajo' : null, norma: 'RD 486/1997, anexo II', despues: suelo.length >= 3 ? suelo.map(o => ({ tipo: 'quita', objeto: o.id })) : [] });
  const cama = de('cama').find(claro);
  if (cama) add('cama', 'info', 'Se trabaja en un dormitorio', casa ? 'Hay una cama en la habitación: cuesta más separar el trabajo del descanso.' : 'Hay una cama en la sala, algo poco habitual en una oficina: conviene confirmar que el lugar está bien indicado.', { objeto: cama.id, solucion: casa ? 'Si se puede, trabajar en otra habitación; si no, delimitar la zona de trabajo y recogerla al acabar.' : 'Si es una vivienda, marcar «casa» y repetir el análisis.', norma: casa ? 'Ley 10/2021, art. 16 (solo se evalúa la zona habilitada)' : '' });

  // ---------- Límites del escaneo ----------
  const dud = objs.filter(o => !entero(o));
  if (dud.length) add('dudosos', 'info', 'Objetos vistos solo en parte', `Objetos tapados o reconocidos con poca seguridad: ${dud.length}. Lo que dependa de ellos hay que confirmarlo.`, { solucion: 'Repetir la vuelta más despacio o revisarlos en la visita.' });
  add('no_visible', 'info', 'Lo que el escaneo no puede comprobar', 'La cámara no permite valorar la instalación eléctrica, los extintores, la luz de emergencia, la señalización, la temperatura, la humedad, la ventilación ni el ruido.', { solucion: casa ? 'Lo comprueba el servicio de prevención con el cuestionario o, si hace falta, con una visita.' : 'Lo comprueba el servicio de prevención en la visita.', norma: casa ? 'Ley 10/2021, art. 16' : 'RD 486/1997, anexos I, III y IV' });

  // ---------- Material y resumen ----------
  // los estores se cuentan por ventana y las mesas compartidas una vez; `opcional` = solo si la comprobación lo confirma
  const mat = new Map();
  for (const opc of [false, true]) for (const h of H) {
    if (!h.producto || sobran.has(h.puesto) || (h.nivel === 'info') !== opc) continue;
    const e = mat.get(h.producto) || { claves: new Set(), opcional: opc };
    if (e.opcional === opc) e.claves.add(h.producto === 'estor' || h.producto === 'mesa_regulable' || h.puesto === null ? h.objeto || h.id : h.puesto);
    mat.set(h.producto, e);
  }
  const material = [...mat].map(([id, e]) => ({ id, unidades: e.claves.size, ...(e.opcional ? { opcional: true } : {}) }));
  const n = k => H.filter(h => h.nivel === k).length, mal = n('mal'), amb = n('amb');
  const ciego = !P.some(p => p.mesa) || P.every(p => !p.silla && !p.pant.length);
  const veredicto = ciego ? 'incompleto' : mal ? 'no_apto' : amb ? 'mejoras' : 'apto';
  const texto = { incompleto: 'No se ha podido reconocer un puesto de trabajo completo, así que no hay datos suficientes para valorarlo.', no_apto: 'Hay deficiencias que no se corrigen solo con material: hay que cambiar el espacio, la distribución o el número de puestos.', mejoras: 'El espacio puede ser adecuado si se aplican las mejoras indicadas.', apto: 'No se han visto incumplimientos claros. Quedan por confirmar los puntos marcados para comprobar.' }[veredicto];
  return { hallazgos: H, resumen: { mal, amb, ok: n('ok'), info: n('info'), veredicto, texto: `${texto} El veredicto definitivo es del servicio de prevención.` }, material };
}
const nSilla = 'RD 488/1997, anexo 1.e · UNE-EN 1335';

// ---------- Lista de hallazgos en pantalla ----------
const CHIP = { mal: 'No cumple', amb: 'Mejorable', info: 'Comprobar', ok: 'Correcto' }, ORDEN = ['mal', 'amb', 'info', 'ok'];
const VER = { apto: ['ok', 'Apto'], mejoras: ['amb', 'Apto con mejoras'], no_apto: ['mal', 'No apto'], incompleto: ['info', 'Datos insuficientes'] };

// onSelecciona(idObjeto, hallazgo): para enfocar el objeto en el visor
export function pinta(el, analisis, { onSelecciona } = {}) {
  const c = (tag, cls, txt, ...hijos) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; n.append(...hijos.filter(Boolean)); return n; };
  const dato = (t, v) => v ? c('p', 'nor-dato', '', c('b', '', t), ' ', c('span', '', v)) : null;
  const prod = id => CATALOGO.find(p => p.id === id);
  const ficha = h => {
    const p = h.producto && prod(h.producto), n = c('article', `nor-h nor-${h.nivel}`, '', c('div', 'nor-cab', '', c('span', 'nor-chip', CHIP[h.nivel]), c('h4', '', h.titulo)), c('p', 'nor-txt', h.texto), dato('Solución:', h.solucion));
    n.dataset.id = h.id; if (h.objeto) n.dataset.objeto = h.objeto;
    if (p) n.append(c('div', 'nor-prod', '', c('b', '', p.nombre), c('span', '', p.claves)));
    if (h.norma) n.append(c('span', 'nor-norma', h.norma));
    if (h.objeto && onSelecciona) {
      const b = c('button', 'sec small nor-ver', 'Ver en 3D'); b.type = 'button';
      b.onclick = () => { el.querySelectorAll('.nor-sel').forEach(x => x.classList.remove('nor-sel')); n.classList.add('nor-sel'); onSelecciona(h.objeto, h); };
      n.append(b);
    }
    return n;
  };
  const R = analisis.resumen, [nv, et] = VER[R.veredicto], out = [];
  out.push(c('div', `nor-res nor-${nv}`, '', c('strong', '', et), c('p', '', R.texto), c('div', 'nor-cuenta', '', ...ORDEN.map(k => c('span', `nor-${k}`, '', c('b', '', String(R[k])), ' ', c('span', '', CHIP[k]))))));
  const grupos = [...new Set(analisis.hallazgos.map(h => h.puesto))].sort((x, y) => (x === null) - (y === null) || x - y);
  for (const g of grupos) {
    const hs = analisis.hallazgos.filter(h => h.puesto === g), s = c('section', 'nor-grupo', '', c('h3', '', g === null ? 'La sala' : `Puesto ${g}`));
    for (const k of ['mal', 'amb']) hs.filter(h => h.nivel === k).forEach(h => s.append(ficha(h)));
    for (const [k, t] of [['info', 'Por comprobar'], ['ok', 'Lo que está bien']]) {
      const x = hs.filter(h => h.nivel === k);
      if (x.length) s.append(c('details', 'nor-mas', '', c('summary', '', `${t} (${x.length})`), ...x.map(ficha)));
    }
    out.push(s);
  }
  if (analisis.material.length) out.push(c('section', 'nor-compra', '', c('h3', '', 'Material necesario'), c('ul', '', '', ...analisis.material.map(m => { const p = prod(m.id); return c('li', '', '', c('span', 'nor-ud', `${m.unidades} ×`), c('div', '', '', c('b', '', p.nombre), m.opcional && c('span', 'nor-opc', 'Solo si se confirma al comprobarlo'), c('span', 'nor-claves', p.claves), c('span', 'nor-norma', p.norma))); }))));
  el.classList.add('nor'); el.replaceChildren(...out);
}
