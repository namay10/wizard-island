import { useEffect, useRef, useState } from "react";
type Cue =
  | "bell"
  | "cutBell"
  | "answer"
  | "pulse"
  | "fall"
  | "wind"
  | "summon"
  | "choose"
  | "lock"
  | "scan"
  | "reward"
  | "out"
  | "collapse"
  | "win"
  | "cast"
  | "clash"
  | "rune"
  | "safe";
const phrases: Record<Cue, number[]> = {
  bell: [],
  cutBell: [],
  answer: [],
  pulse: [],
  fall: [92, 69, 46],
  wind: [130, 196, 261, 392],
  summon: [262, 392, 523, 659, 784, 988, 1175, 1568],
  choose: [659, 988],
  lock: [392, 587, 784],
  scan: [440, 554, 660, 880, 1108],
  reward: [740, 988, 1175, 1480],
  out: [196, 146, 98, 65],
  collapse: [147, 110, 73, 55],
  win: [392, 494, 587, 784, 988, 1175, 1568],
  safe: [523, 659, 784],
  cast: [880, 1109, 659],
  clash: [196, 294],
  rune: [494, 740, 988, 1480],
};
export function useSound(storm: boolean, quiet: boolean) {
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
    if (!audio) return;
    const a = ctx.current;
    if (a && (c === "bell" || c === "answer" || c === "cutBell")) {
      const base = c === "answer" ? 442 : 294;
      for (const [ratio, level] of [
        [0.5, 0.3],
        [1, 1],
        [1.196, 0.43],
        [1.5, 0.16],
        [2, 0.64],
        [2.52, 0.22],
        [3.02, 0.23],
        [4.15, 0.11],
      ]) {
        const osc = a.createOscillator(),
          gain = a.createGain(),
          t = a.currentTime;
        osc.frequency.value = base * ratio;
        const end = c === "cutBell" ? 0.72 : Math.min(5, 6 / ratio);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.055 * level, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(
          c === "cutBell" ? 0.012 * level : 0.0001,
          t + end - 0.03,
        );
        gain.gain.linearRampToValueAtTime(0, t + end);
        osc.connect(gain).connect(a.destination);
        osc.start(t);
        osc.stop(t + end);
      }
      return;
    }
    if (c === "pulse") {
      note(64, 0, 0.44, 0.12);
      note(57, 0.24, 0.36, 0.085);
      return;
    }
    // Short swept noise for the air and the stone impact. Each buffer dies
    // with its cue, independently of the optional looping music.
    if (
      a &&
      (c === "fall" || c === "wind" || c === "summon" || c === "choose")
    ) {
      const duration = c === "choose" ? 0.14 : c === "summon" ? 0.62 : 1.38;
      const buffer = a.createBuffer(
        1,
        Math.floor(a.sampleRate * duration),
        a.sampleRate,
      );
      const samples = buffer.getChannelData(0);
      for (let j = 0; j < samples.length; j++)
        samples[j] = Math.random() * 2 - 1;
      const noise = a.createBufferSource(),
        filter = a.createBiquadFilter(),
        gain = a.createGain();
      const now = a.currentTime;
      noise.buffer = buffer;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(c === "wind" ? 120 : 1800, now);
      filter.frequency.exponentialRampToValueAtTime(
        c === "wind" ? 1150 : 75,
        now + duration,
      );
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(
        c === "fall" ? 0.19 : 0.064,
        now + duration * (c === "wind" ? 0.52 : 0.06),
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      noise.connect(filter).connect(gain).connect(a.destination);
      noise.start();
    }
    if (c === "clash") {
      // A bright, slightly inharmonic strike as the cards turn edge on.
      [698, 1113, 1572, 2010].forEach((f, i) =>
        note(f, 0.28, 0.69 - i * 0.08, 0.043 - i * 0.008),
      );
    }
    phrases[c].forEach((f, i) =>
      note(
        f,
        i * (c === "summon" ? 0.201 : 0.089),
        c === "choose" ? 0.32 : 0.96,
        0.057,
      ),
    );
  }
  useEffect(() => {
    if (!music || quiet || !ctx.current) return;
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
  }, [music, storm, quiet]);
  useEffect(
    () => () => {
      void ctx.current?.close();
    },
    [],
  );
  return {
    sound,
    castCue: (id: number) => {
      if (!audio) return;
      const scales = [
        [440, 554, 660, 880, 1108],
        [247, 370, 494, 740, 370],
        [415, 830, 621],
        [392, 523, 587, 330],
        [220, 330, 466, 659, 988],
        [494, 659, 740, 988, 1318],
        [370, 554, 830, 740],
        [988, 784, 622, 494, 392],
        [554, 740, 1109],
      ];
      scales[id]?.forEach((f, i) =>
        note(f, i * (id === 7 ? 0.19 : 0.123), 0.92, 0.047),
      );
    },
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
