// Birthday tunes synthesized in the browser: no audio files to ship or license.
// "Happy Birthday" melody (Hill sisters, 1893) is public domain; the party tune is our own chord arpeggio.

export const TUNES = ["hb-piano", "hb-box", "party"] as const;
export type TuneId = (typeof TUNES)[number];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// [midi, beats] in C major with the usual pickup.
const HB: [number, number][] = [
  [67, 0.75], [67, 0.25], [69, 1], [67, 1], [72, 1], [71, 2],
  [67, 0.75], [67, 0.25], [69, 1], [67, 1], [74, 1], [72, 2],
  [67, 0.75], [67, 0.25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2],
  [77, 0.75], [77, 0.25], [76, 1], [72, 1], [74, 1], [72, 3],
];
// [start beat, chord, beats]
const HB_BARS: [number, keyof typeof TRIAD, number][] = [[1, "C", 3], [4, "G", 3], [7, "G", 3], [10, "C", 3], [13, "C", 3], [16, "F", 3], [19, "C", 3], [22, "G", 1], [23, "C", 3]];
const TRIAD = { C: [48, 52, 55], G: [43, 47, 50], F: [41, 45, 48], Am: [45, 48, 52] };

type Voice = { type: OscillatorType; gain: number; attack?: number; decay: number; partial?: number };

function tone(ctx: BaseAudioContext, out: AudioNode, freq: number, t: number, v: Voice) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v.gain, t + (v.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + v.decay);
  g.connect(out);
  for (const [mul, k] of [[1, 1], ...(v.partial ? [[4, v.partial]] : [])]) {
    const o = ctx.createOscillator();
    o.type = v.type;
    o.frequency.value = freq * mul;
    if (k !== 1) { const pg = ctx.createGain(); pg.gain.value = k; o.connect(pg).connect(g); } else o.connect(g);
    o.start(t);
    o.stop(t + v.decay + 0.05);
  }
}

function noise(ctx: BaseAudioContext, out: AudioNode, t: number, filter: BiquadFilterType, f: number, gain: number, decay: number) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * decay), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = Object.assign(ctx.createBufferSource(), { buffer: buf });
  const bq = Object.assign(ctx.createBiquadFilter(), { type: filter });
  bq.frequency.value = f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(bq).connect(g).connect(out);
  src.start(t);
}

function kick(ctx: BaseAudioContext, out: AudioNode, t: number) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.32);
}

/** Seconds of each tune; the video is as long as its music. */
export function tuneLength(id: TuneId) {
  return id === "party" ? 8 * 4 * (60 / 160) + 1.2 : 26 * (id === "hb-box" ? 0.42 : 0.38) + 1.4;
}

function compose(id: TuneId, ctx: BaseAudioContext, out: AudioNode) {
  const t0 = 0.15;
  if (id === "party") {
    const b = 60 / 160;
    const prog: (keyof typeof TRIAD)[] = ["C", "G", "Am", "F", "C", "G", "F", "C"];
    const arp = [0, -1, 1, 2, -1, 1, 3, 2]; // eighth-note pattern over the chord's tones; -1 rests
    const pluck: Voice = { type: "square", gain: 0.07, decay: 0.22 };
    prog.forEach((c, bar) => {
      const tri = TRIAD[c], top = [tri[0] + 24, tri[1] + 24, tri[2] + 24, tri[0] + 36];
      const last = bar === prog.length - 1;
      for (let s = 0; s < 8; s++) {
        const t = t0 + (bar * 4 + s / 2) * b;
        if (last && s > 0) break;
        if (arp[s] >= 0) tone(ctx, out, hz(top[arp[s]]), t, last ? { ...pluck, decay: 1.2 } : pluck);
        tone(ctx, out, hz(tri[0] - 12 + (s % 2 ? 12 : 0)), t, { type: "triangle", gain: 0.22, decay: last ? 1.2 : 0.2 });
        if (s % 2 === 0) kick(ctx, out, t);
        else noise(ctx, out, t, "highpass", 7000, 0.12, 0.05);
        if (s === 2 || s === 6) noise(ctx, out, t, "bandpass", 1500, 0.35, 0.15);
      }
    });
    return;
  }
  const box = id === "hb-box";
  const b = box ? 0.42 : 0.38;
  const lead: Voice = box ? { type: "sine", gain: 0.32, decay: 1.4, partial: 0.18 } : { type: "triangle", gain: 0.38, decay: 1.1, partial: 0.06 };
  let beat = 0;
  for (const [m, len] of HB) {
    tone(ctx, out, hz(m + (box ? 12 : 0)), t0 + beat * b, lead);
    beat += len;
  }
  for (const [start, c, len] of HB_BARS) {
    const tri = TRIAD[c];
    for (let k = 0; k < len; k++) {
      const t = t0 + (start + k) * b;
      if (box) tone(ctx, out, hz(tri[k % 3] + 24), t, { type: "sine", gain: 0.08, decay: 0.9 });
      else if (k === 0) tone(ctx, out, hz(tri[0] - 12), t, { type: "sine", gain: 0.35, decay: 1.0 });
      else for (const n of tri) tone(ctx, out, hz(n + 12), t, { type: "triangle", gain: 0.05, decay: 0.3 });
    }
  }
}

/** Renders a tune offline into a buffer: the same buffer is previewed and mixed into the video. */
export async function renderTune(id: TuneId): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * tuneLength(id)), sr);
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  compose(id, ctx, comp);
  return ctx.startRendering();
}
