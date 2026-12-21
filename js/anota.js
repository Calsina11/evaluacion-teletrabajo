// Imágenes anotadas para el informe (solo en modo demostración, si el trabajador lo acepta).
// Se reduce la imagen, se dibujan encima las medidas (flechas, cotas, recuadros) y se guarda
// como JPEG pequeño dentro de la evaluación del propio navegador.

const OK = '#16a34a', MAL = '#dc2626', INFO = '#2563eb', AMBAR = '#d97706';
export const COL = { ok: OK, mal: MAL, info: INFO, ambar: AMBAR };

export function lienzo(img, maxW = 900) {
  const W = img.videoWidth || img.width, H = img.videoHeight || img.height;
  const k = Math.min(1, maxW / W);
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  g.lineCap = 'round'; g.lineJoin = 'round';
  return { c, g, k, u: c.width / 450 }; // u: unidad de grosor/texto según tamaño
}
export const jpeg = c => c.toDataURL('image/jpeg', 0.72);

export function etiqueta(L, x, y, texto, color = INFO, { centro = true } = {}) {
  const { g, u } = L;
  g.font = `600 ${Math.round(13 * u)}px system-ui, sans-serif`;
  const w = g.measureText(texto).width + 12 * u, h = 20 * u;
  let x0 = centro ? x - w / 2 : x, y0 = y - h / 2;
  x0 = Math.max(2, Math.min(L.c.width - w - 2, x0)); y0 = Math.max(2, Math.min(L.c.height - h - 2, y0));
  g.fillStyle = 'rgba(255,255,255,.92)'; g.strokeStyle = color; g.lineWidth = 2 * u;
  g.beginPath(); g.roundRect ? g.roundRect(x0, y0, w, h, 5 * u) : g.rect(x0, y0, w, h); g.fill(); g.stroke();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(texto, x0 + 6 * u, y0 + h / 2 + u);
}

// Flecha de cota con puntas en los dos extremos
export function cota(L, x1, y1, x2, y2, color = INFO) {
  const { g, u } = L;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3 * u;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1), s = 10 * u;
  for (const [x, y, d] of [[x2, y2, a], [x1, y1, a + Math.PI]]) {
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x - s * Math.cos(d - 0.45), y - s * Math.sin(d - 0.45));
    g.lineTo(x - s * Math.cos(d + 0.45), y - s * Math.sin(d + 0.45)); g.closePath(); g.fill();
  }
}

export function linea(L, x1, y1, x2, y2, color = INFO, dash = false) {
  const { g, u } = L;
  g.strokeStyle = color; g.lineWidth = 3 * u; g.setLineDash(dash ? [8 * u, 6 * u] : []);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
}

export function caja(L, b, color = INFO, k = L.k) {
  const { g, u } = L;
  g.strokeStyle = color; g.lineWidth = 3 * u;
  g.strokeRect(b.originX * k, b.originY * k, b.width * k, b.height * k);
}

export function poligono(L, pts, color = OK, k = L.k) {
  const { g, u } = L;
  g.strokeStyle = color; g.lineWidth = 3 * u; g.beginPath();
  pts.forEach((p, i) => i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k));
  g.closePath(); g.stroke();
}

// Leyenda en la esquina inferior con varias líneas
export function leyenda(L, lineas) {
  const { g, u, c } = L;
  g.font = `500 ${Math.round(12 * u)}px system-ui, sans-serif`;
  const h = 18 * u, w = Math.max(...lineas.map(([t]) => g.measureText(t).width)) + 26 * u;
  const y0 = c.height - h * lineas.length - 8 * u;
  g.fillStyle = 'rgba(15,23,42,.72)'; g.fillRect(6 * u, y0 - 4 * u, w, h * lineas.length + 8 * u);
  lineas.forEach(([t, col], i) => {
    g.fillStyle = col; g.fillRect(12 * u, y0 + i * h + 5 * u, 8 * u, 8 * u);
    g.fillStyle = '#fff'; g.textBaseline = 'top'; g.fillText(t, 24 * u, y0 + i * h + 2 * u);
  });
}
