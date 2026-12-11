/**
 * Sounds of the Gilded Skull, synthesized with WebAudio (no audio files). No Foundry globals:
 * `playSpin` schedules a whole spin on any (also offline) AudioContext.
 */
import { LEAD_MS, REEL_STOPS, SPIN_MS } from "./slot-rules.js";
const STOPS = REEL_STOPS.map((ms) => ms / 1000); // when each eye stops, matching the reel animation
const LEAD = LEAD_MS / 1000;
const END = SPIN_MS / 1000;

function tone(ctx, out, at, { freq, to = freq, dur, gain = 0.3, type = "sine", attack = 0.005 }) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
}

function noise(ctx, out, at, { dur, gain = 0.2, freq = 800, to = freq, type = "bandpass", q = 1 }) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, at);
    if (to !== freq) filter.frequency.exponentialRampToValueAtTime(to, at + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    source.connect(filter).connect(env).connect(out);
    source.start(at);
}

const bell = (ctx, out, at, freq, gain = 0.22, dur = 0.7) => {
    tone(ctx, out, at, { freq, dur, gain, type: "triangle" });
    tone(ctx, out, at, { freq: freq * 2.76, dur: dur * 0.5, gain: gain * 0.35 });
};
const coins = (ctx, out, at, count) => {
    for (let i = 0; i < count; i++) bell(ctx, out, at + i * 0.055, 1500 + ((i * 397) % 900), 0.09, 0.18);
};

/** One result sound per kind of outcome */
const RESULTS = {
    nothing(ctx, out, at) {
        tone(ctx, out, at, { freq: 140, to: 55, dur: 0.5, gain: 0.35 });
    },
    small(ctx, out, at) {
        coins(ctx, out, at, 4);
    },
    win(ctx, out, at) {
        [523, 659, 784].forEach((f, i) => bell(ctx, out, at + i * 0.1, f));
        coins(ctx, out, at + 0.2, 8);
    },
    big(ctx, out, at) {
        [392, 523, 659, 784, 1047].forEach((f, i) => bell(ctx, out, at + i * 0.1, f));
        coins(ctx, out, at + 0.3, 20);
    },
    jackpot(ctx, out, at) {
        noise(ctx, out, at, { dur: 1.2, gain: 0.25, freq: 120, type: "lowpass" });
        [392, 523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => bell(ctx, out, at + i * 0.14, f, 0.22, 0.9));
        [131, 165, 196].forEach((f) => tone(ctx, out, at + 0.9, { freq: f, dur: 1.6, gain: 0.14, type: "sawtooth", attack: 0.2 }));
        coins(ctx, out, at + 0.5, 36);
    },
    free(ctx, out, at) {
        [660, 880, 1320].forEach((f, i) => tone(ctx, out, at + i * 0.09, { freq: f, to: f * 1.5, dur: 0.25, gain: 0.2 }));
    },
    magic(ctx, out, at) {
        [440, 554, 659, 831].forEach((f, i) => tone(ctx, out, at + i * 0.07, { freq: f, to: f * 1.02, dur: 1.2, gain: 0.12, attack: 0.15 }));
        noise(ctx, out, at, { dur: 1.1, gain: 0.07, freq: 600, to: 5000, q: 6 });
    },
    curse(ctx, out, at) {
        tone(ctx, out, at, { freq: 110, to: 38, dur: 1.4, gain: 0.3, type: "sawtooth", attack: 0.05 });
        tone(ctx, out, at, { freq: 117, to: 41, dur: 1.4, gain: 0.25, type: "square", attack: 0.05 });
        noise(ctx, out, at, { dur: 1.3, gain: 0.2, freq: 900, to: 90, type: "lowpass" });
    },
};
export const RESULT_SOUNDS = Object.keys(RESULTS);

/** Jaw clack, turning eyes, three stops and the result */
export function playSpin(ctx, out, { result = "nothing", boosted = false } = {}, at = ctx.currentTime + 0.03) {
    // the lever: ratchet down, a clunk, and a rising hum while the eyes wait
    for (let i = 0; i < 6; i++) noise(ctx, out, at + i * 0.045, { dur: 0.02, gain: 0.25, freq: 1800 + i * 150, q: 6 });
    tone(ctx, out, at + 0.3, { freq: 110, to: 60, dur: 0.18, gain: 0.5 });
    noise(ctx, out, at + 0.3, { dur: 0.12, gain: 0.5, freq: 300, type: "lowpass" }); // the jaw
    tone(ctx, out, at + 0.1, { freq: 90, to: 260, dur: LEAD, gain: 0.1, type: "triangle", attack: 0.4 });
    tone(ctx, out, at + LEAD, { freq: 70, to: 45, dur: STOPS[2] - LEAD, gain: 0.12, type: "sawtooth", attack: 0.3 }); // the beast growls
    if (boosted) [523, 784, 1047, 1568].forEach((f, i) => bell(ctx, out, at + 0.2 + i * 0.15, f, 0.1, 1));
    let tick = LEAD + 0.06;
    while (tick < STOPS[2]) { // clicks slow down as the eyes do
        noise(ctx, out, at + tick, { dur: 0.025, gain: 0.22, freq: 2400, q: 5 });
        tick += 0.055 + ((tick - LEAD) / (STOPS[2] - LEAD)) ** 2 * 0.2;
    }
    for (const stop of STOPS) {
        tone(ctx, out, at + stop, { freq: 190, to: 80, dur: 0.16, gain: 0.45 });
        noise(ctx, out, at + stop, { dur: 0.05, gain: 0.3, freq: 1200 });
    }
    (RESULTS[result] ?? RESULTS.nothing)(ctx, out, at + END + 0.05);
}

let shared = null;

/** Play a spin through the speakers. Returns a function that cuts it off. */
export function startSpinSound(spin, volume) {
    const Ctx = globalThis.AudioContext;
    if (!Ctx || !(volume > 0)) return () => {};
    shared ??= new Ctx();
    shared.resume?.();
    const master = shared.createGain();
    master.gain.value = Math.min(1, volume);
    master.connect(shared.destination);
    playSpin(shared, master, spin);
    return () => master.disconnect();
}
