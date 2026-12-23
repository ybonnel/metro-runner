const sounds = {
  coin: [[740, 1080, .11, 'sine', 0], [1319, 1479, .13, 'sine', .06]],
  jump: [[220, 580, .19, 'triangle', 0]],
  slide: [[232, 61, .24, 'triangle', 0]],
  crash: [[128, 32, .34, 'sawtooth', 0], [96, 25, .29, 'triangle', 0]],
  near: [[255, 491, .13, 'triangle', 0], [520, 820, .2, 'sine', .08]],
  shield: [[329, 880, .32, 'sine', 0]],
  magnet: [[233, 660, .33, 'triangle', 0]],
  block: [[540, 114, .25, 'square', 0]],
};

export function createAudio() {
  let context;
  let muted = false;
  function unlock() {
    if (muted) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context ??= new Audio();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      // The game remains playable without audio.
    }
  }
  function play(event) {
    if (muted || context?.state !== 'running' || !sounds[event]) return;
    for (const [from, to, duration, type, delay] of sounds[event]) {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(type === 'sawtooth' || type === 'square' ? .075 : .13, start + .018);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
    }
  }
  function toggle() {
    muted = !muted;
    if (!muted) unlock();
    else if (context?.state === 'running') context.suspend().catch(() => {});
    return !muted;
  }
  return { unlock, play, toggle };
}
