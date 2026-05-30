// AudioWorkletProcessor — roda na thread de áudio, isolado da main thread.
// Pipeline: HighPass(500Hz) -> LowPass(4000Hz)  [= band-pass 500–4000Hz]
//           -> RMS gate -> ring buffer (2048) -> postMessage para a main thread.
// A detecção de pitch (Pitchy/MPM) roda na main thread sobre a janela enviada,
// evitando o bundling de dependências npm dentro do worklet.
//
// Globals disponíveis no AudioWorkletGlobalScope: `sampleRate`, `currentTime`.

// Filtro biquad de 2ª ordem (fórmulas RBJ Audio EQ Cookbook), Direct Form I.
class Biquad {
  constructor() {
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;
    this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0;
  }

  setLowpass(fs, f0, Q) {
    const w0 = (2 * Math.PI * f0) / fs;
    const c = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Q);
    const a0 = 1 + alpha;
    this.b0 = ((1 - c) / 2) / a0;
    this.b1 = (1 - c) / a0;
    this.b2 = ((1 - c) / 2) / a0;
    this.a1 = (-2 * c) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setHighpass(fs, f0, Q) {
    const w0 = (2 * Math.PI * f0) / fs;
    const c = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Q);
    const a0 = 1 + alpha;
    this.b0 = ((1 + c) / 2) / a0;
    this.b1 = (-(1 + c)) / a0;
    this.b2 = ((1 + c) / 2) / a0;
    this.a1 = (-2 * c) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(x) {
    const y =
      this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 -
      this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

const WIN = 2048; // janela de análise (~42ms @48kHz)
const HOP = 512;  // passo entre janelas (~10.7ms @48kHz -> ~94 updates/s)

class PitchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.hp = new Biquad();
    this.hp.setHighpass(sampleRate, 500, 0.707);
    this.lp = new Biquad();
    this.lp.setLowpass(sampleRate, 4000, 0.707);

    this.ring = new Float32Array(WIN);
    this.widx = 0;
    this.filled = 0;
    this.sinceHop = 0;

    this.rmsThreshold = 0.012; // ajustável ao vivo pela UI

    this.port.onmessage = (e) => {
      const d = e.data;
      if (d && d.type === "rmsThreshold") this.rmsThreshold = d.value;
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch = input[0];
    if (!ch) return true;

    for (let i = 0; i < ch.length; i++) {
      // 1) filtros em cascata
      let s = this.hp.process(ch[i]);
      s = this.lp.process(s);

      // 2) escreve no ring buffer
      this.ring[this.widx] = s;
      this.widx = (this.widx + 1) % WIN;
      if (this.filled < WIN) this.filled++;
      this.sinceHop++;

      // 3) a cada HOP amostras, lineariza a janela e envia
      if (this.sinceHop >= HOP && this.filled >= WIN) {
        this.sinceHop = 0;
        const out = new Float32Array(WIN);
        let r = this.widx; // posição da amostra mais antiga
        let sumSq = 0;
        for (let k = 0; k < WIN; k++) {
          const v = this.ring[r];
          out[k] = v;
          sumSq += v * v;
          r = (r + 1) % WIN;
        }
        const rms = Math.sqrt(sumSq / WIN);
        const gated = rms < this.rmsThreshold; // RMS gate
        // transfere o buffer (zero-copy)
        this.port.postMessage({ buffer: out, rms, gated, t: currentTime }, [out.buffer]);
      }
    }
    return true; // mantém o processor vivo
  }
}

registerProcessor("pitch-processor", PitchProcessor);
