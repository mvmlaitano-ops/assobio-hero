import { midiToHz } from "../audio/music";
import type { TimedNote } from "./beatmap";

// Relógio mestre do jogo. Usa AudioContext.currentTime (estável) em vez de
// rAF/Date.now. Também sintetiza tons de guia para o jogador acompanhar a
// melodia sem precisar de um arquivo de áudio licenciado.
export class Transport {
  private startTime = 0;
  private running = false;
  private voices: { osc: OscillatorNode; gain: GainNode }[] = [];
  private guideBus: GainNode;

  constructor(private ctx: AudioContext) {
    this.guideBus = ctx.createGain();
    this.guideBus.gain.value = 0.18;
    this.guideBus.connect(ctx.destination);
  }

  /** leadIn: segundos de contagem antes da 1ª nota. */
  start(notes: TimedNote[], playGuide: boolean, leadIn = 1.5): void {
    this.startTime = this.ctx.currentTime + leadIn;
    this.running = true;
    if (playGuide) this.scheduleGuide(notes);
  }

  /** Tempo da música em segundos (negativo durante o lead-in). */
  now(): number {
    return this.running ? this.ctx.currentTime - this.startTime : 0;
  }

  private scheduleGuide(notes: TimedNote[]): void {
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = midiToHz(n.midi);

      const t0 = this.startTime + n.startT;
      const t1 = this.startTime + n.endT;
      // envelope curto para evitar cliques
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(1, t0 + 0.02);
      gain.gain.setValueAtTime(1, Math.max(t0 + 0.02, t1 - 0.04));
      gain.gain.linearRampToValueAtTime(0, t1);

      osc.connect(gain).connect(this.guideBus);
      osc.start(t0);
      osc.stop(t1 + 0.05);
      this.voices.push({ osc, gain });
    }
  }

  stop(): void {
    this.running = false;
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(0, now);
        v.osc.stop(now);
      } catch {
        /* já parado */
      }
    }
    this.voices = [];
  }
}
