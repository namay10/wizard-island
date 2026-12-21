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
  Copy,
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
  availableV2,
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
    [prefs, setPrefs] = useState(options);
  const [match, setMatch] = useState(location.hash.slice(1)),
    [list, setList] = useState<PublicKey[]>([]),
    [identity, setIdentity] = useState(0),
    [preview, setPreview] = useState(0);
  function chooseWizard() {
    setPreview(identity);
    setModal("practice");
  }
  const [version, setVersion] = useState(0);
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
  const opens =
    magic && snap && !practice
      ? Math.max(
          0,
          Math.ceil((snap.deadline - now) / 1000) - seconds(magic.step),
        )
      : 0;
  const s = snap?.s,
    seat = snap?.seat ?? 0,
    done = s?.phase === 3,
    collapse = s?.phase === 2;
  const { audio, music, toggleEffects, toggleMusic, sound, castCue } =
    useSound(collapse);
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
  const { shot, play } = useSequence(practice && !!modal, advance);
  const { act } = shot;
  const revealing = act === "reveal" || act === "recap";
  const transition = act !== "play" && act !== "brief";
  const canMove =
    !!snap && !flat && rendered && !transition && !modal && !contest;
  const { view, frame, camera, gestures } = useCamera(canMove, () => {
    if (!modal && !contest) set(fresh());
  });
  const loading = practice && !flat && !rendered;
  const finished = done && !transition;
  const alive = !!s && seat >= 0 && active(s.alive, seat),
    locked = !!snap && seat >= 0 && active(snap.locked, seat);
  const remaining = snap
    ? Math.max(0, Math.min(30, Math.ceil((snap.deadline - now) / 1000)))
    : 30;
  const clockOn = !practice || started;
  const valid =
    alive &&
    !opens &&
    (!magic ||
      (active(magic.required, seat) && (magic.step <= 2 || overtime))) &&
    !locked &&
    !done &&
    !busy &&
    !contest &&
    !transition &&
    !loading &&
    (!clockOn || remaining > 0);
  const credits = s?.credits[seat] ?? 0;
  const legal =
    collapse && alive
      ? moves(s!.pos[seat], active(s!.stayed, seat), s!.intact, credits)
      : [];
  const next =
    live && client && wallet && client.key.equals(wallet.publicKey)
      ? nextStep(client, live)
      : null;
  const lastRound = snap?.history.at(-1);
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
      !introPending.current ||
      modal ||
      loading ||
      snap.history.length ||
      started
    )
      return;
    introPending.current = false;
    if (cinema) play("opening", 5.6);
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
      } else
        play(
          "reveal",
          reduced
            ? 0.45
            : Math.min(4.8, done ? 4.8 : Math.max(0.1, opens - 10)),
        );
    } else if (!practice && alive && !done) {
      // Devnet starts its next deadline immediately. Leave every control live.
      play("brief", 6);
      sound(lastRound?.red ? "out" : "safe");
    } else play("reveal", reduced ? 0.45 : 4.8);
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
          : 1550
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
    const at = shot.start + 3090 - performance.now();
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
          play("reveal", reduced ? 0.45 : 4.8);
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
  function advance(stage: Act) {
    if (!practice && magic && !done) {
      const left = (snap!.deadline - Date.now()) / 1000 - 30;
      if (stage === "reveal" && left > 0.1)
        play("recap", Math.max(0.1, left - (cinema ? 7.2 : 0)));
      else if (stage === "recap" && cinema && left > 0.25) {
        play("flight", left);
        sound("wind");
      } else play("play");
      return;
    }
    if (stage === "reveal") {
      play(
        "recap",
        lastRound && intactTiles(lastRound.eliminated).length >= 3 ? 8 : 6,
      );
      return;
    }
    if (stage === "recap" && !done && cinema) {
      play("flight", 7.2);
      sound("wind");
      return;
    }
    play("play");
    if (stage === "opening" || stage === "brief") return;
    if (done) {
      celebrate(!reduced);
      sound("win");
    } else if (practice && engine.current) {
      engine.current.deadline = Date.now() + 30000;
      setSnap(engine.current.read());
      clock(Date.now());
      if (collapse && former?.s.phase === 1) sound("collapse");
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
    if (!alive || (started && remaining === 0)) {
      const id = setTimeout(
        () => {
          if (engine.current) {
            submitted.current = undefined;
            present(engine.current.run(overtime ? 7 : 3, Uint8Array.of(NONE)));
            clock(Date.now());
          }
        },
        alive ? 0 : 1400,
      );
      return () => clearTimeout(id);
    }
  }, [
    practice,
    s?.turn,
    overtime,
    started,
    alive,
    remaining,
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
    if (!client || practice) return;
    let stop = false;
    let delegated: Live["v"] | undefined;
    let off: (() => Promise<void>) | undefined;
    const fetchState = async () => {
      try {
        const revision = revisions.current;
        const l = await readLive(client, delegated);
        delegated =
          !l.onBase && l.g.phase >= 1 && l.g.phase <= 2 ? l.v : undefined;
        if (!stop && revision === revisions.current) {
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
        if (!stop && String(e) !== "Error: Refreshing private receipt")
          announce(errorText(e));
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
      engine.current.deadline = Date.now() + 30000;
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
    await c.lobby();
    enter(c);
  }
  useEffect(() => {
    if (modal === "devnet")
      availableV2()
        .then((ok) => setVersion(ok ? 2 : 1))
        .catch(() => setVersion(0));
  }, [modal]);
  function room() {
    setModal("devnet");
    discover()
      .then(setList)
      .catch(() => setList([]));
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
    if (collapse) {
      if (dest < 0) set({ ...selection, dest: t, target: -1 });
      else set({ ...selection, target: t });
    } else if (active(s.intact, t)) {
      set({
        ...selection,
        pick: pick.includes(t) ? pick.filter((x) => x !== t) : [...pick, t],
      });
    }
  }
  function lock() {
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
  const canRevise =
    overtime && alive && !locked && active(magic.required, seat);
  const hint = opens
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
    ? "The last wizard standing wins."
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
        ? alive
          ? "The crown is yours!"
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
  const counts = finished ? [5, 4, 11] : prices(display?.history ?? []);
  const spent = snap?.history ?? [];
  const firstWave = firstCollapse(spent);
  const selected = collapse ? target >= 0 : pick.length > 0;
  const callToAction = locked
    ? "Move locked"
    : !alive
      ? "Spectating"
      : collapse
        ? target === NONE || holdOnly
          ? "Lock hold"
          : "Lock smash"
        : "Lock in";
  return (
    <main
      data-act={act}
      className={[
        flat || !rendered ? "flat" : "space",
        display?.s.phase === 2 ? "storm" : "",
        finished ? "won" : "",
        reduced ? "reduced" : "",
        inRoom ? "room" : "",
        transition ? "revealing" : "",
        replace ? "replacing" : "",
        act === "opening" || act === "flight" ? "travelling" : "",
        practice ? "practice" : "live",
        "turn" + Math.min(4, display?.s.turn ?? 1),
      ].join(" ")}
    >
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
            snap={snap}
            previous={former}
            celebrating={celebrating && !reduced}
            scanning={checking}
            pick={pick}
            dest={dest}
            target={target}
            radar={radar}
            hover={hover}
            legal={
              replace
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

      <header inert={!!contest}>
        <button className="brand" onClick={() => setModal("rules")}>
          <MoonStar />
          Wizard Island
        </button>
        <nav>
          <button className={practice ? "active" : ""} onClick={chooseWizard}>
            Practice
          </button>
          <button className={!practice ? "active" : ""} onClick={room}>
            Devnet
          </button>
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
      <div className="playarea" inert={!!contest && !replace}>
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
              ? "Victory"
              : inRoom
                ? "Match lobby"
                : display?.s.phase === 2
                  ? "Collapse"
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
          {magic && !done && !transition && (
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
              mode={prefs.Guidance}
              animated={
                animated &&
                !contest &&
                (act === "play" || act === "brief" || act === "reveal")
              }
              help={() => setModal("rules")}
              essential={
                !!hint || collapse || radar || !started || done || revealing
              }
              expression={
                (finished && alive) ||
                (revealing && lastRound?.green && !lastRound.red)
                  ? 1
                  : done || !alive || (revealing && lastRound?.red)
                    ? 2
                    : checking || radar || locked || (started && remaining <= 5)
                      ? 3
                      : 0
              }
              message={
                canRevise && !transition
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
                    ? intactTiles(s.alive).length
                    : 6}
                /6
              </small>
            </div>
            <Company
              key={epoch + "-" + mode + "-" + identity}
              snap={snap}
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
              <section className="panel waiting">
                <Radio />
                <h2>
                  {live
                    ? [
                        "Gather your party",
                        "Roster locked",
                        "Awaiting randomness",
                        "Preparing the island",
                        "Private setup",
                        "Setup cancelled",
                        "Settlement",
                        "Match closed",
                      ][live.v.stage]
                    : "Opening match…"}
                </h2>
                <p>
                  Share the match link with the other players. Anyone can
                  advance setup or run the keeper.
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(location.href);
                    announce("Match link copied");
                  }}
                >
                  <Copy />
                  Copy match link
                </button>
                <p>
                  {live?.g.opened === 127 &&
                    "Private seeds received • " +
                      intactTiles(live.g.received).length +
                      " / 6"}
                </p>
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
            ) : (
              <>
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
                      const available = replace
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
                          s.pos[i] === t &&
                          active(s.alive, i) &&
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
                            (color >= 0 ? " " + label[color] : "")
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
                <Victory
                  index={avatar(intactTiles(s!.alive)[0])}
                  animated={animated && !modal}
                />
                <div className="resultDetails">
                  <h2>
                    <Crown className="crown" />
                    {who(intactTiles(s!.alive)[0])} wins
                  </h2>
                  <p>
                    {snap?.history.length} turns ·{" "}
                    {practice ? "Practice" : "Devnet"}
                    {receipt && " · " + receipt}
                  </p>
                  <div className="resultActions">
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
                                " turns · " +
                                r.demoTies +
                                (r.demoTies === 1 ? " demo tie" : " demo ties"),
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
                              reset(await Practice.start()),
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
            ) : inRoom ? (
              <>
                <h2>Match rules</h2>
                <p>5 reds · 4 greens · 11 greys</p>
                <p>
                  {live?.v.version === 1
                    ? "One Radar scan, three credits and 30 seconds per turn."
                    : "Three spells per Landing. Cast one for 2 credits or save them. Duels are free."}{" "}
                  The final distance tie uses the demo rule.
                </p>
                <button className="secondary" onClick={() => setModal("rules")}>
                  How to play
                </button>
              </>
            ) : (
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
                    title="Survive a round to gain one credit"
                  >
                    <Coins />
                    <div>
                      <b>
                        {credits} / {economy.cap} credits
                      </b>
                      <small>
                        {collapse ? "Hold costs 1" : "Duels are free"}
                      </small>
                    </div>
                  </div>
                )}
                {snap?.scan && (!magic || magic.spell === NONE) && (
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
                ) : (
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
                      disabled={!valid || dest < 0 || credits < 1}
                      onClick={() => set({ ...selection, target: NONE })}
                    >
                      Hold · 1 credit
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
            {!inRoom && next && (
              <button
                className="secondary next"
                disabled={!!busy}
                onClick={() => task(next[0], next[1])}
              >
                {next[0]}
              </button>
            )}
            {!practice && alive && !done && client && (
              <button
                className="tertiary session"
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
          </aside>
        </div>
        <footer>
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
      {(busy || notice) && (
        <div role="status" className="notice">
          {busy ? busy + "…" : notice}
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
                <small className="overline">Your invitation</small>
                <h2>Wizard Island</h2>
                <p>
                  Six wizards. Twenty tiles.
                  <br />
                  Be the last one standing.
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
                {magic || (inRoom && live?.v.version === 2) ? (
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
                      <b>Credits</b> · {practice && "Start with 2. "}Gain 1 per
                      survived round, up to {economy?.cap ?? 5}. Each Landing
                      offers three shared spells. Click a spell to read it, then
                      select Use power. A successful cast costs{" "}
                      {economy?.price ?? 2} credits. Turquoise clues are
                      verified, gold marks treasure and violet claims can be
                      bluffs.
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
                <p>
                  When safe tiles no longer outnumber survivors, hover one step
                  or stay. Edges wrap. You cannot stay twice. Smash within two
                  tiles or spend one credit to hold. Each red knocks out a
                  different nearest wizard. Equal distances use a recorded
                  seed-based demo rule.
                </p>
                <p>
                  In practice the timer starts with your first selection. Devnet
                  deadlines run continuously. Missing actions resolve
                  automatically when a keeper or player advances the turn.
                </p>
              </>
            )}
            {modal === "practice" && (
              <>
                <h2>Choose your wizard</h2>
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
                      const game = await Practice.start();
                      setIdentity(preview);
                      reset(game);
                    })
                  }
                >
                  Start new practice
                </button>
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
                              {active(s!.alive, i)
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
                    {r.eliminated
                      ? "Out · " +
                        seats
                          .filter((j) => active(r.eliminated, j))
                          .map(
                            (j) => who(j) + " · " + cause(r, j, i >= firstWave),
                          )
                          .join(" · ")
                      : "All survived"}
                    {r.tied ? " · Demo tie" : ""}
                    {snap && <DuelLog snap={snap} index={i} who={who} />}
                  </p>
                ))}
              </>
            )}
            {modal === "devnet" && (
              <>
                <h2>Solana devnet</h2>
                <p>
                  {version === 2
                    ? "New matches use spells and sword duels. Enable quick signing for timed choices."
                    : version === 1
                      ? "Only Devnet v1 is live. It uses sealed bids. Play Practice for spells and sword duels."
                      : "Checking Devnet availability…"}
                </p>
                <p>
                  Six wallets stake 0.01 devnet SOL each. Network fees and match
                  rent are separate. Keep this browser available until your
                  private seed is submitted.
                </p>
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
                      disabled={!!busy || !version}
                      onClick={() =>
                        task("Creating", async () =>
                          enter(await create(wallet, version)),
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
                          await c.lobby();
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
                        match || "9NZp31WVCmQN4QfRWh3wc4mTgNfzsbBzzjrvh7eMrkt7",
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
