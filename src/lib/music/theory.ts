export const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

export type ScaleId =
  | "major"
  | "minor"
  | "harmonic"
  | "dorian"
  | "phrygian"
  | "mixolydian"
  | "phrygdom";

export const SCALE_ORDER: ScaleId[] = [
  "major",
  "minor",
  "harmonic",
  "dorian",
  "phrygian",
  "mixolydian",
  "phrygdom",
];

export const SCALES: Record<ScaleId, { name: string; intervals: number[] }> = {
  major: { name: "Mayor", intervals: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: "Menor natural", intervals: [0, 2, 3, 5, 7, 8, 10] },
  harmonic: { name: "Menor armónica", intervals: [0, 2, 3, 5, 7, 8, 11] },
  dorian: { name: "Dórica", intervals: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: "Frigia", intervals: [0, 1, 3, 5, 7, 8, 10] },
  mixolydian: { name: "Mixolidia", intervals: [0, 2, 4, 5, 7, 9, 10] },
  phrygdom: { name: "Frigia dominante", intervals: [0, 1, 4, 5, 7, 8, 10] },
};

export type Quality = "maj" | "min" | "dim" | "aug" | "sus2" | "sus4" | "5" | "7" | "maj7" | "m7";

export const QUALITY_ORDER: Quality[] = ["maj", "min", "5", "sus2", "sus4", "7", "m7", "maj7", "dim", "aug"];

export const QUALITY_INTERVALS: Record<Quality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  "5": [0, 7, 12],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
};

export const QUALITY_LABEL: Record<Quality, string> = {
  maj: "maj",
  min: "min",
  dim: "dim",
  aug: "aug",
  sus2: "sus2",
  sus4: "sus4",
  "5": "5",
  "7": "7",
  maj7: "maj7",
  m7: "m7",
};

const FLAT_MAJOR_ROOTS = new Set([1, 3, 5, 6, 8, 10]);

export function prefersFlats(root: number, scale: ScaleId): boolean {
  const r = ((root % 12) + 12) % 12;
  if (scale === "phrygian" || scale === "phrygdom") return true;
  if (scale === "major" || scale === "mixolydian") return FLAT_MAJOR_ROOTS.has(r);
  const relativeMajor = (r + 3) % 12;
  return FLAT_MAJOR_ROOTS.has(relativeMajor);
}

export function spell(pc: number, flats: boolean): string {
  const i = ((pc % 12) + 12) % 12;
  return (flats ? FLAT_NAMES : SHARP_NAMES)[i];
}

export function keyName(root: number, scale: ScaleId): string {
  return spell(root, prefersFlats(root, scale));
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function midiFromPc(pc: number, octave: number): number {
  return (octave + 1) * 12 + (((pc % 12) + 12) % 12);
}

export function noteLabel(midi: number, flats: boolean): string {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return spell(pc, flats) + String(oct);
}

export function chordSymbol(root: number, quality: Quality, flats: boolean): string {
  const n = spell(root, flats);
  switch (quality) {
    case "maj":
      return n;
    case "min":
      return `${n}m`;
    case "dim":
      return `${n}dim`;
    case "aug":
      return `${n}aug`;
    case "sus2":
      return `${n}sus2`;
    case "sus4":
      return `${n}sus4`;
    case "5":
      return `${n}5`;
    case "7":
      return `${n}7`;
    case "maj7":
      return `${n}maj7`;
    case "m7":
      return `${n}m7`;
  }
}

export function diatonicQuality(root: number, scale: ScaleId, degree: number): Quality {
  const pcs = SCALES[scale].intervals;
  const r = pcs[degree % 7];
  const third = pcs[(degree + 2) % 7];
  const fifth = pcs[(degree + 4) % 7];
  const d3 = (third - r + 12) % 12;
  const d5 = (fifth - r + 12) % 12;
  if (d3 === 4 && d5 === 7) return "maj";
  if (d3 === 3 && d5 === 7) return "min";
  if (d3 === 3 && d5 === 6) return "dim";
  if (d3 === 4 && d5 === 8) return "aug";
  return d3 === 3 ? "min" : "maj";
}

export function degreeRoot(keyRoot: number, scale: ScaleId, degree: number): number {
  return (keyRoot + SCALES[scale].intervals[degree % 7]) % 12;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

export function romanNumeral(degree: number, quality: Quality): string {
  const base = ROMAN[degree % 7];
  if (quality === "min" || quality === "m7" || quality === "dim") {
    const lower = base.toLowerCase();
    if (quality === "dim") return `${lower}°`;
    if (quality === "m7") return `${lower}7`;
    return lower;
  }
  if (quality === "aug") return `${base}+`;
  if (quality === "7") return `${base}7`;
  if (quality === "maj7") return `${base}Δ`;
  if (quality === "sus2") return `${base}sus2`;
  if (quality === "sus4") return `${base}sus4`;
  if (quality === "5") return `${base}5`;
  return base;
}

export function chordNotes(rootPc: number, quality: Quality, octave: number, inversion: number): number[] {
  const intervals = QUALITY_INTERVALS[quality];
  const notes = intervals.map((i) => midiFromPc(rootPc, octave) + i);
  const inv = Math.max(0, Math.min(inversion, notes.length - 1));
  for (let i = 0; i < inv; i += 1) {
    const n = notes.shift();
    if (n !== undefined) notes.push(n + 12);
  }
  return notes;
}

export function formatPosition(index: number): string {
  if (index < 0) return "1.1.1";
  const six = index % 4;
  const beat = Math.floor(index / 4);
  const bar = Math.floor(beat / 4) + 1;
  const beatInBar = (beat % 4) + 1;
  return `${bar}.${beatInBar}.${six + 1}`;
}
