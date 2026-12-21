import { rosa } from './rosa.js';
// Criterios de decisión. Cada hallazgo: verde (ok), ámbar (lo corrige la empresa con medios
// o con un cambio sencillo) o rojo (no se corrige con material: visita, otro espacio o presencial).
// Valores de referencia: RD 488/1997 y guía técnica PVD (INSST), RD 486/1997 anexos III y IV.

const has = v => v !== undefined && v !== null && v !== '';
const no = v => v === 'no';

export function evaluate(a, m = {}) {
  const out = [];
  const add = (bloque, nivel, texto, empresa = '', trabajador = '', ref = '') =>
    out.push({ bloque, nivel, texto, empresa, trabajador, ref });

  const portatil = a.p_equipo === 'portatil' || a.p_equipo === 'portatil_monitor';

  // ---------- Espacio ----------
  if (no(a.e_espacio_silla)) add('Espacio', 'rojo', 'No hay espacio libre suficiente alrededor del puesto para moverse.', 'Valorar otro espacio en la vivienda o una visita técnica.', '', 'RD 486/1997, anexo I');
  if (no(a.e_exclusivo)) add('Espacio', 'ambar', 'La zona de trabajo se comparte con otros usos durante la jornada.', 'Acordar una zona habilitada en el acuerdo de trabajo a distancia.', 'Delimitar un espacio fijo para trabajar.', 'Ley 10/2021, art. 7');
  if (no(a.e_orden)) add('Espacio', 'ambar', 'Hay desorden o cables por el suelo en la zona de paso.', 'Facilitar canaletas o recogecables.', 'Ordenar la zona y recoger los cables.', 'RD 486/1997, anexo I');
  if (['dormitorio', 'cocina'].includes(a.e_tipo)) add('Espacio', 'info', `Se trabaja en ${a.e_tipo === 'cocina' ? 'la cocina' : 'un dormitorio'}: conviene vigilar la separación entre vida personal y trabajo.`, '', '', 'INSST, orientaciones teletrabajo');

  // Ventana
  if (a.e_ventana === 'delante') add('Iluminación', 'ambar', 'La ventana está delante del trabajador (detrás de la pantalla): produce deslumbramiento directo.', 'Facilitar cortina o estor regulable si no lo hay.', 'Girar la mesa para que la ventana quede a un lado (pantalla perpendicular a la ventana).', 'RD 488/1997, anexo 2.c');
  if (a.e_ventana === 'detras') add('Iluminación', 'ambar', 'La ventana está detrás del trabajador: se refleja en la pantalla.', 'Facilitar cortina o estor regulable si no lo hay.', 'Girar la mesa para que la ventana quede a un lado.', 'RD 488/1997, anexo 2.c');
  if (a.e_ventana === 'lateral') add('Iluminación', 'ok', 'La ventana queda a un lado de la pantalla.');
  if (a.e_ventana && a.e_ventana !== 'ninguna' && no(a.e_cortinas)) add('Iluminación', 'ambar', 'La ventana no tiene persiana ni cortina regulable.', 'Facilitar un estor o cortina regulable.', '', 'RD 488/1997, anexo 2.c');

  // ---------- Mesa ----------
  if (has(a.m_altura)) {
    const h = +a.m_altura;
    if (h >= 68 && h <= 78) add('Mesa', 'ok', `Altura de la mesa ${h} cm (recomendado 70–75 cm).`);
    else if (h >= 60 && h <= 85) add('Mesa', 'ambar', `Altura de la mesa ${h} cm, fuera de lo recomendado (70–75 cm).`, h > 75 ? 'Silla regulable y reposapiés para compensar la altura.' : 'Mesa de altura adecuada o elevador.', '', 'Guía técnica PVD');
    else add('Mesa', 'rojo', `La superficie de trabajo mide ${h} cm de alto: no es una mesa de trabajo.`, 'Facilitar una mesa de trabajo adecuada.', '', 'RD 488/1997, anexo 1.d');
  }
  if (has(a.m_ancho) && has(a.m_fondo)) {
    const w = +a.m_ancho, d = +a.m_fondo;
    if (w >= 120 && d >= 80) add('Mesa', 'ok', `Mesa de ${w} × ${d} cm.`);
    else if (w >= 80 && d >= 60) add('Mesa', 'ambar', `Mesa de ${w} × ${d} cm, por debajo de lo recomendado (120 × 80 cm).`, 'Facilitar una mesa de dimensiones suficientes o un monitor con brazo para ganar fondo.', '', 'Guía técnica PVD');
    else add('Mesa', 'rojo', `Mesa de ${w} × ${d} cm: no caben pantalla, teclado y documentos.`, 'Facilitar una mesa adecuada; si no cabe en la vivienda, valorar otra ubicación.', '', 'RD 488/1997, anexo 1.d');
  }
  if ((has(a.m_piernas_alto) && +a.m_piernas_alto < 65) || (has(a.m_piernas_ancho) && +a.m_piernas_ancho < 60))
    add('Mesa', 'ambar', 'El hueco para las piernas es insuficiente (mínimo 65 cm de alto y 60 cm de ancho).', 'Facilitar una mesa con hueco libre suficiente.', 'Retirar objetos de debajo de la mesa.', 'Guía técnica PVD');
  if (no(a.m_espacio_teclado) && !(m.rec && m.rec.arriba && m.rec.arriba.tecladoBorde !== undefined)) add('Mesa', 'ambar', 'No puede apoyar las manos delante del teclado (se recomiendan 10 cm).', '', 'Retirar el teclado hacia el fondo de la mesa.', 'RD 488/1997, anexo 1.c');
  if (no(a.m_cabe)) add('Mesa', 'ambar', 'La superficie de la mesa no es suficiente para pantalla, teclado, ratón y documentos.', 'Facilitar una mesa de dimensiones suficientes (recomendado 120 × 80 cm) o un brazo para el monitor.', '', 'RD 488/1997, anexo 1.d');
  if (no(a.m_piernas)) add('Mesa', 'ambar', 'No hay hueco suficiente para las piernas debajo de la mesa.', 'Facilitar una mesa con hueco libre (mínimo 65 cm de alto y 60 cm de ancho).', 'Retirar objetos de debajo de la mesa.', 'RD 488/1997, anexo 1.d');
  const glareDesk = m.glareDesk;
  if (glareDesk && glareDesk.glare) add('Mesa', 'ambar', 'Se detectan brillos en la superficie de la mesa: probablemente no es mate (a confirmar por el técnico con la imagen).', 'Facilitar un tapete de escritorio mate o una mesa de acabado mate.', '', 'RD 488/1997, anexo 1.d');
  else if (glareDesk) add('Mesa', 'ok', 'No se detectan brillos en la superficie de la mesa.');

  // ---------- Silla ----------
  const sillaMal = [];
  if (no(a.s_altura_reg)) sillaMal.push('altura regulable');
  if (no(a.s_respaldo_reg)) sillaMal.push('respaldo regulable');
  if (no(a.s_ruedas)) sillaMal.push('base estable de 5 apoyos');
  if (sillaMal.length) add('Silla', 'ambar', `La silla no cumple: ${sillaMal.join(', ')}.`, 'Facilitar una silla de trabajo ergonómica (UNE-EN 1335).', '', 'RD 488/1997, anexo 1.e');
  else if (a.s_altura_reg === 'si' && a.s_respaldo_reg === 'si') add('Silla', 'ok', 'Silla regulable en altura y respaldo.');
  if (no(a.s_lumbar)) add('Silla', 'info', 'La silla no tiene apoyo lumbar.', 'Valorar un cojín lumbar.');
  if (no(a.s_pies)) add('Silla', 'ambar', 'Con la silla a la altura correcta no se apoyan los pies en el suelo.', 'Facilitar un reposapiés.', '', 'RD 488/1997, anexo 1.e');

  // ---------- Pantalla ----------
  if (no(a.pa_orientable)) add('Pantalla', 'ambar', 'La pantalla no es orientable ni inclinable.', 'Facilitar un monitor regulable o un soporte.', '', 'RD 488/1997, anexo 1.b');
  if (no(a.pa_estable)) add('Pantalla', 'ambar', 'La imagen de la pantalla parpadea o no es estable.', 'Revisar o sustituir el equipo.', '', 'RD 488/1997, anexo 1.b');
  if (portatil && no(a.pa_teclado_ext)) add('Pantalla', 'ambar', 'Se usa el teclado del portátil: no es independiente de la pantalla.', 'Facilitar teclado externo.', '', 'RD 488/1997, anexo 1.c');
  if (portatil && no(a.pa_raton_ext)) add('Pantalla', 'ambar', 'No se usa ratón externo.', 'Facilitar ratón externo.');
  if (a.p_equipo === 'portatil' && no(a.pa_soporte)) add('Pantalla', 'ambar', 'El portátil está sin elevar: la pantalla queda demasiado baja.', 'Facilitar soporte elevador o monitor externo.', '', 'Guía técnica PVD');
  if (a.pa_altura === 'muy') add('Pantalla', 'ambar', 'La pantalla queda muy por debajo de los ojos: obliga a flexionar el cuello.', 'Facilitar soporte o monitor regulable.', 'Subir la pantalla hasta que el borde superior quede a la altura de los ojos.', 'Guía técnica PVD');
  if (a.pa_altura === 'encima') add('Pantalla', 'ambar', 'La pantalla queda por encima de los ojos.', '', 'Bajar la pantalla o subir la silla (con reposapiés si hace falta).', 'Guía técnica PVD');
  if (has(a.pa_dist)) {
    const dcm = +a.pa_dist;
    if (dcm >= 40) add('Pantalla', 'ok', `Distancia a la pantalla ${Math.round(dcm)} cm (mínimo 40 cm).`);
    else add('Pantalla', 'ambar', `Pantalla a ${Math.round(dcm)} cm de los ojos, menos de los 40 cm recomendados.`, 'Si la mesa no tiene fondo suficiente, facilitar mesa o brazo para el monitor.', 'Alejar la pantalla a más de 40 cm.', 'Guía técnica PVD');
  }
  if (m.face && m.face.backlight) add('Iluminación', 'ambar', 'La webcam detecta una fuente de luz fuerte detrás del trabajador: probable reflejo en la pantalla.', 'Facilitar estor si es una ventana.', 'Recolocar el puesto o la lámpara.', 'RD 488/1997, anexo 2.c');
  if (m.glareScreen && m.glareScreen.glare) add('Pantalla', 'ambar', 'La foto de la pantalla apagada muestra reflejos.', 'Facilitar estor o filtro antirreflejos como último recurso.', 'Reorientar la pantalla respecto a la ventana y las lámparas.', 'RD 488/1997, anexo 2.c');
  else if (m.glareScreen) add('Pantalla', 'ok', 'Sin reflejos apreciables en la pantalla.');

  // ---------- Vista desde la silla (recorrido) ----------
  const vista = m.vista;
  if (vista && vista.gazeTop !== undefined && !(m.posture && m.posture.gazeTop !== undefined)) {
    if (vista.gazeTop < -5) add('Pantalla', 'ambar', `El borde superior de la pantalla queda por encima de los ojos (${-vista.gazeTop}°).`, '', 'Bajar la pantalla o subir la silla.', 'Guía técnica PVD');
    else if (vista.gazeTop > 25) add('Pantalla', 'ambar', `El borde superior de la pantalla queda ${vista.gazeTop}° por debajo de los ojos: obliga a bajar la cabeza.`, portatil ? 'Facilitar soporte elevador o monitor externo.' : 'Facilitar soporte o monitor regulable.', 'Subir la pantalla.', 'Guía técnica PVD');
    else add('Pantalla', 'ok', `Borde superior de la pantalla ${vista.gazeTop}° bajo la horizontal de los ojos.`);
  }
  if (vista && vista.ventanaDelante) add('Iluminación', 'ambar', 'Hay una fuente de luz intensa delante del trabajador (probable ventana detrás de la pantalla): deslumbramiento.', 'Facilitar estor o cortina regulable.', 'Girar la mesa para que la ventana quede a un lado.', 'RD 488/1997, anexo 2.c');
  if (state_silla(m)) add('Silla', 'info', `Silla reconocida: ${m.silla.tipoTexto} (detección automática, a confirmar por el técnico).`);
  if (a.s_reposabrazos === 'si' && no(a.s_reposabrazos_reg)) add('Silla', 'info', 'Los reposabrazos no son regulables.');
  if (!(m.rec && m.rec.arriba && m.rec.arriba.tecladoBorde !== undefined) && a.m_teclado_cm !== undefined) add('Mesa', a.m_teclado_cm >= 10 ? 'ok' : 'ambar', `Teclado a ${a.m_teclado_cm} cm del borde de la mesa (recomendado ≥ 10 cm, dato del trabajador).`, '', a.m_teclado_cm >= 10 ? '' : 'Retirar el teclado hacia el fondo de la mesa.', 'RD 488/1997, anexo 1.c');
  if (m.rec && m.rec.arriba && m.rec.arriba.tecladoBorde !== undefined) add('Mesa', m.rec.arriba.tecladoBorde >= 10 ? 'ok' : 'ambar', `Teclado a ${m.rec.arriba.tecladoBorde} cm del borde de la mesa (recomendado ≥ 10 cm).`, '', m.rec.arriba.tecladoBorde >= 10 ? '' : 'Retirar el teclado hacia el fondo de la mesa.', 'RD 488/1997, anexo 1.c');

  // ---------- Postura (foto lateral) ----------
  const p = m.posture;
  if (p && p.ok) {
    if (p.rodilla < 75) add('Postura', 'ambar', `Rodillas muy flexionadas (${Math.round(p.rodilla)}°): el asiento está bajo.`, '', 'Subir el asiento hasta que las rodillas queden a unos 90°.', 'ROSA: altura del asiento');
    else if (p.rodilla > 115) add('Postura', 'ambar', `Rodillas muy abiertas (${Math.round(p.rodilla)}°): el asiento está alto o los pies no apoyan.`, 'Reposapiés si hace falta.', 'Bajar el asiento o usar reposapiés.', 'ROSA: altura del asiento');
    else add('Postura', 'ok', `Ángulo de rodillas ${Math.round(p.rodilla)}° (ideal cerca de 90°).`);
    if (p.codo < 75 || p.codo > 125) add('Postura', 'ambar', `Ángulo del codo ${Math.round(p.codo)}°: los antebrazos no quedan apoyados a la altura de la mesa.`, '', 'Ajustar la altura de la silla para que los codos queden a 90°.', 'ROSA: reposabrazos y teclado');
    else add('Postura', 'ok', `Ángulo de codo ${Math.round(p.codo)}°.`);
    if (p.cuello > 25) add('Postura', 'ambar', `Cabeza adelantada o cuello flexionado (${Math.round(p.cuello)}°).`, 'Soporte o monitor regulable si la pantalla está baja.', 'Subir la pantalla y acercar la silla a la mesa.', 'ROSA: monitor');
    else add('Postura', 'ok', `Cuello alineado (${Math.round(p.cuello)}°).`);
    if (p.tronco < -10) add('Postura', 'ambar', `Tronco inclinado hacia delante (${Math.round(-p.tronco)}°), sin apoyo en el respaldo.`, '', 'Apoyar la espalda en el respaldo y acercar la silla.', 'ROSA: respaldo');
    if (has(p.gazeTop)) {
      if (p.gazeTop < -5) add('Postura', 'ambar', `El borde superior de la pantalla queda por encima de los ojos (${Math.round(-p.gazeTop)}°).`, '', 'Bajar la pantalla.', 'Guía técnica PVD');
      else if (p.gazeTop > 30) add('Postura', 'ambar', `El borde superior de la pantalla queda ${Math.round(p.gazeTop)}° por debajo de los ojos.`, 'Soporte o monitor regulable.', 'Subir la pantalla.', 'Guía técnica PVD');
      else add('Postura', 'ok', `Borde superior de la pantalla ${Math.round(p.gazeTop)}° por debajo de la horizontal de los ojos.`);
    }
  }

  // ---------- Iluminación ----------
  const luxes = [a.i_lux_m, a.i_lux_t].filter(has).map(Number);
  if (luxes.length) {
    const minLux = Math.min(...luxes);
    if (minLux >= 500) add('Iluminación', 'ok', `Nivel de iluminación ${Math.round(minLux)} lux (recomendado ≥ 500 lux).`);
    else if (minLux >= 200) add('Iluminación', 'ambar', `Iluminación insuficiente: ${Math.round(minLux)} lux (recomendado ≥ 500 lux).`, 'Facilitar lámpara de mesa (flexo) orientada a los documentos, no a la pantalla.', 'Encender la luz general además de la natural.', 'RD 486/1997, anexo IV');
    else add('Iluminación', 'ambar', `Iluminación muy baja: ${Math.round(minLux)} lux.`, 'Facilitar flexo y valorar luz general adicional.', 'Trabajar cerca de una fuente de luz natural lateral.', 'RD 486/1997, anexo IV');
  }
  if (no(a.i_artificial)) add('Iluminación', 'ambar', 'No hay iluminación general en la estancia.', 'Valorar lámpara de pie de luz indirecta.', '', 'RD 488/1997, anexo 2.b');
  if (a.i_deslumbra === 'si') add('Iluminación', 'ambar', 'El trabajador nota deslumbramientos.', 'Estor o cortina regulable.', 'Reorientar el puesto.', 'RD 488/1997, anexo 2.c');

  // ---------- Ruido ----------
  if (has(a.r_laeq)) {
    const L = +a.r_laeq;
    if (L <= 55) add('Ruido', 'ok', `Ruido medido ${L.toFixed(0)} dB(A) (recomendado ≤ 55 dB(A)).`);
    else if (L <= 65) add('Ruido', 'ambar', `Ruido medido ${L.toFixed(0)} dB(A), por encima de 55 dB(A).`, 'Facilitar auriculares con cancelación de ruido.', 'Cerrar puertas y ventanas en las tareas de concentración.', 'Guía técnica PVD');
    else add('Ruido', a.r_molesta >= 4 || a.r_llamadas === 'si' ? 'rojo' : 'ambar', `Ruido medido ${L.toFixed(0)} dB(A): muy elevado para tareas de concentración.`, 'Auriculares con cancelación y, si persiste, valorar otra ubicación o trabajo presencial.', '', 'RD 488/1997, anexo 2.d');
  }
  if (a.r_llamadas === 'si' && !(has(a.r_laeq) && +a.r_laeq > 55)) add('Ruido', 'ambar', 'El ruido impide hacer llamadas con normalidad.', 'Facilitar auriculares con micrófono y cancelación de ruido.');

  // ---------- Térmico ----------
  if (has(a.t_temp)) {
    const T = +a.t_temp;
    if (T < 17 || T > 27) add('Ambiente térmico', 'ambar', `Temperatura de ${T} °C, fuera del rango 17–27 °C.`, T < 17 ? (a.t_calef === 'si' ? '' : 'Compensar el gasto o facilitar calefactor.') : (a.t_aire === 'si' ? '' : 'Compensar el gasto o facilitar ventilador/climatizador.'), T < 17 ? 'Usar la calefacción en horario de trabajo.' : 'Ventilar en las horas frescas y usar persianas.', 'RD 486/1997, anexo III');
    else add('Ambiente térmico', 'ok', `Temperatura de ${T} °C (rango 17–27 °C).`);
  }
  if (has(a.t_hum)) {
    const H = +a.t_hum;
    if (H < 30 || H > 70) add('Ambiente térmico', 'ambar', `Humedad relativa del ${H} %, fuera del rango 30–70 %.`, H < 30 ? 'Valorar humidificador.' : 'Valorar deshumidificador.', 'Ventilar la estancia.', 'RD 486/1997, anexo III');
  }
  if (a.t_inv === 'frio' && no(a.t_calef)) add('Ambiente térmico', 'ambar', 'Pasa frío en invierno y la estancia no tiene calefacción.', 'Facilitar calefactor o compensar el gasto (art. 12 Ley 10/2021).', '', 'RD 486/1997, anexo III');
  if (a.t_ver === 'calor' && no(a.t_aire)) add('Ambiente térmico', 'ambar', 'Pasa calor en verano y no tiene climatización.', 'Facilitar ventilador o climatizador, o compensar el gasto.', 'Usar persianas en las horas de sol.', 'RD 486/1997, anexo III');
  if (no(a.t_ventila)) add('Ambiente térmico', 'info', 'La estancia no se puede ventilar con ventana.');

  // ---------- Seguridad ----------
  if (no(a.sg_instal)) add('Seguridad', 'rojo', 'La instalación eléctrica presenta deficiencias.', 'No iniciar el teletrabajo en ese espacio hasta revisar la instalación.', '', 'RD 842/2002 (REBT)');
  if (no(a.sg_enchufes)) add('Seguridad', 'ambar', 'Faltan enchufes y se usan regletas encadenadas.', 'Facilitar una regleta homologada con protección.', 'No conectar regletas entre sí.', 'RD 842/2002 (REBT)');
  if (no(a.sg_paso)) add('Seguridad', 'ambar', 'El camino hasta la salida no está libre.', '', 'Dejar libre el recorrido de salida.', 'Ley 31/1995, art. 20');
  if (no(a.sg_luz_paso)) add('Seguridad', 'info', 'Pasillos o escaleras con poca iluminación.');
  if (no(a.sg_detector)) add('Seguridad', 'info', 'Se recomienda un detector de humo.');

  // ---------- Organización ----------
  if (a.o_interrup === 'continuas') add('Organización', 'rojo', 'Interrupciones continuas: no es posible trabajar con normalidad en este espacio.', 'Valorar otro horario, otra ubicación o trabajo presencial.', '', 'Ley 31/1995, art. 15');
  else if (a.o_interrup === 'frecuentes') add('Organización', 'ambar', 'Interrupciones frecuentes durante la jornada.', 'Revisar horario y flexibilidad.', 'Pactar con la familia franjas sin interrupciones.');
  if (a.o_cargo_horario === 'si') add('Organización', 'ambar', 'Tiene que atender a personas a su cargo mientras trabaja.', 'Revisar medidas de conciliación y flexibilidad horaria.', '', 'Ley 10/2021');
  const dp = [a.o_dp1, a.o_dp2].filter(has).map(Number);
  if (dp.length === 2 && dp[0] + dp[1] >= 8) add('Organización', 'ambar', 'Doble presencia alta (trabajo y cargas domésticas a la vez).', 'Valorar flexibilidad horaria; ampliar evaluación psicosocial.', '', 'CoPsoQ-istas21');
  if (no(a.o_desconexion)) add('Organización', 'ambar', 'No puede desconectar al acabar la jornada.', 'Aplicar la política de desconexión digital.', '', 'Ley 10/2021, art. 18');
  if (no(a.o_pausas)) add('Organización', 'ambar', 'No hace pausas durante la jornada.', 'Informar sobre pausas.', 'Hacer pausas breves (p. ej. 5–10 min cada hora).', 'RD 488/1997, art. 3.4');
  if (+a.o_aislamiento >= 4) add('Organización', 'info', 'Sensación de aislamiento elevada.', 'Reforzar la comunicación con el equipo.');

  // Método ROSA (cámara + respuestas por voz)
  if (m.voz) {
    const R = rosa(a, m.voz, m);
    const t = `Método ROSA: puntuación ${R.final}.`;
    if (R.final >= 5) add('Ergonomía (ROSA)', 'rojo', t + ' Nivel de actuación: hay que modificar el puesto.', 'Revisar silla y periféricos según el detalle ROSA.', '', 'NTP 1173 (INSST)');
    else if (R.final >= 3) add('Ergonomía (ROSA)', 'ambar', t + ' Riesgo bajo-moderado, mejorable.', '', '', 'NTP 1173 (INSST)');
    else add('Ergonomía (ROSA)', 'ok', t + ' Riesgo bajo.', '', '', 'NTP 1173 (INSST)');
    const v = m.voz;
    if (v.pies === 'no') add('Ergonomía (ROSA)', 'ambar', 'No apoya los pies en el suelo.', 'Facilitar reposapiés.', 'Usar un reposapiés o bajar el asiento.', 'RD 488/1997, anexo 1.e');
    if (v.telefono === 'hombro') add('Ergonomía (ROSA)', 'ambar', 'Sujeta el teléfono con el hombro.', 'Facilitar auriculares.', 'Usar auriculares o manos libres.', 'NTP 1173');
    if (v.documentos === 'sin_atril') add('Ergonomía (ROSA)', 'info', 'Trabaja con documentos sobre la mesa, sin atril.', 'Facilitar atril o portadocumentos.', '', 'RD 488/1997, anexo 1.d');
    if (v.munecas === 'dobladas') add('Ergonomía (ROSA)', 'ambar', 'Dobla las muñecas al teclear.', '', 'Apoyar los antebrazos y llevar las muñecas rectas; bajar el teclado si hace falta.', 'NTP 1173');
    if (v.raton === 'lejos') add('Ergonomía (ROSA)', 'info', 'Tiene que estirar el brazo para usar el ratón.', '', 'Acercar el ratón junto al teclado.', 'NTP 1173');
    if (v.girar === 'si') add('Ergonomía (ROSA)', 'ambar', 'Gira la cabeza para mirar la pantalla.', '', 'Colocar la pantalla justo delante.', 'RD 488/1997, anexo 1.b');
    if (v.respaldo && v.respaldo !== 'ok') add('Ergonomía (ROSA)', 'ambar', 'No trabaja bien apoyado en el respaldo.', '', 'Sentarse al fondo, apoyado en el respaldo; regular el apoyo lumbar.', 'RD 488/1997, anexo 1.e');
  }
  // Medidas automáticas que no se han podido obtener: las valora el técnico
  const falta = [['m_altura', 'altura de la mesa'], ['pa_dist', 'distancia a la pantalla'], ['m_espacio_teclado', 'espacio delante del teclado'], ['s_ruedas', 'tipo de silla'], ['i_lux_m', 'luz sobre la mesa'], ['r_laeq', 'ruido de fondo']]
    .filter(([k]) => a[k] === undefined || a[k] === null || a[k] === '').map(([, t]) => t);
  if (falta.length) add('Datos', 'info', `No se ha podido medir con la cámara: ${falta.join(', ')}. Lo valora el técnico (videollamada o visita, art. 16 Ley 10/2021).`, '', '', '');
  return out;
}

export function verdict(items, a = {}) {
  const answered = Object.keys(a).filter(k => k !== 'consent').length;
  if (answered < 15) return { code: 'incompleto', label: 'Datos insuficientes', text: 'Faltan demasiadas respuestas o mediciones para valorar el puesto.' };
  const rojos = items.filter(i => i.nivel === 'rojo').length;
  const ambar = items.filter(i => i.nivel === 'ambar').length;
  if (rojos) return { code: 'no_apto', label: 'No apto', text: 'El puesto tiene deficiencias que no se corrigen solo con material. Se propone visita técnica con consentimiento, otro espacio o trabajo presencial.' };
  if (ambar) return { code: 'mejoras', label: 'Apto con mejoras', text: 'El puesto es apto si se aplican las medidas indicadas. La empresa debe facilitar los medios (arts. 11 y 12 de la Ley 10/2021).' };
  return { code: 'apto', label: 'Apto', text: 'El puesto cumple los criterios evaluados.' };
}

// Material que debe proveer la empresa, sin duplicados
export function companyList(items) {
  return [...new Set(items.filter(i => (i.nivel === 'ambar' || i.nivel === 'rojo') && i.empresa).map(i => i.empresa))];
}

function state_silla(m) { return m && m.silla && m.silla.tipoTexto; }
