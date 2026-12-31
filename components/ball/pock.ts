/**
 * The sound of a pickleball leaving a paddle: a hard 1.2 kHz knock over a short hollow body.
 * Only ever called from a press, so the audio context is allowed to start.
 */
let ac: AudioContext | null = null;

export function pock(strength: number) {
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
    const t = ac.currentTime + 0.004;
    const out = ac.createGain();
    out.gain.value = 0.32 * strength;
    out.connect(ac.destination);

    const tone = (hz: number, gain: number, fade: number) => {
      const o = ac!.createOscillator();
      const g = ac!.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(hz * 1.05, t);
      o.frequency.exponentialRampToValueAtTime(hz, t + 0.012);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + fade + 0.02);
    };
    tone(1180, 0.9, 0.05);
    tone(1930, 0.28, 0.028);
    tone(410, 0.5, 0.07);

    const len = Math.ceil(ac.sampleRate * 0.012);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const n = ac.createBufferSource();
    n.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2600;
    f.Q.value = 0.8;
    n.connect(f).connect(out);
    n.start(t);
  } catch {
    /* no audio: the ball still bounces */
  }
}
