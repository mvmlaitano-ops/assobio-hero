// Saída canônica do AudioEngine, consumida por GameEngine/Renderer (e aqui, pela UI de debug).
export interface PitchFrame {
  t: number;            // AudioContext.currentTime do bloco analisado
  hz: number | null;    // frequência detectada (null = silêncio/baixa confiança)
  midi: number | null;  // nota MIDI inteira mais próxima
  cents: number | null; // desvio de afinação em cents (-50..+50 aprox.)
  note: string | null;  // nome legível da nota (ex: "A5")
  clarity: number;      // confiança do MPM (0..1)
  rms: number;          // energia do bloco (pós-filtros)
  gated: boolean;       // true = bloqueado pelo RMS gate (silêncio)
}

// Mensagem que o worklet posta para a main thread.
export interface WorkletMessage {
  buffer: Float32Array; // janela de 2048 amostras filtradas
  rms: number;
  gated: boolean;
  t: number;
}
