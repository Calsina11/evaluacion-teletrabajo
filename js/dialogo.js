// Preguntas habladas durante el recorrido: la web pregunta en voz alta, escucha, interpreta la
// respuesta y solo repregunta lo que falte. Si no entiende tras dos intentos, salen botones.
// Recoge lo que el método ROSA (NTP 1173) necesita y no se ve en la cámara, y las molestias
// musculoesqueléticas (basado en el Cuestionario Nórdico).
import * as I from './interpreta.js';
import { speak, Listener, transcribe, preloadAsr } from './voz.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ZONA_BTN = [['cuello', 'Cuello'], ['hombros', 'Hombros'], ['dorsal', 'Espalda alta'], ['lumbar', 'Zona lumbar'], ['codos', 'Codos'], ['munecas', 'Muñecas o manos'], ['caderas', 'Caderas'], ['rodillas', 'Rodillas'], ['pies', 'Tobillos o pies'], ['cabeza', 'Cabeza'], ['ojos', 'Ojos']];
const H_ZONAS = { cuello: 'cuello', hombros: 'hombros', dorsal: 'dorsal', lumbar: 'lumbar', espalda: 'lumbar', codos: 'munecas', munecas: 'munecas', caderas: 'piernas', rodillas: 'piernas', pies: 'piernas' };

// ---------- Bloques de preguntas ----------
// parse(texto) → valor o null; botones para contestar tocando; di(valor) → confirmación hablada.
export const BLOQUES = {
  // Mientras prepara la primera toma
  jornada: [
    { id: 'horas', texto: '¿Cuántas horas al día trabajas con el ordenador?', parse: I.horas, botones: [[0.5, 'Menos de 1 h'], [2.5, '1 a 4 h'], [6, '4 a 7 h'], [8, '8 h o más']], di: v => `${String(v).replace('.', ',')} horas` },
    { id: 'seguido', texto: '¿Y cuánto tiempo sueles estar seguido, sin levantarte?', parse: I.seguido, botones: [['menos30', 'Menos de media hora'], ['30a60', 'Entre media hora y una hora'], ['mas1h', 'Más de una hora']], di: v => ({ menos30: 'menos de media hora', '30a60': 'entre media hora y una hora', mas1h: 'más de una hora' })[v] },
    { id: 'telefono', texto: 'Cuando hablas por teléfono o en videollamada, ¿cómo lo haces? ¿Con auriculares, con el móvil en la mano, sujetándolo con el hombro…?', parse: t => I.opcion(t, I.OPC.telefono), botones: [['manos_libres', 'Auriculares o manos libres'], ['mano', 'Con la mano'], ['hombro', 'Sujeto con el hombro'], ['no_usa', 'Casi no llamo']], di: v => ({ manos_libres: 'con auriculares o manos libres', mano: 'con el móvil en la mano', hombro: 'sujetándolo con el hombro', no_usa: 'casi no llamas' })[v] }
  ],
  // Sentado en su silla, después de la toma 2
  sentado: [
    { id: 'pies', texto: 'Ahora que estás sentado como trabajas: ¿apoyas los pies planos en el suelo?', parse: I.siNo, botones: [['si', 'Sí'], ['no', 'No']], di: v => v === 'si' ? 'apoyas los pies' : 'no apoyas los pies' },
    { id: 'rodillas', texto: 'Las rodillas, ¿te quedan más altas que la cadera, más bajas, o a la misma altura?', parse: t => I.opcion(t, [['altas', /(mas altas|por encima|arriba|altas)/], ['bajas', /(mas bajas|por debajo|abajo|bajas|colgando)/], ['igual', /(igual|misma|parecid|recto|noventa|90)/]]), botones: [['altas', 'Más altas'], ['igual', 'Igual'], ['bajas', 'Más bajas']], di: v => ({ altas: 'rodillas más altas que la cadera', bajas: 'rodillas más bajas que la cadera', igual: 'rodillas a la altura de la cadera' })[v] },
    { id: 'profundidad', texto: 'Échate hacia atrás en el asiento. Entre el borde de la silla y la parte de atrás de tus rodillas, ¿cuánto espacio queda? ¿Unos tres dedos, más, o menos?', parse: t => I.opcion(t, I.OPC.profundidad), botones: [['largo', 'Menos de 3 dedos'], ['ok', 'Unos 3 dedos'], ['corto', 'Más de 3 dedos']], di: v => ({ largo: 'menos de tres dedos', ok: 'unos tres dedos', corto: 'más de tres dedos' })[v] },
    { id: 'codos', texto: 'Con las manos en el teclado, ¿apoyas los codos en los reposabrazos con los hombros relajados?', parse: t => I.opcion(t, I.OPC.codos), botones: [['ok', 'Sí, relajados'], ['altos', 'Subo los hombros'], ['sin_apoyo', 'No los apoyo']], di: v => ({ ok: 'codos apoyados y hombros relajados', altos: 'subes los hombros', sin_apoyo: 'no apoyas los codos' })[v] },
    { id: 'respaldo', texto: '¿Trabajas apoyado en el respaldo, con la zona baja de la espalda bien sujeta?', parse: t => I.opcion(t, I.OPC.respaldo), botones: [['ok', 'Sí'], ['sin_lumbar', 'No me sujeta la zona baja'], ['adelante', 'Voy inclinado hacia delante'], ['reclinado', 'Muy echado hacia atrás']], di: v => ({ ok: 'apoyado en el respaldo', sin_lumbar: 'el respaldo no te sujeta la zona baja', adelante: 'trabajas inclinado hacia delante', reclinado: 'trabajas muy echado hacia atrás' })[v] },
    { id: 'munecas', texto: 'Al escribir, ¿doblas las muñecas hacia arriba o las llevas rectas?', parse: t => I.opcion(t, I.OPC.munecas), botones: [['ok', 'Rectas'], ['dobladas', 'Dobladas hacia arriba']], di: v => v === 'ok' ? 'muñecas rectas' : 'muñecas dobladas' },
    { id: 'raton', texto: '¿El ratón te queda al lado del teclado, o tienes que estirar el brazo para cogerlo?', parse: t => I.opcion(t, I.OPC.raton), botones: [['ok', 'Al lado'], ['lejos', 'Tengo que estirarme']], di: v => v === 'ok' ? 'ratón al lado del teclado' : 'tienes que estirarte para el ratón' },
    { id: 'girar', texto: 'Para mirar la pantalla, ¿tienes que girar la cabeza hacia un lado?', parse: t => I.opcion(t, I.OPC.girar), botones: [['no', 'No, la tengo de frente'], ['si', 'Sí, la giro']], di: v => v === 'si' ? 'giras la cabeza' : 'pantalla de frente' },
    { id: 'reflejos', texto: '¿Ves reflejos o brillos en la pantalla?', parse: I.siNo, botones: [['no', 'No'], ['si', 'Sí']], di: v => v === 'si' ? 'hay reflejos' : 'sin reflejos' },
    { id: 'documentos', texto: '¿Trabajas a menudo con papeles mientras usas el ordenador? Si es así, ¿dónde los pones?', parse: t => I.siNo(t) === 'no' ? 'no' : I.opcion(t, [['atril', /(atril|soporte|porta ?documentos)/], ['sin_atril', /(mesa|encima|al lado|plano|delante|teclado|en las piernas|\bsi\b)/], ['no', /(\bno\b|casi no|nunca|poco)/]]), botones: [['no', 'No uso papeles'], ['sin_atril', 'Sí, sobre la mesa'], ['atril', 'Sí, en un atril']], di: v => ({ no: 'no usas papeles', sin_atril: 'papeles sobre la mesa', atril: 'papeles en un atril' })[v] }
  ]
};

// ---------- Interfaz y ejecución ----------
export class Dialogo {
  constructor(root, { onStart, onEnd } = {}) {
    this.root = root; this.onStart = onStart; this.onEnd = onEnd;
    this.listener = null; this.cancelado = false;
  }
  async abrir() {
    preloadAsr().then(() => this.asrOk = true).catch(e => { console.warn('Sin reconocimiento de voz', e); this.asrOk = false; });
    try { this.listener = new Listener(); await this.listener.open(); } catch (e) { console.warn('Sin micrófono para la voz', e); this.listener = null; }
  }
  cerrar() { this.listener && this.listener.close(); this.listener = null; }

  pinta({ pregunta, estado = '', oido = '', botones = [], multi = false }) {
    this.root.hidden = false;
    this.root.innerHTML = `
      <div class="dlg-q">🗣️ ${esc(pregunta)}</div>
      <div class="dlg-est">${estado}</div>
      ${oido ? `<div class="dlg-oido">He oído: «${esc(oido)}»</div>` : ''}
      <div class="dlg-btns">${botones.map(([v, l], i) => `<button type="button" class="sec small${this.sel && this.sel.has(v) ? ' on' : ''}" data-i="${i}">${esc(l)}</button>`).join('')}${multi && botones.length ? '<button type="button" class="small" data-ok>Listo</button>' : ''}</div>`;
    this.root.querySelectorAll('.dlg-btns [data-i]').forEach(b => b.onclick = () => {
      const v = botones[+b.dataset.i][0];
      if (!multi) return this.btn && this.btn(v);
      if (v === 'ninguna') return this.btn && this.btn([]);
      this.sel.has(v) ? this.sel.delete(v) : this.sel.add(v); b.classList.toggle('on', this.sel.has(v));
    });
    const ok = this.root.querySelector('[data-ok]'); if (ok) ok.onclick = () => this.btn && this.btn([...this.sel]);
  }

  // Una pregunta: hasta 2 intentos de voz y luego solo botones. Los botones están siempre visibles.
  async pregunta(texto, parse, botones, { multi = false, intentos = 2 } = {}) {
    this.sel = new Set();
    const porBoton = new Promise(res => { this.btn = v => res({ boton: true, v }); });
    let ultimo = '';
    this.pinta({ pregunta: texto, botones, multi });
    const ok = v => v !== null && v !== undefined;
    for (let i = 0; i < intentos && this.listener; i++) {
      const s = await Promise.race([speak(i ? 'Perdona, no te he entendido. ' + texto : texto).then(() => null), porBoton]);
      if (s && s.boton) return s.v;
      const r = await Promise.race([this.escucha(texto, botones, multi), porBoton]);
      if (r && r.boton) return r.v;
      if (r && r.texto) { ultimo = r.texto; const v = parse(r.texto); if (ok(v)) return v; }
    }
    if (!this.listener) { const s = await Promise.race([speak(texto).then(() => null), porBoton]); if (s) return s.v; }
    this.pinta({ pregunta: texto, estado: this.listener ? 'Toca la respuesta:' : '', oido: ultimo, botones, multi });
    return (await porBoton).v;
  }

  async escucha(texto, botones, multi) {
    this.pinta({ pregunta: texto, estado: '<span class="mic">🎙️</span> Te escucho…', botones, multi });
    const lvl = this.root.querySelector('.mic');
    const audio = await this.listener.listen({ onLevel: l => { if (lvl) lvl.style.opacity = 0.35 + l * 0.65; } });
    if (!audio || this.asrOk === false) return null;
    this.pinta({ pregunta: texto, estado: '⏳ Entendiendo…', botones, multi });
    try { return { texto: await transcribe(audio) }; } catch (e) { console.warn(e); return null; }
  }

  async confirmar(frase) {
    this.pinta({ pregunta: 'Entendido: ' + frase, estado: '' });
    await speak('Entendido: ' + frase + '.');
    if (!this.listener) return true;
    // ventana corta para decir "no" y corregir
    const audio = await this.listener.listen({ waitMs: 1800, maxMs: 4000, silenceMs: 800 });
    if (!audio) return true;
    try { return I.siNo(await transcribe(audio)) !== 'no'; } catch { return true; }
  }

  // Ejecuta un bloque de preguntas y guarda en dest[id]
  async bloque(lista, dest) {
    this.onStart && this.onStart();
    for (const q of lista) {
      if (this.cancelado) break;
      for (let intento = 0; intento < 2; intento++) {
        const v = await this.pregunta(q.texto, q.parse, q.botones);
        dest[q.id] = v;
        if (await this.confirmar(q.di(v))) break;
      }
    }
    this.root.hidden = true;
    this.onEnd && this.onEnd();
  }

  // Molestias musculoesqueléticas (Nórdico): zonas → intensidad y frecuencia de cada una → impedimento
  async dolor(dest) {
    this.onStart && this.onStart();
    const out = { zonas: {}, impide: null };
    let z = await this.pregunta('Para terminar, unas preguntas sobre tu salud. Solo las verá el servicio médico, nunca la empresa. En los últimos meses, ¿te ha dolido alguna parte del cuerpo? Dime cuáles.',
      t => { const r = I.zonas(t); return r.ninguna ? [] : (r.zonas.length ? r.zonas : null); },
      [['ninguna', 'Ninguna'], ...ZONA_BTN], { multi: true });
    if (z.includes('espalda')) {
      const p = await this.pregunta('¿La parte alta de la espalda o la baja?', t => I.opcion(t, [['ambas', /(las dos|ambas|toda)/], ['dorsal', /(alta|arriba|dorsal)/], ['lumbar', /(baja|abajo|lumbar|rinones)/]]), [['dorsal', 'Alta'], ['lumbar', 'Baja'], ['ambas', 'Las dos']]);
      z = z.filter(x => x !== 'espalda').concat(p === 'ambas' ? ['dorsal', 'lumbar'] : [p]);
    }
    z = [...new Set(z)].slice(0, 5);
    for (const zona of z) {
      const nom = I.ZONAS[zona];
      let int = null, frec = null;
      for (let intento = 0; intento < 2; intento++) {
        const r = await this.pregunta(`Sobre ${nom}: ¿cuánto te duele, de 0 a 10, y cada cuánto?`,
          t => { int = I.intensidad(t) ?? int; frec = I.frecuencia(t) ?? frec; return int ? true : null; },
          [[2, '0–3 poco'], [5, '4–6 moderado'], [8, '7–10 mucho']]);
        if (r !== true) int = { valor: r, fuente: 'boton' };
        if (!frec) frec = await this.pregunta('¿Y con qué frecuencia?', I.frecuencia, [['diario', 'Casi todos los días'], ['semanal', 'Varias veces por semana'], ['ocasional', 'De vez en cuando']]);
        if (await this.confirmar(`${nom}, ${I.intTexto(int.valor)}, ${I.FRECS[frec]}`)) break;
        int = null; frec = null;
      }
      out.zonas[zona] = { intensidad: int.valor, frecuencia: frec };
    }
    if (z.length) out.impide = await this.pregunta('¿Alguna vez esas molestias te han impedido trabajar o has tenido que tomar algo para el dolor?', I.siNo, [['si', 'Sí'], ['no', 'No']]);
    Object.assign(dest, out);
    this.root.hidden = true;
    this.onEnd && this.onEnd();
    return out;
  }
}

// Pasa las respuestas de dolor a los campos del cuestionario de salud
export function dolorACampos(d, a) {
  const zs = Object.keys(d.zonas || {});
  const hz = [...new Set(zs.map(z => H_ZONAS[z]).filter(Boolean))];
  a.h_zonas = zs.length ? (hz.length ? hz : []) : ['ninguna'];
  if (d.impide) a.h_impide = d.impide;
  const vis = [];
  if (zs.includes('cabeza')) vis.push('cabeza');
  if (zs.includes('ojos')) vis.push('pesadez');
  if (vis.length) a.h_visual = vis;
  a.h_voz = true;
}
