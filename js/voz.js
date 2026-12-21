// Voz: la web pregunta (síntesis de voz del navegador) y escucha la respuesta.
// La transcripción se hace DENTRO del móvil con Whisper (base, cuantizado): el audio no sale
// del dispositivo ni se guarda; solo se conserva el dato interpretado.
const base = new URL('../', import.meta.url).href;
let asrReady;

async function loadAsr() {
  const T = await import(base + 'vendor/transformers/transformers-clip.mjs');
  T.env.allowRemoteModels = false;
  T.env.allowLocalModels = true;
  T.env.localModelPath = new URL(base).pathname + 'vendor/models/'; // ruta sin http: (si no, no comprueba los ficheros locales)
  T.env.backends.onnx.wasm.wasmPaths = base + 'vendor/ort/';
  T.env.backends.onnx.wasm.numThreads = 1;
  return T.pipeline('automatic-speech-recognition', 'whisper', {
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm'
  });
}
export function preloadAsr() { asrReady ||= loadAsr(); return asrReady; }
export function asrLoaded() { return asrReady && asrReady.__done; }

export async function transcribe(audio16k) {
  const asr = await preloadAsr();
  const r = await asr(audio16k, { language: 'spanish', task: 'transcribe', chunk_length_s: 30 });
  return (r.text || '').trim();
}

// ---------- Hablar ----------
export let voiceOn = true;
export function setVoice(v) { voiceOn = v; if (!v && 'speechSynthesis' in window) speechSynthesis.cancel(); }
export function speak(text) {
  return new Promise(res => {
    if (!voiceOn || !('speechSynthesis' in window)) return res();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'es-ES'; u.rate = 1.02;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.startsWith('es'));
    if (v) u.voice = v;
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    u.onend = fin; u.onerror = fin;
    setTimeout(fin, 600 + text.length * 90); // por si el navegador no avisa del final
    speechSynthesis.speak(u);
  });
}

// ---------- Escuchar ----------
// Graba hasta que la persona deja de hablar (1,3 s de silencio) o se llega al máximo.
// Devuelve Float32Array a 16 kHz, o null si no ha dicho nada.
export class Listener {
  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await this.ctx.resume();
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.src.connect(this.proc); this.proc.connect(this.ctx.destination);
    this.proc.onaudioprocess = e => this.onBlock && this.onBlock(e.inputBuffer.getChannelData(0));
  }
  close() {
    try { this.proc.disconnect(); this.src.disconnect(); } catch { }
    this.stream && this.stream.getTracks().forEach(t => t.stop());
    this.ctx && this.ctx.close();
  }
  // Deja de escuchar (p. ej. porque han contestado con un botón)
  cancel() { this.onBlock = null; const r = this._res; this._res = null; r && r(null); }
  listen({ maxMs = 14000, waitMs = 7000, silenceMs = 1300, onLevel } = {}) {
    this.cancel();
    return new Promise(res => {
      const resolve = v => { if (this._res === res) this._res = null; res(v); };
      this._res = res;
      const sr = this.ctx.sampleRate, chunks = [];
      let floor = null, speaking = false, lastVoice = 0, t = 0, started = 0;
      this.onBlock = data => {
        const blk = new Float32Array(data); chunks.push(blk);
        t += blk.length / sr * 1000;
        let e = 0; for (let i = 0; i < blk.length; i++) e += blk[i] * blk[i];
        const rms = Math.sqrt(e / blk.length);
        if (floor === null) floor = rms; else if (!speaking) floor = 0.9 * floor + 0.1 * Math.min(rms, floor * 3);
        const voice = rms > Math.max(floor * 3, 0.012);
        onLevel && onLevel(Math.min(1, rms * 12), voice);
        if (voice) { if (!speaking) { speaking = true; started = Math.max(0, chunks.length - 3); } lastVoice = t; }
        const end = (speaking && t - lastVoice > silenceMs) || t > maxMs || (!speaking && t > waitMs);
        if (end) {
          this.onBlock = null;
          if (!speaking) return resolve(null);
          const used = chunks.slice(started);
          const len = used.reduce((a, c) => a + c.length, 0), all = new Float32Array(len);
          let o = 0; for (const c of used) { all.set(c, o); o += c.length; }
          resample(all, sr, 16000).then(resolve);
        }
      };
    });
  }
}

async function resample(data, from, to) {
  if (from === to) return data;
  const n = Math.round(data.length * to / from);
  const off = new OfflineAudioContext(1, n, to);
  const buf = off.createBuffer(1, data.length, from); buf.copyToChannel(data, 0);
  const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
  const r = await off.startRendering();
  return r.getChannelData(0);
}
