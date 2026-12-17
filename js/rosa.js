// Método ROSA (Rapid Office Strain Assessment; Sonne, Villalta y Andrews, 2012; NTP 1173 del INSST).
// Combina lo medido con la cámara (silla, pantalla) con lo que el trabajador responde por voz.
// Puntuación final 1–10; ≥ 5 = nivel de actuación (hay que cambiar el puesto).
// Tablas A–D según Sonne et al. (2012). Revisar contra las tablas de la NTP 1173 antes del piloto.

const TA = [ // filas: altura + profundidad (2–8); columnas: reposabrazos + respaldo (2–9)
  [2, 2, 3, 4, 5, 6, 7, 8],
  [2, 2, 3, 4, 5, 6, 7, 8],
  [3, 3, 3, 4, 5, 6, 7, 8],
  [4, 4, 4, 4, 5, 6, 7, 8],
  [5, 5, 5, 5, 6, 7, 8, 9],
  [6, 6, 6, 7, 7, 8, 8, 9],
  [7, 7, 7, 8, 8, 9, 9, 9]
];
const TB = [ // filas: teléfono (0–6); columnas: pantalla (0–7)
  [1, 1, 1, 2, 3, 4, 5, 6],
  [1, 1, 2, 2, 3, 4, 5, 6],
  [1, 2, 2, 3, 3, 4, 6, 7],
  [2, 2, 3, 3, 4, 5, 6, 8],
  [3, 3, 4, 4, 5, 6, 7, 8],
  [4, 4, 5, 5, 6, 7, 8, 9],
  [5, 5, 6, 7, 8, 8, 9, 9]
];
const TC = [ // filas: ratón (0–7); columnas: teclado (0–7)
  [1, 1, 1, 2, 3, 4, 5, 6],
  [1, 1, 2, 3, 4, 5, 6, 7],
  [1, 2, 2, 3, 4, 5, 6, 7],
  [2, 3, 3, 3, 5, 6, 7, 8],
  [3, 4, 4, 5, 5, 6, 7, 8],
  [4, 5, 5, 6, 6, 7, 8, 9],
  [5, 6, 6, 7, 7, 8, 8, 9],
  [6, 7, 7, 8, 8, 9, 9, 9]
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Tabla D (periféricos y pantalla): coincide con el mayor de B y C salvo en valores bajos
const TD = (b, c) => Math.max(b, c);

// Duración (Tabla F): +1 si > 4 h/día o > 1 h seguida; −1 si < 1 h/día o < 30 min seguidos; 0 si no.
export function duracion(h, seg) {
  if ((h ?? 0) > 4 || seg === 'mas1h') return 1;
  if ((h !== null && h !== undefined && h < 1) || seg === 'menos30') return -1;
  return 0;
}

// a = respuestas del cuestionario y datos de cámara; v = respuestas por voz; m = medidas
export function rosa(a = {}, v = {}, m = {}) {
  const falta = [];
  const d = duracion(v.horas ?? a.p_horas, v.seguido);
  const det = {};

  // A-1 Altura del asiento
  let a1 = v.pies === 'no' ? 3 : v.rodillas === 'altas' || v.rodillas === 'bajas' ? 2 : v.rodillas === 'igual' || v.pies === 'si' ? 1 : (falta.push('altura del asiento'), 1);
  if (a.m_piernas === 'no') a1 += 1;
  if (a.s_altura_reg === 'no') a1 += 1;
  // A-2 Profundidad
  let a2 = v.profundidad === 'largo' || v.profundidad === 'corto' ? 2 : (v.profundidad ? 1 : (falta.push('profundidad del asiento'), 1));
  if (a.s_ruedas === 'no') a2 += 1; // sillas no de oficina: profundidad no regulable
  // A-3 Reposabrazos (sin reposabrazos: 2, NTP 1173)
  let a3 = a.s_reposabrazos === 'no' ? 2 : v.codos === 'altos' || v.codos === 'sin_apoyo' ? 2 : (v.codos ? 1 : (falta.push('reposabrazos'), 1));
  if (a.s_reposabrazos === 'si' && a.s_reposabrazos_reg === 'no') a3 += 1;
  // A-4 Respaldo
  let a4 = v.respaldo && v.respaldo !== 'ok' ? 2 : a.s_lumbar === 'no' ? 2 : (v.respaldo ? 1 : (falta.push('respaldo'), 1));
  if (v.codos === 'altos') a4 += 1; // superficie de trabajo demasiado alta (hombros encogidos)
  if (a.s_respaldo_reg === 'no') a4 += 1;
  const sA = TA[clamp(a1 + a2, 2, 8) - 2][clamp(a3 + a4, 2, 9) - 2];
  const silla = clamp(sA + d, 1, 10);
  Object.assign(det, { a1, a2, a3, a4, tablaA: sA, silla });

  // B-1 Teléfono
  const tel = v.telefono;
  let b1 = tel === 'no_usa' ? 0 : tel === 'manos_libres' ? 1 : tel === 'hombro' ? 1 + 2 + 1 : tel === 'mano' ? 1 + 1 : (falta.push('teléfono'), 1);
  if (tel !== 'no_usa') b1 = clamp(b1 + d, 0, 6);
  // B-2 Pantalla (ángulo del borde superior respecto a los ojos medido en la toma 2; distancia de la toma 1)
  const g = m.vista && m.vista.gazeTop;
  let b2 = g === undefined || g === null ? (falta.push('altura de la pantalla'), 1) : g < -5 ? 3 : g > 30 ? 2 : 1;
  if (a.pa_dist > 75) b2 += 1;
  if (v.girar === 'si') b2 += 1;
  if (v.reflejos === 'si' || (m.vista && m.vista.ventanaDelante)) b2 += 1;
  if (v.documentos === 'sin_atril') b2 += 1;
  b2 = clamp(b2 + d, 0, 7);
  const sB = TB[b1][b2];
  // C-1 Ratón
  let c1 = v.raton === 'lejos' ? 2 : (v.raton ? 1 : (falta.push('ratón'), 1));
  if (a.pa_raton_ext === 'no') c1 += 1; // panel táctil del portátil: agarre en pinza
  c1 = clamp(c1 + d, 0, 7);
  // C-2 Teclado
  let c2 = v.munecas === 'dobladas' ? 2 : (v.munecas ? 1 : (falta.push('teclado'), 1));
  if (v.codos === 'altos') c2 += 1;
  if (a.pa_teclado_ext === 'no') c2 += 1; // teclado del portátil: no regulable
  c2 = clamp(c2 + d, 0, 7);
  const sC = TC[c1][c2];
  const perif = TD(sB, sC);
  Object.assign(det, { b1, b2, tablaB: sB, c1, c2, tablaC: sC, perifericos: perif, duracion: d });

  const final = Math.max(silla, perif);
  return { final, nivel: final >= 5 ? 'actuacion' : final >= 3 ? 'mejorable' : 'bajo', det, falta, completo: falta.length <= 1 };
}
