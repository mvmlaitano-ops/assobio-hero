import { Application, Container, Graphics, Text, TextStyle } from "pixi.js";
import type { GameState } from "./GameEngine";
import type { MidiRange } from "./beatmap";

// Tropicália Sonora — tintas riso sobre papel
const C = {
  paper: 0xfbf3e0,
  ink: 0x241a10,
  inkSoft: 0x6b5c45,
  coral: 0xf9462e,
  marigold: 0xffae2b,
  teal: 0x0f8a7e,
  tealDeep: 0x0a4f49,
};
const RIBBON = [C.coral, C.marigold, C.teal]; // ciclo da serpentina

const PX_PER_SEC = 200;
const HITLINE_FRAC = 0.24;
const TRAIL_SECONDS = 2.2;

interface TrailSample { t: number; y: number; voiced: boolean }

export class Renderer {
  app = new Application();
  private range!: MidiRange;
  private bgG = new Graphics();
  private notesG = new Graphics();
  private trailG = new Graphics();
  private cursorG = new Graphics();
  private lyrics = new Container();
  private trail: TrailSample[] = [];

  async init(parent: HTMLElement, range: MidiRange): Promise<void> {
    this.range = range;
    await this.app.init({
      resizeTo: parent,
      background: C.paper,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
    });
    parent.appendChild(this.app.canvas);
    try { await (document as any).fonts?.ready; } catch { /* ok */ }
    this.app.stage.addChild(this.bgG, this.notesG, this.trailG, this.cursorG, this.lyrics);
  }

  private get W(): number { return this.app.screen.width; }
  private get H(): number { return this.app.screen.height; }
  private get hitX(): number { return this.W * HITLINE_FRAC; }

  private midiToY(midi: number): number {
    const pad = 44;
    const top = pad, bottom = this.H - pad;
    const t = (midi - this.range.min) / (this.range.max - this.range.min);
    return bottom - t * (bottom - top);
  }

  private wrapToRange(midi: number): number {
    let m = midi;
    while (m < this.range.min) m += 12;
    while (m > this.range.max) m -= 12;
    return m;
  }

  draw(state: GameState, now: number): void {
    const { W, H, hitX } = this;

    /* ---- fundo: linhas-pauta + brilho reativo discreto ---- */
    this.bgG.clear();
    // pauta sutil por semitom
    for (let m = Math.ceil(this.range.min); m <= this.range.max; m++) {
      const y = this.midiToY(m);
      this.bgG.moveTo(28, y).lineTo(W - 12, y).stroke({ width: 1, color: C.ink, alpha: 0.06 });
    }
    // brilho reativo (discreto) ao redor da linha de acerto
    const glow = Math.min(0.18, state.player.rms * 6);
    this.bgG.rect(hitX - 26, 0, 52, H).fill({ color: C.marigold, alpha: 0.06 + glow });
    // linha de acerto
    this.bgG.rect(hitX - 2.5, 0, 5, H).fill({ color: C.coral, alpha: 0.95 });

    /* ---- notas ---- */
    this.notesG.clear();
    this.lyrics.removeChildren();
    const minT = now - hitX / PX_PER_SEC - 0.5;
    const maxT = now + (W - hitX) / PX_PER_SEC + 0.5;

    for (const nr of state.notes) {
      const n = nr.note;
      if (n.endT < minT || n.startT > maxT) continue;

      const x = hitX + (n.startT - now) * PX_PER_SEC;
      const w = Math.max(8, n.durT * PX_PER_SEC);
      const y = this.midiToY(n.midi);
      const h = 18;

      let color = C.teal, alpha = 0.18, outline = true;
      if (nr.judged) {
        alpha = 0.5; outline = false;
        color = nr.judgment === "miss" ? C.inkSoft : nr.judgment === "perfect" ? C.coral : C.teal;
        if (nr.judgment === "miss") alpha = 0.16;
      } else if (nr.active) {
        outline = false;
        color = nr.onPitchNow ? C.coral : C.marigold;
        alpha = 1;
      }

      this.notesG.roundRect(x, y - h / 2, w, h, 9).fill({ color, alpha });
      if (outline) this.notesG.roundRect(x, y - h / 2, w, h, 9).stroke({ width: 2, color: C.tealDeep, alpha: 0.65 });

      if (n.lyric) {
        const t = new Text({
          text: n.lyric,
          style: new TextStyle({ fill: "#6b5c45", fontFamily: "Space Mono, monospace", fontSize: 11, letterSpacing: 1 }),
        });
        t.anchor.set(0, 1);
        t.position.set(x + 2, y - h / 2 - 3);
        this.lyrics.addChild(t);
      }
    }

    /* ---- serpentina (o sopro vira luz) ---- */
    const playerMidi = state.player.voiced && state.player.midi !== null
      ? this.wrapToRange(state.player.midi) : null;
    this.trail.push({ t: now, y: playerMidi !== null ? this.midiToY(playerMidi) : 0, voiced: playerMidi !== null });
    const cutoff = now - TRAIL_SECONDS;
    while (this.trail.length && this.trail[0].t < cutoff) this.trail.shift();

    this.trailG.clear();
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      if (!a.voiced || !b.voiced) continue;
      const ax = hitX - (now - a.t) * PX_PER_SEC;
      const bx = hitX - (now - b.t) * PX_PER_SEC;
      const age = (now - b.t) / TRAIL_SECONDS;       // 0 perto, 1 longe
      const fade = Math.max(0, 1 - age);
      const width = 3 + fade * 7;
      const ri = ((Math.floor(b.t * 4) % RIBBON.length) + RIBBON.length) % RIBBON.length;
      const color = RIBBON[ri];
      this.trailG.moveTo(ax, a.y).lineTo(bx, b.y).stroke({ width, color, alpha: 0.25 + fade * 0.6, cap: "round", join: "round" });
    }

    /* ---- cursor do jogador ---- */
    this.cursorG.clear();
    if (playerMidi !== null) {
      const y = this.midiToY(playerMidi);
      this.cursorG.circle(hitX, y, 19).fill({ color: C.marigold, alpha: 0.28 });
      this.cursorG.circle(hitX, y, 11).fill({ color: C.marigold });
      this.cursorG.circle(hitX, y, 11).stroke({ width: 3, color: C.ink });
    }
  }

  destroy(): void {
    this.trail = [];
    this.app.destroy(true, { children: true });
  }
}
