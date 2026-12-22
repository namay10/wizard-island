import React, { useEffect, useState, useRef, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { PublicKey, Keypair } from "@solana/web3.js";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import {
  CircleHelp,
  Settings2,
  Sparkles,
  MoonStar,
  Wallet as WalletIcon,
  Volume2,
  VolumeX,
  Skull,
  Coins,
  Gem,
  Shield,
  Hourglass,
  ScanLine,
  X,
  LockKeyhole,
  Users,
  RotateCcw,
  Plus,
  Minus,
  Target,
  Crown,
  Radio,
  Eye,
} from "lucide-react";
import {
  Client,
  active,
  seats,
  tiles,
  intactTiles,
  rank,
  moves,
  NONE,
  type Wallet,
} from "../../../packages/sdk/src/index.ts";
import {
  firstCollapse,
  v4Ready,
  checkLink,
  base,
  create,
  discover,
  names,
  nextStep,
  Practice,
  prices,
  readLive,
  short,
  tileName,
  verifyLive,
  type Live,
  type Snapshot,
} from "./model.ts";
import {
  SpellPool,
  Glyph,
  Intel,
  result,
  livePrompt,
  hints,
  targetCount,
} from "./Spells.tsx";
import {
  accepts,
  excluded,
  spells,
  steps,
  seconds,
} from "../../../packages/sdk/src/v2.ts";
import { Wizard, Sigil } from "./Art.tsx";
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource-variable/manrope";
import "./style.css";
import { Duel, DuelLog, Hand, useDuel } from "./Duel.tsx";
import { Gathering } from "./Gathering.tsx";
import { Company } from "./Chat.tsx";
import { LivingPortrait, Victory, Identity } from "./Character.tsx";
import "./social.css";
import { useCamera } from "./Camera.ts";
import {
  Interlude,
  useSequence,
  cause,
  victorySeconds,
  type Act,
} from "./Sequence.tsx";
import { useSound } from "./Sound.ts";
import { Guide, Portrait, Settings } from "./Guide.tsx";
import { Forecast, Memories, Finale, FinalLog, turnInfo } from "./Collapse.tsx";
import {
  MOVE,
  SMASH,
  SIGNAL,
  HOLD,
} from "../../../packages/sdk/src/collapse.ts";
import { Film, preloadStory, storySeconds } from "./Film.tsx";
const Island = React.lazy(() => import("./Island.tsx"));
const defaults = {
  Graphics: "Auto",
  Guidance: "Full",
  Motion: "System",
  Cinematics: "On",
  Interactions: "On",
};
function options() {
  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem("wi:display") || "{}"),
    } as typeof defaults;
  } catch {
    return defaults;
  }
}

const number = (x: number) =>
  (x / 1e9).toLocaleString("en-US", { maximumFractionDigits: 9 });
const label = ["Grey", "Red", "Green"];
const fresh = () => ({
  pick: [] as number[],
  preview: NONE,
  spell: NONE,
  targets: [] as number[],
  bid: 0,
  radar: false,
  dest: -1,
  target: -1,
  hover: -1,
});
const errorText = (e: unknown) =>
  String(e)
    .replace(/token=[^ &]+/g, "token=…")
    .slice(0, 190);
function Game() {
  const engine = useRef<Practice | null>(null);
  const [snap, setSnap] = useState<Snapshot>(),
    [mode, setMode] = useState<"practice" | "live">("practice");
  const [live, setLive] = useState<Live>(),
    [client, setClient] = useState<Client>(),
    [wallet, setWallet] = useState<Wallet>();
  const [modal, setModal] = useState(""),
    [busy, setBusy] = useState(""),
    [notice, setNotice] = useState(""),
    [readError, setReadError] = useState(""),
    [prefs, setPrefs] = useState(options);
  const [match, setMatch] = useState(location.hash.slice(1)),
    [list, setList] = useState<PublicKey[]>([]),
    [identity, setIdentity] = useState(0),
    [preview, setPreview] = useState(0);
  function chooseWizard() {
    setPreview(identity);
    setModal("practice");
  }
  const [prediction, predict] = useState(NONE);
  const returnModal = useRef("");
  const [ready, setReady] = useState<boolean | null>(null);
  const [retry, retryCheck] = useState(0);
  const [selection, set] = useState(fresh),
    [now, clock] = useState(Date.now),
    [started, start] = useState(false),
    [receipt, setReceipt] = useState("");
  const [rendered, setRendered] = useState(false),
    [failed, setFailed] = useState(false);
  const [systemMotion, setSystemMotion] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const reduced =
    prefs.Motion === "Reduced" || (prefs.Motion === "System" && systemMotion);
  const flat = failed || prefs.Graphics === "2D";
  const [checking, showScan] = useState(false);
  const [celebrating, celebrate] = useState(false);

  const [skip, setSkip] = useState(() => {
    try {
      return localStorage.getItem("wi:skip") === "1";
    } catch {
      return false;
    }
  });
  const introPending = useRef(true);
  const submitted = useRef<{ tile: number; turn: number } | undefined>(
    undefined,
  );
  const [epoch, deal] = useState(0);
  const [former, setFormer] = useState<Snapshot>();
  const prev = useRef<Snapshot | undefined>(undefined),
    last = useRef(0);
  const practice = mode === "practice";
  const { pick, bid, radar, dest, target, hover, spell, targets } = selection;
  const magic = snap?.arcana;
  const overtime = magic?.step === 7;
  const declaring = magic?.spell === 6 && magic.args[1] === NONE;
  const storm = magic?.storm && snap?.s.phase === 2 ? magic.storm : undefined;
  const moving = !!storm && magic?.step === MOVE;
  const attacking = !!storm && magic?.step === SMASH;
  const finale = !!storm && magic!.step >= SIGNAL;
  const focus = moving
    ? hover >= 0
      ? hover
      : dest
    : hover >= 0
      ? hover
      : target;
  const info = storm ? turnInfo(snap!, focus) : undefined;
  const opens =
    magic && snap && (!practice || (storm && started))
      ? Math.max(
          0,
          Math.ceil((snap.deadline - now) / 1000) - seconds(magic.step),
        )
      : 0;
  const s = snap?.s,
    seat = snap?.seat ?? 0,
    done = s?.phase === 3,
    collapse = s?.phase === 2;
  const { shot, play } = useSequence(practice && !!modal, advance);
  const { act } = shot;
  const film = act === "story" || act === "restore";
  const { audio, music, toggleEffects, toggleMusic, sound, castCue } = useSound(
    collapse,
    film || (done && act === "reveal"),
  );
  const {
    frame: practiceDuel,
    present,
    answer: practiceAnswer,
    resetDuel,
  } = useDuel(engine, setSnap, sound);
  const expired = now >= (snap?.deadline ?? 0);
  const liveDuel = React.useMemo(
    () => (!practice && !expired ? livePrompt(snap) : undefined),
    [
      practice,
      expired,
      snap?.deadline,
      snap?.seat,
      snap?.s.turn,
      magic?.step,
      magic?.ready,
      magic?.ranking[0],
    ],
  );
  const [showdown, setShowdown] = useState<ReturnType<typeof livePrompt>>();
  const contest = practiceDuel ?? liveDuel ?? showdown;
  useLayoutEffect(() => {
    if (liveDuel) setModal("");
  }, [liveDuel?.prompt.stage]);
  function answer(value: number) {
    if (practice) return practiceAnswer(value);
    if (liveDuel && client && snap && magic && Date.now() < snap.deadline)
      void task("Sealing choice", async () => {
        await client.moveV2(seat, snap.s.turn, magic.step, 10, [value]);
        await refreshNow(client);
      });
  }
  useEffect(() => {
    if (!liveDuel || modal) return;
    function key(e: KeyboardEvent) {
      if (!liveDuel || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase(),
        hand = liveDuel.next.practice!.hands[seat];
      if (liveDuel.prompt.stage === 4 && (k === "q" || k === "e"))
        answer(k === "q" ? 0 : 1);
      if (
        liveDuel.prompt.stage === 6 &&
        /^[1-5]$/.test(k) &&
        (hand ? active(hand, +k - 1) : k === "1")
      )
        answer(hand ? +k : 0);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [liveDuel, modal, busy]);
  const replace =
    contest?.step === "prompt" && contest.prompt.stage === 5
      ? contest.prompt
      : undefined;
  const economy = snap?.practice;
  const animated = !flat && !reduced;
  const cinema = prefs.Cinematics === "On" && !reduced && !flat;
  const winners = done ? intactTiles(s!.alive) : [],
    isPair = winners.length === 2;
  const awakening = !!(
    snap?.guardians &&
    collapse &&
    former?.s.phase === 1 &&
    (act === "flight" || act === "recap")
  );
  const revealing = act === "reveal" || act === "recap";
  const transition = act !== "play" && act !== "brief";
  const canMove =
    !!snap && !flat && rendered && !transition && !modal && !contest;
  const { view, frame, camera, gestures } = useCamera(canMove, () => {
    if (!modal && !contest) set(fresh());
  });
  const loading = practice && !flat && !rendered;
  const finished = done && !transition;
  // The game settles only after the last duel. Earlier hits are already
  // public, so reflect them in portraits and pins while that wave is paused.
  const visibleAlive =
    finale && !transition
      ? storm!.report.finalists.reduce((mask, i) => mask | (1 << i), 0)
      : (s?.alive ?? 0);
  const visibleSnap =
    snap && visibleAlive !== snap.s.alive
      ? { ...snap, s: { ...snap.s, alive: visibleAlive } }
      : snap;
  const alive = !!s && seat >= 0 && active(s.alive, seat),
    locked = !!snap && seat >= 0 && active(snap.locked, seat);
  const remaining = snap
    ? Math.max(
        0,
        Math.min(
          storm ? seconds(magic!.step) : 30,
          Math.ceil((snap.deadline - now) / 1000),
        ),
      )
    : 30;
  const clockOn = !practice || started;
  const valid =
    alive &&
    !opens &&
    (!magic ||
      (active(magic.required, seat) &&
        (magic.step <= 2 || overtime || !!storm))) &&
    !locked &&
    !done &&
    !busy &&
    !contest &&
    !transition &&
    !loading &&
    (!clockOn || remaining > 0);
  const credits = s?.credits[seat] ?? 0;
  const legal =
    collapse && alive && !storm
      ? moves(s!.pos[seat], active(s!.stayed, seat), s!.intact, credits)
      : [];
  const next =
    live && client && wallet && client.key.equals(wallet.publicKey)
      ? nextStep(client, live)
      : null;
  const lastRound = snap?.history.at(-1);
  const mark =
    snap?.guardians && !transition && storm && alive && (moving || attacking)
      ? locked || attacking
        ? (magic?.ranking[0] ?? NONE)
        : prediction
      : NONE;
  const who = (i: number) =>
    practice
      ? names[i === 0 ? identity : i === identity ? 0 : i]
      : live && i < live.v.count
        ? short(live.v.players[i])
        : "Open seat";
  const avatar = (i: number) =>
    practice ? (i === 0 ? identity : i === identity ? 0 : i) : i;

  function update(key: string, value: string) {
    if (key === "Music") return toggleMusic();
    if (key === "Effects") return toggleEffects();
    if (key === "Graphics") {
      setFailed(false);
      if (flat || value === "2D") setRendered(false);
    }
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      localStorage.setItem("wi:display", JSON.stringify(next));
    } catch {}
  }
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setSystemMotion(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (!modal) return;
    const dialog = document.querySelector<HTMLElement>(".modal")!;
    const prior = document.activeElement as HTMLElement | null;
    dialog.focus();
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        setModal("");
      }
      if (e.key !== "Tab") return;
      const list = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input,select",
        ),
      );
      if (!list.length) return;
      if (
        e.shiftKey &&
        (document.activeElement === list[0] ||
          document.activeElement === dialog)
      ) {
        e.preventDefault();
        list.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
        e.preventDefault();
        list[0].focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      prior?.focus();
    };
  }, [modal]);
  function restartScene() {
    predict(NONE);
    returnModal.current = "";
    resetDuel();
    setShowdown(undefined);
    camera();
    showScan(false);
    celebrate(false);
    introPending.current = true;
    submitted.current = undefined;
    prev.current = undefined;
    last.current = 0;
    setFormer(undefined);
    play("play");
    setRendered(false);
    deal((d) => d + 1);
  }
  function announce(text: string) {
    setNotice(text);
  }
  async function task(text: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(text);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      announce(errorText(e));
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    if (!celebrating) return;
    const timer = setTimeout(() => celebrate(false), victorySeconds * 1000);
    return () => clearTimeout(timer);
  }, [celebrating]);
  useEffect(() => {
    if (!checking) return;
    const timer = setTimeout(() => showScan(false), reduced ? 1700 : 2900);
    return () => clearTimeout(timer);
  }, [checking]);

  function reset(g: Practice) {
    engine.current = g;
    restartScene();
    last.current = 0;
    setSnap(g.read());
    set(fresh());
    start(false);
    setModal("");
    setMode("practice");
    setClient(undefined);
    setLive(undefined);
    setReceipt("");
    setNotice("");
    history.replaceState(null, "", location.pathname);
  }
  useEffect(() => {
    if (
      !practice ||
      started ||
      !storm ||
      !engine.current ||
      loading ||
      modal ||
      transition
    )
      return;
    introPending.current = false;
    engine.current.deadline = Date.now() + seconds(magic!.step) * 1000;
    setSnap(engine.current.read());
    clock(Date.now());
    start(true);
  }, [practice, started, !!storm, loading, modal, transition, epoch]);
  useEffect(() => {
    if (!match && !skip && cinema) preloadStory(false);
  }, []);
  useEffect(() => {
    if ((cinema && snap && (snap.s.phase >= 2 || snap.s.turn >= 2)) || done)
      preloadStory(true);
  }, [snap?.s.phase, !!snap && snap.s.turn >= 2, cinema, done]);
  useEffect(() => {
    predict(NONE);
  }, [s?.turn, epoch]);
  function tellStory(returnTo = "") {
    returnModal.current = returnTo;
    introPending.current = false;
    setModal("");
    try {
      localStorage.setItem("wi:story", "seen");
    } catch {}
    play("story", storySeconds);
  }
  useEffect(() => {
    Practice.start()
      .then((g) => {
        reset(g);
        if (!match) {
          if (!skip) {
            setModal("welcome");
          }
        } else {
          location.hash = match;
          setModal("devnet");
        }
      })
      .catch((e) => announce(errorText(e)));
  }, []);
  useEffect(() => {
    const h = setInterval(() => clock(Date.now()), 250);
    return () => clearInterval(h);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(id);
  }, [notice]);

  useLayoutEffect(() => {
    if (
      !practice ||
      !snap ||
      !!storm ||
      !introPending.current ||
      modal ||
      loading ||
      snap.history.length ||
      started
    )
      return;
    introPending.current = false;
    let seen = false;
    try {
      seen = localStorage.getItem("wi:story") === "seen";
    } catch {}
    if (cinema && !seen && !skip) tellStory();
    else if (cinema) play("opening", 3.2);
  }, [epoch, practice, modal, loading, started, snap?.history.length]);

  // A resolved turn is immutable. Keep its previous state for all visual
  // beats, even when the network refreshes the same turn during the recap.
  useLayoutEffect(() => {
    const prior = prev.current;
    prev.current = snap;
    if (!snap || !prior || snap.history.length !== last.current + 1) {
      last.current = snap?.history.length ?? 0;
      if (!snap || prior) play("play");
      else if (
        !practice &&
        snap.arcana &&
        snap.s.turn === 1 &&
        opens >= 2 &&
        cinema
      )
        play(
          "opening",
          Math.max(0.1, (snap.deadline - Date.now()) / 1000 - 30),
        );
      set(fresh());
      return;
    }
    last.current = snap.history.length;
    set(fresh());
    setFormer(prior);
    showScan(false);
    if (prior.s.phase === 2 && snap.arcana?.storm) {
      const waves = snap.history.at(-1)?.report?.waves.length ?? 0;
      const pace = 4.3 + Math.max(0, waves - 1) * 1.22;
      // Spend the short quiet-turn budget on a legible recap. In a late
      // live update, give priority to the next choice window.
      const desired = reduced
        ? Math.max(1.4, waves * 1.05)
        : done
          ? pace + 0.7
          : waves
            ? pace
            : 2;
      const available =
        practice || done
          ? desired
          : Math.max(
              0.1,
              (snap.deadline - Date.now()) / 1000 -
                seconds(snap.arcana.step) -
                1.6,
            );
      play("reveal", Math.min(desired, available), reduced ? undefined : pace);
      return;
    }
    if (!practice && magic) {
      const clash = snap.practice?.clashes.at(-1);
      if (clash && seat >= 0 && clash.swords[seat] < 6) {
        const tile = clash.claim[seat],
          players = seats.filter((i) => clash.claim[i] === tile),
          duration = reduced
            ? 900
            : players.some((i) => clash.sudden[i])
              ? 1900
              : 3600;
        setShowdown({
          next: snap,
          step: "reveal",
          duration,
          until: performance.now() + duration,
          prompt: { stage: 6, players, tile, legal: 0, fallback: NONE },
        });
        sound("clash");
      } else play("reveal", reduced ? 0.45 : 2, 4.8);
    } else if (!practice && alive && !done) {
      // Devnet starts its next deadline immediately. Leave every control live.
      play("brief", 6);
      sound(lastRound?.red ? "out" : "safe");
    } else play("reveal", reduced ? 0.45 : 2, 4.8);
  }, [epoch, snap?.history.length]);

  useEffect(() => {
    if (shot.pause != null) return;
    const cue =
      act === "reveal"
        ? lastRound?.red
          ? "out"
          : lastRound?.green
            ? "reward"
            : "safe"
        : act === "flight" || act === "opening"
          ? "summon"
          : null;
    if (!cue) return;
    const timing =
      act === "reveal"
        ? reduced
          ? 0
          : (1550 * shot.duration) / (shot.pace ?? shot.duration)
        : act === "flight"
          ? (shot.duration * 5100) / 7.2
          : (shot.duration * 3300) / 5.6;
    if (timing && performance.now() - shot.start > timing + 100) return;
    const id = setTimeout(
      () => sound(cue),
      Math.max(0, shot.start + timing - performance.now()),
    );
    return () => clearTimeout(id);
  }, [shot, audio]);
  useEffect(() => {
    if (act !== "reveal" || reduced || !lastRound?.red || shot.pause != null)
      return;
    const burst =
      former?.s.phase === 2 && lastRound.report?.waves.length ? 2640 : 3090;
    const at =
      shot.start +
      (burst * shot.duration) / (shot.pace ?? shot.duration) -
      performance.now();
    if (at < 0) return;
    const timer = setTimeout(() => sound("fall"), at);
    return () => clearTimeout(timer);
  }, [shot, audio, reduced]);
  useEffect(() => {
    if (!showdown) return;
    const clash = showdown.next.practice!.clashes.at(-1)!;
    const timer = setTimeout(
      () => {
        if (
          showdown.step === "reveal" &&
          showdown.prompt.players.some((i) => clash.sudden[i])
        ) {
          const duration = reduced ? 600 : 1900;
          setShowdown({
            ...showdown,
            step: "sudden",
            duration,
            until: performance.now() + duration,
          });
          sound("rune");
        } else {
          setShowdown(undefined);
          play("reveal", reduced ? 0.45 : 2, 4.8);
        }
      },
      Math.max(0, showdown.until - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [showdown]);
  useLayoutEffect(() => {
    if (!practice && magic && !done && !opens && (transition || showdown)) {
      play("play");
      setShowdown(undefined);
    }
  }, [practice, !!magic, done, opens, transition, showdown]);
  useLayoutEffect(() => {
    if (!magic || done || seat < 0) return;
    if (overtime || (!practice && locked && magic.step === 1)) {
      const pin = magic.ranking[0];
      if (pin < 20) set({ ...fresh(), pick: [pin] });
    }
    if (!practice && locked && magic.step === 2 && magic.ranking[0] < 20)
      set({ ...fresh(), dest: magic.ranking[0], target: magic.ranking[1] });
  }, [overtime, magic?.step, magic?.ranking[0], locked, seat, practice, done]);
  useLayoutEffect(() => {
    if (!storm || !magic || done) return;
    const choice = locked ? storm.choice : NONE;
    set({
      ...fresh(),
      dest: moving && choice < 20 ? choice : -1,
      target:
        attacking && choice !== HOLD && choice < 20
          ? choice
          : attacking && choice === HOLD
            ? NONE
            : -1,
    });
  }, [magic?.step, storm?.choice, s?.turn, locked, done]);
  useEffect(() => {
    if (done && snap?.guardians && act === "reveal" && !reduced) sound("pulse");
    if (awakening) sound("collapse");
  }, [act, awakening]);
  function advance(stage: Act) {
    if (stage === "story") {
      play("play");
      if (returnModal.current) setModal(returnModal.current);
      returnModal.current = "";
      return;
    }
    if (stage === "reveal") {
      if (done && cinema) {
        play("restore", 9.6);
        return;
      }
      const flight = !done && cinema && former?.s.phase === 1;
      const deaths = intactTiles(lastRound?.eliminated ?? 0).length;
      // The recap stays fixed through the entire flight. Never schedule a
      // second countdown, even if the server uses an older, longer interval.
      const left =
        !practice && magic && !done
          ? (snap!.deadline - Date.now()) / 1000 - seconds(magic.step)
          : reduced
            ? 3.2
            : former?.s.phase === 2
              ? deaths
                ? 2.7
                : 2
              : deaths > 1 || collapse
                ? 7
                : deaths || lastRound?.paid
                  ? 5
                  : 2;
      if (left > 0.1) {
        play(flight ? "flight" : "recap", left);
        if (flight) sound("wind");
        return;
      }
    }
    play("play");
    if (stage === "opening" || stage === "brief") return;
    if (done) {
      celebrate(!reduced && stage !== "restore");
      if (stage !== "restore") sound("win");
    } else if (practice && engine.current) {
      engine.current.deadline =
        Date.now() + (storm ? seconds(magic!.step) : 30) * 1000;
      setSnap(engine.current.read());
      clock(Date.now());
      if (collapse && former?.s.phase === 1 && !snap?.guardians)
        sound("collapse");
    }
  }
  useEffect(() => {
    if (
      !practice ||
      !engine.current ||
      !s ||
      done ||
      transition ||
      modal ||
      contest
    )
      return;
    const watching =
      !alive || !!(storm && magic && !active(magic.required, seat));
    if (storm && (opens || loading || !started)) return;
    if (watching || (started && remaining === 0)) {
      const id = setTimeout(
        () => {
          if (engine.current) {
            submitted.current = undefined;
            present(
              engine.current.run(
                storm ? magic!.step : overtime ? 7 : 3,
                Uint8Array.of(NONE),
              ),
            );
            clock(Date.now());
          }
        },
        watching ? 1200 : 0,
      );
      return () => clearTimeout(id);
    }
  }, [
    practice,
    s?.turn,
    magic?.step,
    opens,
    loading,
    epoch,
    overtime,
    started,
    alive,
    alive && (!storm || active(magic!.required, seat)) ? remaining : 0,
    transition,
    modal,
    contest,
  ]);
  useEffect(() => {
    if (!practice || !started || !modal || transition) return;
    const current = engine.current,
      at = Date.now();
    return () => {
      if (current && current === engine.current) {
        current.deadline += Date.now() - at;
        setSnap(current.read());
        clock(Date.now());
      }
    };
  }, [modal, transition, started, practice]);
  const revisions = useRef(0);
  async function refreshNow(c: Client) {
    const revision = ++revisions.current;
    const data = await readLive(
      c,
      live && !live.onBase && live.g.phase >= 1 && live.g.phase <= 2
        ? live.v
        : undefined,
    );
    if (revision === revisions.current) {
      setLive(data);
      setSnap(data.snap);
      clock(Date.now());
    }
  }
  useEffect(() => {
    setReadError("");
    if (!client || practice) return;
    let stop = false;
    let handoverStarted = 0;
    let delegated: Live["v"] | undefined;
    let off: (() => Promise<void>) | undefined;
    const fetchState = async () => {
      try {
        const revision = revisions.current;
        const l = await readLive(client, delegated);
        delegated =
          !l.onBase && l.g.phase >= 1 && l.g.phase <= 2 ? l.v : undefined;
        if (!stop && revision === revisions.current) {
          handoverStarted = 0;
          // A successful refresh supersedes a transient read failure.
          setReadError("");
          setLive(l);
          setSnap(l.snap);
          if (l.v.stage === 7) clearInterval(id);
          if (!off && !l.onBase) {
            off = await client.subscribe(() => {
              if (!stop) refresh();
            });
            if (stop) void off();
          }
        }
      } catch (e) {
        delegated = undefined;
        if (stop || String(e) === "Error: Refreshing private receipt") return;
        // Ownership moves between Solana and the rollup. The last snapshot is
        // still valid while the other RPC is catching up.
        if (String(e) === "Error: Arena unavailable or delegated") {
          handoverStarted ||= Date.now();
          if (Date.now() - handoverStarted < 5500) return;
          setReadError(
            "Waiting for the arena to finish transferring. Reconnecting…",
          );
        } else setReadError(errorText(e));
      }
    };
    let running = false,
      queued = false;
    async function refresh() {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        await fetchState();
      } finally {
        running = false;
        if (queued && !stop) {
          queued = false;
          void refresh();
        }
      }
    }
    void refresh();
    const id = setInterval(refresh, 1100);
    return () => {
      stop = true;
      revisions.current++;
      clearInterval(id);
      void off?.();
    };
  }, [client, practice]);
  function begin() {
    if (practice && !started && engine.current) {
      engine.current.deadline =
        Date.now() + (storm ? seconds(magic!.step) : 30) * 1000;
      setSnap(engine.current.read());
      clock(Date.now());
      start(true);
    }
  }
  async function connect(kind: string) {
    const adapter =
      kind === "Phantom"
        ? new PhantomWalletAdapter()
        : new SolflareWalletAdapter();
    if (adapter.readyState === "NotDetected")
      throw Error("Install " + kind + " and select Solana devnet to play.");
    await adapter.connect();
    if (!adapter.publicKey) throw Error("No wallet address.");
    const wallet: Wallet = {
      publicKey: adapter.publicKey,
      signTransaction: (tx) => adapter.signTransaction(tx),
      signMessage: (m) => adapter.signMessage(m),
    };
    setWallet(wallet);
    setModal("devnet");
    (adapter as unknown as { on: (name: string, cb: () => void) => void }).on(
      "disconnect",
      () => {
        setWallet(undefined);
        setClient(undefined);
        setLive(undefined);
        setSnap(undefined);
        setModal("devnet");
      },
    );
  }
  function enter(c: Client) {
    start(false);
    engine.current = null;
    restartScene();
    last.current = 0;
    setClient(c);
    setMode("live");
    setReceipt("");
    setModal("");
    setSnap(undefined);
    setLive(undefined);
    set(fresh());
    setMatch(String(c.vault));
    location.hash = String(c.vault);
  }
  async function spectate(address: string) {
    const c = new Client(Keypair.generate(), new PublicKey(address), base);
    await checkLink(c);
    enter(c);
  }
  useEffect(() => {
    if (modal !== "devnet") return;
    let disposed = false;
    setReady(null);
    setList([]);
    v4Ready()
      .then(async (ok) => {
        if (disposed) return;
        setReady(ok);
        if (ok && wallet) {
          const lobbies = await discover().catch(() => []);
          if (!disposed) setList(lobbies);
        }
      })
      .catch(() => {
        if (!disposed) setReady(false);
      });
    return () => {
      disposed = true;
    };
  }, [modal, retry, wallet]);
  function room() {
    setModal("devnet");
  }
  function region(t: number) {
    return Math.min(2, Math.floor(t / 5)) * 5 + Math.min(t % 5, 3);
  }
  function selectSpell(id: number, arm = false) {
    if (arm) begin();
    set({
      ...selection,
      preview: id,
      spell: arm ? id : NONE,
      targets: [],
      radar: arm && (id === 0 || id === 5),
      hover: -1,
    });
  }
  function castPower(kind: number, args: number[]) {
    if (!valid || !s || !magic) return;
    begin();
    void task(kind === 8 ? "Declaring" : "Casting", async () => {
      if (practice) {
        const input =
          kind === 8
            ? args
            : [kind, ...args, ...Array(3 - args.length).fill(NONE)];
        setSnap(
          engine.current!.run(kind === 8 ? 9 : 8, Uint8Array.from(input)),
        );
      } else {
        await client!.moveV2(seat, s.turn, magic.step, kind, args);
        await refreshNow(client!);
      }
      castCue(kind);
      if (kind === 0) showScan(true);
      set({
        ...fresh(),
        pick: kind === 4 ? pick.filter((t) => !args.includes(t)) : pick,
      });
    });
  }
  function choose(t: number) {
    if (replace) {
      if (active(replace.legal, t)) answer(t);
      return;
    }
    if (!valid || !snap || !s) return;
    begin();
    if (spell < 8) {
      if (!accepts(spell, t, s.intact)) return;
      const coords = targets.includes(t)
        ? targets.filter((a) => a !== t)
        : [...targets, radar ? region(t) : t];
      if (coords.length === targetCount[spell]) return castPower(spell, coords);
      sound("choose");
      set({ ...selection, targets: coords });
      return;
    }
    if (overtime) {
      sound("choose");
      set({ ...fresh(), pick: [t] });
      return;
    }
    sound(radar ? "scan" : "choose");
    if (radar) {
      const origin = region(t);
      return void task("Scanning", async () => {
        if (practice) setSnap(engine.current!.run(1, Uint8Array.of(origin)));
        else {
          await client!.scan(seat, s.turn, origin);
          await refreshNow(client!);
        }
        showScan(true);
        set({ ...selection, radar: false, hover: -1 });
      });
    }
    showScan(false);
    if (storm) {
      if (info!.list.includes(t))
        set({ ...fresh(), ...(moving ? { dest: t } : { target: t }) });
    } else if (collapse) {
      if (dest < 0) set({ ...selection, dest: t, target: -1 });
      else set({ ...selection, target: t });
    } else if (active(s.intact, t)) {
      set({
        ...selection,
        pick: pick.includes(t) ? pick.filter((x) => x !== t) : [...pick, t],
      });
    }
  }
  function sealStorm(value: number) {
    if (
      !storm ||
      !valid ||
      !magic ||
      !s ||
      !info!.list.includes(value) ||
      Date.now() >= snap!.deadline
    )
      return;
    void task("Sealing", async () => {
      if (practice) {
        present(
          engine.current!.run(
            magic.step,
            Uint8Array.of(value, moving ? prediction : NONE),
          ),
        );
        clock(Date.now());
      } else {
        await client!.moveV2(
          seat,
          s.turn,
          magic.step,
          10,
          moving && snap!.guardians ? [value, prediction] : [value],
        );
        await refreshNow(client!);
      }
      sound(finale ? "rune" : moving ? "summon" : "lock");
    });
  }
  function lock() {
    if (storm)
      return sealStorm(moving ? dest : target === NONE ? HOLD : target);
    if (!valid || !s) return;
    void task("Locking", async () => {
      const data = collapse
        ? [dest, target, ...Array(19).fill(0)]
        : [...rank(s.intact, pick), bid];
      submitted.current = pick.length
        ? { tile: pick[0], turn: s.turn }
        : undefined;
      if (practice) {
        const next = engine.current!.run(
          overtime ? 7 : 2,
          Uint8Array.from(data),
        );
        if (next.practice?.prompt) {
          set(fresh());
          showScan(false);
        }
        if (!next.practice?.prompt) sound("lock");
        present(next);
        clock(Date.now());
      } else {
        sound("lock");
        if (magic)
          await client!.moveV2(
            seat,
            s.turn,
            magic.step,
            overtime ? 10 : 9,
            overtime ? [pick[0]] : data.slice(0, 20),
          );
        else if (collapse) await client!.cast(seat, s.turn, dest, target);
        else await client!.land(seat, s.turn, s.intact, bid, pick);
        await refreshNow(client!);
      }
    });
  }
  const holdOnly =
    collapse &&
    dest >= 0 &&
    !legal.some((m) => m.dest === dest && m.target !== NONE);
  const inRoom = !practice && !snap;
  const cancelled = inRoom && live && (live.v.stage >= 5 || live.g.phase === 5);
  const canRevise =
    overtime && alive && !locked && active(magic.required, seat);
  const hint = storm
    ? opens
      ? (attacking ? "Positions revealed · Smash in " : "Next choice in ") +
        opens +
        "s"
      : !alive
        ? "Spectating the remaining wizards"
        : locked
          ? "Your choice is sealed"
          : moving
            ? info!.lone
              ? "Dodge the final wave"
              : dest >= 0
                ? tileName(dest) + " · Lock your move"
                : info!.extended
                  ? "Extended flight · Move up to two steps"
                  : "Choose a destination · Then everyone reveals"
            : attacking
              ? target === NONE
                ? "Hold · You can still be hit"
                : target >= 0
                  ? "Strike " + tileName(target)
                  : "Choose a stone to smash"
              : "Final duel · First to two"
    : opens
      ? "Round opens in " + opens + "s"
      : declaring
        ? "Bless or curse your stone · Claims may be false"
        : spell < 8
          ? hints[spell]
          : canRevise
            ? "Seal a new pin or keep " +
              tileName(magic.ranking[0]) +
              " when time runs out"
            : magic?.spell === 7 && magic.step === 1 && alive && !locked
              ? pick.length
                ? "Lock " +
                  tileName(pick[0]) +
                  " to see other pins for 10 seconds"
                : "Pick a pin and lock it to start Borrowed Time"
              : magic && magic.step > 2 && !done
                ? "Waiting for " + steps[magic.step]
                : undefined;
  const text = done
    ? isPair
      ? "The final wave tied. Two guardians share the pot."
      : "The last wizard standing wins."
    : inRoom
      ? "Six seats · 0.01 devnet SOL each"
      : !alive
        ? "Spectating the remaining wizards"
        : locked
          ? "Your move is sealed"
          : radar
            ? "Select a 2 × 2 region to scan"
            : collapse
              ? dest < 0
                ? "Choose where to hover"
                : "Smash a highlighted block or hold"
              : pick.length
                ? "Select extra tiles to rank your fallbacks"
                : "Choose a tile to place your wizard";
  const guidance =
    act === "reveal"
      ? former?.s.phase === 2
        ? "Each red wave takes the nearest wizard."
        : "Watch the stones beneath each wizard."
      : done
        ? isPair
          ? "You brought us home. Both of you."
          : alive
            ? "You brought us home."
            : "A fine flight, wizard."
        : started && remaining <= 5 && alive && !locked
          ? "Time is running out. Seal your move!"
          : !alive
            ? "Let’s watch the survivors."
            : locked
              ? "Your move is sealed."
              : radar
                ? "Pick a 2 × 2 area to scan."
                : checking && snap?.scan
                  ? snap.scan.found
                    ? "There’s red in that area!"
                    : "No red in this scan."
                  : collapse
                    ? dest < 0
                      ? "Brooms out! Choose a hover spot."
                      : holdOnly
                        ? "Out of range! Hold or move."
                        : credits
                          ? "Smash a tile or hold."
                          : "Choose a tile to smash."
                    : modal === "welcome"
                      ? "First flight? I’ll guide you."
                      : !started && practice
                        ? "Choose a tile. Land on red and you fall!"
                        : !pick.length
                          ? "Pick an unbroken stone. Red eliminates you."
                          : pick.length === 1
                            ? "Add backups, or lock it in."
                            : "Ready? Seal your choices.";
  const display = revealing && former ? former : snap;
  const tutorial = display?.practice?.scenario;
  const reds = display ? intactTiles(display.s.alive).length - 1 : 0;
  const greens =
    (tutorial === 17 || tutorial === 20) &&
    !display?.history.some((r) => r.green)
      ? 1
      : 0;
  const counts = finished
    ? [5, 4, 11]
    : tutorial
      ? [reds, greens, intactTiles(display!.s.intact).length - reds - greens]
      : prices(display?.history ?? []);
  const spent = snap?.history ?? [];
  const firstWave = tutorial ? 0 : firstCollapse(spent);
  const selected = moving
    ? dest >= 0
    : collapse
      ? target >= 0
      : pick.length > 0;
  const callToAction = locked
    ? "Move locked"
    : !alive
      ? "Spectating"
      : moving
        ? "Lock move"
        : collapse
          ? target === NONE || holdOnly
            ? "Lock hold"
            : "Lock smash"
          : "Lock in";
  return (
    <main
      data-act={act}
      data-step={magic?.step}
      className={[
        flat || !rendered ? "flat" : "space",
        display?.s.phase === 2 ? "storm" : "",
        finished ? "won" : "",
        reduced ? "reduced" : "",
        inRoom ? (cancelled ? "room" : "room gathering") : "",
        transition ? "revealing" : "",
        awakening ? "awakens" : "",
        isPair ? "shared" : "",
        former?.s.phase === 2 && done && act === "reveal" && snap?.guardians
          ? "climax"
          : "",
        replace ? "replacing" : "",
        act === "opening" || act === "flight" ? "travelling" : "",
        practice ? "practice" : "live",
        finale && !transition ? "finalExchange" : "",
        "turn" + Math.min(4, display?.s.turn ?? 1),
      ].join(" ")}
    >
      {film && (
        <Film
          key={"film-" + act}
          shot={shot}
          skip={() => advance(act)}
          winners={winners.map(avatar)}
          labels={winners.map(who)}
          audio={audio}
          toggle={toggleEffects}
          sound={sound}
          reduced={reduced || (act === "story" && flat)}
        />
      )}
      {contest && (
        <Duel
          key={contest.step + contest.prompt.stage}
          frame={contest}
          answer={answer}
          who={who}
          avatar={avatar}
        />
      )}
      {snap && (
        <Interlude
          key={act}
          shot={shot}
          snap={snap}
          previous={former}
          who={who}
          avatar={avatar}
          primary={
            submitted.current?.turn === former?.s.turn
              ? submitted.current?.tile
              : undefined
          }
          skip={() => play("play")}
        />
      )}
      {celebrating && !reduced && (
        <div aria-hidden className="fireworks">
          {[0, 1, 2, 3, 4].map((n) => (
            <div key={n}>
              {Array.from({ length: 20 }, (_, i) => (
                <i key={i} style={{ transform: "rotate(" + 18 * i + "deg)" }} />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="atmosphere" />
      <div className="clouds" />
      {snap && !inRoom && !flat && (
        <React.Suspense fallback={null}>
          <Island
            key={epoch}
            snap={visibleSnap!}
            previous={former}
            celebrating={celebrating && !reduced}
            scanning={checking}
            pick={pick}
            dest={dest}
            target={target}
            radar={radar}
            hover={hover}
            legal={
              info
                ? info.list.filter((t) => t < 20)
                : replace
                  ? intactTiles(replace.legal)
                  : legal.flatMap((m) =>
                      dest < 0 ? [m.dest] : m.dest === dest ? [m.target] : [],
                    )
            }
            order={seats.map(avatar)}
            revealing={revealing}
            reduced={reduced}
            quality={prefs.Graphics}
            shot={shot}
            view={view}
            frame={frame}
            ready={() => setRendered(true)}
            fail={() => {
              setFailed(true);
              announce("3D unavailable · Using the 2D board");
            }}
          />
        </React.Suspense>
      )}

      <header inert={!!contest || transition}>
        <button className="brand" onClick={() => setModal("rules")}>
          <MoonStar />
          LastCurse
        </button>
        <nav>
          <button className={practice ? "active" : ""} onClick={chooseWizard}>
            Practice
          </button>
          <button className={!practice ? "active" : ""} onClick={room}>
            Devnet
          </button>
          {!done && !inRoom && next && (
            <button
              className="next"
              disabled={!!busy}
              onClick={() => task(next[0], next[1])}
            >
              {next[0]}
            </button>
          )}
          {!practice && alive && !done && client && !next && (
            <button
              className="session"
              disabled={!!busy}
              onClick={() =>
                task("Session", async () => {
                  if (client.hasSession) await client.revoke(seat);
                  else await client.authorize(seat);
                  announce(
                    client.hasSession
                      ? "Session enabled for this match"
                      : "Session revoked",
                  );
                })
              }
            >
              {client.hasSession ? "Revoke session" : "Enable quick signing"}
            </button>
          )}
        </nav>
        <div className="actions">
          <button
            aria-label="Sound"
            aria-pressed={audio}
            className="icon sound"
            onClick={toggleEffects}
          >
            {audio ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="icon"
            aria-label="Settings"
            onClick={() => setModal("settings")}
          >
            <Settings2 />
          </button>
          <button
            className="wallet"
            aria-label={wallet ? short(wallet.publicKey) : "Wallet"}
            onClick={room}
          >
            <WalletIcon />
            {wallet ? short(wallet.publicKey) : "Wallet"}
          </button>
        </div>
      </header>
      <div className="playarea" inert={transition || (!!contest && !replace)}>
        <section className="intro">
          <span aria-hidden="true">✦</span>
          <div className="roundLabel">
            {!done && !inRoom && (
              <>
                Round {display?.s.turn ?? 1}
                <i />
              </>
            )}
            {done
              ? isPair
                ? "Shared Victory"
                : "Victory"
              : inRoom
                ? cancelled
                  ? "Setup cancelled"
                  : "Match lobby"
                : display?.s.phase === 2
                  ? storm && !transition
                    ? finale
                      ? "Last red"
                      : moving
                        ? "Collapse · Move"
                        : "Collapse · Smash"
                    : "Collapse"
                  : magic && magic.step > 3
                    ? steps[magic.step]
                    : "Landing"}
          </div>
          {done || inRoom ? (
            <span aria-hidden="true">✦</span>
          ) : (
            <b
              className={
                clockOn && !transition && remaining <= 5 ? "urgent" : ""
              }
            >
              {opens && !transition
                ? opens
                : clockOn && !transition
                  ? remaining
                  : 30}
              s
            </b>
          )}
        </section>
        <div className="spellRail">
          {" "}
          {storm && !transition && (
            <Forecast
              snap={snap!}
              who={who}
              avatar={avatar}
              focus={focus}
              mark={mark}
              choose={predict}
              canMark={!!valid}
              open={() => setModal("clues")}
            />
          )}
          {magic && !storm && !done && !transition && (
            <SpellPool
              key={s?.turn}
              v={magic}
              preview={selection.preview}
              chosen={spell}
              targets={targets}
              valid={valid}
              credits={credits}
              select={selectSpell}
              cast={castPower}
              who={who}
            />
          )}{" "}
          <div className="legend">
            {[0, 1, 2].map((i) => (
              <div key={i} className={"tone" + i}>
                {i === 0 ? <Skull /> : i === 1 ? <Gem /> : <Shield />}
                <b>{counts[i]}</b>
                {["Red", "Green", "Grey"][i]}
              </div>
            ))}
          </div>
        </div>
        {snap && !inRoom && (
          <>
            <Guide
              key={modal === "welcome" ? "welcome" : act}
              persistent={awakening}
              mode={prefs.Guidance}
              animated={
                animated &&
                !contest &&
                (act === "play" ||
                  act === "brief" ||
                  act === "reveal" ||
                  awakening)
              }
              help={() => setModal("rules")}
              essential={
                !!hint || collapse || radar || !started || done || revealing
              }
              expression={
                (finished && alive) ||
                (revealing && lastRound?.green && !lastRound.red)
                  ? 1
                  : awakening || done || !alive || (revealing && lastRound?.red)
                    ? 2
                    : checking || radar || locked || (started && remaining <= 5)
                      ? 3
                      : 0
              }
              message={
                awakening
                  ? "Wizards, the red stones have awakened. Don’t stay close to the curse."
                  : storm && !transition && alive
                    ? moving && snap.guardians && reds === 1
                      ? "One curse left. The island’s slipping. Choose your ground carefully."
                      : moving
                        ? info!.lone
                          ? "Move away from the red. It explodes on its own."
                          : info!.extended
                            ? "Fly two spaces to get a shot."
                            : "Move first. If a stone breaks red, the nearest wizard falls."
                        : attacking
                          ? "Break a red near a rival. Hold skips your strike, but it won’t protect you."
                          : guidance
                    : canRevise && !transition
                      ? "Choose a free tile or challenge a rival."
                      : hint && !transition
                        ? hint
                        : guidance
              }
            />
            {checking && snap.scan && (
              <div role="status" className="scanResult">
                <ScanLine /> {tileName(snap.scan.origin)}–
                {tileName(snap.scan.origin + 6)} ·{" "}
                {snap.scan.found ? "Red detected" : "No red found"}
              </div>
            )}
          </>
        )}
        <div className="stage">
          <aside className="panel roster">
            <div className="panelHead">
              <div>
                <Users />
                Wizards
              </div>
              <small>
                {inRoom
                  ? (live?.v.count ?? 0)
                  : s
                    ? intactTiles(visibleAlive).length
                    : 6}
                /6
              </small>
            </div>
            <Company
              key={epoch + "-" + mode + "-" + identity}
              snap={visibleSnap}
              practice={practice}
              blocked={transition || !!contest || !!modal || loading}
              enabled={prefs.Interactions === "On"}
              animated={animated}
              reduced={reduced}
              match={client?.vault.toBase58() ?? ""}
              wallet={
                wallet && client?.key.equals(wallet.publicKey)
                  ? wallet
                  : undefined
              }
              cue={() => sound("cast")}
              who={who}
              avatar={avatar}
              roster={(i) =>
                practice && i === 0 && !started
                  ? chooseWizard()
                  : setModal("roster")
              }
            />
            <div className="pot" title="Carried pot">
              <Coins />
              <div>
                <small>Carried pot</small>
                <strong>{number(s?.pot ?? 0)} SOL</strong>
              </div>
            </div>
          </aside>
          <section className="center">
            {inRoom ? (
              !cancelled ? (
                <Gathering
                  live={live}
                  now={now}
                  busy={busy}
                  next={next?.[0]}
                  connected={!!wallet && !!client?.key.equals(wallet.publicKey)}
                  animate={!reduced}
                  who={who}
                  open={room}
                  copy={() =>
                    task("Copying", async () => {
                      await navigator.clipboard.writeText(location.href);
                      announce("Match link copied");
                    })
                  }
                  act={() => {
                    if (next) void task(next[0], next[1]);
                  }}
                />
              ) : (
                <section className="panel waiting">
                  <Radio />
                  <h2>
                    {live.v.stage === 7
                      ? "Refunds complete"
                      : "Setup cancelled"}
                  </h2>
                  <p>
                    {live.v.stage === 7
                      ? live.v.count === 0
                        ? "The lobby expired before anyone deposited."
                        : "All deposits were returned. Nothing remains in the pot."
                      : live.v.stage === 5
                        ? "Open this match with the wallet you used to join and claim your deposit."
                        : "Setup expired. Return the match to Solana to release deposits."}
                  </p>
                  {live.v.stage >= 5 && live.v.count > 0 && (
                    <p>
                      {intactTiles(live.v.claimed).length} of {live.v.count}{" "}
                      refunds claimed · 0.01 test SOL each
                    </p>
                  )}
                  <button
                    className="secondary"
                    onClick={() => {
                      history.replaceState(null, "", location.pathname);
                      setMatch("");
                      room();
                    }}
                  >
                    Back to Devnet
                  </button>
                  {next && (
                    <button
                      className="gold"
                      disabled={!!busy}
                      onClick={() => task(next[0], next[1])}
                    >
                      {next[0]}
                    </button>
                  )}
                </section>
              )
            ) : (
              <>
                {finale && !transition && (
                  <Finale
                    snap={snap!}
                    who={who}
                    avatar={avatar}
                    valid={valid}
                    hotkeys={!modal}
                    seal={sealStorm}
                    opens={opens}
                  />
                )}
                <div className="gridFrame" ref={frame} {...gestures}>
                  {"ABCDE1234".split("").map((k) => (
                    <span aria-hidden key={k} className="axis">
                      {k}
                    </span>
                  ))}
                  <div className="columnLabels">
                    {"ABCDE".split("").map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                  <div className="grid">
                    {tiles.map((t) => {
                      const open = s ? active(s.intact, t) : true;
                      const old = spent.find((o) => active(o.spent, t));
                      const color =
                        finished && snap?.board
                          ? snap.board[t]
                          : old
                            ? active(old.red, t)
                              ? 1
                              : active(old.green, t)
                                ? 2
                                : 0
                            : -1;
                      const order = pick.indexOf(t);
                      const eligible =
                        spell < 8 && !!s && accepts(spell, t, s.intact);
                      const banned = magic && excluded(magic).includes(t);
                      const marked = targets.indexOf(t);
                      const within =
                        radar &&
                        hover >= 0 &&
                        [0, 1, 5, 6].includes(t - region(hover));
                      const available = info
                        ? info.list.includes(t)
                        : replace
                          ? active(replace.legal, t)
                          : collapse &&
                            legal.some((m) =>
                              dest < 0
                                ? m.dest === t
                                : m.dest === dest && m.target === t,
                            );
                      const scanned =
                        checking &&
                        snap?.scan &&
                        [0, 1, 5, 6].includes(t - snap.scan.origin);
                      const highlighted =
                        marked >= 0 ||
                        order >= 0 ||
                        t === dest ||
                        t === target ||
                        within;
                      const fresh =
                        lastRound && active(lastRound.spent, t) && revealing;
                      const occupants = seats.filter(
                        (i) =>
                          s &&
                          (info && !transition
                            ? info.locations[i]
                            : s.pos[i]) === t &&
                          active(visibleAlive, i) &&
                          (i !== seat || dest < 0),
                      );
                      return (
                        <button
                          aria-label={
                            tileName(t) +
                            (open ? " intact" : " spent") +
                            (replace && open
                              ? available
                                ? " available"
                                : " reserved"
                              : "") +
                            (color >= 0 ? " " + label[color] : "") +
                            (mark === t ? " · Your red prediction" : "")
                          }
                          aria-pressed={highlighted}
                          key={t}
                          onFocus={(e) => {
                            if (e.currentTarget.matches(":focus-visible"))
                              set((v) => ({ ...v, hover: t }));
                          }}
                          onBlur={() => set((v) => ({ ...v, hover: -1 }))}
                          className={[
                            "tile",
                            info?.reach.includes(t) ? "previewable" : "",
                            info?.danger.some((i) => info.locations[i] === t)
                              ? "blastRisk"
                              : "",
                            attacking &&
                            s?.pos.includes(t) &&
                            !info?.locations.includes(t)
                              ? "departed"
                              : "",
                            spell === 1 && eligible ? "memorySpot" : "",
                            !open && !done ? "spent" : "",
                            highlighted ? "chosen" : "",
                            within ? "region" : "",
                            scanned ? "scanned" : "",
                            available ? "legal" : "",
                            fresh ? "burst" : "",
                            color >= 0 ? "color" + color : "",
                            finished && occupants.length ? "winnerTile" : "",
                            order > 0 ? "fallback" : "",
                          ].join(" ")}
                          disabled={
                            replace
                              ? !available
                              : !valid ||
                                declaring ||
                                (spell < 8
                                  ? !eligible
                                  : banned ||
                                    (!radar && (collapse ? !available : !open)))
                          }
                          onMouseEnter={() => set((v) => ({ ...v, hover: t }))}
                          onMouseLeave={() => set((v) => ({ ...v, hover: -1 }))}
                          onClick={() => choose(t)}
                        >
                          {t % 5 === 0 && (
                            <span className="rowLabel">{1 + t / 5}</span>
                          )}
                          {magic && open && !transition && !done && (
                            <Intel t={t} v={magic} who={who} />
                          )}
                          {mark === t && (
                            <span className="myPrediction" aria-hidden>
                              <MoonStar />
                            </span>
                          )}
                          {marked >= 0 && (
                            <span className="spellTarget">{marked + 1}</span>
                          )}
                          <span className="marker">
                            {replace && open && !available ? (
                              <LockKeyhole />
                            ) : order > 0 ? (
                              order + 1
                            ) : t === target ? (
                              <Target />
                            ) : done && color >= 0 ? (
                              color === 1 ? (
                                <Skull />
                              ) : color === 2 ? (
                                <Gem />
                              ) : (
                                <Shield />
                              )
                            ) : t === dest ? (
                              "✧"
                            ) : order === 0 && locked ? (
                              <LockKeyhole />
                            ) : null}
                          </span>
                          <div className="stone">
                            {color === 1 ? (
                              <Skull />
                            ) : color === 2 ? (
                              <Gem />
                            ) : color === 0 ? (
                              <Shield />
                            ) : (
                              <Sigil />
                            )}
                            {order > 0 && <b>{order + 1}</b>}
                            {t === target && <Target className="aim" />}
                          </div>
                          {(order === 0 || t === dest) && (
                            <div className="token">
                              <Wizard i={avatar(seat)} />
                            </div>
                          )}
                          {(collapse || revealing) && !!occupants.length && (
                            <div className="occupants">
                              {occupants.map((i) => (
                                <Wizard key={i} i={avatar(i)} />
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
          <aside
            className={
              "panel controls " +
              (finished ? "results" : inRoom ? "match" : "bar")
            }
          >
            {!done && !inRoom && (
              <div className="instruction" aria-live="polite">
                {hint && !transition
                  ? hint
                  : revealing && practice
                    ? "Resolving turn…"
                    : !radar && alive && !locked && collapse && dest >= 0
                      ? tileName(dest) +
                        " → " +
                        (target === NONE
                          ? "Hold"
                          : target < 0
                            ? holdOnly
                              ? "Hold or clear to move"
                              : "Choose a target"
                            : tileName(target))
                      : !radar && alive && !locked && pick.length
                        ? tileName(pick[0]) +
                          (pick.length === 1
                            ? " · Add backups or lock in"
                            : " · Backups " +
                              pick.slice(1, 4).map(tileName).join(" › ") +
                              (pick.length > 4 ? " +" + (pick.length - 4) : ""))
                        : text}
              </div>
            )}
            {finished ? (
              <>
                <div className="guardianFaces">
                  {winners.map((i) => (
                    <Victory
                      key={i}
                      index={avatar(i)}
                      animated={animated && !modal}
                    />
                  ))}
                </div>
                <div className="resultDetails">
                  <h2>
                    <Crown className="crown" />
                    {winners.map(who).join(" & ")}{" "}
                    {isPair ? "share the victory" : "wins"}
                  </h2>
                  <p>
                    {isPair ? "Guardians" : "Guardian"} of Wizard Island ·{" "}
                    {snap?.history.length}{" "}
                    {snap?.history.length === 1 ? "turn" : "turns"} ·{" "}
                    {practice ? "Practice" : "Devnet"}
                    {receipt && " · " + receipt}
                  </p>
                  {winners.length > 0 && (
                    <div className="guardianTotals">
                      {winners.map((i) => (
                        <span key={i}>
                          {who(i)} · {number(s!.earned[i])} SOL
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="resultActions">
                    <button
                      className="secondary"
                      onClick={() => play("restore", 9.6)}
                    >
                      Replay ending
                    </button>
                    <button
                      className="secondary"
                      onClick={() => setModal("roster")}
                    >
                      View winnings
                    </button>
                    {!practice && live && live.v.stage >= 6 && (
                      <button
                        className="secondary"
                        onClick={() =>
                          task("Verifying", async () => {
                            const r = await verifyLive(client!);
                            setReceipt(
                              "Verified " +
                                r.turns +
                                (live.v.version >= 3
                                  ? " turns · Rules " + live.v.version
                                  : " turns · " +
                                    r.demoTies +
                                    (r.demoTies === 1
                                      ? " demo tie"
                                      : " demo ties")),
                            );
                          })
                        }
                      >
                        Verify replay
                      </button>
                    )}

                    <button
                      className="gold"
                      onClick={() =>
                        practice
                          ? task("Dealing", async () =>
                              reset(await Practice.start(0)),
                            )
                          : room()
                      }
                    >
                      <RotateCcw />
                      Rematch
                    </button>
                  </div>
                </div>
              </>
            ) : inRoom ? null : (
              <>
                <div className="panelHead">
                  <div>
                    <Hourglass />
                    Your turn
                  </div>
                  <strong
                    className={
                      clockOn && !transition && remaining <= 5
                        ? "urgent"
                        : "timer"
                    }
                  >
                    {clockOn ? remaining : 30}s
                  </strong>
                </div>
                <div className="timebar">
                  <i
                    style={{
                      width:
                        ((clockOn ? remaining : 30) * 100) /
                          (overtime ? 10 : 30) +
                        "%",
                    }}
                  />
                </div>
                {magic ? (
                  magic.spell < 8 || spell < 8 ? (
                    <div className="reading" role="status">
                      <Glyph id={magic.spell < 8 ? magic.spell : spell} />
                      <div>
                        <b>{spells[magic.spell < 8 ? magic.spell : spell]}</b>
                        <small>
                          {magic.spell < 8
                            ? result(magic)
                            : "Selecting · " +
                              targets.length +
                              " / " +
                              targetCount[spell]}
                        </small>
                      </div>
                    </div>
                  ) : null
                ) : (
                  <button
                    className={"spell " + (radar ? "casting" : "")}
                    disabled={
                      !valid || !!snap?.scan || credits < (economy?.price ?? 0)
                    }
                    title={
                      economy
                        ? "Radar · once per match · " +
                          economy.price +
                          " credits on scan"
                        : undefined
                    }
                    onClick={() => {
                      begin();
                      set({ ...selection, radar: !radar });
                    }}
                  >
                    <span>
                      <ScanLine />
                    </span>
                    <div>
                      <b>Radar</b>
                      <small>
                        {snap?.scan
                          ? "Private clue"
                          : radar
                            ? "Cancel scan"
                            : economy
                              ? credits < economy.price
                                ? "Need " + economy.price + " credits"
                                : "Scan · " + economy.price + " credits"
                              : "Scan 2 × 2"}
                      </small>
                    </div>
                    <em>{snap?.scan ? "0" : "1"}/1</em>
                  </button>
                )}
                {economy && (
                  <div
                    className="creditReadout"
                    title={
                      storm
                        ? "No new credits during Collapse"
                        : "Survive a round to gain one credit"
                    }
                  >
                    <Coins />
                    <div>
                      <b>
                        {credits} / {economy.cap} credits
                      </b>
                      <small>
                        {storm
                          ? "No refill"
                          : collapse
                            ? "Hold costs 1"
                            : "Duels are free"}
                      </small>
                    </div>
                  </div>
                )}
                {!storm && snap?.scan && (!magic || magic.spell === NONE) && (
                  <p className="clue">
                    <LockKeyhole />
                    {tileName(snap.scan.origin)}–
                    {tileName(snap.scan.origin + 6)} · R{snap.scan.turn} ·{" "}
                    {snap.scan.found ? "Red found" : "No red"}
                  </p>
                )}
                <div className="infoLine">
                  <span>{collapse ? "Hover" : "Primary tile"}</span>
                  <strong>
                    {(collapse ? dest >= 0 : pick.length)
                      ? tileName(collapse ? dest : pick[0])
                      : "—"}
                  </strong>
                </div>
                {!collapse ? (
                  <>
                    <div className="infoLine">
                      <span>Fallbacks</span>
                      <strong className="fallbacks">
                        {pick.length > 1
                          ? pick.slice(1).map(tileName).join(" · ")
                          : "Auto"}
                      </strong>
                    </div>
                    {!practice && !magic && (
                      <div className="infoLine bid">
                        <span>Sealed bid</span>
                        <div className="counter">
                          <button
                            aria-label="Lower bid"
                            disabled={!valid || bid === 0}
                            onClick={() => set({ ...selection, bid: bid - 1 })}
                          >
                            <Minus />
                          </button>
                          <span key={bid}>{bid}</span>
                          <button
                            aria-label="Raise bid"
                            disabled={!valid || bid >= credits}
                            onClick={() => {
                              sound();
                              set({ ...selection, bid: bid + 1 });
                            }}
                          >
                            <Plus />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : moving || finale ? null : (
                  <>
                    <div className="infoLine">
                      <span>Target</span>
                      <strong>
                        {target < 0
                          ? "—"
                          : target === NONE
                            ? "Hold"
                            : tileName(target)}
                      </strong>
                    </div>
                    <button
                      className="secondary"
                      disabled={
                        !valid ||
                        (storm ? !info!.hold : dest < 0 || credits < 1)
                      }
                      onClick={() => set({ ...selection, target: NONE })}
                    >
                      {storm && active(storm.held, seat)
                        ? "Smash to unlock Hold"
                        : "Hold · 1 credit"}
                    </button>
                  </>
                )}
                <button
                  className="gold"
                  disabled={
                    !selected || !valid || radar || spell < 8 || declaring
                  }
                  onClick={lock}
                >
                  <LockKeyhole />
                  {canRevise
                    ? "Seal final pin"
                    : overtime && alive
                      ? "Move locked"
                      : callToAction}
                </button>
                <button
                  className="tertiary"
                  disabled={!valid}
                  onClick={() => set(fresh())}
                >
                  <RotateCcw /> Clear
                </button>
              </>
            )}
            {finished && next && (
              <button
                className="secondary next"
                disabled={!!busy}
                onClick={() => task(next[0], next[1])}
              >
                {next[0]}
              </button>
            )}
          </aside>
        </div>
        <footer inert={transition}>
          <button onClick={() => setModal("rules")}>
            <CircleHelp />
            How to play
          </button>
          <span>
            {practice
              ? "Practice · No SOL at stake"
              : "Solana devnet · " + (client ? short(client.vault) : "")}
          </span>
          <button onClick={() => setModal("history")}>
            <Eye />
            Turn history
          </button>
        </footer>
      </div>
      {(busy || notice || readError) && (
        <div role="status" className="notice">
          {busy ? busy + "…" : notice || readError}
        </div>
      )}
      {modal && (
        <div className="overlay" onClick={() => setModal("")}>
          <section
            className={"modal panel " + modal}
            tabIndex={-1}
            aria-label={modal}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon close"
              aria-label="Close"
              onClick={() => setModal("")}
            >
              <X />
            </button>
            {modal === "clues" && snap?.arcana?.storm && (
              <Memories snap={snap} who={who} />
            )}
            {modal === "settings" && (
              <Settings
                settings={{
                  ...prefs,
                  Effects: audio ? "On" : "Off",
                  Music: music ? "On" : "Off",
                }}
                camera={
                  snap && !flat && rendered && !transition && !contest
                    ? (preset) => {
                        camera(preset);
                        setModal("");
                      }
                    : undefined
                }
                update={update}
              />
            )}
            {modal === "welcome" && (
              <>
                <div className="seal">
                  <MoonStar />
                </div>
                <small className="overline">The Last Curse</small>
                <h2>LastCurse</h2>
                <p>
                  Five curses bind the island.
                  <br />
                  When the last curse breaks, a guardian will rise.
                </p>
                <div className="lineup">
                  {seats.map((i) => (
                    <button
                      aria-label={"Play as " + names[i]}
                      key={i}
                      className={i === identity ? "selected" : ""}
                      onClick={() => setIdentity(i)}
                      title={names[i]}
                    >
                      <LivingPortrait
                        index={i}
                        animated={animated}
                        ghost={false}
                        challenged={false}
                      />
                    </button>
                  ))}
                </div>
                <strong className="persona">{names[identity]}</strong>
                <Identity index={identity} />
                <button
                  className="gold"
                  onClick={() => {
                    setModal("");
                    sound();
                  }}
                >
                  <Sparkles />
                  Start practice
                </button>
                <button className="secondary" onClick={room}>
                  Multiplayer · Devnet
                </button>
                <button
                  className="tertiary"
                  onClick={() => tellStory("welcome")}
                >
                  Lyra’s story
                </button>
                <button className="tertiary" onClick={() => setModal("rules")}>
                  How to play
                </button>
                <label className="skip">
                  <input
                    type="checkbox"
                    checked={skip}
                    onChange={(e) => {
                      setSkip(e.target.checked);
                      try {
                        localStorage.setItem(
                          "wi:skip",
                          e.target.checked ? "1" : "0",
                        );
                      } catch {}
                    }}
                  />
                  Skip invitation next time
                </label>
              </>
            )}
            {modal === "rules" && (
              <>
                <h2>How to play</h2>
                <p>
                  Click a rival’s portrait to send your wizard’s signature
                  spell. Click a name for the roster. Spells between portraits
                  are cosmetic and recharge in 8 seconds. Ghosts can still chat
                  and cast.
                </p>
                <p>
                  Outlast five wizards on one hidden island. Pick a tile, then
                  rank optional fallbacks. Unranked tiles fill in row order.
                </p>
                {magic || (inRoom && live?.v.version >= 2) ? (
                  <>
                    <p>
                      <b>Contested tile</b> · Retreat (Q) or duel (E) within 3
                      seconds. Silence means retreat. Pick a new lit tile in 5
                      seconds or take your first free backup. Another clash
                      forces a duel.
                    </p>
                    <p>
                      <b>Free duels</b> · A lone defender keeps the tile.
                      Otherwise choose a sword in 5 seconds (keys 1–5). Timeouts
                      use your weakest. Each sword plays once per match. Highest
                      wins. Tied leaders draw unique runes, highest wins. Others
                      land on free backups.
                    </p>
                    <p>
                      <b>Credits</b> ·{" "}
                      {magic?.storm || live?.v.version >= 3
                        ? "Start with 2. Gain 1 for each Landing you survive"
                        : "Gain 1 for each round you survive"}
                      , up to {economy?.cap ?? 5}. Each Landing offers three
                      shared spells. Click a spell to read it, then select Use
                      power. A successful cast costs {economy?.price ?? 2}{" "}
                      credits. Turquoise clues are verified, gold marks treasure
                      and violet claims can be bluffs.
                    </p>
                    <p>
                      <b>Borrowed Time</b> · Lock a provisional pin. If the
                      timer expires first, the first legal tile becomes your
                      pin. Once everyone locks, you get 10 seconds to see
                      non-borrowers’ pins and seal a change. If everyone
                      borrows, you all get your credits back instead.
                    </p>
                  </>
                ) : (
                  <p>
                    Devnet v1 uses sealed bids. The highest bid wins a contested
                    tile and pays the bid. Equal bids use the match seed.
                  </p>
                )}
                <p>
                  Red eliminates you. Grey keeps your stake. Green splits the
                  pot, including stakes lost this turn. Earned winnings survive
                  elimination.
                </p>
                <p>
                  Occupied tiles break forever. Each spell explains its targets
                  before you spend credits.
                </p>
                {magic?.storm || live?.v.version >= 3 ? (
                  <>
                    <p>
                      When safe tiles no longer outnumber survivors, Collapse
                      begins. Move secretly one step, including diagonals. Stay
                      at most once in a row. Solid borders apply. A second step
                      opens only when needed.
                    </p>
                    <p>
                      After everyone moves, smash within two tiles. Each red
                      hits the nearest wizard still alive. Hold costs one saved
                      credit and skips only your strike. Smash before holding
                      again. Credits no longer refill.
                    </p>
                    {snap?.guardians || live?.v.version === 4 ? (
                      <p>
                        Mark one suspected red during Move for free. Distance
                        ties favour strikers, correct predictions, then the
                        greater dodge. With three or more alive, an exact tie
                        hits the closest last Landing, then the first by board
                        order. When one red is the only stone left, it fires
                        immediately. Equal finalists keep their green earnings
                        and split the remaining pot.
                      </p>
                    ) : (
                      <p>
                        Ties favour the striker, then the greater dodge. Exact
                        ties use the visible order when three or more wizards
                        remain. The last two duel over an exact tie or a lone
                        red. Signal left or right, then keep it or spend one of
                        two feints to reverse it. Matching scores for the
                        caster. Different directions score for the dodger.
                        Switch roles after each point. First to two wins.
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    When safe tiles no longer outnumber survivors, hover one
                    step or stay. Edges wrap. You cannot stay twice. Smash
                    within two tiles or spend one credit to hold. Each red
                    knocks out a different nearest wizard. Equal distances use a
                    recorded seed-based demo rule.
                  </p>
                )}
                <p>
                  In Practice your first selection starts the Landing clock.
                  Collapse starts automatically after the reveal. Devnet
                  deadlines run continuously. Missing actions resolve
                  automatically when a keeper or player advances the turn.
                </p>
              </>
            )}
            {modal === "practice" && (
              <>
                <h2>Choose your wizard</h2>
                {practice && !started && (
                  <button
                    className="tertiary"
                    onClick={() => tellStory("practice")}
                  >
                    Replay story
                  </button>
                )}
                <Identity index={preview} />
                <div className="avatars">
                  {seats.map((i) => (
                    <button
                      className={i === preview ? "active" : ""}
                      key={i}
                      onClick={() => setPreview(i)}
                    >
                      <LivingPortrait
                        index={i}
                        animated={animated}
                        ghost={false}
                        challenged={false}
                      />
                      {names[i]}
                    </button>
                  ))}
                </div>
                <button
                  className="gold"
                  onClick={() =>
                    task("Dealing", async () => {
                      const game = await Practice.start(0);
                      setIdentity(preview);
                      reset(game);
                    })
                  }
                >
                  Start new practice
                </button>
                <small className="overline">Try a short scenario</small>
                <div className="collapseModes">
                  {[
                    ["Collapse", 17],
                    ["Last curse", 21],
                    ["Extended flight", 20],
                  ].map(([name, id]) => (
                    <button
                      key={name}
                      onClick={() =>
                        task("Dealing", async () => {
                          setIdentity(preview);
                          reset(await Practice.start(Number(id)));
                        })
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <p className="scenarioHint">
                  <b>Last curse</b> · Stay on B2, then smash C3 to share the
                  victory. Predict C2 before moving to win alone.
                </p>
                <details className="pastFinales">
                  <summary>Compare earlier finales</summary>
                  <div className="collapseModes">
                    {["Final duel", "Final escape"].map((name, i) => (
                      <button
                        key={name}
                        onClick={() =>
                          task("Dealing", async () => {
                            const game = await Practice.start(18 + i);
                            setIdentity(preview);
                            reset(game);
                          })
                        }
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </details>
              </>
            )}
            {modal === "roster" && (
              <>
                <h2>Wizards</h2>
                {economy ? (
                  <>
                    <div className="armory heading">
                      <span>Wizard</span>
                      <span>Swords left</span>
                      <span>Earned</span>
                    </div>
                    {seats.map((i) => (
                      <div className="armory" key={i}>
                        <div className="armoryName">
                          <Portrait index={avatar(i)} />
                          <div>
                            <b>{who(i)}</b>
                            <small>
                              {active(visibleAlive, i)
                                ? s!.credits[i] +
                                  (s!.credits[i] === 1 ? " credit" : " credits")
                                : "Eliminated"}
                            </small>
                          </div>
                        </div>
                        <Hand hand={economy.hands[i]} />
                        <span>{number(s!.earned[i])} SOL</span>
                      </div>
                    ))}
                  </>
                ) : (
                  seats.map((i) => (
                    <p className="infoLine" key={i}>
                      {who(i)}
                      <strong>{number(s?.earned[i] ?? 0)} SOL</strong>
                    </p>
                  ))
                )}
                <p>
                  {practice
                    ? "Practice balances only."
                    : "Gross earnings before network fees."}
                </p>
              </>
            )}
            {modal === "history" && (
              <>
                <h2>Turn history</h2>
                {!spent.length && <p>No tiles have been revealed yet.</p>}
                {spent.map((r, i) => (
                  <p key={i}>
                    <b>Round {i + 1}</b> ·{" "}
                    {intactTiles(r.spent)
                      .map(
                        (t) =>
                          tileName(t) +
                          " " +
                          (active(r.red, t)
                            ? "red"
                            : active(r.green, t)
                              ? "green"
                              : "grey"),
                      )
                      .join(", ")}
                    <br />
                    {r.report && i >= firstWave && (
                      <>
                        {r.spent === 0
                          ? "Everyone held · All must smash next turn"
                          : seats
                              .filter(
                                (j) =>
                                  r.report!.to[j] < 20 &&
                                  !spent
                                    .slice(0, i)
                                    .some((x) => active(x.eliminated, j)),
                              )
                              .map(
                                (j) =>
                                  who(j) +
                                  " at " +
                                  tileName(r.report!.to[j]) +
                                  (r.assigned[j] < 20
                                    ? " → " + tileName(r.assigned[j])
                                    : r.assigned.some((t) => t < 20)
                                      ? " held"
                                      : ""),
                              )
                              .join(" · ")}
                        <br />
                      </>
                    )}
                    {r.eliminated
                      ? "Out · " +
                        (r.report?.waves.length
                          ? r.report.waves.map((w) => w[1]).filter((j) => j < 6)
                          : seats.filter((j) => active(r.eliminated, j))
                        )
                          .map(
                            (j) =>
                              who(j) +
                              " · " +
                              cause(
                                r,
                                j,
                                i >= firstWave,
                                i > firstWave
                                  ? spent[i - 1]?.report?.to
                                  : spent[i - 1]?.assigned,
                              ),
                          )
                          .join(" · ")
                      : "All survived"}
                    {r.report?.waves.some((w) => w[2] === 6) && (
                      <>
                        <br />
                        Shared victory · Equal distance and no deciding
                        advantage.
                      </>
                    )}
                    {snap?.guardians &&
                      i >= firstWave &&
                      r.report?.claims.some((t) => t < 20) && (
                        <>
                          <br />
                          Predictions ·{" "}
                          {r.report.claims
                            .map((t, j) =>
                              t < 20 ? who(j) + " " + tileName(t) : "",
                            )
                            .filter(Boolean)
                            .join(" · ")}
                        </>
                      )}
                    {r.tied && !r.report ? " · Demo tie" : ""}
                    {r.report && <FinalLog report={r.report} who={who} />}
                    {snap && <DuelLog snap={snap} index={i} who={who} />}
                  </p>
                ))}
              </>
            )}
            {modal === "devnet" && (
              <>
                <h2>Solana devnet</h2>
                <div className="lastCurse">
                  <MoonStar /> Last Curse · v4
                </div>
                <p>
                  Six wizards. One island. Claim a seat for 0.01 test SOL. The
                  creator pays match rent. Fees are separate.
                </p>
                <p>
                  Stay in this browser until you submit your private seed.
                  Enable quick signing for timed choices.
                </p>
                {ready === null ? (
                  <small role="status">Checking Devnet…</small>
                ) : (
                  !ready && (
                    <p role="alert">
                      Last Curse is unavailable.{" "}
                      <button
                        className="secondary"
                        onClick={() => retryCheck((n) => n + 1)}
                      >
                        Retry connection
                      </button>
                    </p>
                  )
                )}
                {!wallet ? (
                  <>
                    <button
                      className="gold"
                      onClick={() =>
                        task("Connecting", () => connect("Phantom"))
                      }
                    >
                      Connect Phantom
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        task("Connecting", () => connect("Solflare"))
                      }
                    >
                      Connect Solflare
                    </button>
                  </>
                ) : (
                  <>
                    <p>Connected · {short(wallet.publicKey)}</p>
                    <button
                      className="gold"
                      disabled={!!busy || !ready}
                      onClick={() =>
                        task("Creating", async () =>
                          enter(await create(wallet)),
                        )
                      }
                    >
                      Create a match
                    </button>
                    <input
                      placeholder="Match address"
                      value={match}
                      onChange={(e) => setMatch(e.target.value.trim())}
                    />
                    <button
                      className="secondary"
                      disabled={!match || !!busy}
                      onClick={() =>
                        task("Opening", async () => {
                          const c = new Client(
                            wallet,
                            new PublicKey(match),
                            base,
                          );
                          await checkLink(c);
                          enter(c);
                        })
                      }
                    >
                      Open match
                    </button>
                    {list.map((id) => (
                      <button
                        className="secondary"
                        key={String(id)}
                        onClick={() => enter(new Client(wallet, id, base))}
                      >
                        Lobby · {short(id)}
                      </button>
                    ))}
                  </>
                )}
                {!wallet && (
                  <input
                    aria-label="Spectator match address"
                    placeholder="Match address to watch"
                    value={match}
                    onChange={(e) => setMatch(e.target.value.trim())}
                  />
                )}
                <button
                  className="secondary"
                  disabled={!!busy}
                  onClick={() =>
                    task("Opening spectator view", () =>
                      spectate(
                        match || "DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my",
                      ),
                    )
                  }
                >
                  <Eye />
                  {match ? "Watch match" : "View a completed match"}
                </button>
                <button className="tertiary" onClick={chooseWizard}>
                  Play a free practice match
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Game />);
