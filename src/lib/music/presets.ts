import { makeStep } from "@/lib/music/project";
import type { ChordStep, LeadVoice, Project, TrackId } from "@/lib/music/types";
import { diatonicQuality, type Quality, type ScaleId } from "@/lib/music/theory";

type PresetStep = {
  degree: number;
  beats: number;
  quality?: Quality;
  inversion?: number;
  octave?: number;
};

export type Preset = {
  id: string;
  group: "cancion" | "hardstyle";
  name: string;
  blurb: string;
  scale: ScaleId;
  bpm?: number;
  steps: PresetStep[];
  patterns?: Partial<Record<TrackId, string>>;
  leadVoice?: LeadVoice;
};

const SONG = {
  kick: "half",
  bass: "sustain",
  chord: "strum",
  lead: "arp",
  hat: "eighth",
  clap: "off",
} as const;

const HS = {
  kick: "four",
  bass: "reverse",
  chord: "offbeat",
  lead: "seq",
  hat: "eighth",
  clap: "back",
} as const;

export const PRESETS: Preset[] = [
  {
    id: "axis",
    group: "cancion",
    name: "I–V–vi–IV",
    blurb: "El eje. Estribillos que siempre cierran.",
    scale: "major",
    bpm: 98,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 4, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 3, beats: 4 },
    ],
    patterns: SONG,
    leadVoice: "pluck",
  },
  {
    id: "sensitive",
    group: "cancion",
    name: "vi–IV–I–V",
    blurb: "Empieza en el relativo. Más íntima.",
    scale: "major",
    bpm: 92,
    steps: [
      { degree: 5, beats: 4 },
      { degree: 3, beats: 4 },
      { degree: 0, beats: 4 },
      { degree: 4, beats: 4 },
    ],
    patterns: SONG,
    leadVoice: "pluck",
  },
  {
    id: "fifties",
    group: "cancion",
    name: "I–vi–IV–V",
    blurb: "Cadencia clásica de canción.",
    scale: "major",
    bpm: 104,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 3, beats: 4 },
      { degree: 4, beats: 4 },
    ],
    patterns: { ...SONG, chord: "stab" },
    leadVoice: "pluck",
  },
  {
    id: "twofive",
    group: "cancion",
    name: "ii–V–I",
    blurb: "Resolución corta para un puente.",
    scale: "major",
    bpm: 110,
    steps: [
      { degree: 1, beats: 4 },
      { degree: 4, beats: 4 },
      { degree: 0, beats: 8 },
    ],
    patterns: { ...SONG, chord: "block", kick: "off" },
    leadVoice: "pluck",
  },
  {
    id: "andalus",
    group: "cancion",
    name: "i–VII–VI–V",
    blurb: "Andaluza. El V queda mayor.",
    scale: "minor",
    bpm: 96,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 6, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 4, beats: 4, quality: "maj" },
    ],
    patterns: { ...SONG, chord: "strum" },
    leadVoice: "pluck",
  },
  {
    id: "canon",
    group: "cancion",
    name: "Canon",
    blurb: "Ocho acordes, dos tiempos cada uno.",
    scale: "major",
    bpm: 86,
    steps: [
      { degree: 0, beats: 2 },
      { degree: 4, beats: 2 },
      { degree: 5, beats: 2 },
      { degree: 2, beats: 2 },
      { degree: 3, beats: 2 },
      { degree: 0, beats: 2 },
      { degree: 3, beats: 2 },
      { degree: 4, beats: 2 },
    ],
    patterns: { ...SONG, kick: "off", chord: "block" },
    leadVoice: "supersaw",
  },
  {
    id: "hs-loop",
    group: "hardstyle",
    name: "i–VI–VII–i",
    blurb: "Loop eufórico. Reverse en el contratiempo.",
    scale: "minor",
    bpm: 150,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 6, beats: 4 },
      { degree: 0, beats: 4 },
    ],
    patterns: HS,
    leadVoice: "supersaw",
  },
  {
    id: "hs-epic",
    group: "hardstyle",
    name: "i–v–VI–VII",
    blurb: "Sube de tensión y no resuelve del todo.",
    scale: "minor",
    bpm: 150,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 4, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 6, beats: 4 },
    ],
    patterns: { ...HS, lead: "stab" },
    leadVoice: "screech",
  },
  {
    id: "hs-power",
    group: "hardstyle",
    name: "Quintas i–VII–VI",
    blurb: "Power chords. Deja hueco al kick.",
    scale: "minor",
    bpm: 155,
    steps: [
      { degree: 0, beats: 4, quality: "5" },
      { degree: 6, beats: 4, quality: "5" },
      { degree: 5, beats: 4, quality: "5" },
      { degree: 6, beats: 2, quality: "5" },
      { degree: 0, beats: 2, quality: "5" },
    ],
    patterns: { ...HS, chord: "stab", lead: "stab" },
    leadVoice: "screech",
  },
  {
    id: "hs-dom",
    group: "hardstyle",
    name: "i–VI–III–VII",
    blurb: "Colores mayores dentro del menor.",
    scale: "minor",
    bpm: 148,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 2, beats: 4 },
      { degree: 6, beats: 4 },
    ],
    patterns: { ...HS, chord: "gate" },
    leadVoice: "supersaw",
  },
  {
    id: "hs-dark",
    group: "hardstyle",
    name: "i–bII–bVI–bVII",
    blurb: "Frigia. Rawstyle, más oscuro.",
    scale: "phrygian",
    bpm: 158,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 1, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 6, beats: 4 },
    ],
    patterns: { ...HS, hat: "sixteenth", lead: "stab" },
    leadVoice: "screech",
  },
  {
    id: "hs-drive",
    group: "hardstyle",
    name: "i–iv–VI–V",
    blurb: "El V mayor empuja el drop.",
    scale: "harmonic",
    bpm: 150,
    steps: [
      { degree: 0, beats: 4 },
      { degree: 3, beats: 4 },
      { degree: 5, beats: 4 },
      { degree: 4, beats: 4 },
    ],
    patterns: { ...HS, bass: "octave" },
    leadVoice: "screech",
  },
];

export function applyPreset(project: Project, preset: Preset): Project {
  const steps: ChordStep[] = preset.steps.map((s) => {
    const step = makeStep(s.degree, project.root, preset.scale, s.beats, s.quality);
    return {
      ...step,
      inversion: s.inversion ?? 0,
      octave: s.octave ?? 4,
    };
  });
  const tracks = { ...project.tracks };
  for (const id of Object.keys(tracks) as TrackId[]) {
    const pattern = preset.patterns?.[id];
    tracks[id] = { ...tracks[id] };
    if (pattern) tracks[id] = { ...tracks[id], pattern };
  }
  if (preset.leadVoice) tracks.lead = { ...tracks.lead, voice: preset.leadVoice };
  return {
    ...project,
    scale: preset.scale,
    bpm: preset.bpm ?? project.bpm,
    steps,
    tracks,
    soloStepId: null,
  };
}

export function surpriseSteps(project: Project, count = 4): ChordStep[] {
  const length = Math.min(8, Math.max(4, count));
  const degrees: number[] = [0];
  const safe = [0, 2, 3, 4, 5, 6].filter((d) => diatonicQuality(project.root, project.scale, d) !== "dim");
  const pool = safe.length ? safe : [0, 3, 4, 5];
  for (let i = 1; i < length - 1; i += 1) {
    const options = pool.filter((d) => d !== degrees[i - 1]);
    degrees.push(options[Math.floor(Math.random() * options.length)] ?? 0);
  }
  const endings = [0, 4, 5].filter((d) => pool.includes(d) && d !== degrees[degrees.length - 1]);
  const endPool = endings.length ? endings : [0];
  degrees.push(endPool[Math.floor(Math.random() * endPool.length)] ?? 0);
  return degrees.map((degree) => makeStep(degree, project.root, project.scale, 4));
}
