// Tiny WebAudio synth: stone rumble, granite clicks, brush swish and a
// scoring chime. No audio files, everything is oscillators and filtered
// noise made on the spot. M starts muted until the first interaction.

export function newAudio() {
  return { ctx: null, muted: false, rumble: null, rumbleGain: null };
}

function ensure(audio) {
  if (audio.ctx || typeof window === 'undefined') return audio.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audio.ctx = new AC();
  return audio.ctx;
}

function noiseBuffer(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function playClick(audio, force) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + Math.min(force, 3) * 500, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  gain.gain.setValueAtTime(Math.min(0.5, 0.12 + force * 0.16), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + 0.1);
}

export function setRumble(audio, level) {
  const ctx = ensure(audio);
  if (!ctx) return;
  if (level <= 0.01 || audio.muted) {
    if (audio.rumbleGain) audio.rumbleGain.gain.value = 0;
    return;
  }
  if (!audio.rumble) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 2);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210; // granite rumble sits under the clicks
    audio.rumbleGain = ctx.createGain();
    audio.rumbleGain.gain.value = 0;
    src.connect(filter).connect(audio.rumbleGain).connect(ctx.destination);
    src.start();
    audio.rumble = src;
  }
  audio.rumbleGain.gain.setTargetAtTime(Math.min(0.22, level * 0.1), ctx.currentTime, 0.08);
}

export function playSwish(audio) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.25);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, t);
  filter.frequency.linearRampToValueAtTime(1600, t + 0.2);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

export function playChime(audio, good) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const notes = good ? [523, 659, 784] : [392, 330];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.4);
  });
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.muted && audio.rumbleGain) audio.rumbleGain.gain.value = 0;
  return audio.muted;
}
