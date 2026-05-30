import type { GameState, Judgment } from "./GameEngine";

const MIC_BARS = 16;
// pesos centrados — barras do meio um pouco mais altas (forma de "voz")
const BAR_WEIGHTS = Array.from({ length: MIC_BARS }, (_, i) => {
  const d = Math.abs(i - (MIC_BARS - 1) / 2) / ((MIC_BARS - 1) / 2);
  return 0.55 + 0.45 * (1 - d);
});

// HUD em DOM sobreposto ao canvas — tipografia web nítida (Bricolage/Space Mono).
export class GameHUD {
  private scoreEl: HTMLElement;
  private comboEl: HTMLElement;
  private accEl: HTMLElement | null;
  private judgeEl: HTMLElement;
  private progressEl: HTMLElement;
  private micMeter: HTMLElement | null;
  private bars: HTMLElement[] = [];
  private lastJudgeT = -1;

  constructor(root: HTMLElement) {
    this.scoreEl = root.querySelector("#hud-score")!;
    this.comboEl = root.querySelector("#hud-combo")!;
    this.accEl = root.querySelector("#hud-acc");
    this.judgeEl = root.querySelector("#hud-judge")!;
    this.progressEl = root.querySelector("#hud-progress-bar")!;
    this.micMeter = root.querySelector("#mic-meter");
    this.buildMicMeter();
  }

  private buildMicMeter(): void {
    if (!this.micMeter) return;
    this.micMeter.innerHTML = "";
    this.bars = [];
    for (let i = 0; i < MIC_BARS; i++) {
      const b = document.createElement("span");
      b.className = "mic-bar";
      this.micMeter.appendChild(b);
      this.bars.push(b);
    }
  }

  update(state: GameState): void {
    this.scoreEl.textContent = String(state.score);
    this.comboEl.textContent = state.combo > 1 ? `${state.combo}×  ⚡${state.multiplier}` : "";

    if (this.accEl) this.accEl.textContent = `${Math.round(liveAccuracy(state) * 100)}%`;

    this.updateMicMeter(state);

    const lj = state.lastJudgment;
    if (lj && lj.t !== this.lastJudgeT) {
      this.lastJudgeT = lj.t;
      this.flashJudgment(lj.type);
    }
  }

  private updateMicMeter(state: GameState): void {
    if (!this.micMeter) return;
    const level = Math.min(1, state.player.rms * 8);
    const voiced = state.player.voiced && level > 0.04;
    const onPitch = state.notes.some((n) => n.active && n.onPitchNow);
    this.micMeter.dataset.state = onPitch ? "hit" : voiced ? "live" : "idle";
    for (let i = 0; i < this.bars.length; i++) {
      const h = voiced ? Math.max(0.08, level * BAR_WEIGHTS[i]) : 0.08;
      this.bars[i].style.transform = `scaleY(${h})`;
    }
  }

  private flashJudgment(type: Judgment): void {
    const labels: Record<Judgment, string> = { perfect: "PERFEITO", good: "BOM", miss: "ERROU" };
    this.judgeEl.textContent = labels[type];
    this.judgeEl.className = "hud-judge"; // reset
    void this.judgeEl.offsetWidth;        // reflow para reiniciar animação
    this.judgeEl.classList.add(type, "show");
  }

  setProgress(frac: number): void {
    this.progressEl.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
  }

  reset(): void {
    this.scoreEl.textContent = "0";
    this.comboEl.textContent = "";
    if (this.accEl) this.accEl.textContent = "100%";
    this.judgeEl.className = "hud-judge";
    this.judgeEl.textContent = "";
    this.progressEl.style.width = "0%";
    this.lastJudgeT = -1;
    if (this.micMeter) {
      this.micMeter.dataset.state = "idle";
      for (const b of this.bars) b.style.transform = "scaleY(0.08)";
    }
  }
}

// Afinação corrente, ponderada (perfect=1, good=0.5), sobre as notas já julgadas.
function liveAccuracy(state: GameState): number {
  let judged = 0;
  let weighted = 0;
  for (const n of state.notes) {
    if (!n.judged) continue;
    judged++;
    if (n.judgment === "perfect") weighted += 1;
    else if (n.judgment === "good") weighted += 0.5;
  }
  return judged > 0 ? weighted / judged : 1;
}
