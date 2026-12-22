// Idioma de la web: català (per defecte) o castellano.
// Los textos del código están en castellano; en català se traducen al vuelo con data/ca.json:
// cada texto de la página (y lo que dice la voz) se busca en el diccionario. Los números se tratan
// como huecos (# en el diccionario), así "Toma 2 de 5" usa la entrada "Toma # de #".
const KEY = 'tt-lang';
export let lang = (() => { try { return localStorage.getItem(KEY) || 'ca'; } catch { return 'ca'; } })();
let CA = {};
const NUM = /\d+(?:[.,]\d+)?/g;
const LETRA = /[a-zA-ZáéíóúñÁÉÍÓÚÑàèòïüç]/;
export const falta = new Set(); // textos sin traducir (para revisar)

export async function carga() {
  document.documentElement.lang = lang;
  if (lang !== 'ca') return;
  try { CA = await (await fetch(new URL('../data/ca.json', import.meta.url))).json(); } catch (e) { console.warn('Sin traducciones', e); }
  // los textos que no contienen número también se pueden buscar con # (p. ej. "Toma # de #")
}

export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch { }
  location.reload();
}

function busca(core) {
  // emoji o símbolos delante ("🟠 La ventana…"): se traduce el resto
  const o = busca1(core);
  if (o !== undefined) return o;
  const pre = core.match(/^((?:ℹ|[^\p{L}\p{N}¿¡«(])+)(\S[\s\S]*)$/u);
  if (pre) { const o2 = busca1(pre[2]); return o2 === undefined ? undefined : pre[1] + o2; }
  return undefined;
}
function busca1(core) {
  let o = busca0(core);
  if (o !== undefined) return o;
  // sin el signo final ("apoyas los pies." → "apoyas los pies") y se vuelve a poner
  const m = core.match(/^(.*?)([.:,;…!?]+)$/);
  if (m && m[1]) { o = busca0(m[1]); if (o !== undefined) return o + m[2]; }
  return undefined;
}
function busca0(core) {
  let o = CA[core];
  if (o !== undefined) return o;
  const nums = core.match(NUM);
  if (nums) {
    const t = CA[core.replace(NUM, '#')];
    if (t !== undefined) { let i = 0; return t.replace(/#/g, () => nums[i] !== undefined ? nums[i++] : '#'); }
  }
  return undefined;
}

// Traduce un texto. Si no está entero, prueba frase a frase (para lo que se compone al vuelo).
export function tr(s) {
  if (lang !== 'ca' || !s || !LETRA.test(s)) return s;
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const core = m[2].replace(/\s+/g, ' ');
  let o = busca(core);
  if (o === undefined) {
    // primero por frases y, si una no está entera, por trozos separados por comas o dos puntos
    const junta = (txt, corte, sigue) => {
      const partes = txt.split(corte);
      const t = partes.map(p => busca(p) ?? (sigue && sigue(p)));
      return t.some(x => x !== undefined) ? partes.map((p, i) => t[i] ?? (LETRA.test(p) && falta.add(p.replace(NUM, '#')), p)).join(' ') : undefined;
    };
    o = junta(core, /(?<=[.?!…])\s+/, p => junta(p, /(?<=[:,])\s+/));
  }
  if (o === undefined) { falta.add(core.replace(/^(?:ℹ|[^\p{L}\p{N}¿¡«(])+/u, '').replace(NUM, '#')); return s; }
  return m[1] + o + m[3];
}

const ATTRS = ['placeholder', 'title', 'alt', 'aria-label'];
const hecho = new WeakMap(); // nodo → texto que pusimos (para no traducir dos veces)

function nodoTexto(n) {
  const v = n.nodeValue;
  if (!v || hecho.get(n) === v) return;
  const p = n.parentNode;
  if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.closest?.('[data-notr]'))) return;
  const t = tr(v);
  hecho.set(n, t);
  if (t !== v) n.nodeValue = t;
}
function elemento(el) {
  for (const a of ATTRS) if (el.hasAttribute?.(a)) { const v = el.getAttribute(a), t = tr(v); if (t !== v) el.setAttribute(a, t); }
}
export function traduce(root) {
  if (lang !== 'ca' || !root) return;
  if (root.nodeType === 3) return nodoTexto(root);
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) elemento(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n; while ((n = w.nextNode())) n.nodeType === 3 ? nodoTexto(n) : elemento(n);
}

// Traduce todo lo que se vaya pintando en la página
export function observa() {
  if (lang !== 'ca') return;
  document.title = tr(document.title);
  traduce(document.body);
  new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'characterData') nodoTexto(r.target);
      else if (r.type === 'attributes') elemento(r.target);
      else r.addedNodes.forEach(traduce);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
