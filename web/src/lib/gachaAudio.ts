// Lightweight Web Audio API sound synthesizer for Sealed Foil Pack SFX.
// Zero external audio files required; respects mute preference.

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export function playPackDrop(muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.17);
}

export function playFoilRip(muted: boolean, progress: number) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  // A short grain per few millimetres of travel, with a longer release at the end.
  const dur = progress === 1 ? 0.19 : 0.065;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const env = Math.sin((i / data.length) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const noise = ac.createBufferSource();
  noise.buffer = buf;

  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1350 + progress * 1850, now);
  filter.frequency.exponentialRampToValueAtTime(5200, now + dur);
  filter.Q.value = 1.6;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(progress === 1 ? 0.32 : 0.19, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.6);

  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(now);
}

export function playCardFlick(muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(260, now + 0.06);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.075);
}

export function playRarityReveal(rarity: number, muted: boolean, fakeOut = false) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;

  const playNote = (freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'triangle') => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  if (rarity === 5) {
    const offset = fakeOut ? 0.35 : 0;
    if (fakeOut) {
      playNote(440, now, 0.22, 0.1, 'sine');
      playNote(659.25, now + 0.08, 0.22, 0.1, 'sine');
    }
    [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, idx) => {
      playNote(f, now + offset + idx * 0.055, 0.9, 0.11, idx % 2 === 0 ? 'triangle' : 'sine');
    });
  } else if (rarity === 4) {
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      playNote(f, now + idx * 0.05, 0.45, 0.09, 'triangle');
    });
  } else {
    playNote(587.33, now, 0.22, 0.07, 'sine');
    playNote(880, now + 0.05, 0.2, 0.05, 'sine');
  }
}
