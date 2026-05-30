import type { PitchFrame } from "../types";
import type { TimedNote } from "./beatmap";

export type Judgment = "perfect" | "good" | "miss";

export interface NoteRuntime {
  note: TimedNote;
  hitFrames: number;
  totalFrames: number;
  active: boolean;     // sendo cantada agora (no hit window)
  onPitchNow: boolean; // jogador acertando neste exato frame
  judged: boolean;
  judgment: Judgment | null;
}

export interface GameState {
  notes: NoteRuntime[];
  score: number;
  combo: number;
  maxCombo: number;
  multiplier: number;
  player: { midi: number | null; voiced: boolean; rms: number };
  lastJudgment: { type: Judgment; t: number } | null;
}

export interface GameSummary {
  score: number;
  maxCombo: number;
  perfect: number;
  good: number;
  miss: number;
  total: number;
  accuracy: number; // 0..1, ponderado (perfect=1, good=0.5)
}

export interface GameOptions {
  toleranceCents: number;   // janela de afinação aceitável (ex: 70)
  octaveAgnostic: boolean;  // aceitar a nota em qualquer oitava
  perfectCoverage: number;  // % de cobertura para Perfect (ex: 0.85)
  goodCoverage: number;     // % de cobertura para Good (ex: 0.5)
}

const DEFAULTS: GameOptions = {
  toleranceCents: 70,
  octaveAgnostic: true,
  perfectCoverage: 0.85,
  goodCoverage: 0.5,
};

export class GameEngine {
  private rt: NoteRuntime[];
  private opts: GameOptions;
  private player: { midi: number | null; voiced: boolean; rms: number } = { midi: null, voiced: false, rms: 0 };

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private lastJudgment: { type: Judgment; t: number } | null = null;

  constructor(notes: TimedNote[], opts: Partial<GameOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.rt = notes.map((note) => ({
      note,
      hitFrames: 0,
      totalFrames: 0,
      active: false,
      onPitchNow: false,
      judged: false,
      judgment: null,
    }));
  }

  /** Recebe o pitch do AudioEngine (~94 Hz). Apenas armazena o estado atual. */
  onPitch(f: PitchFrame): void {
    this.player = { midi: f.midi, voiced: f.midi !== null, rms: f.rms };
  }

  private centsDiff(playerMidi: number, targetMidi: number): number {
    let d = playerMidi - targetMidi;
    if (this.opts.octaveAgnostic) {
      d = ((d % 12) + 12) % 12;
      if (d > 6) d -= 12;
    }
    return Math.abs(d) * 100;
  }

  private isOnPitch(targetMidi: number): boolean {
    if (this.player.midi === null) return false;
    return this.centsDiff(this.player.midi, targetMidi) <= this.opts.toleranceCents;
  }

  private get multiplier(): number {
    return Math.min(4, 1 + Math.floor(this.combo / 10));
  }

  /** Chamado a cada frame de render (60fps) com o tempo atual da música. */
  update(now: number): void {
    for (const nr of this.rt) {
      const { startT, endT } = nr.note;

      if (!nr.judged && now >= startT && now <= endT) {
        nr.active = true;
        nr.totalFrames++;
        const on = this.isOnPitch(nr.note.midi);
        nr.onPitchNow = on;
        if (on) nr.hitFrames++;
      } else {
        nr.active = false;
        nr.onPitchNow = false;
      }

      if (!nr.judged && now > endT) {
        const cov = nr.totalFrames > 0 ? nr.hitFrames / nr.totalFrames : 0;
        const j: Judgment =
          cov >= this.opts.perfectCoverage ? "perfect" :
          cov >= this.opts.goodCoverage ? "good" : "miss";
        this.applyJudgment(j, now);
        nr.judged = true;
        nr.judgment = j;
      }
    }
  }

  private applyJudgment(j: Judgment, now: number): void {
    if (j === "miss") {
      this.combo = 0;
    } else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const base = j === "perfect" ? 100 : 50;
      this.score += base * this.multiplier;
    }
    this.lastJudgment = { type: j, t: now };
  }

  getState(): GameState {
    return {
      notes: this.rt,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier: this.multiplier,
      player: this.player,
      lastJudgment: this.lastJudgment,
    };
  }

  /** true quando todas as notas já foram julgadas. */
  isFinished(): boolean {
    return this.rt.every((n) => n.judged);
  }

  getSummary(): GameSummary {
    let perfect = 0, good = 0, miss = 0;
    for (const n of this.rt) {
      if (n.judgment === "perfect") perfect++;
      else if (n.judgment === "good") good++;
      else if (n.judgment === "miss") miss++;
    }
    const total = this.rt.length;
    const accuracy = total > 0 ? (perfect + good * 0.5) / total : 0;
    return { score: this.score, maxCombo: this.maxCombo, perfect, good, miss, total, accuracy };
  }
}
