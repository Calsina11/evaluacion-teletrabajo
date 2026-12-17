// Combinación robusta de varias medidas de la misma magnitud.
// Media ponderada con pesos de Cauchy respecto a la mediana: las medidas parecidas entre sí
// pesan mucho y una medida muy distinta apenas cuenta (no hace falta descartarla a mano).
//   w_i = 1 / (1 + ((x_i − mediana) / (c · MAD))²),  c = 2,5
// MAD = mediana de |x_i − mediana| (desviación absoluta mediana). Si todas coinciden, MAD = 0
// y se usa un mínimo (minSpread) para no dividir por cero.

export function median(v) {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN;
}

export function robustMean(values, { minSpread = 1, c = 2.5 } = {}) {
  const v = values.filter(x => Number.isFinite(x));
  if (!v.length) return null;
  const med = median(v);
  const mad = Math.max(median(v.map(x => Math.abs(x - med))), minSpread);
  let sw = 0, s = 0;
  const w = v.map(x => 1 / (1 + ((x - med) / (c * mad)) ** 2));
  v.forEach((x, i) => { s += w[i] * x; sw += w[i]; });
  return {
    value: s / sw,
    n: v.length,
    mad,
    // proporción del peso total que aportan las medidas "coherentes" (peso > 0,5)
    consistent: w.filter(x => x > 0.5).length / v.length,
    weights: w.map(x => +x.toFixed(2))
  };
}

// Media de las probabilidades de varias clasificaciones del mismo objeto (CLIP).
export function averageProbs(list) {
  const out = {};
  for (const g of Object.keys(list[0] || {})) {
    const acc = {};
    list.forEach(r => Object.entries(r[g].probs).forEach(([k, p]) => acc[k] = (acc[k] || 0) + p / list.length));
    const [label, p] = Object.entries(acc).sort((a, b) => b[1] - a[1])[0];
    out[g] = { label, p, probs: acc };
  }
  return out;
}
