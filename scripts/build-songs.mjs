// Gerador de beatmaps do Assobio Hero.
// Compila uma notação compacta de melodias em arquivos JSON (public/songs/*.json)
// + um manifesto (public/songs/index.json) consumido pelo seletor de músicas.
//
// Uso:  node scripts/build-songs.mjs
//
// Notação da melodia (string, tokens separados por espaço):
//   NOTA            -> uma nota de 1 batida           ex.: C5  G#5  Bb4
//   NOTA:dur        -> nota com duração em batidas     ex.: G5:2  E5:0.5  C5:4
//   -               -> pausa de 1 batida
//   -:dur           -> pausa de "dur" batidas
// Notas com duração >= 2 viram automaticamente "sustain".
//
// ──────────────────────────────────────────────────────────────────────
// COMO ADICIONAR SUAS PRÓPRIAS MÚSICAS
// ──────────────────────────────────────────────────────────────────────
// 1. Acrescente um objeto ao array SONGS com a categoria desejada:
//      { id: "minha-musica", title: "Minha Música", artist: "Fulano",
//        category: "Anos 2010", bpm: 120, difficulty: "medium",
//        melody: "C5 E5 G5 C6 ..." }
// 2. Rode:  node scripts/build-songs.mjs
// O seletor do jogo só mostra categorias que tenham pelo menos uma música,
// então as categorias modernas abaixo aparecem assim que você as preencher.
// As transcrições que você adicionar são de sua responsabilidade.
//
// Categorias previstas no app (use exatamente estes rótulos):
//   "Clássicas", "Anos 2000", "Anos 2010", "Rock clássico",
//   "Rock alternativo", "Summer Eletrohits", "As melhores para assobiar"
// As duas de domínio público ("Clássicas" e "As melhores para assobiar")
// já vêm preenchidas. As demais ficam prontas para você popular.

import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "public", "songs");

const PITCH = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

function noteToMidi(token) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(token);
  if (!m) throw new Error(`Nota inválida: ${token}`);
  const [, letter, accidental, octave] = m;
  const key = letter + (accidental === "#" ? "#" : accidental === "b" ? "b" : "");
  const pc = PITCH[key];
  if (pc === undefined) throw new Error(`Classe de altura inválida: ${key}`);
  return 12 * (Number(octave) + 1) + pc;
}

// melodia (string) -> notas com beat/dur/midi calculados
function parseMelody(melody) {
  const notes = [];
  let beat = 0;
  for (const raw of melody.trim().split(/\s+/)) {
    if (!raw) continue;
    const [head, durStr] = raw.split(":");
    const dur = durStr ? Number(durStr) : 1;
    if (head === "-") {
      beat += dur; // pausa: só avança o relógio
      continue;
    }
    const note = { beat: round(beat), dur, midi: noteToMidi(head) };
    if (dur >= 2) note.type = "sustain";
    notes.push(note);
    beat += dur;
  }
  return notes;
}

const round = (n) => Math.round(n * 1000) / 1000;

function buildBeatmap(song) {
  const notes = parseMelody(song.melody);
  const minMidi = notes.reduce((m, n) => Math.min(m, n.midi), Infinity);
  return {
    schema: "assobio-hero/beatmap@1",
    meta: {
      id: song.id,
      title: song.title,
      artist: song.artist ?? "Tradicional",
      charter: "gerador-assobio",
      difficulty: song.difficulty ?? "easy",
      category: song.category,
    },
    audio: { bpm: song.bpm ?? 100, offsetMs: 0, referenceA4: 440 },
    settings: { baseOctaveMidi: minMidi, allowOctaveAgnostic: true },
    notes,
    sections: [{ beat: 0, name: "Melodia" }],
  };
}

// =====================================================================
// CATÁLOGO
// Apenas obras de DOMÍNIO PÚBLICO são incluídas aqui (compositores
// falecidos há mais de 70 anos). As categorias modernas ficam vazias,
// prontas para você preencher (veja o cabeçalho do arquivo).
// Melodias transpostas para a tessitura confortável de assobio (≈ C5–E6).
// =====================================================================
const SONGS = [
  // ----------------------------- CLÁSSICAS -----------------------------
  { id: "ode-to-joy", title: "Ode à Alegria", category: "Clássicas", artist: "L. v. Beethoven", bpm: 116, difficulty: "easy",
    melody: "E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5:1.5 D5:0.5 D5:2 E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5:1.5 C5:0.5 C5:2" },
  { id: "fur-elise", title: "Für Elise", category: "Clássicas", artist: "L. v. Beethoven", bpm: 80, difficulty: "hard",
    melody: "E6 D#6 E6 D#6 E6 B5 D6 C6 A5:2 C5 E5 A5 B5:2 E5 G#5 B5 C6:2 E5 E6 D#6 E6 D#6 E6 B5 D6 C6 A5:2" },
  { id: "eine-kleine", title: "Eine kleine Nachtmusik", category: "Clássicas", artist: "W. A. Mozart", bpm: 132, difficulty: "medium",
    melody: "G5 D5 G5 D5 G5 D5 G5 B5 D6 A5 D6 A5 D6 A5 D6 B5 D6 C6 B5 A5 G5 A5 B5 C6 D6 D6 E6 D6 G5:2" },
  { id: "beethoven-5", title: "Sinfonia Nº 5 (Destino)", category: "Clássicas", artist: "L. v. Beethoven", bpm: 108, difficulty: "easy",
    melody: "G5 G5 G5 Eb5:3 F5 F5 F5 D5:3 G5 G5 G5 Eb5 Ab5 Ab5 Ab5 G5 G5 G5 G5 Eb5:3" },
  { id: "pachelbel-canon", title: "Canon em Ré", category: "Clássicas", artist: "J. Pachelbel", bpm: 96, difficulty: "medium",
    melody: "F#5 E5 D5 C#5 B4 A4 B4 C#5 D5 C#5 B4 A4 G4 F#4 G4 E4 F#5 E5 D5 C#5 B4 A4 B4 C#5 D5:2 A4:2" },
  { id: "vivaldi-spring", title: "Primavera (As Quatro Estações)", category: "Clássicas", artist: "A. Vivaldi", bpm: 120, difficulty: "medium",
    melody: "E5 G#5 G#5 G#5 F#5 E5 B5:2 D#5 E5 D#5 E5 B4:2 E5 G#5 G#5 G#5 F#5 E5 B5:2 D#5 E5 D#5 E5 B4:2" },
  { id: "new-world", title: "Sinfonia do Novo Mundo (Largo)", category: "Clássicas", artist: "A. Dvořák", bpm: 80, difficulty: "easy",
    melody: "E5 G5 G5 E5 D5 C5 D5 E5 G5 E5:3 E5 G5 G5 A5 G5:3 E5 G5 G5 E5 D5 C5 D5 E5 D5 C5 D5:3" },
  { id: "william-tell", title: "Abertura Guilherme Tell", category: "Clássicas", artist: "G. Rossini", bpm: 150, difficulty: "hard",
    melody: "E5 E5 E5 E5 E5 E5 E5 G5 C5 E5 E5 E5 E5 E5 E5 E5 G5 C5 E5 E5 E5 G5 G5 E5 C5 C5 E5 D5 C5 G4 G4:2" },
  { id: "toreador", title: "Marcha do Toreador (Carmen)", category: "Clássicas", artist: "G. Bizet", bpm: 116, difficulty: "medium",
    melody: "C5 A5 A5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 A5 A5 G5 G5 F5 F5 E5:2 A5 A5 G5 F5 E5 D5 C5:2" },
  { id: "habanera", title: "Habanera (Carmen)", category: "Clássicas", artist: "G. Bizet", bpm: 100, difficulty: "hard",
    melody: "D6 C#6 C6 C6 B5 Bb5 A5 A5 A5 A5 Bb5 B5 B5 Bb5 A5 G#5 G5 G5 G5 G5 F#5 G5 G#5 G#5 G5 F#5 F5 F5 E5:3" },
  { id: "blue-danube", title: "Danúbio Azul", category: "Clássicas", artist: "J. Strauss II", bpm: 130, difficulty: "medium",
    melody: "C5 E5 E5 G5:3 G5:2 C5 E5 E5 G5:3 G5:2 C5 E5 G5 C6 A5:2 F5 A5 F5 D5:2 G5 F5 E5:3 G5:2" },
  { id: "surprise-symphony", title: "Sinfonia da Surpresa", category: "Clássicas", artist: "J. Haydn", bpm: 110, difficulty: "easy",
    melody: "C5 C5 E5 E5 G5 G5 E5:2 F5 F5 D5 D5 B4 B4 G4:2 C5 C5 E5 E5 G5 G5 E5:2 F5 D5 G4 B4 C5:3" },
  { id: "trumpet-voluntary", title: "Trumpet Voluntary", category: "Clássicas", artist: "J. Clarke", bpm: 100, difficulty: "medium",
    melody: "D5 D5 D5 G5 G5 A5 B5 B5 A5 B5 C6 B5 A5 G5:2 D5 G5 G5 A5 B5 A5 G5 F#5 G5 A5 D5 G5:3" },
  { id: "wedding-march", title: "Marcha Nupcial", category: "Clássicas", artist: "F. Mendelssohn", bpm: 116, difficulty: "medium",
    melody: "C5 G5:1.5 G5:0.5 C6:2 G5:2 E5 G5 C6 G5 E5 C5 E5 D5:2 C5:1.5 D5:0.5 C5:2 G5:2 C6:3" },
  { id: "bridal-chorus", title: "Coro Nupcial (Lohengrin)", category: "Clássicas", artist: "R. Wagner", bpm: 96, difficulty: "easy",
    melody: "C5 F5 G5 A5:2 C5 F5 G5 A5:2 A5 Bb5 A5 G5 F5 G5 A5 F5:3 C5 F5 G5 A5:2 D6 C6 Bb5 A5 G5 Bb5 A5 G5 F5:3" },
  { id: "pomp-circumstance", title: "Pompa e Circunstância", category: "Clássicas", artist: "E. Elgar", bpm: 88, difficulty: "medium",
    melody: "G5 F5 E5 F5 G5:2 C5:2 C5 D5 E5 F5 G5 A5 G5:3 F5 E5 D5 E5 F5:2 B4:2 B4 C5 D5 E5 D5 C5 C5:3" },
  { id: "morning-mood", title: "Manhã (Peer Gynt)", category: "Clássicas", artist: "E. Grieg", bpm: 96, difficulty: "medium",
    melody: "G5 E5 D5 C5 D5 E5 G5 E5 D5 C5 D5 E5 G5 A5 E5 G5 A5 E5 G5 A5 B5 A5 G5 E5 D5 C5:3" },
  { id: "hall-mountain-king", title: "Na Caverna do Rei da Montanha", category: "Clássicas", artist: "E. Grieg", bpm: 138, difficulty: "hard",
    melody: "C5 D5 Eb5 F5 G5 Eb5 G5:2 F#5 D5 F#5:2 F5 D5 F5:2 C5 D5 Eb5 F5 G5 Eb5 G5 C6 B5 G5 B5:2 C6:2" },
  { id: "brahms-hungarian", title: "Dança Húngara Nº 5", category: "Clássicas", artist: "J. Brahms", bpm: 130, difficulty: "hard",
    melody: "A5 C6 B5 A5 G#5 A5 E5:2 A5 C6 B5 A5 G#5 A5 B5:2 C6 B5 A5 G#5 A5 B5 C6 D6 C6 B5 A5 G#5 A5:3" },
  { id: "minuet-g", title: "Minueto em Sol", category: "Clássicas", artist: "C. Petzold", bpm: 116, difficulty: "medium",
    melody: "D6 G5 A5 B5 C6 D6 G5 G5 E6 C6 D6 E6 F#6 G6 G5 G5 C6 D6 C6 B5 A5 B5 C6 B5 A5 G5 F#5 G5 A5 B5 G5 G5" },
  { id: "jesu-joy", title: "Jesu, Alegria dos Homens", category: "Clássicas", artist: "J. S. Bach", bpm: 100, difficulty: "medium",
    melody: "G5 A5 B5 D6 C6 C6 E6 D6 D6 G6 F#6 G6 D6 B5 G5 A5 B5 C6 D6 E6 D6 C6 B5 A5 B5 G5 A5 B5 C6 A5 F#5 G5:2" },
  { id: "the-entertainer", title: "The Entertainer", category: "Clássicas", artist: "S. Joplin", bpm: 100, difficulty: "hard",
    melody: "D5 D#5 E5 C6:2 E5 C6:2 E5 C6:3 C6 D6 D#6 E6 C6 D6 E6:2 B5 D6 C6:3 D5 D#5 E5 C6:2 E5 C6:2 E5 C6:3" },
  { id: "clair-de-lune", title: "Clair de Lune", category: "Clássicas", artist: "C. Debussy", bpm: 76, difficulty: "hard",
    melody: "Bb5 C6 Db6:2 C6 Bb5 Ab5:2 F5 Db5 F5 Ab5 Bb5:3 Ab5 F5:2 Db5:2 Bb5 C6 Db6:2 C6 Bb5 Ab5 F5 Ab5 Db6:3" },
  { id: "marcha-turca", title: "Marcha Turca", category: "Clássicas", artist: "W. A. Mozart", bpm: 132, difficulty: "hard",
    melody: "B5 A5 G#5 A5 C6:2 D6 C6 B5 C6 E6:2 F6 E6 D#6 E6 B6 A6 G#6 A6 B6 A6 G#6 A6 C7:2" },
  { id: "swan-lake", title: "Lago dos Cisnes", category: "Clássicas", artist: "P. Tchaikovsky", bpm: 92, difficulty: "medium",
    melody: "B4 E5 G5 B5 A5 G5 F#5:3 F#5 G5 A5 B5 G5 E5:2 E5 E5 B5 A5 G5 F#5 E5 B4 E5 G5 B5 A5 G5 F#5:3" },
  { id: "air-g-string", title: "Ária na Corda Sol", category: "Clássicas", artist: "J. S. Bach", bpm: 72, difficulty: "medium",
    melody: "D5:3 C#5:2 D5:1 E5 F#5 D5 G5 F#5 E5 D5:2 C#5 B4 A4 B4 C#5 D5 E5 C#5 A4:2 D5:3 F#5:2 A5:1 G5 F#5 E5:2" },
  { id: "barber-seville", title: "O Barbeiro de Sevilha", category: "Clássicas", artist: "G. Rossini", bpm: 132, difficulty: "hard",
    melody: "C5 C5 C5 E5 G5 G5 G5 C6 C6 C6 C6 B5 A5 G5 F5 E5 D5 C5 E5 G5 C6 G5 E5 C5:2 C5 C5 C5:2" },
  { id: "mozart-sonata", title: "Sonata Fácil (K.545)", category: "Clássicas", artist: "W. A. Mozart", bpm: 120, difficulty: "medium",
    melody: "C5 E5 G5 C6 B5 C6 D6 G5 F5 E5 D5 C5 G5 F5 E5 D5 C5 E5 G5 C6 B5 A5 G5 F5 E5 D5 C5:3" },

  // ---------------------- AS MELHORES PARA ASSOBIAR ----------------------
  // Clássicos de domínio público famosos justamente por serem assobiáveis.
  { id: "colonel-bogey", title: "Marcha Coronel Bogey", category: "As melhores para assobiar", artist: "K. Alford", bpm: 112, difficulty: "medium",
    melody: "C5 A4 - C5 A4 - F5 E5 D5 C5 D5 E5 F5:2 G5 A5 - G5 A5 - C6 B5 A5 G5 A5 B5 C6:2" },
  { id: "can-can", title: "Can-Can (Orfeu no Inferno)", category: "As melhores para assobiar", artist: "J. Offenbach", bpm: 140, difficulty: "hard",
    melody: "C6 G5 A5 G5 F5 E5 F5 G5 C6 G5 A5 G5 F5 E5 D5 C5 E5 E5 F5 G5 A5 G5 F5 E5 D5 C5:2" },
  { id: "liberty-bell", title: "Marcha Liberty Bell", category: "As melhores para assobiar", artist: "J. P. Sousa", bpm: 116, difficulty: "easy",
    melody: "G5 C6 C6 B5 A5 G5 A5 B5 C6:2 G5 D6 D6 C6 B5 A5 B5 C6 D6:2 E6 D6 C6 B5 A5 G5 F5 E5 D5 C5:2" },
  { id: "stars-stripes", title: "Stars and Stripes Forever", category: "As melhores para assobiar", artist: "J. P. Sousa", bpm: 120, difficulty: "medium",
    melody: "E5 G5 - G5 F5 E5 D5 C5 D5 E5:2 G5 C6 - C6 B5 A5 G5 F5 G5 A5 G5:2 E5 G5 C6 E6 D6 C6 B5 A5 G5:2" },
  { id: "radetzky", title: "Marcha Radetzky", category: "As melhores para assobiar", artist: "J. Strauss I", bpm: 124, difficulty: "easy",
    melody: "C5 C5 C5 E5 G5 G5 E5 C5 G5 G5 F5 E5 D5:2 C5 C5 C5 E5 G5 G5 E5 C5 D5 F5 E5 D5 C5:2" },
  { id: "funiculi", title: "Funiculì, Funiculà", category: "As melhores para assobiar", artist: "L. Denza", bpm: 132, difficulty: "medium",
    melody: "G5 G5 A5 B5 C6 B5 A5 G5 E5:2 G5 G5 A5 B5 C6 B5 A5 G5 E5:2 C6 C6 B5 A5 B5 C6 D6 G5 A5 B5 C6:2" },
  { id: "brindisi", title: "Libiamo (La Traviata)", category: "As melhores para assobiar", artist: "G. Verdi", bpm: 120, difficulty: "medium",
    melody: "F5 F5 F5 F5 A5 A5 A5 G5 F5 G5 A5 F5:2 G5 G5 G5 A5 Bb5 A5 G5 F5 E5 F5 G5 E5:2 F5 A5 C6 A5 F5 G5 E5 F5:2" },
  { id: "la-donna-mobile", title: "La donna è mobile (Rigoletto)", category: "As melhores para assobiar", artist: "G. Verdi", bpm: 120, difficulty: "medium",
    melody: "A5 A5 A5 G5 F#5 G5 A5 D5:2 B5 B5 B5 A5 G5 A5 B5 E5:2 C6 B5 A5 B5 A5 G5 F#5 G5 A5 F#5 D5:2" },
  { id: "marche-militaire", title: "Marcha Militar", category: "As melhores para assobiar", artist: "F. Schubert", bpm: 120, difficulty: "easy",
    melody: "G5 G5 G5:1.5 A5:0.5 G5 F#5 G5 D5 G5 G5 G5 A5 B5:2 A5 A5 A5 B5 C6 B5 A5 G5 F#5 G5 A5 D5:2" },
  { id: "bumblebee", title: "O Voo do Besouro", category: "As melhores para assobiar", artist: "N. Rimsky-Korsakov", bpm: 150, difficulty: "hard",
    melody: "E6 D#6 D6 C#6 C6 B5 Bb5 A5 G#5 G5 F#5 F5 E5 D#5 D5 C#5 C5 B4 C5 C#5 D5 D#5 E5 F5 F#5 G5" },
  { id: "brahms-lullaby", title: "Canção de Ninar (Brahms)", category: "As melhores para assobiar", artist: "J. Brahms", bpm: 96, difficulty: "easy",
    melody: "E5 E5 G5:2 E5 E5 G5:2 E5 G5 C6 B5 A5 A5 G5:2 D5 E5 F5 F5 E5 D5 E5 F5 G5:2 D5 E5 F5 G5 A5 D5 G5:2 F5 D5 C5:2" },
  { id: "anvil-chorus", title: "Coro da Bigorna (Il Trovatore)", category: "As melhores para assobiar", artist: "G. Verdi", bpm: 120, difficulty: "medium",
    melody: "C5 E5 G5 G5 G5 A5 G5 E5 G5:2 C5 E5 G5 G5 F5 E5 D5 C5:2 E5 G5 C6 C6 B5 A5 G5 F5 E5 D5 C5:2" },

  // =====================================================================
  // CATEGORIAS PARA VOCÊ PREENCHER (ficam ocultas no app até terem músicas)
  // Descomente e edite. Exemplo de formato em cada uma:
  // ---------------------------------------------------------------------
  // ------------------------------ ANOS 2000 -----------------------------
  // { id: "exemplo-2000", title: "Minha Música dos Anos 2000", artist: "Artista",
  //   category: "Anos 2000", bpm: 120, difficulty: "medium", melody: "C5 E5 G5 ..." },
  //
  // ------------------------------ ANOS 2010 -----------------------------
  // { id: "exemplo-2010", title: "Minha Música dos Anos 2010", artist: "Artista",
  //   category: "Anos 2010", bpm: 120, difficulty: "medium", melody: "C5 E5 G5 ..." },
  //
  // ---------------------------- ROCK CLÁSSICO ---------------------------
  // { id: "exemplo-rock", title: "Meu Rock Clássico", artist: "Banda",
  //   category: "Rock clássico", bpm: 130, difficulty: "medium", melody: "E5 G5 A5 ..." },
  //
  // -------------------------- ROCK ALTERNATIVO --------------------------
  // { id: "exemplo-alt", title: "Meu Rock Alternativo", artist: "Banda",
  //   category: "Rock alternativo", bpm: 140, difficulty: "medium", melody: "A5 E5 D5 ..." },
  //
  // ------------------------- SUMMER ELETROHITS --------------------------
  // { id: "exemplo-eletro", title: "Meu Eletrohit", artist: "DJ",
  //   category: "Summer Eletrohits", bpm: 128, difficulty: "medium", melody: "C5 C6 G5 ..." },
];

// =====================================================================
mkdirSync(OUT_DIR, { recursive: true });

// limpa JSONs antigos (exceto o manifesto, recriado a seguir)
for (const f of readdirSync(OUT_DIR)) {
  if (f.endsWith(".json") && f !== "index.json") unlinkSync(join(OUT_DIR, f));
}

const seen = new Set();
const manifest = [];
for (const song of SONGS) {
  if (seen.has(song.id)) throw new Error(`id duplicado: ${song.id}`);
  seen.add(song.id);
  const bm = buildBeatmap(song);
  writeFileSync(join(OUT_DIR, `${song.id}.json`), JSON.stringify(bm, null, 2) + "\n");
  const beats = bm.notes.reduce((m, n) => Math.max(m, n.beat + n.dur), 0);
  manifest.push({
    id: song.id,
    title: song.title,
    artist: bm.meta.artist,
    difficulty: bm.meta.difficulty,
    category: song.category,
    bpm: bm.audio.bpm,
    notes: bm.notes.length,
    durationSec: Math.round((beats * 60) / bm.audio.bpm),
  });
}

writeFileSync(join(OUT_DIR, "index.json"), JSON.stringify({ schema: "assobio-hero/catalog@1", songs: manifest }, null, 2) + "\n");

console.log(`✓ ${manifest.length} músicas geradas em public/songs/`);
const byCat = manifest.reduce((acc, s) => ((acc[s.category] = (acc[s.category] || 0) + 1), acc), {});
for (const [cat, n] of Object.entries(byCat)) console.log(`  • ${cat}: ${n}`);
