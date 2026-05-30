import type { AudioEngine } from "../audio/AudioEngine";
import { loadBeatmap, timeNotes, midiRange, songDuration, type TimedNote } from "./beatmap";
import { GameEngine, type GameSummary } from "./GameEngine";
import { Transport } from "./Transport";
import { Renderer } from "./Renderer";
import { GameHUD } from "./GameHUD";

interface ControllerHooks {
  onStatus?: (text: string) => void;
  onFinish?: (summary: GameSummary) => void;
}

// Orquestra áudio + clock + lógica + render para uma sessão de jogo.
export class GameController {
  private game?: GameEngine;
  private transport?: Transport;
  private renderer?: Renderer;
  private hud: GameHUD;
  private tickFn?: () => void;
  private endTime = 0;
  private finished = false;
  private paused = false;

  constructor(
    private engine: AudioEngine,
    private stage: HTMLElement,
    hudRoot: HTMLElement,
    private hooks: ControllerHooks = {},
  ) {
    this.hud = new GameHUD(hudRoot);
  }

  async start(beatmapUrl: string, playGuide: boolean): Promise<void> {
    this.hooks.onStatus?.("Carregando…");
    // garante microfone (o clique no botão fornece o gesto exigido)
    await this.engine.start();

    const bm = await loadBeatmap(beatmapUrl);
    const notes: TimedNote[] = timeNotes(bm);
    const range = midiRange(notes);
    this.endTime = songDuration(notes);
    this.finished = false;
    this.paused = false;

    this.game = new GameEngine(notes, {
      octaveAgnostic: bm.settings?.allowOctaveAgnostic ?? true,
    });
    // redireciona o stream de pitch para o jogo
    this.engine.onFrame = (f) => this.game!.onPitch(f);

    this.hud.reset();
    this.renderer = new Renderer();
    await this.renderer.init(this.stage, range);

    this.transport = new Transport(this.engine.context!);
    this.transport.start(notes, playGuide);

    this.hooks.onStatus?.(playGuide ? "Ouça e assobie junto 🎵" : "Pode assobiar 🎵");

    this.tickFn = () => {
      const now = this.transport!.now();
      this.game!.update(now);
      const state = this.game!.getState();
      this.renderer!.draw(state, now);
      this.hud.update(state);
      this.hud.setProgress(now / this.endTime);

      if (!this.finished && now > this.endTime + 1 && this.game!.isFinished()) {
        this.finished = true;
        this.hooks.onFinish?.(this.game!.getSummary());
      }
    };
    this.renderer.app.ticker.add(this.tickFn);
  }

  get isPaused(): boolean {
    return this.paused;
  }

  // Pausa congelando o AudioContext: o relógio mestre (currentTime) para,
  // junto com a melodia-guia e o stream de pitch. Retomar continua de onde parou.
  async pause(): Promise<void> {
    if (this.paused || this.finished) return;
    const ctx = this.engine.context;
    if (ctx && ctx.state === "running") await ctx.suspend();
    this.paused = true;
  }

  async resume(): Promise<void> {
    if (!this.paused) return;
    const ctx = this.engine.context;
    if (ctx && ctx.state === "suspended") await ctx.resume();
    this.paused = false;
  }

  stop(): void {
    this.transport?.stop();
    if (this.renderer && this.tickFn) this.renderer.app.ticker.remove(this.tickFn);
    this.renderer?.destroy();
    this.renderer = undefined;
    this.transport = undefined;
    this.game = undefined;
    this.tickFn = undefined;
  }
}
