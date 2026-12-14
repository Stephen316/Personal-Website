// Filtered, gently shifting water noise and the overtones of a wind chime.
// The audio graph only exists after a visitor enables sound.
export function startAmbience() {
  const ctx = new AudioContext();
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(ctx.destination);
  volume.gain.setTargetAtTime(0.18, ctx.currentTime, 0.6);

  const buffer = ctx.createBuffer(2, 6 * ctx.sampleRate, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const water = ctx.createBufferSource();
  water.buffer = buffer;
  water.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 780;
  const wind = ctx.createOscillator();
  const variation = ctx.createGain();
  wind.frequency.value = 0.083;
  variation.gain.value = 240;
  wind.connect(variation).connect(filter.frequency);
  water.connect(filter).connect(volume);
  water.start();
  wind.start();

  let timer = 0;
  function chime() {
    const pitch = [523.25, 587.33, 659.25, 784, 880][Math.floor(Math.random() * 5)];
    const now = ctx.currentTime;
    for (const [ratio, level] of [[1, 0.2], [2.01, 0.045], [2.99, 0.012]]) {
      const bell = ctx.createOscillator();
      const envelope = ctx.createGain();
      bell.frequency.value = pitch * ratio;
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.linearRampToValueAtTime(level, now + 0.05);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 5 / ratio);
      bell.connect(envelope).connect(volume);
      bell.start();
      bell.stop(now + 5);
    }
    timer = window.setTimeout(chime, 3200 + Math.random() * 5800);
  }
  chime();
  const visibility = () => document.hidden ? ctx.suspend() : ctx.resume();
  document.addEventListener("visibilitychange", visibility);
  return () => {
    document.removeEventListener("visibilitychange", visibility);
    clearTimeout(timer);
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    window.setTimeout(() => ctx.close(), 350);
  };
}
