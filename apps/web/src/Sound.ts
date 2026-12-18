import { useEffect, useRef, useState } from "react";
type Cue =
  | "choose"
  | "lock"
  | "scan"
  | "reward"
  | "out"
  | "collapse"
  | "win"
  | "safe";
const phrases: Record<Cue, number[]> = {
  choose: [659, 988],
  lock: [392, 587, 784],
  scan: [440, 554, 660, 880, 1108],
  reward: [740, 988, 1175, 1480],
  out: [196, 146, 98, 65],
  collapse: [147, 110, 73, 55],
  win: [392, 494, 587, 784, 988, 1175, 1568],
  safe: [523, 659, 784],
};
export function useSound(storm: boolean) {
  const ctx = useRef<AudioContext | null>(null),
    [audio, setAudio] = useState(false),
    [music, setMusic] = useState(false);
  function enable() {
    try {
      ctx.current ??= new AudioContext();
      void ctx.current.resume();
    } catch {
      return false;
    }
    return true;
  }
  function note(f: number, delay: number, duration: number, vol: number) {
    const a = ctx.current;
    if (!a) return;
    const t = a.currentTime + delay;
    for (const [ratio, weight] of [
      [1, 1],
      [2, 0.22],
      [3.01, 0.09],
    ]) {
      const osc = a.createOscillator(),
        gain = a.createGain();
      osc.frequency.value = f * ratio;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(
        vol * weight,
        t + Math.min(0.22, duration * 0.08),
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(t);
      osc.stop(t + duration);
    }
  }
  function sound(c: Cue = "choose") {
    if (audio)
      phrases[c].forEach((f, i) =>
        note(f, i * 0.089, c === "choose" ? 0.32 : 0.96, 0.057),
      );
  }
  useEffect(() => {
    if (!music || !ctx.current) return;
    const a = ctx.current,
      buf = a.createBuffer(1, a.sampleRate * 4, a.sampleRate),
      pcm = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.random() * 2 - 1;
    const source = a.createBufferSource(),
      wind = a.createBiquadFilter(),
      gain = a.createGain();
    source.buffer = buf;
    source.loop = true;
    wind.frequency.value = storm ? 710 : 420;
    gain.gain.value = storm ? 0.034 : 0.016;
    source.connect(wind).connect(gain).connect(a.destination);
    source.start();
    let i = 0;
    function beat() {
      if (document.hidden) return;
      const root = (storm ? [110, 98, 87.3, 82.4] : [130.8, 98, 110, 87.3])[
        Math.floor(i / 8) % 4
      ];
      if (i % 8 === 0) {
        note(root, 0, 4, 0.035);
        note(root * 1.5, 0, 3.8, 0.021);
      }
      note(
        root *
          (storm ? [2, 3, 4, 3, 2, 3, 4.75, 3] : [2, 3, 5, 6, 4, 3, 6, 5])[
            i++ % 8
          ],
        0,
        1.75,
        0.017,
      );
    }
    beat();
    const id = setInterval(beat, storm ? 350 : 530);
    return () => {
      clearInterval(id);
      source.stop();
    };
  }, [music, storm]);
  useEffect(
    () => () => {
      void ctx.current?.close();
    },
    [],
  );
  return {
    sound,
    audio,
    music,
    toggleEffects: () => {
      if (enable()) {
        setAudio(!audio);
        if (!audio) note(784, 0, 0.45, 0.06);
      }
    },
    toggleMusic: () => {
      if (enable()) setMusic(!music);
    },
  };
}
