// Formato declarativo do beatmap (ver Documento de Arquitetura, seção 3).

export interface BeatmapNote {
  beat: number;            // posição em batidas
  dur: number;             // duração em batidas
  midi: number;            // altura alvo (nota MIDI)
  lyric?: string;
  type?: "normal" | "sustain";
}

export interface Beatmap {
  schema: string;
  meta: { id: string; title: string; artist: string; difficulty?: string; category?: string };
  audio: { bpm: number; offsetMs?: number; referenceA4?: number; src?: string };
  settings?: { baseOctaveMidi?: number; allowOctaveAgnostic?: boolean };
  notes: BeatmapNote[];
  sections?: { beat: number; name: string }[];
}

// Entrada do catálogo (public/songs/index.json) usada pelo seletor de músicas.
export interface CatalogSong {
  id: string;
  title: string;
  artist: string;
  difficulty: string;
  category: string;
  bpm: number;
  notes: number;
  durationSec: number;
}

export interface Catalog {
  schema: string;
  songs: CatalogSong[];
}

export async function loadCatalog(url: string): Promise<CatalogSong[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar catálogo: ${res.status}`);
  const cat = (await res.json()) as Catalog;
  return cat.songs;
}

// Nota já convertida para o domínio do tempo (segundos).
export interface TimedNote {
  startT: number;
  endT: number;
  durT: number;
  midi: number;
  lyric?: string;
  sustain: boolean;
}

export async function loadBeatmap(url: string): Promise<Beatmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar beatmap: ${res.status}`);
  return (await res.json()) as Beatmap;
}

// Converte batidas -> segundos usando BPM e offset.
export function timeNotes(bm: Beatmap): TimedNote[] {
  const secPerBeat = 60 / bm.audio.bpm;
  const offset = (bm.audio.offsetMs ?? 0) / 1000;
  return bm.notes.map((n) => {
    const startT = n.beat * secPerBeat + offset;
    const durT = n.dur * secPerBeat;
    return {
      startT,
      endT: startT + durT,
      durT,
      midi: n.midi,
      lyric: n.lyric,
      sustain: n.type === "sustain",
    };
  });
}

export interface MidiRange {
  min: number;
  max: number;
}

export function midiRange(notes: TimedNote[]): MidiRange {
  let min = Infinity;
  let max = -Infinity;
  for (const n of notes) {
    if (n.midi < min) min = n.midi;
    if (n.midi > max) max = n.midi;
  }
  // padding de 2 semitons para respiro visual
  return { min: min - 2, max: max + 2 };
}

export function songDuration(notes: TimedNote[]): number {
  return notes.reduce((m, n) => Math.max(m, n.endT), 0);
}
