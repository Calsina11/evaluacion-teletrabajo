// Interpretación de respuestas habladas (texto transcrito) a datos concretos.
// Reglas y diccionarios de expresiones habituales en castellano: se queda con lo que sirve
// (zona, intensidad, frecuencia, sí/no, horas…) e ignora el resto de lo que se cuente.
// Funciona igual en el navegador y en Node (para las pruebas).

// Idioma de las respuestas: en català se pasan antes las palabras habituales a su equivalente en
// castellano, y así sirven las mismas reglas.
let idioma = 'es';
export function setIdioma(l) { idioma = l; }

const CA = [
  [/ no ho se | no se pas | ni idea /g, ' no se '], [/ es clar | clar que si /g, ' claro '], [/ d acord | dacord /g, ' vale '],
  [/ no em fa mal /g, ' no me duele '], [/ em fa mal /g, ' me duele '], [/ fa mal /g, ' duele '], [/ estic be /g, ' estoy bien '], [/ tot be /g, ' todo bien '],
  [/ mal de cap /g, ' cabeza '], [/ (el|al|del|de|i) cap /g, ' $1 cabeza '], [/ cap lloc | enlloc /g, ' ningun sitio '], [/ cap /g, ' ninguna '],
  [/ gens /g, ' nada '], [/ res /g, ' nada '], [/ mai /g, ' nunca '], [/ tampoc /g, ' tampoco '], [/ clar /g, ' claro '],
  [/ colls? /g, ' cuello '], [/ clatell /g, ' nuca '], [/ cervicals /g, ' cervicales '], [/ espatll(a|es) /g, ' hombros '], [/ esquena /g, ' espalda '],
  [/ part de dalt /g, ' parte alta '], [/ de dalt /g, ' de arriba '], [/ dalt /g, ' arriba '], [/ part de baix /g, ' parte baja '], [/ de baix /g, ' de abajo '], [/ baixa? /g, ' baja '],
  [/ ronyons /g, ' rinones '], [/ lumbars /g, ' lumbares '], [/ colzes? /g, ' codos '], [/ canells? /g, ' munecas '], [/ mans | ma /g, ' manos '], [/ dits /g, ' dedos '],
  [/ malucs? /g, ' caderas '], [/ cuixes? /g, ' muslos '], [/ genolls? /g, ' rodillas '], [/ turmells? /g, ' tobillos '], [/ peus? /g, ' pies '], [/ cames? /g, ' piernas '], [/ ulls? /g, ' ojos '],
  [/ zero /g, ' cero '], [/ u /g, ' uno '], [/ quatre /g, ' cuatro '], [/ cinc /g, ' cinco '], [/ sis /g, ' seis '], [/ set /g, ' siete '], [/ vuit /g, ' ocho '], [/ nou /g, ' nueve '], [/ deu /g, ' diez '], [/ onze /g, ' once '], [/ dotze /g, ' doce '],
  [/ i mitja /g, ' y media '], [/ mitja hora /g, ' media hora '], [/ un parell d hores /g, ' un par de horas '], [/ hores /g, ' horas '], [/ minuts /g, ' minutos '],
  [/ tota la jornada /g, ' toda la jornada '], [/ tot el dia /g, ' todo el dia '], [/ tot el temps /g, ' todo el tiempo '], [/ sempre /g, ' siempre '],
  [/ (gairebe|quasi) (cada dia|tots els dies) /g, ' casi todos los dias '], [/ tots els dies /g, ' todos los dias '], [/ sovint /g, ' a menudo '], [/ molts dies /g, ' muchos dias '],
  [/ (de|a|algunes) vegades /g, ' a veces '], [/ de tant en tant /g, ' de vez en cuando '], [/ poques vegades /g, ' pocas veces '], [/ rarament /g, ' raramente '],
  [/ (cops|vegades) (a|per) (la )?setmana /g, ' veces a la semana '], [/ setmana /g, ' semana '], [/ dies /g, ' dias '],
  [/ moltissim /g, ' muchisimo '], [/ molt /g, ' mucho '], [/ bastant /g, ' bastante '], [/ una mica /g, ' un poco '], [/ poc /g, ' poco '], [/ lleu /g, ' leve '], [/ fort /g, ' fuerte '], [/ insuportable /g, ' insoportable '],
  [/ no m aixeco /g, ' no me levanto '], [/ tot el mati /g, ' toda la manana '], [/ tota la tarda /g, ' toda la tarde '], [/ hores i hores /g, ' horas y horas '], [/ moltes hores /g, ' muchas horas '], [/ cada poc /g, ' cada poco '],
  [/ auriculars /g, ' auriculares '], [/ mans lliures /g, ' manos libres '], [/ altaveu /g, ' altavoz '], [/ videotrucada /g, ' videollamada '], [/ amb la manos /g, ' con la mano '], [/ a la manos /g, ' en la mano '], [/ l (agafo|aguanto) /g, ' lo cojo '], [/ (gairebe|quasi) no /g, ' casi no '],
  [/ un pam /g, ' un palmo '], [/ un puny /g, ' un puno '], [/ molt d espai /g, ' bastante espacio '], [/ menys /g, ' menos '], [/ mes de /g, ' mas de '], [/ em toca /g, ' me toca '], [/ em frega /g, ' me roza '], [/ just /g, ' justo '], [/ be /g, ' bien '], [/ correcte /g, ' correcto '],
  [/ (pujo|pugen) /g, ' subo '], [/ alts /g, ' altos '], [/ no (els )?(recolzo|suporto) /g, ' no apoyo '], [/ a l aire /g, ' al aire '], [/ penjant /g, ' colgando '], [/ no hi arriben /g, ' no llegan '], [/ recolzats /g, ' apoyados '], [/ relaxats /g, ' relajados '], [/ comodes? /g, ' comodo '], [/ sense /g, ' sin '],
  [/ cap endavant /g, ' hacia delante '], [/ endavant /g, ' delante '], [/ inclinat /g, ' inclinado '], [/ no m hi recolzo /g, ' no me apoyo '], [/ molt enrere /g, ' muy hacia atras '], [/ estirat /g, ' tumbado '], [/ reclinat /g, ' reclinado '], [/ no m (aguanta|agafa) /g, ' no me sujeta '], [/ no (en )?te /g, ' no tiene '], [/ recolzat /g, ' apoyado '], [/ dret /g, ' recto '],
  [/ lluny /g, ' lejos '], [/ m estiro /g, ' estiro '], [/ al costat /g, ' al lado '], [/ a prop /g, ' cerca '], [/ a la dreta /g, ' a la derecha '], [/ a l esquerra /g, ' a la izquierda '],
  [/ (doblegade?s|doblegats|doblades|plegades) /g, ' dobladas '], [/ cap amunt /g, ' hacia arriba '], [/ rectes /g, ' rectas '], [/ planes /g, ' planas '], [/ recolzades /g, ' apoyadas '],
  [/ i /g, ' y '], [/ per /g, ' por '], [/ amb /g, ' con ']
];

export function norm(t) {
  let s = ' ' + String(t || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:"()«»'’·]/g, ' ')
    .replace(/\s+/g, ' ').trim() + ' ';
  if (idioma === 'ca') {
    // dos pasadas: los reemplazos consumen el espacio de alrededor
    for (const [re, r] of CA) { s = s.replace(re, r).replace(re, r); }
    s = s.replace(/\s+/g, ' ');
  }
  return s;
}

const NUM = { cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
const NUMW = Object.keys(NUM).join('|');
const numVal = w => /^\d+([.,]\d+)?$/.test(w) ? parseFloat(w.replace(',', '.')) : NUM[w];
const has = (t, re) => re.test(t);

// ---------------- Sí / No ----------------
export function siNo(text) {
  const t = norm(text);
  if (has(t, / (no lo se|no se|ni idea|no estoy segur[oa]|depende) /)) return null;
  if (has(t, /^ (no|nunca|nada|para nada|que va|tampoco|jamas|ninguno|ninguna)\b/)) return 'no';
  if (has(t, /^ (si|claro|vale|correcto|exacto|eso es|afirmativo|por supuesto|efectivamente|sip|ok|okey|bueno si|pues si)\b/)) return 'si';
  if (has(t, / (si|claro|correcto|exacto|eso es) /) && !has(t, / no /)) return 'si';
  if (has(t, / (no|nunca|tampoco) /) && !has(t, / si /)) return 'no';
  return null;
}

// ---------------- Zonas del cuerpo (Cuestionario Nórdico + visuales) ----------------
export const ZONAS = {
  cuello: 'el cuello', hombros: 'los hombros', dorsal: 'la espalda alta', lumbar: 'la zona lumbar',
  codos: 'los codos', munecas: 'las muñecas o manos', caderas: 'las caderas o muslos',
  rodillas: 'las rodillas', pies: 'los tobillos o pies', cabeza: 'la cabeza', ojos: 'los ojos', espalda: 'la espalda'
};
const ZRE = [
  ['cuello', /(cuello|nuca|cervical(es)?|cervicales)/],
  ['hombros', /(hombros?|hombre o|trapecios?)/],
  ['dorsal', /(espalda[a-z ]{0,25}(alta|arriba)|espalda (alta|de arriba)|parte (alta|de arriba) de la espalda|dorsal(es)?|omoplatos?|escapulas?|entre los hombros)/],
  ['lumbar', /(espalda[a-z ]{0,25}(baja|abajo)|lumbar(es)?|lumbago|riñones|rinones|espalda (baja|de abajo)|parte (baja|de abajo) de la espalda|zona baja|cintura|ciatica|ciatico|baja espalda)/],
  ['codos', /(codos?|epicondilitis)/],
  ['munecas', /(mun[iey]+cas?|munecas?|manos?|dedos|tunel carpiano|antebrazos?)/],
  ['caderas', /(caderas?|muslos?|gluteos?|culo)/],
  ['rodillas', /(rodillas?)/],
  ['pies', /(tobillos?|pies|pie|piernas?|gemelos)/],
  ['cabeza', /(cabeza|migrañas?|migranas?|jaqueca)/],
  ['ojos', /(ojos|vista|ojo)/]
];
// Devuelve {zonas: [...], ninguna: bool, ambigua: 'espalda' si dijo solo "espalda"}
export function zonas(text) {
  const t = norm(text);
  if (has(t, / (nada|ninguna|ninguno|ningun sitio|no me duele|estoy bien|todo bien|no tengo) /) && !ZRE.some(([, re]) => re.test(t.replace(/no me duele (el|la|los|las) \w+/g, '')))) return { zonas: [], ninguna: true };
  const out = [];
  // separa en trozos para poder detectar negaciones locales ("no, el cuello no")
  const parts = t.split(/ (pero|y|ademas|tambien|e) /);
  for (const p of parts) {
    for (const [z, re] of ZRE) {
      const m = p.match(re);
      if (!m) continue;
      const before = p.slice(Math.max(0, m.index - 22), m.index);
      const after = p.slice(m.index + m[0].length, m.index + m[0].length + 6);
      if (/\b(no|ni)\b[^,]*$/.test(before) && !/\b(no|ni) (solo|solamente)\b/.test(before)) continue;
      if (/^ no\b/.test(after)) continue;
      if (!out.includes(z)) out.push(z);
    }
  }
  let ambigua = null;
  if (/espalda/.test(t) && !out.includes('dorsal') && !out.includes('lumbar')) { out.push('espalda'); ambigua = 'espalda'; }
  return { zonas: out, ninguna: false, ambigua };
}

// ---------------- Intensidad (0–10) ----------------
const INT_WORDS = [
  [9, /(insoportable|horrible|fatal|me mata|me muero|muchisimo|un monton|brutal|no puedo mas|terrible|fortisimo)/],
  [7, /(mucho|fuerte|bastante fuerte|intenso|me duele un monton|muy molesto)/],
  [5, /(bastante|regular|moderado|normal|considerable|medio|a ratos fuerte)/],
  [3, /(algo|un poco|poquito|leve|ligero|suave|molestia|molestias|poca cosa|no mucho|tampoco mucho)/],
  [0, /(nada|nulo)/]
];
export function intensidad(text) {
  const t = norm(text);
  // "un 7", "7 de 10", "siete sobre diez", "entre 5 y 6"
  let m = t.match(new RegExp(`entre (\\d+|${NUMW}) y (\\d+|${NUMW})`));
  if (m) { const a = numVal(m[1]), b = numVal(m[2]); if (a <= 10 && b <= 10) return { valor: (a + b) / 2, fuente: 'numero' }; }
  m = t.match(new RegExp(`(?:^| )(\\d+(?:[.,]\\d+)?|${NUMW})(?: (?:de|sobre) (?:10|diez))?(?= )`, 'g'));
  if (m) {
    const vals = m.map(x => numVal(x.trim().split(' ')[0])).filter(v => v !== undefined && v >= 0 && v <= 10);
    // "un dolor" usa "un" como artículo: solo vale si hay más de una palabra numérica o es una cifra
    const real = m.filter(x => /\d/.test(x) || !/^ ?(un|una|uno)$/.test(x.trim().split(' ')[0]));
    if (real.length && vals.length) return { valor: numVal(real[real.length - 1].trim().split(' ')[0]), fuente: 'numero' };
  }
  if (/(tampoco (mucho|tanto)|no (es )?(mucho|tanto|muy)|no me duele (mucho|tanto)|poca cosa)/.test(t)) return { valor: 3, fuente: 'palabra' };
  const neg = false;
  for (const [v, re] of INT_WORDS) if (re.test(t)) return { valor: neg && v >= 5 ? 3 : v, fuente: 'palabra' };
  return null;
}
export const intTexto = v => v >= 8 ? 'mucho' : v >= 6 ? 'bastante' : v >= 4 ? 'moderado' : v > 0 ? 'poco' : 'nada';

// ---------------- Frecuencia ----------------
export const FRECS = { diario: 'casi todos los días', semanal: 'varias veces por semana', ocasional: 'de vez en cuando', nunca: 'nunca' };
export function frecuencia(text) {
  const t = norm(text);
  if (/(todos los dias|cada dia|a diario|diariamente|siempre|constantemente|continuamente|todo el rato|todo el dia|casi siempre|casi todos los dias|cada jornada|todas las tardes|todas las mananas|todas las noches)/.test(t)) return 'diario';
  if (/(varias veces (a|por|en) (la )?semana|(dos|tres|cuatro|2|3|4) (veces|dias) (a|por|en) (la )?semana|bastantes dias|muchos dias|a menudo|frecuentemente|con frecuencia|la mitad de los dias|cada dos dias|dia si dia no|bastante a menudo)/.test(t)) return 'semanal';
  if (/(de vez en cuando|a veces|alguna vez|algunas veces|pocas veces|rara vez|raramente|algun dia|ocasionalmente|de tanto en tanto|una vez (a|al|por) (la )?(semana|mes)|cuando (trabajo|estoy) mucho|depende del dia|solo algunos dias|no mucho)/.test(t)) return 'ocasional';
  if (/(nunca|jamas|ningun dia)/.test(t)) return 'nunca';
  return null;
}

// ---------------- Horas al día ----------------
export function horas(text) {
  const t = norm(text);
  if (/(toda la jornada|todo el dia|la jornada entera|todo el tiempo|siempre)/.test(t)) return 8;
  if (/(un par de horas)/.test(t)) return 2;
  if (/(media hora)/.test(t) && !/hora y media/.test(t)) return 0.5;
  let m = t.match(new RegExp(`(\\d+(?:[.,]\\d+)?|${NUMW}) (?:horas?)?\\s?y media`));
  if (m && numVal(m[1]) !== undefined) return numVal(m[1]) + 0.5;
  m = t.match(new RegExp(`entre (\\d+|${NUMW}) y (\\d+|${NUMW})`));
  if (m) return (numVal(m[1]) + numVal(m[2])) / 2;
  m = t.match(new RegExp(`(\\d+(?:[.,]\\d+)?|${NUMW}) minutos?`));
  if (m) return numVal(m[1]) / 60;
  m = t.match(new RegExp(`(\\d+(?:[.,]\\d+)?|${NUMW}) horas?`));
  if (m) return numVal(m[1]);
  m = t.match(new RegExp(` (\\d+(?:[.,]\\d+)?|${NUMW.replace('un|una|', '')}) `));
  if (m && numVal(m[1]) <= 14) return numVal(m[1]);
  if (/(una hora|1 hora)/.test(t)) return 1;
  return null;
}

// Tiempo seguido sin levantarse → categoría ROSA
export function seguido(text) {
  const t = norm(text);
  const h = horas(t);
  if (/mas de (una|1) hora/.test(t)) return 'mas1h';
  if (/(no me levanto|casi nunca me levanto|toda la manana|toda la tarde|horas y horas|muchas horas)/.test(t)) return 'mas1h';
  if (h !== null) return h > 1 ? 'mas1h' : h >= 0.5 ? '30a60' : 'menos30';
  if (/(cada poco|a menudo|muchas veces|cada rato|constantemente)/.test(t)) return 'menos30';
  return null;
}

// ---------------- Preguntas cerradas de ROSA (opciones por palabras clave) ----------------
export function opcion(text, opciones) {
  const t = norm(text);
  for (const [val, re] of opciones) if (re.test(t)) return val;
  return null;
}

export const OPC = {
  telefono: [
    ['hombro', /(hombr|entre el cuello|con el cuello|sujeto con la cabeza)/],
    ['manos_libres', /(cascos|auriculares|manos libres|altavoz|headset|diadema|pinganillo|airpods|por el ordenador|por teams|por zoom|videollamada)/],
    ['mano', /(con la mano|en la mano|lo cojo|lo sujeto|normal|pegado a la oreja)/],
    ['no_usa', /(no (uso|hago|tengo)|casi no|nunca|apenas)/]
  ],
  profundidad: [
    ['corto', /(mucho|mas de|un palmo|un puno|bastante espacio|sobra|cuatro|cinco|4 dedos|5 dedos|grande)/],
    ['largo', /(nada|nada de espacio|poco|menos|me toca|me roza|me aprieta|me corta|\buno\b|un dedo|dos dedos|1 dedo|2 dedos|justo|pegad)/],
    ['ok', /(tres dedos|3 dedos|bien|normal|lo justo|correcto|eso mas o menos|si mas o menos|como tres)/]
  ],
  codos: [
    ['altos', /(suben|subo|encog|altos|demasiado alt|hombros arriba|tensos)/],
    ['sin_apoyo', /(no (los )?apoyo|al aire|colgando|no llegan|no tengo reposabrazos|no tiene|bajos|sin apoyo)/],
    ['ok', /(\bsi\b|bien|apoyados|relajados|comodo|perfecto|normal)/]
  ],
  respaldo: [
    ['adelante', /(hacia delante|inclinado|echado (hacia|para) delante|no (me )?apoyo|sin apoyar|encorvado|me inclino)/],
    ['reclinado', /(muy (hacia|para) atras|tumbado|recostado|reclinado|demasiado atras)/],
    ['sin_lumbar', /(no me (sujeta|recoge)|no tiene|hueco|no llega|la zona baja no|sin apoyo)/],
    ['ok', /(\bsi\b|bien|apoyad|recto|comodo|normal|me sujeta)/]
  ],
  raton: [
    ['lejos', /(lejos|estirar|estiro|alcanzar|apartado|separado|al fondo)/],
    ['ok', /(al lado|junto|cerca|pegado|a la derecha|a la izquierda|bien|normal)/]
  ],
  munecas: [
    ['dobladas', /(dobl|levant|hacia arriba|hacia atras|arqueadas|torcidas|tensas|\bsi\b)/],
    ['ok', /(rectas|recto|planas|\bno\b|bien|normal|apoyadas)/]
  ],
  girar: [
    ['si', /(\bsi\b|giro|giro la cabeza|de lado|torcid|a un lado|ladeado)/],
    ['no', /(\bno\b|de frente|enfrente|delante|recto)/]
  ]
};
