// Planos esquemáticos del puesto generados con las medidas (no es un escaneo 3D).
// Vista en planta (desde arriba) y vista lateral, a escala, con cotas y colores:
// verde = cumple, naranja = mejorable, rojo = no cumple, gris discontinuo = sin medir.
// Los números (①…⑤) enlazan cada elemento con los problemas listados en el informe.

const C = { ok: '#16a34a', amb: '#d97706', mal: '#dc2626', nd: '#94a3b8', tinta: '#1f2937', mesa: '#c08a4b', vent: '#38bdf8', pers: '#f59e0b' };
const num = n => '①②③④⑤⑥'[n - 1];
const t = (x, y, s, { c = C.tinta, size = 11, anchor = 'middle', w = 600 } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${c}" text-anchor="${anchor}" font-family="system-ui,sans-serif">${s}</text>`;
const cota = (x1, y1, x2, y2, c) => {
  const a = Math.atan2(y2 - y1, x2 - x1), s = 5;
  const tip = (x, y, d) => `<path d="M${x} ${y} L${x - s * Math.cos(d - .5)} ${y - s * Math.sin(d - .5)} L${x - s * Math.cos(d + .5)} ${y - s * Math.sin(d + .5)}Z" fill="${c}"/>`;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1.6"/>${tip(x2, y2, a)}${tip(x1, y1, a + Math.PI)}`;
};
const marca = (x, y, n) => `<circle cx="${x}" cy="${y}" r="8" fill="#1e3a8a"/>${t(x, y + 4, n, { c: '#fff', size: 10 })}`;

export function datosPlano(a = {}, m = {}) {
  const rec = m.rec || {};
  const g = m.vista && m.vista.gazeTop;
  const d = {
    mesa: a.m_altura ?? null,
    ancho: a.m_ancho ?? null, fondo: a.m_fondo ?? null,
    teclado: rec.arriba && rec.arriba.tecladoBorde !== undefined ? rec.arriba.tecladoBorde : (a.m_teclado_cm ?? null),
    dist: a.pa_dist ?? null,
    gaze: g ?? null,
    asiento: a.s_asiento_alt ?? null,
    ventanas: (m.ventana && m.ventana.ventanas || []).filter(v => v.angulo !== null),
    ventanaRespuesta: !(m.ventana && m.ventana.ventanas && m.ventana.ventanas.some(v => v.angulo !== null)) ? a.e_ventana : null,
    silla: m.silla && m.silla.tipoTexto, ruedas: a.s_ruedas, reposabrazos: a.s_reposabrazos,
    portatil: a.p_equipo === 'portatil', monitor: a.p_equipo === 'portatil_monitor' || a.p_equipo === 'sobremesa',
    pies: m.voz && m.voz.pies
  };
  d.col = {
    mesa: d.mesa === null ? C.nd : d.mesa >= 70 && d.mesa <= 75 ? C.ok : C.amb,
    teclado: d.teclado === null ? C.nd : d.teclado >= 10 ? C.ok : C.mal,
    dist: d.dist === null ? C.nd : d.dist >= 40 ? C.ok : C.mal,
    gaze: d.gaze === null ? C.nd : d.gaze >= -5 && d.gaze <= 25 ? C.ok : C.amb,
    silla: d.ruedas === 'si' ? C.ok : d.ruedas === 'no' ? C.mal : C.nd
  };
  return d;
}

// Vista en planta. 1 unidad = 1 cm; la persona mira hacia arriba (hacia la pantalla).
export function planta(d) {
  const W = d.ancho || 120, F = d.fondo || 70, medido = !!(d.ancho && d.fondo);
  const cx = 200, edge = 205; // borde frontal de la mesa (y), centro x
  const x0 = cx - W / 2, y0 = edge - F;
  const eyeY = edge + 15; // ojos ~15 cm por detrás del borde
  const scrY = d.dist !== null ? Math.max(y0 + 4, eyeY - d.dist) : y0 + 20;
  const kbY = d.teclado !== null ? edge - d.teclado : edge - 15;
  let s = '';
  // ventanas (en su dirección real respecto a la línea de visión)
  const R = 165;
  const vents = d.ventanas.length ? d.ventanas : d.ventanaRespuesta && d.ventanaRespuesta !== 'ninguna' ? [{ angulo: { lateral: -90, delante: 0, detras: 180 }[d.ventanaRespuesta], anchura: 40, posicion: d.ventanaRespuesta, respuesta: true }] : [];
  for (const v of vents) {
    const half = Math.min(60, (v.anchura || 30) / 2), a1 = (v.angulo - half - 90) * Math.PI / 180, a2 = (v.angulo + half - 90) * Math.PI / 180;
    const p1 = [cx + R * Math.cos(a1), eyeY + R * Math.sin(a1)], p2 = [cx + R * Math.cos(a2), eyeY + R * Math.sin(a2)];
    const col = v.posicion === 'lateral' ? C.ok : C.amb;
    s += `<path d="M${p1[0]} ${p1[1]} A${R} ${R} 0 0 1 ${p2[0]} ${p2[1]}" stroke="${C.vent}" stroke-width="9" fill="none"/>`;
    const am = (v.angulo - 90) * Math.PI / 180, lx = cx + (R + 22) * Math.cos(am), ly = eyeY + (R + 22) * Math.sin(am);
    s += `<line x1="${cx}" y1="${eyeY}" x2="${cx + (R - 6) * Math.cos(am)}" y2="${eyeY + (R - 6) * Math.sin(am)}" stroke="${col}" stroke-dasharray="4 4"/>`;
    s += t(lx, ly, `Ventana${v.respuesta ? ' (según respuesta)' : ` ${Math.abs(v.angulo)}°`}`, { c: col, size: 10 }) + marca(lx, ly + 13, '③');
  }
  // mesa
  s += `<rect x="${x0}" y="${y0}" width="${W}" height="${F}" fill="${C.mesa}" fill-opacity=".35" stroke="${medido ? C.tinta : C.nd}" stroke-width="1.5" ${medido ? '' : 'stroke-dasharray="5 4"'}/>`;
  s += t(x0 + 4, y0 + 12, medido ? `Mesa ${W} × ${F} cm` : 'Mesa (tamaño no medido)', { anchor: 'start', size: 10, c: medido ? C.tinta : C.nd });
  s += marca(x0 - 12, y0 + F / 2, '①');
  // pantalla
  const sw = d.portatil ? 32 : 55;
  s += `<rect x="${cx - sw / 2}" y="${scrY - 4}" width="${sw}" height="5" fill="#1e3a8a"/>` + marca(cx + sw / 2 + 12, scrY - 2, '②');
  // teclado
  s += `<rect x="${cx - 22}" y="${kbY - 14}" width="44" height="14" rx="2" fill="#334155" ${d.teclado === null ? 'fill-opacity=".4"' : ''}/>`;
  // cota teclado–borde
  if (d.teclado !== null) s += cota(cx - 34, edge, cx - 34, kbY, d.col.teclado) + t(cx - 40, (edge + kbY) / 2 + 4, `${d.teclado} cm`, { c: d.col.teclado, anchor: 'end' });
  // persona y línea de visión
  s += `<ellipse cx="${cx}" cy="${eyeY + 14}" rx="22" ry="11" fill="${C.pers}" fill-opacity=".5"/><circle cx="${cx}" cy="${eyeY + 6}" r="9" fill="${C.pers}" stroke="${C.tinta}"/>`;
  s += `<line x1="${cx}" y1="${eyeY}" x2="${cx}" y2="${scrY}" stroke="${d.col.dist}" stroke-dasharray="3 3"/>`;
  if (d.dist !== null) s += cota(cx + 40, eyeY, cx + 40, scrY, d.col.dist) + t(cx + 46, (eyeY + scrY) / 2 + 4, `${d.dist} cm`, { c: d.col.dist, anchor: 'start' });
  // silla
  s += `<rect x="${cx - 24}" y="${eyeY + 22}" width="48" height="34" rx="8" fill="none" stroke="${d.col.silla}" stroke-width="2"/>` + marca(cx + 36, eyeY + 40, '④');
  if (d.ruedas === 'si') for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5 - Math.PI / 2; s += `<circle cx="${cx + 30 * Math.cos(a)}" cy="${eyeY + 39 + 22 * Math.sin(a)}" r="3" fill="${C.tinta}"/>`; }
  // borde de la mesa
  s += `<line x1="${x0}" y1="${edge}" x2="${x0 + W}" y2="${edge}" stroke="#a16207" stroke-width="2.5"/>`;
  return `<svg viewBox="0 0 400 440" xmlns="http://www.w3.org/2000/svg" class="plano">${t(200, 16, 'Vista desde arriba', { size: 13 })}${s}</svg>`;
}

// Vista lateral. Escala 1 unidad = 1 cm, suelo en y = 300.
export function lateral(d) {
  const F = 300, k = 1.6; // cm → px vertical/horizontal
  const y = h => F - h * k;
  const mesa = d.mesa ?? 72, asiento = d.asiento ?? 46;
  const ojo = asiento + 75; // altura de los ojos sentado (≈ 75 cm sobre el asiento, adulto medio)
  const xOjo = 120, dist = d.dist ?? 55;
  const xScr = xOjo + dist * k;
  const topScr = d.gaze !== null ? ojo - dist * Math.tan(d.gaze * Math.PI / 180) : ojo - 5;
  const xEdge = xOjo + 15 * k;
  let s = `<line x1="0" y1="${F}" x2="400" y2="${F}" stroke="#64748b" stroke-width="2"/>`;
  // mesa
  s += `<rect x="${xEdge}" y="${y(mesa)}" width="${80 * k}" height="5" fill="${C.mesa}" stroke="${d.mesa === null ? C.nd : C.tinta}" ${d.mesa === null ? 'stroke-dasharray="4 3"' : ''}/>`;
  s += `<line x1="${xEdge + 70 * k}" y1="${y(mesa) + 5}" x2="${xEdge + 70 * k}" y2="${F}" stroke="${C.mesa}" stroke-width="5"/>`;
  s += cota(xEdge + 70 * k + 14, F, xEdge + 70 * k + 14, y(mesa) + 3, d.col.mesa) + t(xEdge + 70 * k + 20, (F + y(mesa)) / 2, d.mesa === null ? 'sin medir' : `${d.mesa} cm`, { c: d.col.mesa, anchor: 'start' }) + marca(xEdge + 70 * k - 14, y(mesa) - 12, '①');
  // pantalla
  const hScr = d.portatil ? 22 : 32;
  s += `<rect x="${xScr}" y="${y(topScr)}" width="4" height="${hScr * k}" fill="#1e3a8a"/>`;
  if (!d.portatil) s += `<line x1="${xScr + 2}" y1="${y(topScr) + hScr * k}" x2="${xScr + 2}" y2="${y(mesa)}" stroke="#64748b" stroke-width="3"/>`;
  s += marca(xScr + 16, y(topScr) + 8, '②');
  // silla y persona
  const silla = d.col.silla, hip = [xOjo - 10, y(asiento) - 8], knee = [xOjo + 30 * k, y(asiento) - 8], foot = [knee[0] + 4, F - 2];
  s += `<rect x="${xOjo - 34}" y="${y(asiento)}" width="${42 * k}" height="5" fill="${silla}" ${d.asiento === null ? 'fill-opacity=".5"' : ''}/><line x1="${xOjo - 32}" y1="${y(asiento)}" x2="${xOjo - 40}" y2="${y(asiento + 45)}" stroke="${silla}" stroke-width="5"/><line x1="${xOjo}" y1="${y(asiento) + 5}" x2="${xOjo}" y2="${F - 8}" stroke="${silla}" stroke-width="3"/>`;
  if (d.ruedas === 'si') s += `<circle cx="${xOjo - 18}" cy="${F - 4}" r="4" fill="${C.tinta}"/><circle cx="${xOjo + 18}" cy="${F - 4}" r="4" fill="${C.tinta}"/>`;
  s += marca(xOjo - 46, y(asiento + 20), '④');
  const sh = [xOjo - 18, y(ojo - 20)];
  s += `<g stroke="#334155" stroke-width="6" stroke-linecap="round" fill="none"><line x1="${hip[0]}" y1="${hip[1]}" x2="${sh[0]}" y2="${sh[1]}"/><line x1="${hip[0]}" y1="${hip[1]}" x2="${knee[0]}" y2="${knee[1]}"/><line x1="${knee[0]}" y1="${knee[1]}" x2="${foot[0]}" y2="${d.pies === 'no' ? foot[1] - 14 : foot[1]}"/><line x1="${sh[0]}" y1="${sh[1] + 6}" x2="${sh[0] + 14}" y2="${y(mesa) - 30}"/><line x1="${sh[0] + 14}" y1="${y(mesa) - 30}" x2="${xEdge + 30}" y2="${y(mesa) - 4}"/></g>`;
  s += `<circle cx="${xOjo - 8}" cy="${y(ojo) - 4}" r="12" fill="${C.pers}" stroke="${C.tinta}" stroke-width="2"/>`;
  s += marca(xOjo - 30, y(ojo) - 18, '⑤');
  // línea de visión al borde superior y horizontal
  s += `<line x1="${xOjo}" y1="${y(ojo)}" x2="${xScr}" y2="${y(ojo)}" stroke="#94a3b8" stroke-dasharray="3 3"/>`;
  s += `<line x1="${xOjo}" y1="${y(ojo)}" x2="${xScr}" y2="${y(topScr)}" stroke="${d.col.gaze}" stroke-width="2"/>`;
  s += t((xOjo + xScr) / 2 + 20, Math.min(y(ojo), y(topScr)) - 8, d.gaze === null ? 'ángulo sin medir' : `${Math.abs(d.gaze)}° ${d.gaze >= 0 ? 'hacia abajo' : 'hacia arriba'}`, { c: d.col.gaze });
  s += cota(xOjo, y(ojo) + 26, xScr, y(ojo) + 26, d.col.dist) + t((xOjo + xScr) / 2, y(ojo) + 40, d.dist === null ? 'distancia sin medir' : `${d.dist} cm`, { c: d.col.dist });
  if (d.pies === 'no') s += t(foot[0] + 6, F - 18, 'pies sin apoyar', { c: C.amb, anchor: 'start', size: 10 });
  return `<svg viewBox="0 0 400 320" xmlns="http://www.w3.org/2000/svg" class="plano">${t(200, 16, 'Vista lateral', { size: 13 })}${s}${d.asiento === null ? t(395, 312, 'Altura del asiento estimada (sin medir)', { c: C.nd, anchor: 'end', size: 9, w: 400 }) : ''}</svg>`;
}

export const LEYENDA = [['①', 'Mesa y teclado', ['Mesa']], ['②', 'Pantalla', ['Pantalla']], ['③', 'Ventanas y luz', ['Iluminación']], ['④', 'Silla', ['Silla']], ['⑤', 'Postura y uso del puesto', ['Postura', 'Ergonomía (ROSA)']]];
