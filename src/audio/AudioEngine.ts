import { PitchDetector } from "pitchy";
import { analyzeMidi } from "./music";
import type { PitchFrame, WorkletMessage } from "../types";

export class AudioEngine {
  private ctx?: AudioContext;
  private node?: AudioWorkletNode;
  private stream?: MediaStream;
  private detector?: PitchDetector<Float32Array>;

  /** Confiança mínima do MPM para aceitar um pitch (0..1). Ajustável ao vivo. */
  clarityThreshold = 0.9;

  /** Callback chamado a cada janela analisada. */
  onFrame?: (frame: PitchFrame) => void;

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  /** AudioContext ativo (compartilhado com o Transport para sincronia). */
  get context(): AudioContext | undefined {
    return this.ctx;
  }

  get isRunning(): boolean {
    return this.ctx !== undefined;
  }

  async start(): Promise<number> {
    if (this.ctx) return this.ctx.sampleRate; // já iniciado

    // Flags CRÍTICAS: os "limpadores" do navegador destroem o assobio.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });

    this.ctx = new AudioContext();
    await this.ctx.resume(); // necessário após gesto do usuário (iOS/Safari)

    const url = `${import.meta.env.BASE_URL}pitch-worklet.js`;
    await this.ctx.audioWorklet.addModule(url);

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "pitch-processor");

    this.detector = PitchDetector.forFloat32Array(2048);
    // Desliga o gate de volume interno do Pitchy — nós gateamos via RMS no worklet.
    this.detector.minVolumeDecibels = -100;

    this.node.port.onmessage = (e: MessageEvent<WorkletMessage>) =>
      this.handle(e.data);

    // source -> worklet. NÃO conectamos ao destination (sem playback / sem feedback).
    source.connect(this.node);

    return this.ctx.sampleRate;
  }

  setRmsThreshold(value: number): void {
    this.node?.port.postMessage({ type: "rmsThreshold", value });
  }

  private handle(d: WorkletMessage): void {
    if (!this.onFrame || !this.detector) return;

    if (d.gated) {
      this.onFrame({
        t: d.t, hz: null, midi: null, cents: null, note: null,
        clarity: 0, rms: d.rms, gated: true,
      });
      return;
    }

    const [hz, clarity] = this.detector.findPitch(d.buffer, this.sampleRate);

    if (clarity < this.clarityThreshold || hz <= 0) {
      this.onFrame({
        t: d.t, hz: null, midi: null, cents: null, note: null,
        clarity, rms: d.rms, gated: false,
      });
      return;
    }

    const a = analyzeMidi(hz);
    this.onFrame({
      t: d.t, hz, midi: a.nearestMidi, cents: a.cents, note: a.note,
      clarity, rms: d.rms, gated: false,
    });
  }

  async stop(): Promise<void> {
    this.stream?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close();
    this.ctx = undefined;
    this.node = undefined;
    this.stream = undefined;
  }
}
