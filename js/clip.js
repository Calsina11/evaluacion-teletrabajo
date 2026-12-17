// Reconocimiento de detalles (silla, pantalla) con MobileCLIP en el propio dispositivo.
// Clasificación "zero-shot": se compara la imagen con descripciones de texto cuyas
// representaciones (embeddings) se calcularon de antemano (data/clip_text_embeds.json).
let ready;
const base = new URL('../', import.meta.url).href;

async function load() {
  const T = await import(base + 'vendor/transformers/transformers-clip.mjs');
  T.env.allowRemoteModels = false;
  T.env.allowLocalModels = true;
  T.env.localModelPath = base + 'vendor/models/';
  T.env.backends.onnx.wasm.wasmPaths = base + 'vendor/ort/';
  T.env.backends.onnx.wasm.numThreads = 1;
  const [processor, model, texts] = await Promise.all([
    T.AutoProcessor.from_pretrained('mclip'),
    T.CLIPVisionModelWithProjection.from_pretrained('mclip', { dtype: 'q8', device: 'wasm' }),
    fetch(base + 'data/clip_text_embeds.json').then(r => r.json())
  ]);
  return { T, processor, model, texts };
}
export function preloadClip() { ready ||= load(); return ready; }

// source: canvas/imagen; box: {originX, originY, width, height} opcional (recorte con margen)
export async function classify(source, box = null, groups = null) {
  const { T, processor, model, texts } = await preloadClip();
  const W = source.naturalWidth || source.videoWidth || source.width, H = source.naturalHeight || source.videoHeight || source.height;
  const c = document.createElement('canvas');
  let x = 0, y = 0, w = W, h = H;
  if (box) {
    const m = 0.08;
    x = Math.max(0, box.originX - box.width * m); y = Math.max(0, box.originY - box.height * m);
    w = Math.min(W - x, box.width * (1 + 2 * m)); h = Math.min(H - y, box.height * (1 + 2 * m));
  }
  c.width = Math.round(w); c.height = Math.round(h);
  c.getContext('2d').drawImage(source, x, y, w, h, 0, 0, c.width, c.height);
  const image = await T.RawImage.fromCanvas(c);
  const inputs = await processor(image);
  const { image_embeds } = await model(inputs);
  const v = Array.from(image_embeds.data); const n = Math.hypot(...v);
  const e = v.map(t => t / n);
  const out = {};
  for (const [g, opts] of Object.entries(texts)) {
    if (groups && !groups.includes(g)) continue;
    const sims = Object.entries(opts).map(([k, t]) => [k, t.reduce((s, ti, i) => s + ti * e[i], 0)]);
    const ex = sims.map(([k, s]) => [k, Math.exp(100 * s)]);
    const tot = ex.reduce((s, [, x]) => s + x, 0);
    const probs = Object.fromEntries(ex.map(([k, x]) => [k, x / tot]));
    const best = Object.entries(probs).sort((a, b) => b[1] - a[1])[0];
    out[g] = { label: best[0], p: best[1], probs };
  }
  return out;
}
