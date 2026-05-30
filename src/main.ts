import "./style.css";
import { AudioEngine } from "./audio/AudioEngine";
import { DebugPanel } from "./ui/debug";
import { GameController } from "./game/GameController";
import { loadCatalog, type CatalogSong } from "./game/beatmap";
import type { GameSummary } from "./game/GameEngine";

const root = document.getElementById("app")!;
const engine = new AudioEngine();

/* =============================== Router =============================== */
type Screen = "onboarding" | "songs" | "game" | "results";
const screens: Record<Screen, HTMLElement> = {
  onboarding: root.querySelector("#screen-onboarding")!,
  songs: root.querySelector("#screen-songs")!,
  game: root.querySelector("#screen-game")!,
  results: root.querySelector("#screen-results")!,
};

function showScreen(name: Screen) {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle("hidden", key !== name);
  window.scrollTo({ top: 0 });
}

const ONBOARDED_KEY = "ah_onboarded";
const bestKey = (id: string) => `ah_best_${id}`;
const getBest = (id: string) => Number(localStorage.getItem(bestKey(id)) ?? 0);

function applyEngineDefaults() {
  engine.clarityThreshold = 0.9;
  engine.setRmsThreshold(0.012);
}

/* ============================ Onboarding ============================= */
const onb = screens.onboarding;
const onbPanel = new DebugPanel(onb); // "possui" o stream de pitch durante o teste
const onbProgress = onb.querySelector<HTMLElement>("#onb-progress-fill")!;
const onbSkip = onb.querySelector<HTMLButtonElement>("#onb-skip")!;
const onbSteps = Array.from(onb.querySelectorAll<HTMLElement>(".onb-step"));
const onbDots = Array.from(onb.querySelectorAll<HTMLElement>("#onb-dots .dot"));
const onbCta = onb.querySelector<HTMLButtonElement>("#onb-cta")!;
const onbPerm = onb.querySelector<HTMLElement>("#onb-perm-status")!;

const CTA_LABELS = ["Vamos lá", "Liberar microfone", "Continuar"];
let onbStep = 0;

function renderOnb() {
  onbSteps.forEach((s) => s.classList.toggle("hidden", Number(s.dataset.step) !== onbStep));
  onbDots.forEach((d, i) => d.classList.toggle("active", i === onbStep));
  onbProgress.style.width = `${((onbStep + 1) / onbSteps.length) * 100}%`;
  onbCta.textContent = CTA_LABELS[onbStep];
  onbSkip.classList.toggle("hidden", onbStep === onbSteps.length - 1);
}

function bindDebug() {
  engine.onFrame = (frame) => onbPanel.update(frame);
}

async function finishOnboarding() {
  localStorage.setItem(ONBOARDED_KEY, "1");
  if (engine.isRunning) await engine.stop();
  goSongs();
}

onbCta.addEventListener("click", async () => {
  if (onbStep === 0) {
    onbStep = 1;
    renderOnb();
    return;
  }
  if (onbStep === 1) {
    onbCta.disabled = true;
    onbPerm.dataset.state = "wait";
    onbPerm.textContent = "liberando o microfone…";
    try {
      await engine.start();
      applyEngineDefaults();
      bindDebug();
      onbPerm.dataset.state = "granted";
      onbPerm.textContent = "microfone pronto ✓";
      onbStep = 2;
      renderOnb();
    } catch (err) {
      onbPerm.dataset.state = "error";
      onbPerm.textContent = `não deu: ${(err as Error).message}`;
    } finally {
      onbCta.disabled = false;
    }
    return;
  }
  // passo final
  await finishOnboarding();
});

onbSkip.addEventListener("click", finishOnboarding);

// re-afinar a partir da tela de músicas
async function openTuner() {
  showScreen("onboarding");
  onbStep = 1;
  renderOnb();
}

/* ============================== Músicas ============================== */
const DIFF_LABEL: Record<string, string> = { easy: "fácil", medium: "médio", hard: "difícil" };
const CATEGORY_ORDER = [
  "Clássicas",
  "Anos 2000",
  "Anos 2010",
  "Rock clássico",
  "Rock alternativo",
  "Summer Eletrohits",
  "As melhores para assobiar",
];
const CATEGORY_ICON: Record<string, string> = {
  "Clássicas": "🎻",
  "Anos 2000": "💿",
  "Anos 2010": "📱",
  "Rock clássico": "🎸",
  "Rock alternativo": "🤘",
  "Summer Eletrohits": "☀️",
  "As melhores para assobiar": "😗",
};

let catalog: CatalogSong[] = [];
let diffFilter = "all";
let searchQuery = "";

const songSearch = screens.songs.querySelector<HTMLInputElement>("#song-search")!;
const filterChips = Array.from(screens.songs.querySelectorAll<HTMLButtonElement>("#filter-chips .chip"));
const songList = screens.songs.querySelector<HTMLElement>("#song-list")!;
const songEmpty = screens.songs.querySelector<HTMLElement>("#song-empty")!;
const songsTune = screens.songs.querySelector<HTMLButtonElement>("#songs-tune")!;

function catRank(c: string) {
  const i = CATEGORY_ORDER.indexOf(c);
  return i === -1 ? 999 : i;
}

function filteredSongs(): CatalogSong[] {
  const q = searchQuery.trim().toLowerCase();
  return catalog
    .filter((s) => diffFilter === "all" || s.difficulty === diffFilter)
    .filter((s) => !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q))
    .sort((a, b) => catRank(a.category) - catRank(b.category) || a.title.localeCompare(b.title));
}

function renderSongs() {
  const list = filteredSongs();
  songList.innerHTML = "";
  songEmpty.classList.toggle("hidden", list.length > 0);

  for (const s of list) {
    const diff = DIFF_LABEL[s.difficulty] ?? s.difficulty;
    const best = getBest(s.id);

    const row = document.createElement("button");
    row.className = "song-row";
    row.type = "button";
    row.innerHTML = `
      <span class="song-cover" data-diff="${s.difficulty}">${CATEGORY_ICON[s.category] ?? "🎵"}</span>
      <span class="song-info">
        <span class="song-title">${escapeHtml(s.title)}</span>
        <span class="song-sub">${escapeHtml(s.artist)} · ${diff} · ${s.durationSec}s</span>
      </span>
      ${best > 0 ? `<span class="song-best">★ ${best}</span>` : `<span class="song-go">▸</span>`}
    `;
    row.addEventListener("click", () => enterGame(s));
    songList.appendChild(row);
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

function goSongs() {
  showScreen("songs");
  renderSongs(); // atualiza recordes ao voltar
}

songSearch.addEventListener("input", () => {
  searchQuery = songSearch.value;
  renderSongs();
});
filterChips.forEach((chip) =>
  chip.addEventListener("click", () => {
    diffFilter = chip.dataset.diff ?? "all";
    filterChips.forEach((c) => c.classList.toggle("active", c === chip));
    renderSongs();
  }),
);
songsTune.addEventListener("click", openTuner);

async function initCatalog() {
  try {
    catalog = await loadCatalog(`${import.meta.env.BASE_URL}songs/index.json`);
  } catch (err) {
    songEmpty.textContent = `erro ao carregar músicas: ${(err as Error).message}`;
    songEmpty.classList.remove("hidden");
    return;
  }
  renderSongs();
}
void initCatalog();

/* =============================== Jogo ================================ */
const stage = screens.game.querySelector<HTMLElement>("#stage")!;
const hudRoot = screens.game.querySelector<HTMLElement>(".hud")!;
const gameSongName = screens.game.querySelector<HTMLElement>("#game-songname")!;
const gameStatus = screens.game.querySelector<HTMLElement>("#game-status")!;
const gameBack = screens.game.querySelector<HTMLButtonElement>("#game-back")!;
const gamePause = screens.game.querySelector<HTMLButtonElement>("#game-pause")!;
const gameReady = screens.game.querySelector<HTMLElement>("#game-ready")!;
const gameStart = screens.game.querySelector<HTMLButtonElement>("#game-start")!;
const guideToggle = screens.game.querySelector<HTMLInputElement>("#guide")!;
const pauseSheet = screens.game.querySelector<HTMLElement>("#pause-sheet")!;
const pauseResume = screens.game.querySelector<HTMLButtonElement>("#pause-resume")!;
const pauseQuit = screens.game.querySelector<HTMLButtonElement>("#pause-quit")!;

let controller: GameController | null = null;
let currentSong: CatalogSong | null = null;

function enterGame(song: CatalogSong) {
  currentSong = song;
  showScreen("game");
  gameSongName.textContent = song.title;
  gameStatus.textContent = "Ouça a melodia e assobie junto.";
  gameReady.classList.remove("hidden");
  pauseSheet.classList.add("hidden");
  gamePause.disabled = true;
  gameStart.disabled = false;
}

async function startGame() {
  if (!currentSong) return;
  gameReady.classList.add("hidden");
  gameStart.disabled = true;

  controller = new GameController(engine, stage, hudRoot, {
    onStatus: (t) => (gameStatus.textContent = t),
    onFinish: (s) => finishGame(s),
  });

  const songId = currentSong.id;
  try {
    // o clique fornece o gesto exigido p/ liberar áudio
    await engine.start();
    applyEngineDefaults();
    await controller.start(`${import.meta.env.BASE_URL}songs/${songId}.json`, guideToggle.checked);
    gamePause.disabled = false;
  } catch (err) {
    gameStatus.textContent = `Erro: ${(err as Error).message}`;
    gameReady.classList.remove("hidden");
    gameStart.disabled = false;
  }
}

function teardownGame() {
  controller?.stop();
  controller = null;
  void engine.stop();
  pauseSheet.classList.add("hidden");
  gamePause.disabled = true;
}

function finishGame(summary: GameSummary) {
  controller?.stop();
  controller = null;
  void engine.stop();
  showResults(summary, currentSong);
}

gameStart.addEventListener("click", startGame);

gameBack.addEventListener("click", () => {
  teardownGame();
  goSongs();
});

gamePause.addEventListener("click", async () => {
  if (!controller) return;
  await controller.pause();
  pauseSheet.classList.remove("hidden");
});
pauseResume.addEventListener("click", async () => {
  if (!controller) return;
  pauseSheet.classList.add("hidden");
  await controller.resume();
});
pauseQuit.addEventListener("click", () => {
  teardownGame();
  goSongs();
});

/* ============================= Resultado ============================= */
const resGrade = screens.results.querySelector<HTMLElement>("#result-grade")!;
const resSong = screens.results.querySelector<HTMLElement>("#result-song")!;
const resScore = screens.results.querySelector<HTMLElement>("#result-score")!;
const resAcc = screens.results.querySelector<HTMLElement>("#result-acc")!;
const jbPerfect = screens.results.querySelector<HTMLElement>("#jb-perfect")!;
const jbGood = screens.results.querySelector<HTMLElement>("#jb-good")!;
const jbMiss = screens.results.querySelector<HTMLElement>("#jb-miss")!;
const resCombo = screens.results.querySelector<HTMLElement>("#result-combo")!;
const resPerfect = screens.results.querySelector<HTMLElement>("#result-perfect")!;
const resGood = screens.results.querySelector<HTMLElement>("#result-good")!;
const resMiss = screens.results.querySelector<HTMLElement>("#result-miss")!;
const resBest = screens.results.querySelector<HTMLElement>("#result-best")!;
const resHome = screens.results.querySelector<HTMLButtonElement>("#result-home")!;
const resReplay = screens.results.querySelector<HTMLButtonElement>("#result-replay")!;

function gradeFor(acc100: number): string {
  if (acc100 >= 95) return "S";
  if (acc100 >= 88) return "A";
  if (acc100 >= 78) return "B";
  if (acc100 >= 65) return "C";
  return "D";
}

let countRaf = 0;
function countUp(el: HTMLElement, target: number, dur = 900) {
  cancelAnimationFrame(countRaf);
  const t0 = performance.now();
  const tick = (now: number) => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(target * eased));
    if (p < 1) countRaf = requestAnimationFrame(tick);
  };
  countRaf = requestAnimationFrame(tick);
}

function showResults(s: GameSummary, song: CatalogSong | null) {
  const acc100 = Math.round(s.accuracy * 100);
  const grade = gradeFor(acc100);
  resGrade.textContent = grade;
  resGrade.dataset.grade = grade;
  resSong.textContent = song?.title ?? "";
  resAcc.textContent = `${acc100}% afinado`;

  const total = Math.max(1, s.perfect + s.good + s.miss);
  jbPerfect.style.width = `${(s.perfect / total) * 100}%`;
  jbGood.style.width = `${(s.good / total) * 100}%`;
  jbMiss.style.width = `${(s.miss / total) * 100}%`;

  resCombo.textContent = String(s.maxCombo);
  resPerfect.textContent = String(s.perfect);
  resGood.textContent = String(s.good);
  resMiss.textContent = String(s.miss);

  if (song) {
    const prev = getBest(song.id);
    if (s.score > prev) {
      localStorage.setItem(bestKey(song.id), String(s.score));
      resBest.textContent = "🏆 novo recorde!";
    } else {
      resBest.textContent = `recorde: ${prev}`;
    }
  } else {
    resBest.textContent = "";
  }

  showScreen("results");
  countUp(resScore, s.score);
}

resHome.addEventListener("click", goSongs);
resReplay.addEventListener("click", () => {
  if (currentSong) enterGame(currentSong);
  else goSongs();
});

/* ============================== Arranque ============================= */
renderOnb();
if (localStorage.getItem(ONBOARDED_KEY)) {
  goSongs();
} else {
  showScreen("onboarding");
}
