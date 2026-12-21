// Ilustraciones SVG de ejemplo (bien / mal) para cada paso.
// Si existe una foto real en img/ejemplos/<clave>.jpg se muestra esa en su lugar.

const C = {
  line: '#1f2937', desk: '#a16207', screen: '#1e3a8a', win: '#38bdf8',
  ok: '#16a34a', bad: '#dc2626', paper: '#ffffff', skin: '#f59e0b', light: '#fde047'
};

const wrap = (inner, vb = '0 0 240 160') =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img">${inner}</svg>`;

// Persona sentada vista de lado. opts: {kneeY, headDrop, screenY, legsHang}
function seated({ screenTop = 52, neckBend = 0, seatH = 100, feetOnFloor = true, laptop = false } = {}) {
  const hipX = 70, hipY = seatH, kneeX = 110, kneeY = seatH;
  const footY = feetOnFloor ? 140 : 128;
  const shoulderX = 66, shoulderY = seatH - 45;
  const headX = shoulderX + 6 + neckBend * 0.5, headY = shoulderY - 16 + neckBend * 0.25;
  const scr = laptop
    ? `<rect x="150" y="${88}" width="4" height="22" fill="${C.screen}" transform="rotate(-15 152 110)"/><rect x="132" y="108" width="26" height="3" fill="${C.screen}"/>`
    : `<rect x="168" y="${screenTop}" width="6" height="34" fill="${C.screen}"/><rect x="168" y="${screenTop + 34}" width="6" height="${110 - screenTop - 34}" fill="#64748b"/>`;
  return `
  <line x1="0" y1="141" x2="240" y2="141" stroke="#94a3b8" stroke-width="2"/>
  <rect x="120" y="110" width="80" height="5" fill="${C.desk}"/>
  <line x1="196" y1="115" x2="196" y2="141" stroke="${C.desk}" stroke-width="4"/>
  ${scr}
  <rect x="52" y="${seatH + 2}" width="45" height="5" fill="#475569"/>
  <line x1="52" y1="${seatH + 2}" x2="48" y2="${seatH - 45}" stroke="#475569" stroke-width="5"/>
  <line x1="75" y1="${seatH + 7}" x2="75" y2="141" stroke="#475569" stroke-width="3"/>
  <g stroke="${C.line}" stroke-width="5" stroke-linecap="round" fill="none">
    <line x1="${hipX}" y1="${hipY}" x2="${shoulderX}" y2="${shoulderY}"/>
    <line x1="${hipX}" y1="${hipY}" x2="${kneeX}" y2="${kneeY}"/>
    <line x1="${kneeX}" y1="${kneeY}" x2="${kneeX + 2}" y2="${footY}"/>
    <line x1="${kneeX + 2}" y1="${footY}" x2="${kneeX + 14}" y2="${footY}"/>
    <line x1="${shoulderX}" y1="${shoulderY + 4}" x2="${shoulderX + 8}" y2="${shoulderY + 34}"/>
    <line x1="${shoulderX + 8}" y1="${shoulderY + 34}" x2="${shoulderX + 52}" y2="${shoulderY + 34}"/>
  </g>
  <circle cx="${headX}" cy="${headY}" r="11" fill="${C.skin}" stroke="${C.line}" stroke-width="2"/>
  <line x1="${headX + 10}" y1="${headY - 2}" x2="168" y2="${screenTop + 2}" stroke="#94a3b8" stroke-dasharray="3 3"/>`;
}

function mark(ok) {
  return ok
    ? `<circle cx="222" cy="18" r="13" fill="${C.ok}"/><path d="M215 18l5 5 9-10" stroke="#fff" stroke-width="3" fill="none"/>`
    : `<circle cx="222" cy="18" r="13" fill="${C.bad}"/><path d="M216 12l12 12M228 12l-12 12" stroke="#fff" stroke-width="3"/>`;
}

// Vista en planta: mesa, pantalla, persona y ventana en una posición.
function topView(windowPos, ok) {
  const win = {
    lateral: `<rect x="6" y="40" width="8" height="80" fill="${C.win}"/>`,
    delante: `<rect x="80" y="6" width="80" height="8" fill="${C.win}"/>`,
    detras: `<rect x="80" y="146" width="80" height="8" fill="${C.win}"/>`,
    ninguna: ''
  }[windowPos];
  return wrap(`
    <rect x="2" y="2" width="236" height="156" fill="none" stroke="#94a3b8" stroke-width="3"/>
    ${win}
    <rect x="80" y="40" width="80" height="34" fill="${C.desk}" opacity=".8"/>
    <rect x="100" y="44" width="40" height="6" fill="${C.screen}"/>
    <circle cx="120" cy="96" r="12" fill="${C.skin}" stroke="${C.line}" stroke-width="2"/>
    <path d="M120 84 L120 54" stroke="#64748b" stroke-dasharray="3 3"/>
    ${windowPos !== 'ninguna' ? '<text x="120" y="135" font-size="11" text-anchor="middle" fill="#334155">ventana en azul</text>' : '<text x="120" y="135" font-size="11" text-anchor="middle" fill="#334155">sin ventana</text>'}
    ${ok === null ? '' : mark(ok)}`);
}

export const ILLUS = {
  'postura-bien': wrap(seated({}) + mark(true)),
  'postura-mal': wrap(seated({ screenTop: 92, neckBend: 30, seatH: 112, feetOnFloor: false, laptop: true }) + mark(false)),

  'foto-lateral-bien': wrap(`
    ${seated({})}
    <rect x="6" y="60" width="16" height="28" rx="3" fill="#0f172a"/>
    <path d="M22 74 L60 74" stroke="${C.ok}" stroke-width="2" marker-end="url(#a)"/>
    <defs><marker id="a" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6z" fill="${C.ok}"/></marker></defs>
    ${mark(true)}`),
  'foto-lateral-mal': wrap(`
    ${seated({})}
    <rect x="120" y="4" width="28" height="16" rx="3" fill="#0f172a" transform="rotate(25 134 12)"/>
    <text x="10" y="20" font-size="11" fill="${C.bad}">desde arriba / cortada</text>
    ${mark(false)}`),

  'ventana-lateral': topView('lateral', null),
  'ventana-delante': topView('delante', null),
  'ventana-detras': topView('detras', null),
  'ventana-ninguna': topView('ninguna', null),

  'a4-bien': wrap(`
    <polygon points="30,130 210,130 180,40 60,40" fill="${C.desk}" opacity=".85"/>
    <polygon points="95,115 150,115 142,85 102,85" fill="${C.paper}" stroke="${C.line}"/>
    <rect x="100" y="45" width="40" height="22" fill="${C.screen}"/>
    <circle cx="95" cy="115" r="4" fill="${C.ok}"/><circle cx="150" cy="115" r="4" fill="${C.ok}"/>
    <circle cx="142" cy="85" r="4" fill="${C.ok}"/><circle cx="102" cy="85" r="4" fill="${C.ok}"/>
    ${mark(true)}`),
  'a4-mal': wrap(`
    <polygon points="30,130 210,130 180,40 60,40" fill="${C.desk}" opacity=".85"/>
    <polygon points="170,125 240,125 240,95 165,95" fill="${C.paper}" stroke="${C.line}"/>
    <rect x="100" y="45" width="40" height="22" fill="${C.screen}"/>
    <text x="10" y="20" font-size="11" fill="${C.bad}">folio cortado</text>
    ${mark(false)}`),

  'luz-bien': wrap(`
    <rect x="20" y="100" width="200" height="10" fill="${C.desk}"/>
    <rect x="80" y="92" width="80" height="8" fill="${C.paper}" stroke="${C.line}"/>
    <rect x="104" y="20" width="32" height="18" rx="3" fill="#0f172a"/>
    <path d="M120 40 L120 86" stroke="${C.ok}" stroke-dasharray="4 3"/>
    <circle cx="40" cy="20" r="10" fill="${C.light}"/>
    ${mark(true)}`),
  'luz-mal': wrap(`
    <rect x="20" y="100" width="200" height="10" fill="${C.desk}"/>
    <rect x="80" y="92" width="80" height="8" fill="${C.paper}" stroke="${C.line}"/>
    <ellipse cx="120" cy="94" rx="30" ry="4" fill="#475569" opacity=".7"/>
    <rect x="104" y="58" width="32" height="18" rx="3" fill="#0f172a"/>
    <circle cx="120" cy="20" r="10" fill="${C.light}"/>
    <text x="10" y="140" font-size="11" fill="${C.bad}">el móvil hace sombra</text>
    ${mark(false)}`),

  'reflejo-bien': wrap(`
    <rect x="50" y="20" width="140" height="90" rx="4" fill="#0b1220" stroke="${C.line}" stroke-width="3"/>
    <rect x="110" y="110" width="20" height="20" fill="#64748b"/>
    ${mark(true)}`),
  'reflejo-mal': wrap(`
    <rect x="50" y="20" width="140" height="90" rx="4" fill="#0b1220" stroke="${C.line}" stroke-width="3"/>
    <rect x="120" y="30" width="45" height="35" fill="#e0f2fe" opacity=".85"/>
    <line x1="142" y1="30" x2="142" y2="65" stroke="#0b1220" stroke-width="2"/>
    <rect x="110" y="110" width="20" height="20" fill="#64748b"/>
    <text x="10" y="150" font-size="11" fill="${C.bad}">se ve la ventana reflejada</text>
    ${mark(false)}`),

  'mesa-mate-bien': wrap(`
    <polygon points="20,140 220,140 190,50 50,50" fill="#8b6b4a"/>
    <rect x="95" y="60" width="50" height="25" fill="${C.screen}"/>
    ${mark(true)}`),
  'mesa-mate-mal': wrap(`
    <polygon points="20,140 220,140 190,50 50,50" fill="#e5e7eb"/>
    <ellipse cx="130" cy="110" rx="40" ry="12" fill="#ffffff"/>
    <ellipse cx="130" cy="110" rx="18" ry="5" fill="#fefce8"/>
    <rect x="95" y="60" width="50" height="25" fill="${C.screen}"/>
    <text x="10" y="20" font-size="11" fill="${C.bad}">brillo de la lámpara en la mesa</text>
    ${mark(false)}`),

  'cinta-mesa': wrap(`
    <line x1="0" y1="141" x2="240" y2="141" stroke="#94a3b8" stroke-width="2"/>
    <rect x="40" y="60" width="160" height="6" fill="${C.desk}"/>
    <line x1="48" y1="66" x2="48" y2="141" stroke="${C.desk}" stroke-width="5"/>
    <line x1="192" y1="66" x2="192" y2="141" stroke="${C.desk}" stroke-width="5"/>
    <g stroke="${C.ok}" stroke-width="2"><line x1="120" y1="60" x2="120" y2="141"/><line x1="112" y1="60" x2="128" y2="60"/><line x1="112" y1="141" x2="128" y2="141"/></g>
    <text x="126" y="104" font-size="12" fill="${C.ok}">A: altura (suelo → tablero)</text>
    <g stroke="#2563eb" stroke-width="2"><line x1="53" y1="80" x2="187" y2="80"/></g>
    <text x="58" y="94" font-size="11" fill="#2563eb">B: hueco para las piernas</text>`),
  'cinta-silla': wrap(`
    <line x1="0" y1="141" x2="240" y2="141" stroke="#94a3b8" stroke-width="2"/>
    <rect x="80" y="90" width="70" height="8" fill="#475569"/>
    <line x1="85" y1="90" x2="80" y2="30" stroke="#475569" stroke-width="6"/>
    <line x1="115" y1="98" x2="115" y2="141" stroke="#475569" stroke-width="4"/>
    <g stroke="${C.ok}" stroke-width="2"><line x1="160" y1="90" x2="160" y2="141"/><line x1="152" y1="90" x2="168" y2="90"/><line x1="152" y1="141" x2="168" y2="141"/></g>
    <text x="166" y="120" font-size="12" fill="${C.ok}">altura asiento</text>`),

  'movil-ruido': wrap(`
    <rect x="20" y="100" width="200" height="10" fill="${C.desk}"/>
    <rect x="60" y="88" width="70" height="12" rx="2" fill="#334155"/>
    <rect x="150" y="93" width="30" height="7" rx="2" fill="#0f172a"/>
    <path d="M190 80 q8 8 0 16 M198 74 q14 14 0 28" stroke="${C.ok}" stroke-width="2" fill="none"/>
    <text x="20" y="40" font-size="12" fill="#334155">Móvil boca arriba junto al teclado</text>
    <text x="20" y="56" font-size="12" fill="#334155">No lo toques durante la medición</text>`),

  // Las 4 tomas del recorrido (para la explicación inicial)
  'folio-marco': wrap(`
    <rect x="20" y="22" width="150" height="106" fill="#fff" stroke="#94a3b8"/>
    <rect x="30" y="32" width="130" height="86" fill="none" stroke="#111" stroke-width="5"/>
    <path d="M20 140 L30 140" stroke="#dc2626" stroke-width="1.5"/><path d="M20 136 L20 144 M30 136 L30 144" stroke="#dc2626"/>
    <text x="25" y="154" font-size="10" text-anchor="middle" fill="#dc2626">1 cm</text>
    <text x="95" y="80" font-size="10" text-anchor="middle" fill="#334155">folio A4</text>
    <text x="95" y="93" font-size="9" text-anchor="middle" fill="#64748b">(el centro, en blanco)</text>
    <g transform="rotate(35 200 70)"><rect x="188" y="30" width="16" height="70" rx="4" fill="#111"/><rect x="188" y="30" width="16" height="12" rx="3" fill="#475569"/><polygon points="190,100 202,100 196,112" fill="#111"/></g>
    <text x="232" y="128" font-size="10" text-anchor="end" fill="#334155">rotulador gordo</text>
    <text x="232" y="141" font-size="10" text-anchor="end" fill="#334155">trazo de ~5 mm</text>`),
  'toma-arriba': wrap(`
    <polygon points="30,150 210,150 185,70 55,70" fill="${C.desk}" opacity=".85"/>
    <rect x="95" y="74" width="50" height="14" fill="${C.screen}"/>
    <polygon points="80,118 160,118 162,104 78,104" fill="#334155"/>
    <polygon points="84,148 156,148 154,124 86,124" fill="${C.paper}" stroke="#64748b"/><polygon points="88,145 152,145 150,127 90,127" fill="none" stroke="#111" stroke-width="2"/>
    <text x="120" y="140" font-size="10" text-anchor="middle" fill="#334155">folio A4</text>
    <rect x="104" y="8" width="32" height="50" rx="5" fill="#0f172a"/><rect x="108" y="13" width="24" height="38" fill="#38bdf8"/>
    <path d="M120 58 L120 66" stroke="#64748b" stroke-dasharray="3 3"/>
    <text x="98" y="30" font-size="11" text-anchor="end" fill="#334155">de pie, desde arriba</text>`),
  'toma-vista': wrap(`
    ${seated({})}
    <rect x="84" y="28" width="8" height="18" rx="2" fill="#0f172a" transform="rotate(-8 88 37)"/>
    <text x="10" y="20" font-size="11" fill="#334155">sentado, móvil a la altura de los ojos</text>`),
  'toma-vuelta': wrap(`
    <rect x="2" y="2" width="236" height="156" fill="none" stroke="#94a3b8" stroke-width="3"/>
    <rect x="6" y="50" width="8" height="60" fill="${C.win}"/>
    <rect x="90" y="16" width="70" height="26" fill="${C.desk}" opacity=".8"/><rect x="108" y="20" width="34" height="5" fill="${C.screen}"/>
    <circle cx="125" cy="88" r="12" fill="${C.skin}" stroke="${C.line}" stroke-width="2"/>
    <path d="M125 58 A30 30 0 1 1 96 92" fill="none" stroke="#2563eb" stroke-width="3"/><path d="M96 92 l-6 -9 M96 92 l9 -5" stroke="#2563eb" stroke-width="3"/>
    <text x="120" y="145" font-size="11" text-anchor="middle" fill="#334155">una vuelta entera, despacio</text>`),
  'toma-altura': wrap(`
    <line x1="0" y1="141" x2="240" y2="141" stroke="#94a3b8" stroke-width="2"/>
    <rect x="40" y="62" width="160" height="6" fill="${C.desk}"/>
    <line x1="60" y1="68" x2="60" y2="141" stroke="${C.desk}" stroke-width="6"/>
    <line x1="184" y1="68" x2="184" y2="141" stroke="${C.desk}" stroke-width="6"/>
    <rect x="64" y="99" width="30" height="42" fill="${C.paper}" stroke="#64748b"/>
    <text x="100" y="128" font-size="10" fill="#334155">folio de pie, tocando el suelo</text>
    <text x="100" y="90" font-size="10" fill="#334155">que se vea el tablero</text>`),
  'toma-silla': wrap(`
    <line x1="0" y1="141" x2="240" y2="141" stroke="#94a3b8" stroke-width="2"/>
    <rect x="70" y="86" width="70" height="8" fill="#475569"/>
    <line x1="76" y1="86" x2="70" y2="26" stroke="#475569" stroke-width="7"/>
    <line x1="105" y1="94" x2="105" y2="128" stroke="#475569" stroke-width="5"/>
    <path d="M80 136 L105 128 L130 136" stroke="#475569" stroke-width="4" fill="none"/>
    <circle cx="80" cy="137" r="3" fill="#1f2937"/><circle cx="130" cy="137" r="3" fill="#1f2937"/><circle cx="105" cy="138" r="3" fill="#1f2937"/>
    <rect x="190" y="70" width="18" height="30" rx="3" fill="#0f172a"/>
    <path d="M190 85 L145 85" stroke="#64748b" stroke-dasharray="3 3"/>
    <text x="234" y="40" font-size="11" text-anchor="end" fill="#334155">silla entera, de lado</text>`),

  'webcam': wrap(`
    <rect x="40" y="20" width="110" height="70" rx="4" fill="${C.screen}"/>
    <circle cx="95" cy="25" r="3" fill="#22c55e"/>
    <rect x="30" y="90" width="130" height="8" fill="#64748b"/>
    <circle cx="205" cy="60" r="16" fill="${C.skin}" stroke="${C.line}" stroke-width="2"/>
    <path d="M195 55 L100 26" stroke="#94a3b8" stroke-dasharray="3 3"/>
    <text x="150" y="120" font-size="11" fill="#334155">siéntate como siempre</text>`)
};

// Fotos reales disponibles: se listan en img/ejemplos/index.json (["postura-bien", ...]).
// Si una clave está en la lista se muestra la foto; si no, la ilustración.
export let PHOTOS = new Set();
export async function loadPhotos() {
  try {
    const r = await fetch('img/ejemplos/index.json', { cache: 'no-cache' });
    if (r.ok) PHOTOS = new Set(await r.json());
  } catch { }
}

export function figure(key, caption) {
  const media = PHOTOS.has(key)
    ? `<img src="img/ejemplos/${key}.jpg" alt="${caption || ''}" loading="lazy">`
    : `<div class="svg">${ILLUS[key] || ''}</div>`;
  return `<figure class="ej">${media}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
}

export function pair(goodKey, badKey, goodCap = 'Así sí', badCap = 'Así no') {
  return `<div class="pair">${figure(goodKey, goodCap)}${figure(badKey, badCap)}</div>`;
}
