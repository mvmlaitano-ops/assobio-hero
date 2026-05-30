import type { PitchFrame } from "../types";

export class DebugPanel {
  private noteEl: HTMLElement;
  private hzEl: HTMLElement;
  private centsEl: HTMLElement;
  private statusEl: HTMLElement;
  private needle: HTMLElement;
  private clarityBar: HTMLElement;
  private rmsBar: HTMLElement;

  constructor(root: HTMLElement) {
    this.noteEl = root.querySelector("#note")!;
    this.hzEl = root.querySelector("#hz")!;
    this.centsEl = root.querySelector("#cents")!;
    this.statusEl = root.querySelector("#status")!;
    this.needle = root.querySelector("#needle")!;
    this.clarityBar = root.querySelector("#clarity-bar")!;
    this.rmsBar = root.querySelector("#rms-bar")!;
  }

  setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  update(f: PitchFrame): void {
    // barras de diagnóstico (sempre)
    this.clarityBar.style.width = `${Math.min(1, f.clarity) * 100}%`;
    this.rmsBar.style.width = `${Math.min(1, f.rms * 8) * 100}%`;

    if (f.hz === null) {
      this.noteEl.textContent = f.gated ? "—" : "?";
      this.noteEl.dataset.state = f.gated ? "silent" : "noisy";
      this.hzEl.textContent = "—";
      this.centsEl.textContent = "—";
      this.needle.style.left = "50%";
      this.needle.dataset.tune = "off";
      return;
    }

    this.noteEl.textContent = f.note ?? "?";
    this.noteEl.dataset.state = "active";
    this.hzEl.textContent = `${f.hz.toFixed(1)} Hz`;

    const cents = f.cents ?? 0;
    const sign = cents > 0 ? "+" : "";
    this.centsEl.textContent = `${sign}${cents}¢`;

    // agulha do afinador: -50..+50 cents -> 0..100%
    const pos = Math.max(-50, Math.min(50, cents));
    this.needle.style.left = `${((pos + 50) / 100) * 100}%`;
    this.needle.dataset.tune = Math.abs(cents) <= 10 ? "good" : "off";
  }
}
