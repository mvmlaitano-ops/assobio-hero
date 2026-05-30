const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// Frequência (Hz) -> nota MIDI contínua (com casas decimais).
export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

// Nota MIDI -> frequência (Hz). Usada pelo sintetizador de guia.
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface MidiAnalysis {
  midiFloat: number;
  nearestMidi: number;
  cents: number; // desvio em relação à nota inteira mais próxima
  note: string;  // ex: "A5"
}

export function analyzeMidi(hz: number): MidiAnalysis {
  const midiFloat = hzToMidi(hz);
  const nearestMidi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - nearestMidi) * 100);
  const name = NOTE_NAMES[((nearestMidi % 12) + 12) % 12];
  const octave = Math.floor(nearestMidi / 12) - 1;
  return { midiFloat, nearestMidi, cents, note: `${name}${octave}` };
}
