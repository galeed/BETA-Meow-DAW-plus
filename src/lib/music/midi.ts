import { hitsForSlice } from "@/lib/music/patterns";
import { activeSteps, loopSixteenths, totalBeats } from "@/lib/music/project";
import type { Hit, Project, TrackId } from "@/lib/music/types";

const PPQ = 480;

const TRACK_CHANNEL: Record<TrackId, number> = {
  kick: 9,
  hat: 9,
  clap: 9,
  chord: 0,
  bass: 1,
  lead: 2,
};

const TRACK_NAME: Record<TrackId, string> = {
  kick: "Kick",
  bass: "Reverse bass",
  chord: "Acordes",
  lead: "Lead",
  hat: "Hats",
  clap: "Clap",
};

type NoteEv = { tick: number; on: boolean; note: number; vel: number };

function vlq(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.push((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes.reverse();
}

function textMeta(type: number, text: string): number[] {
  const safe = text.replace(/[^\x20-\x7e]/g, " ").slice(0, 64);
  const data = Array.from(safe).map((ch) => ch.charCodeAt(0));
  return [0xff, type, data.length, ...data];
}

function tempoBytes(bpm: number): number[] {
  const us = Math.max(1, Math.round(60000000 / bpm));
  return [0xff, 0x51, 0x03, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff];
}

function trackChunk(events: { tick: number; data: number[] }[]): Uint8Array {
  const sorted = events.slice().sort((a, b) => a.tick - b.tick);
  const body: number[] = [];
  let last = 0;
  for (const event of sorted) {
    body.push(...vlq(event.tick - last), ...event.data);
    last = event.tick;
  }
  body.push(...vlq(0), 0xff, 0x2f, 0x00);
  const out = new Uint8Array(8 + body.length);
  out.set([0x4d, 0x54, 0x72, 0x6b], 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, body.length);
  out.set(body, 8);
  return out;
}

function notesToEvents(notes: NoteEv[], channel: number): { tick: number; data: number[] }[] {
  const ordered = notes.slice().sort((a, b) => a.tick - b.tick || Number(a.on) - Number(b.on));
  return ordered.map((ev) => ({
    tick: ev.tick,
    data: [ev.on ? 0x90 | channel : 0x80 | channel, ev.note & 0x7f, ev.on ? ev.vel & 0x7f : 0],
  }));
}

export function buildMidi(project: Project): Uint8Array {
  const loop16 = loopSixteenths(project);
  const buckets = new Map<TrackId, NoteEv[]>();
  for (const id of ["chord", "bass", "lead", "kick", "hat", "clap"] as TrackId[]) buckets.set(id, []);

  for (let i = 0; i < loop16; i += 1) {
    const hits = hitsForSlice(project, i);
    for (const h of hits) pushHit(buckets.get(h.track)!, i, h);
  }

  const header = new Uint8Array(14);
  const view = new DataView(header.buffer);
  header.set([0x4d, 0x54, 0x68, 0x64], 0);
  view.setUint32(4, 6);
  view.setUint16(8, 1);
  view.setUint16(10, 1 + buckets.size);
  view.setUint16(12, PPQ);

  const meta = trackChunk([
    { tick: 0, data: tempoBytes(project.bpm) },
    { tick: 0, data: textMeta(0x03, project.name.slice(0, 48) || "Meow DAW") },
    {
      tick: Math.round(totalBeats(activeSteps(project)) * PPQ),
      data: textMeta(0x01, "loop"),
    },
  ]);

  const chunks = [header, meta];
  for (const [id, notes] of buckets) {
    const events = [
      { tick: 0, data: textMeta(0x03, TRACK_NAME[id]) },
      ...notesToEvents(notes, TRACK_CHANNEL[id]),
    ];
    chunks.push(trackChunk(events));
  }

  const size = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function pushHit(bucket: NoteEv[], index16: number, h: Hit) {
  const start = Math.round(index16 * (PPQ / 4) + h.offsetBeats * PPQ);
  const end = start + Math.max(30, Math.round(h.durBeats * PPQ));
  const note = Math.max(0, Math.min(127, Math.round(h.midi)));
  const vel = Math.max(1, Math.min(127, Math.round(h.velocity * 110)));
  bucket.push({ tick: start, on: true, note, vel });
  bucket.push({ tick: end, on: false, note, vel: 0 });
}

export function midiBlob(project: Project): Blob {
  const bytes = buildMidi(project);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return new Blob([copy], { type: "audio/midi" });
}
