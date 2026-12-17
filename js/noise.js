// Sonómetro con Web Audio API: LAeq con ponderación A calculada en el dominio de la frecuencia.
// El nivel absoluto depende del micrófono: se corrige con un desplazamiento de calibración
// obtenido comparando con un sonómetro (se guarda por dispositivo).

const CAL_KEY = 'tt-cal-ruido';
export const DEFAULT_OFFSET = 100; // dB, valor provisional sin calibrar

export function getOffset() {
  const v = parseFloat(localStorage.getItem(CAL_KEY));
  return Number.isFinite(v) ? v : DEFAULT_OFFSET;
}
export function setOffset(v) { localStorage.setItem(CAL_KEY, String(v)); }
export function isCalibrated() { return localStorage.getItem(CAL_KEY) !== null; }

// Ganancia de la ponderación A (IEC 61672) en dB para la frecuencia f.
function aWeight(f) {
  const f2 = f * f;
  const ra = (12194 ** 2 * f2 * f2) /
    ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return 20 * Math.log10(ra) + 2.0;
}

export class NoiseMeter {
  constructor({ onTick } = {}) {
    this.onTick = onTick;
    this.samples = []; // energía lineal (relativa) de cada bloque de 125 ms
    this.running = false;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.an = this.ctx.createAnalyser();
    this.an.fftSize = 4096;
    this.an.smoothingTimeConstant = 0;
    src.connect(this.an);
    const n = this.an.frequencyBinCount;
    this.buf = new Float32Array(n);
    const binHz = this.ctx.sampleRate / this.an.fftSize;
    this.wLin = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const f = Math.max(i * binHz, 1);
      this.wLin[i] = f < 20 || f > 20000 ? 0 : 10 ** (aWeight(f) / 10);
    }
    this.samples = [];
    this.max = -Infinity;
    this.running = true;
    this.t0 = performance.now();
    this.timer = setInterval(() => this.tick(), 125);
  }

  tick() {
    if (this.paused) return; // p. ej. mientras habla la voz de la propia web
    this.an.getFloatFrequencyData(this.buf);
    let e = 0;
    for (let i = 1; i < this.buf.length; i++) {
      const v = this.buf[i];
      if (v > -200) e += 10 ** (v / 10) * this.wLin[i];
    }
    this.samples.push(e);
    const inst = this.toDb(e);
    if (inst > this.max) this.max = inst;
    this.onTick && this.onTick({ inst, leq: this.leq(), max: this.max, seconds: (performance.now() - this.t0) / 1000 });
  }

  toDb(e) { return Math.max(0, 10 * Math.log10(Math.max(e, 1e-20)) + getOffset()); }

  leq() {
    if (!this.samples.length) return NaN;
    const mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    return this.toDb(mean);
  }

  // Percentil de nivel (L90 = ruido de fondo)
  lN(p) {
    const s = this.samples.map(e => this.toDb(e)).sort((a, b) => a - b);
    if (!s.length) return NaN;
    return s[Math.floor((1 - p / 100) * (s.length - 1))];
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    this.stream && this.stream.getTracks().forEach(t => t.stop());
    this.ctx && this.ctx.close();
  }
}
