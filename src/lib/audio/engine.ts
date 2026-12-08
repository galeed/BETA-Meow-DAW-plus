import { hitsForSlice } from "@/lib/music/patterns";
import { loopSixteenths } from "@/lib/music/project";
import type { Hit, LeadVoice, Project, TrackId, TrackState } from "@/lib/music/types";
import { TRACK_IDS } from "@/lib/music/types";
import { midiToFreq } from "@/lib/music/theory";
import { audioBufferToWav } from "@/lib/music/wav";

type Graph = {
  ctx: BaseAudioContext;
  master: GainNode;
  duck: GainNode;
  analyser: AnalyserNode;
  tracks: Record<TrackId, GainNode>;
  curves: Map<number, Float32Array>;
  sources: AudioScheduledSourceNode[];
};

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

let readProject: () => Project = () => {
  throw new Error("Meow DAW aún no está listo");
};

let live: Graph | null = null;
let playing = false;
let timer = 0;
let nextIndex = 0;
let playOriginTime = 0;
let playOriginIndex = 0;
let clockBpm = 150;
let endAbs = Infinity;
let mixStamp = "";

export function bindProject(fn: () => Project) {
  readProject = fn;
}

export function getAnalyser(): AnalyserNode | null {
  return live?.analyser ?? null;
}

export function isPlaying(): boolean {
  return playing;
}

export function getPlayIndex(): number {
  if (!playing || !live || !(live.ctx instanceof AudioContext)) return -1;
  const project = readProject();
  syncClock(project.bpm);
  const abs = absoluteIndex();
  if (!project.loop && abs >= endAbs) return -1;
  const loop16 = loopSixteenths(project);
  return ((Math.floor(abs) % loop16) + loop16) % loop16;
}

export async function togglePlayback() {
  if (playing) stopPlayback();
  else await startPlayback();
}

export async function startPlayback() {
  const graph = ensureLive();
  const ctx = graph.ctx;
  if (ctx instanceof AudioContext && ctx.state !== "running") await ctx.resume();
  const project = readProject();
  stopSources(graph);
  graph.duck.gain.cancelScheduledValues(0);
  graph.duck.gain.setValueAtTime(1, ctx.currentTime);
  clockBpm = project.bpm;
  playOriginTime = ctx.currentTime + 0.06;
  playOriginIndex = 0;
  nextIndex = 0;
  endAbs = project.loop ? Infinity : loopSixteenths(project);
  playing = true;
  mixStamp = "";
  window.clearInterval(timer);
  timer = window.setInterval(tick, 25);
  tick();
}

export function stopPlayback() {
  playing = false;
  window.clearInterval(timer);
  if (!live) return;
  stopSources(live);
  const now = live.ctx.currentTime;
  live.duck.gain.cancelScheduledValues(now);
  live.duck.gain.setValueAtTime(1, now);
}

export async function previewChord(midis: number[]) {
  const graph = ensureLive();
  const ctx = graph.ctx;
  if (ctx instanceof AudioContext && ctx.state !== "running") await ctx.resume();
  const project = readProject();
  applyMix(graph, project);
  const t = ctx.currentTime + 0.02;
  const track = project.tracks.chord;
  midis.forEach((midi) => {
    triggerTonal(graph, t, midi, 0.45, 0.8, 0, { ...track, decay: 0.55 }, "chord");
  });
}

export async function playRiser() {
  const graph = ensureLive();
  const ctx = graph.ctx;
  if (ctx instanceof AudioContext && ctx.state !== "running") await ctx.resume();
  const project = readProject();
  applyMix(graph, project);
  triggerRiser(graph, ctx.currentTime + 0.02, 2.2);
}

export async function renderWav(project: Project, loops: number): Promise<Blob> {
  const loop16 = loopSixteenths(project);
  const total16 = loop16 * Math.max(1, loops);
  const sp16 = 60 / project.bpm / 4;
  const duration = total16 * sp16 + 1.4;
  const ctx = new OfflineAudioContext(2, Math.ceil(44100 * duration), 44100);
  const graph = createGraph(ctx);
  applyMix(graph, project);
  const start = 0.05;
  let lastDuck = -1;
  for (let i = 0; i < total16; i += 1) {
    const time = start + i * sp16;
    const hits = hitsForSlice(project, i);
    for (const h of hits) fire(graph, project, h, time + h.offsetBeats * (60 / project.bpm));
    if (hits.some((h) => h.track === "kick") && time > lastDuck) {
      graph.duck.gain.setValueAtTime(0.28, time);
      graph.duck.gain.linearRampToValueAtTime(1, time + 0.09);
      lastDuck = time + 0.09;
    }
  }
  const rendered = await ctx.startRendering();
  return audioBufferToWav(rendered);
}

function ensureLive(): Graph {
  if (!live) {
    const ctx = new AudioContext();
    live = createGraph(ctx);
  }
  return live;
}

function tick() {
  if (!playing || !live || !(live.ctx instanceof AudioContext)) return;
  const project = readProject();
  const ctx = live.ctx;
  syncClock(project.bpm);
  applyMix(live, project);
  const sp16 = 60 / clockBpm / 4;
  const now = ctx.currentTime;
  const absNow = absoluteIndex();
  if (!project.loop && absNow >= endAbs) {
    stopPlayback();
    return;
  }
  const horizon = absNow + 0.22 / sp16;
  let guard = 0;
  while (nextIndex < horizon && guard < 64) {
    guard += 1;
    if (!project.loop && nextIndex >= endAbs) break;
    const time = playOriginTime + (nextIndex - playOriginIndex) * sp16;
    if (time >= now - 0.03) {
      const hits = hitsForSlice(project, nextIndex);
      for (const h of hits) fire(live, project, h, time + h.offsetBeats * (60 / clockBpm));
      if (hits.some((h) => h.track === "kick")) {
        const duckAt = Math.max(time, now);
        try {
          live.duck.gain.setValueAtTime(0.28, duckAt);
          live.duck.gain.linearRampToValueAtTime(1, duckAt + 0.09);
        } catch {
          live.duck.gain.cancelScheduledValues(now);
          live.duck.gain.setValueAtTime(1, now);
        }
      }
    }
    nextIndex += 1;
  }
}

function syncClock(bpm: number) {
  if (!live || bpm === clockBpm) return;
  const ctx = live.ctx;
  const abs = absoluteIndex();
  playOriginIndex = abs;
  playOriginTime = ctx.currentTime;
  clockBpm = bpm;
}

function absoluteIndex(): number {
  if (!live) return 0;
  const sp16 = 60 / clockBpm / 4;
  return playOriginIndex + (live.ctx.currentTime - playOriginTime) / sp16;
}

function applyMix(graph: Graph, project: Project) {
  const offline = graph.ctx instanceof OfflineAudioContext;
  if (!offline) {
    const stamp = `${project.master}|${TRACK_IDS.map((id) => {
      const t = project.tracks[id];
      return `${t.mute ? 0 : t.volume.toFixed(3)}`;
    }).join(",")}`;
    if (stamp === mixStamp && graph === live) return;
    if (graph === live) mixStamp = stamp;
  }
  const now = graph.ctx.currentTime;
  if (offline) {
    graph.master.gain.value = project.master;
    for (const id of TRACK_IDS) {
      const t = project.tracks[id];
      graph.tracks[id].gain.value = t.mute ? 0 : t.volume;
    }
    return;
  }
  graph.master.gain.setTargetAtTime(project.master, now, 0.015);
  for (const id of TRACK_IDS) {
    const t = project.tracks[id];
    graph.tracks[id].gain.setTargetAtTime(t.mute ? 0 : t.volume, now, 0.015);
  }
}

function fire(graph: Graph, project: Project, h: Hit, time: number) {
  const when = graph.ctx instanceof AudioContext ? Math.max(time, graph.ctx.currentTime + 0.001) : time;
  const spb = 60 / (graph === live ? clockBpm : project.bpm);
  const dur = Math.max(0.05, h.durBeats * spb);
  const track = project.tracks[h.track];
  if (h.track === "kick") triggerKick(graph, when, track);
  else if (h.track === "hat") triggerHat(graph, when, h.midi === 46, h.velocity, track);
  else if (h.track === "clap") triggerClap(graph, when, h.velocity, track);
  else if (h.track === "bass") triggerBass(graph, when, h.midi, dur, h.velocity, h.glideSemis, track);
  else triggerTonal(graph, when, h.midi, dur, h.velocity, h.glideSemis, track, h.track === "lead" ? "lead" : "chord");
}

function createGraph(ctx: BaseAudioContext): Graph {
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 6;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;
  const clip = ctx.createWaveShaper();
  clip.curve = softClip() as Float32Array<ArrayBuffer>;
  clip.oversample = "2x";
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.78;
  const duck = ctx.createGain();
  duck.gain.value = 1;

  master.connect(comp);
  comp.connect(clip);
  clip.connect(analyser);
  analyser.connect(ctx.destination);
  duck.connect(master);

  const tracks = {} as Record<TrackId, GainNode>;
  for (const id of TRACK_IDS) {
    const gain = ctx.createGain();
    gain.gain.value = 0.8;
    if (id === "kick" || id === "hat" || id === "clap") gain.connect(master);
    else gain.connect(duck);
    tracks[id] = gain;
  }

  return { ctx, master, duck, analyser, tracks, curves: new Map(), sources: [] };
}

function triggerKick(graph: Graph, time: number, track: TrackState) {
  const { ctx } = graph;
  const dest = graph.tracks.kick;
  const decay = 0.16 + track.decay * 0.42;
  const punch = 150 + track.cutoff * 150;
  const body = 42 + track.decay * 10;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(punch, time);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, body), time + 0.05);
  const gain = ctx.createGain();
  const drive = shaper(graph, 0.2 + track.drive * 0.7);
  adsr(gain.gain, time, decay, 0.95);
  osc.connect(drive);
  drive.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + decay + 0.05);

  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(Math.max(30, body), time);
  const subGain = ctx.createGain();
  adsr(subGain.gain, time, decay, 0.45);
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(time);
  sub.stop(time + decay + 0.05);

  const clickLen = 0.01 + track.cutoff * 0.012;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1400;
  const click = ctx.createGain();
  adsr(click.gain, time, clickLen, 0.22 + track.cutoff * 0.35);
  src.connect(hp);
  hp.connect(click);
  click.connect(dest);
  src.start(time);
  src.stop(time + clickLen + 0.02);
  arm(graph, osc, [osc, drive, gain, sub, subGain, src, hp, click]);
}

function triggerBass(
  graph: Graph,
  time: number,
  midi: number,
  dur: number,
  vel: number,
  glide: number,
  track: TrackState,
) {
  const { ctx } = graph;
  const dest = graph.tracks.bass;
  const glideT = 0.035 + track.decay * 0.15;
  const cutoff = 160 + track.cutoff * 1800;
  const mix = ctx.createGain();
  const oscs: OscillatorNode[] = [];
  for (const cents of [-7, 0, 8]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.detune.setValueAtTime(cents, time);
    glideFreq(osc.frequency, time, midi + glide, midi, glide === 0 ? 0 : glideT);
    osc.connect(mix);
    osc.start(time);
    osc.stop(time + dur + 0.06);
    oscs.push(osc);
  }
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 5 + track.drive * 6;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 55;
  const drive = shaper(graph, 0.4 + track.drive * 0.6);
  const gain = ctx.createGain();
  envFreq(filter.frequency, time, Math.min(dur, glideT + 0.08), cutoff * 1.7, Math.max(90, cutoff * 0.4));
  adsr(gain.gain, time, dur, 0.42 * vel);
  mix.connect(filter);
  filter.connect(drive);
  drive.connect(hp);
  hp.connect(gain);
  gain.connect(dest);

  const sub = ctx.createOscillator();
  sub.type = "sine";
  glideFreq(sub.frequency, time, midi + Math.round(glide * 0.4) - 12, midi - 12, glide === 0 ? 0 : glideT);
  const subGain = ctx.createGain();
  adsr(subGain.gain, time, dur, 0.32 * vel);
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(time);
  sub.stop(time + dur + 0.06);
  arm(graph, oscs[0], [...oscs, mix, filter, drive, hp, gain, sub, subGain]);
}

function triggerTonal(
  graph: Graph,
  time: number,
  midi: number,
  dur: number,
  vel: number,
  glide: number,
  track: TrackState,
  kind: "chord" | "lead",
) {
  const voice: LeadVoice = kind === "lead" ? track.voice : "supersaw";
  const ampLen = Math.max(0.05, dur * (0.28 + track.decay * 0.72));
  if (voice === "screech") {
    triggerScreech(graph, time, midi, ampLen, vel, glide, track, kind);
    return;
  }
  const { ctx } = graph;
  const dest = graph.tracks[kind];
  const pluck = voice === "pluck";
  const detunes = pluck ? [0, -8] : [-16, -6, 6, 15];
  const mix = ctx.createGain();
  const oscs: OscillatorNode[] = [];
  detunes.forEach((cents, index) => {
    const osc = ctx.createOscillator();
    osc.type = pluck && index === 0 ? "square" : "sawtooth";
    osc.detune.setValueAtTime(cents, time);
    glideFreq(osc.frequency, time, midi + glide, midi, glide === 0 ? 0 : 0.08);
    osc.connect(mix);
    osc.start(time);
    osc.stop(time + ampLen + 0.05);
    oscs.push(osc);
  });
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = pluck ? 280 : 180;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = pluck ? 7 : 0.8;
  const cutoff = (pluck ? 500 : 380) + track.cutoff * (pluck ? 3200 : 4200);
  envFreq(lp.frequency, time, ampLen, cutoff, pluck ? Math.max(240, cutoff * 0.22) : Math.max(280, cutoff * 0.45));
  const drive = shaper(graph, (pluck ? 0.05 : 0.12) + track.drive * (pluck ? 0.25 : 0.55));
  const gain = ctx.createGain();
  const peak = (pluck ? 0.28 : kind === "chord" ? 0.16 : 0.22) * vel;
  adsr(gain.gain, time, ampLen, peak);
  mix.connect(hp);
  hp.connect(lp);
  lp.connect(drive);
  drive.connect(gain);
  gain.connect(dest);
  arm(graph, oscs[0], [...oscs, mix, hp, lp, drive, gain]);
}

function triggerScreech(
  graph: Graph,
  time: number,
  midi: number,
  dur: number,
  vel: number,
  glide: number,
  track: TrackState,
  kind: "chord" | "lead",
) {
  const { ctx } = graph;
  const dest = graph.tracks[kind];
  const oscs: OscillatorNode[] = [];
  const mix = ctx.createGain();
  (["sawtooth", "square"] as OscillatorType[]).forEach((type, index) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.setValueAtTime(index === 0 ? -6 : 9, time);
    glideFreq(osc.frequency, time, midi + glide, midi, 0.07 + track.decay * 0.05);
    osc.connect(mix);
    osc.start(time);
    osc.stop(time + dur + 0.05);
    oscs.push(osc);
  });
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 7 + track.cutoff * 5;
  const startF = 280 + track.cutoff * 500;
  const peakF = 1100 + track.cutoff * 2800;
  envFreq(bp.frequency, time, dur, startF, peakF);
  const drive = shaper(graph, 0.55 + track.drive * 0.45);
  const gain = ctx.createGain();
  adsr(gain.gain, time, dur, 0.26 * vel);
  mix.connect(bp);
  bp.connect(drive);
  drive.connect(gain);
  gain.connect(dest);
  arm(graph, oscs[0], [...oscs, mix, bp, drive, gain]);
}

function triggerHat(graph: Graph, time: number, open: boolean, vel: number, track: TrackState) {
  const { ctx } = graph;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 5000 + track.cutoff * 4000;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 8000;
  bp.Q.value = 0.6;
  const gain = ctx.createGain();
  const dur = open ? 0.09 + track.decay * 0.16 : 0.02 + track.decay * 0.045;
  adsr(gain.gain, time, dur, (open ? 0.28 : 0.2) * vel);
  src.connect(hp);
  hp.connect(bp);
  bp.connect(gain);
  gain.connect(graph.tracks.hat);
  src.start(time);
  src.stop(time + dur + 0.02);
  arm(graph, src, [src, hp, bp, gain]);
}

function triggerClap(graph: Graph, time: number, vel: number, track: TrackState) {
  const { ctx } = graph;
  const bursts = [0, 0.011, 0.022];
  const nodes: AudioNode[] = [];
  let first: AudioBufferSourceNode | null = null;
  const dur = 0.12 + track.decay * 0.14;
  for (const offset of bursts) {
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1100 + track.cutoff * 900;
    bp.Q.value = 0.8;
    const gain = ctx.createGain();
    adsr(gain.gain, time + offset, offset === bursts[2] ? dur : 0.03, 0.34 * vel);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(graph.tracks.clap);
    src.start(time + offset);
    src.stop(time + offset + dur + 0.02);
    if (!first) first = src;
    nodes.push(src, bp, gain);
  }
  if (first) arm(graph, first, nodes);
}

function triggerRiser(graph: Graph, time: number, dur: number) {
  const { ctx } = graph;
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(110, time);
  osc.frequency.exponentialRampToValueAtTime(880, time + dur);
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 4;
  bp.frequency.setValueAtTime(200, time);
  bp.frequency.exponentialRampToValueAtTime(4200, time + dur);
  const drive = shaper(graph, 0.7);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(0.22, time + dur * 0.85);
  gain.gain.linearRampToValueAtTime(0, time + dur);
  osc.connect(drive);
  src.connect(bp);
  bp.connect(drive);
  drive.connect(gain);
  gain.connect(graph.master);
  osc.start(time);
  src.start(time);
  const end = time + dur + 0.02;
  osc.stop(end);
  src.stop(end);
  arm(graph, osc, [osc, src, bp, drive, gain]);
}

function glideFreq(param: AudioParam, time: number, fromMidi: number, toMidi: number, glideSec: number) {
  const from = Math.max(1, midiToFreq(fromMidi));
  const to = Math.max(1, midiToFreq(toMidi));
  param.setValueAtTime(from, time);
  if (glideSec > 0.004 && Math.abs(from - to) > 0.5) {
    param.exponentialRampToValueAtTime(to, time + glideSec);
  }
}

function envFreq(param: AudioParam, time: number, dur: number, from: number, to: number) {
  const start = Math.max(30, from);
  const endF = Math.max(30, to);
  const a = Math.min(0.08, Math.max(0.008, dur * 0.28));
  const end = time + Math.max(dur, a + 0.02);
  param.setValueAtTime(start, time);
  param.exponentialRampToValueAtTime(endF, end);
}

function adsr(param: AudioParam, time: number, dur: number, peak: number) {
  const d = Math.max(0.03, dur);
  const attack = Math.min(0.012, d * 0.18);
  const release = Math.min(0.05, d * 0.32);
  const sustain = Math.max(time + attack + 0.004, time + d - release);
  const end = Math.max(sustain + 0.004, time + d);
  const level = Math.max(0, peak);
  param.setValueAtTime(0, time);
  param.linearRampToValueAtTime(level, time + attack);
  param.linearRampToValueAtTime(level, sustain);
  param.linearRampToValueAtTime(0, end);
}

function shaper(graph: Graph, amount: number) {
  const ws = graph.ctx.createWaveShaper();
  const q = Math.max(0, Math.min(8, Math.round(amount * 8)));
  let curve = graph.curves.get(q);
  if (!curve) {
    curve = distortionCurve(q / 8);
    graph.curves.set(q, curve);
  }
  ws.curve = curve as Float32Array<ArrayBuffer>;
  ws.oversample = "2x";
  return ws;
}

function distortionCurve(amount: number) {
  const n = 512;
  const curve = new Float32Array(n);
  const k = 2 + amount * 60;
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

function softClip() {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.35);
  }
  return curve;
}

function noise(ctx: BaseAudioContext) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function arm(graph: Graph, source: AudioScheduledSourceNode, nodes: AudioNode[]) {
  graph.sources.push(source);
  source.onended = () => {
    const index = graph.sources.indexOf(source);
    if (index >= 0) graph.sources.splice(index, 1);
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        /* already stopped */
      }
    }
  };
}

function stopSources(graph: Graph) {
  const when = graph.ctx.currentTime;
  for (const source of graph.sources.splice(0)) {
    try {
      source.stop(when + 0.01);
    } catch {
      /* already stopped */
    }
  }
}
