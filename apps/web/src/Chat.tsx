import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { Buffer } from "buffer";
import {
  Check,
  Crown,
  Ghost,
  MessagesSquare,
  Send,
  Minus,
  Smile,
  VolumeX,
  Volume2,
  Zap,
  ChevronDown,
  X,
  Shield,
} from "lucide-react";
import { active, seats, type Wallet } from "../../../packages/sdk/src/index.ts";
import { names, type Snapshot } from "./model.ts";
import { LivingPortrait } from "./Character.tsx";
import { Portrait } from "./Guide.tsx";
import { arsenal } from "./Duel.tsx";
import { Cast } from "./Cast.tsx";
import {
  attacks,
  cooldown,
  hues,
  invitation,
  phrases,
  readAction,
  reactions,
  textLimit,
  type Action,
  type Event,
  type Feed,
} from "./socialProtocol.ts";

type Props = {
  practice: boolean;
  snap?: Snapshot;
  blocked: boolean;
  enabled: boolean;
  animated: boolean;
  reduced: boolean;
  match: string;
  wallet?: Wallet;
  who: (seat: number) => string;
  avatar: (seat: number) => number;
  roster: (seat: number) => void;
  cue: () => void;
};
async function post<T>(data: object, token = ""): Promise<T> {
  const res = await fetch("/island-chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8500),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Match chat is offline.");
  const result = await res.json();
  if (!res.ok) throw Object.assign(Error(result.error), { status: res.status });
  return result;
}
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Chat unavailable.";
type CastEvent = Extract<Event, { kind: "cast" }>;

export function Company({
  practice,
  blocked,
  enabled,
  animated,
  reduced,
  snap,
  match,
  wallet,
  avatar,
  who,
  roster,
  cue,
}: Props) {
  const seat = snap?.seat ?? -1,
    s = snap?.s;
  const [open, expand] = useState(true);
  const [menu, setMenu] = useState<"" | "phrases" | "emoji" | "mute">("");
  const [muted, mute] = useState(0);
  const [draft, write] = useState("");
  const [log, setLog] = useState<Event[]>([]);
  const [unread, count] = useState(0);
  const [bubble, speak] = useState<Event>();
  const [shots, queue] = useState<CastEvent[]>([]);
  const [hit, react] = useState(-1);
  const [error, notify] = useState("");
  const [token, connect] = useState("");
  const [joining, signing] = useState(false);
  const [nextCast, cool] = useState(0);
  const [sending, sendPending] = useState(false);
  const serial = useRef(0),
    pending = useRef<number[]>([]),
    bottom = useRef<HTMLDivElement>(null);
  const id = useRef(0);
  const widget = useRef<HTMLElement>(null);
  const show = !!snap && !blocked && enabled;
  const joined = practice || !!token;
  const canTalk = seat >= 0 && (practice || !!wallet);
  const wait = Math.max(0, Math.ceil((nextCast - Date.now()) / 1000));
  const latest = useRef({ muted, open, show });
  latest.current = { muted, open, show };
  const current = show ? shots[0] : undefined;

  function receive(events: Event[], now: number, initial = false) {
    const incoming = events.filter((e) => e.id > serial.current);
    if (!incoming.length) return;
    serial.current = incoming.at(-1)!.id;
    const usable = incoming.filter(
      (e) => !active(latest.current.muted, e.from),
    );
    const texts = usable.filter((e) => e.kind !== "cast");
    if (texts.length) setLog((prev) => [...prev, ...texts].slice(-50));
    if (initial) return;
    if (!latest.current.open || !latest.current.show)
      count((n) => n + texts.filter((e) => e.from !== seat).length);
    // Keep the transcript, but never replay a cast or bubble from a recap.
    if (!latest.current.show) return;
    const recent = usable.filter((e) => now - e.at < 4000);
    const last = recent.filter((e) => e.kind !== "cast").at(-1);
    if (last) speak(last);
    const casts = recent.filter((e): e is CastEvent => e.kind === "cast");
    if (casts.length) queue((old) => [...old, ...casts].slice(0, 5));
  }
  function local(from: number, action: Action) {
    const now = Date.now();
    receive([{ ...action, from, id: ++id.current, at: now }], now);
  }
  function practiceReply(action: Action) {
    // Bots respond only to an interaction. They have no access to tile data.
    const sender =
      action.kind === "cast" ? action.to : 1 + ((id.current - 1) % 5);
    const response: Action =
      action.kind === "cast"
        ? { kind: "cast", to: seat }
        : action.kind === "emoji"
          ? { kind: "emoji", text: "👏" }
          : action.text === phrases[0]
            ? { kind: "text", text: "Good luck!" }
            : action.text === phrases[2]
              ? { kind: "text", text: "You're on!" }
              : action.text === phrases[1]
                ? { kind: "emoji", text: "🔥" }
                : { kind: "emoji", text: "✨" };
    const timer = window.setTimeout(
      () => {
        pending.current = pending.current.filter((v) => v !== timer);
        if (latest.current.show) local(sender, response);
      },
      action.kind === "cast" ? 2130 : 1800,
    );
    pending.current.push(timer);
  }
  useEffect(
    () => () => {
      pending.current.forEach(clearTimeout);
    },
    [],
  );
  useEffect(() => {
    if (!show) {
      setMenu("");
      speak(undefined);
      queue([]);
    }
    if (!enabled) {
      connect("");
      count(0);
    }
    if (open && show) count(0);
  }, [enabled, open, show]);
  useLayoutEffect(() => {
    if (bottom.current) bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [log, open, show]);
  useEffect(() => {
    if (!menu) return;
    function outside(e: PointerEvent) {
      if (!widget.current?.contains(e.target as Node)) setMenu("");
    }
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);
  useEffect(() => {
    if (!bubble || !show) return;
    const t = setTimeout(
      () => speak(undefined),
      bubble.kind === "emoji" ? 2300 : 3500,
    );
    return () => clearTimeout(t);
  }, [bubble, show]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => notify(""), 4200);
    return () => clearTimeout(t);
  }, [error]);
  useEffect(() => {
    react(-1);
    if (!current) return;
    const impact = setTimeout(
      () => {
        react(current.to);
        cue();
      },
      reduced ? 0 : 740,
    );
    const clear = setTimeout(() => queue((q) => q.slice(1)), 1800);
    return () => {
      clearTimeout(impact);
      clearTimeout(clear);
    };
  }, [current, reduced]);
  async function join() {
    if (joining || !wallet || !("signMessage" in wallet) || !canTalk) return;
    signing(true);
    notify("");
    try {
      const player = wallet.publicKey.toBase58();
      const { nonce } = await post<{ nonce: string }>({
        op: "challenge",
        match,
        player,
      });
      if (!/^[a-f0-9]{64}$/.test(nonce))
        throw Error("Invalid chat invitation.");
      const signature = Buffer.from(
        await wallet.signMessage(
          new TextEncoder().encode(invitation(match, player, nonce)),
        ),
      ).toString("base64");
      const result = await post<{ token: string; seat: number }>({
        op: "join",
        signature,
        nonce,
      });
      if (result.seat !== seat) throw Error("Wrong match seat.");
      if (!latest.current.show) {
        void post({ op: "leave" }, result.token).catch(() => {});
        return;
      }
      serial.current = 0;
      setLog([]);
      connect(result.token);
    } catch (e) {
      notify(message(e));
    } finally {
      signing(false);
    }
  }
  useEffect(() => {
    if (!token) return;
    let stop = false,
      timer = 0,
      initial = true;
    async function read() {
      try {
        const feed = await post<Feed>(
          { op: "poll", after: serial.current },
          token,
        );
        if (stop) return;
        receive(feed.events, feed.now, initial);
        initial = false;
        if (feed.nextCast > feed.now)
          cool(Date.now() + feed.nextCast - feed.now);
        notify((e) => (e === "Reconnecting…" ? "" : e));
      } catch (e) {
        if (stop) return;
        if ((e as { status?: number }).status === 401) {
          connect("");
          notify("Session ended. Join again.");
          return;
        }
        notify("Reconnecting…");
      }
      if (!stop) timer = window.setTimeout(read, document.hidden ? 5000 : 850);
    }
    void read();
    return () => {
      stop = true;
      clearTimeout(timer);
      void post({ op: "leave" }, token).catch(() => {});
    };
  }, [token]);
  async function send(input: Action) {
    const action = readAction(input, seat);
    if (!show || !canTalk || sending || !action) return;
    if (!joined) {
      expand(true);
      notify("Join chat to send a spell.");
      return;
    }
    if (action.kind === "cast" && wait) return;
    setMenu("");
    notify("");
    if (practice) {
      if (action.kind === "cast") cool(Date.now() + cooldown);
      local(seat, action);
      practiceReply(action);
    } else {
      sendPending(true);
      try {
        const feed = await post<Feed>(
          { op: "send", after: serial.current, action },
          token,
        );
        receive(feed.events, feed.now);
        cool(Date.now() + Math.max(0, feed.nextCast - feed.now));
      } catch (e) {
        notify(message(e));
        return;
      } finally {
        sendPending(false);
      }
    }
    if (action.kind === "text" && action.text === draft.trim())
      write((prev) => (prev === draft ? "" : prev));
  }
  const fire = attacks[avatar(Math.max(0, seat))];
  const visibleLog = log.filter((e) => !active(muted, e.from));
  return (
    <>
      {seats.map((i) => {
        const index = avatar(i),
          ghost = !!s && !active(s.alive, i);
        const target = !!snap && i !== seat && enabled && canTalk;
        const name = who(i);
        const castLabel = fire + " at " + name;
        const tip = target
          ? wait
            ? "Ready in " + wait + "s"
            : castLabel
          : name;
        const visible =
          bubble &&
          bubble.kind !== "cast" &&
          bubble.from === i &&
          show &&
          !current &&
          !active(muted, i);
        return (
          <div
            data-seat={i}
            className={
              "member " +
              (i === seat ? "me " : "") +
              (ghost ? "out " : "") +
              (current?.from === i ? "castingNow" : "")
            }
            key={i}
          >
            <button
              className="portrait"
              aria-label={target ? castLabel : name + " portrait"}
              title={tip}
              disabled={target && (blocked || !!wait || sending)}
              onClick={() =>
                target ? void send({ kind: "cast", to: i }) : roster(i)
              }
            >
              <LivingPortrait
                index={index}
                animated={animated && !blocked && !!snap}
                ghost={ghost}
                challenged={hit === i}
              />
              {target && !wait && (
                <span className="castHint">
                  <Zap />
                </span>
              )}
            </button>
            <button
              className="memberInfo"
              aria-label={
                name +
                (i === seat ? " (you)" : "") +
                (ghost ? " eliminated" : "")
              }
              title={
                snap?.practice
                  ? s!.credits[i] +
                    " credits · " +
                    arsenal(snap.practice.hands[i])
                  : "View roster"
              }
              onClick={() => roster(i)}
            >
              <strong>
                {name}
                {i === seat && <em>You</em>}
              </strong>
              <span className="pips">
                {ghost
                  ? "Spectating"
                  : Array.from({ length: snap?.practice?.cap ?? 3 }, (_, p) => (
                      <i
                        className={p < (s?.credits[i] ?? 0) ? "on" : ""}
                        key={p}
                      />
                    ))}
              </span>
            </button>
            {s?.phase === 3 && !ghost ? (
              <Crown />
            ) : ghost ? (
              <Ghost />
            ) : snap && active(snap.locked, i) ? (
              <Check />
            ) : null}
            {visible && (
              <span key={bubble.id} className={"playerBubble " + bubble.kind}>
                {bubble.text}
              </span>
            )}
          </div>
        );
      })}
      {current && !reduced && (
        <Cast
          key={current.id}
          index={avatar(current.from)}
          from={current.from}
          to={current.to}
        />
      )}
      {current && (
        <span role="status" className="castCaption">
          {attacks[avatar(current.from)]} → {who(current.to)}
        </span>
      )}
      {show && (
        <section
          ref={widget}
          className={"chat " + (open ? "expanded" : "folded")}
          aria-label="Wizard chat"
          onKeyDown={(e) => {
            if (e.target instanceof HTMLInputElement) e.stopPropagation();
            if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              if (menu) setMenu("");
              else expand(false);
            }
          }}
        >
          <div className="chatTop">
            <button
              className="chatToggle"
              aria-label={open ? "Collapse chat" : "Open chat"}
              aria-expanded={open}
              onClick={() => {
                expand(!open);
                setMenu("");
              }}
            >
              <MessagesSquare />
              Wizard chat{!open && unread > 0 && <b>{unread}</b>}
            </button>
            {open && (
              <>
                <small>{practice ? "Bots" : joined ? "Live" : "Devnet"}</small>
                <button
                  title="Mute players"
                  aria-label="Mute players"
                  onClick={() => setMenu(menu === "mute" ? "" : "mute")}
                >
                  <Shield />
                </button>
                <button
                  aria-label="Minimize chat"
                  onClick={() => {
                    expand(false);
                    setMenu("");
                  }}
                >
                  <Minus />
                </button>
              </>
            )}
          </div>
          {open && (
            <>
              {joined ? (
                <>
                  <div
                    ref={bottom}
                    role="log"
                    aria-label="Messages"
                    className="messages"
                  >
                    {visibleLog.length === 0 && (
                      <span className="chatIntro">
                        {practice ? "Practice with bots. " : ""}Click a rival’s
                        portrait to send {fire}.
                      </span>
                    )}
                    {visibleLog.map(
                      (e) =>
                        e.kind !== "cast" && (
                          <div key={e.id} className="chatLine">
                            <Portrait index={avatar(e.from)} />
                            <span>
                              <b style={{ color: hues[avatar(e.from)] }}>
                                {e.from === seat ? "You" : who(e.from)}
                              </b>{" "}
                              {e.text}
                            </span>
                          </div>
                        ),
                    )}
                  </div>
                  <div className="shortcuts">
                    <button
                      aria-label="Quick messages"
                      onClick={() =>
                        setMenu(menu === "phrases" ? "" : "phrases")
                      }
                    >
                      <ChevronDown />
                    </button>
                    <button
                      className="quick"
                      onClick={() => send({ kind: "text", text: phrases[1] })}
                    >
                      Nice duel!
                    </button>
                    {reactions.slice(0, 3).map((text) => (
                      <button
                        key={text}
                        aria-label={"React " + text}
                        onClick={() => send({ kind: "emoji", text })}
                      >
                        {text}
                      </button>
                    ))}
                    <button
                      aria-label="All reactions"
                      onClick={() => setMenu(menu === "emoji" ? "" : "emoji")}
                    >
                      <Smile />
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send({ kind: "text", text: draft });
                    }}
                  >
                    <input
                      aria-label="Message"
                      maxLength={textLimit}
                      placeholder="Say something…"
                      autoComplete="off"
                      value={draft}
                      onFocus={() => setMenu("")}
                      onChange={(e) => write(e.target.value)}
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={!draft.trim() || sending}
                    >
                      <Send />
                    </button>
                  </form>
                </>
              ) : (
                <div className="joinChat">
                  {canTalk ? (
                    <>
                      <p>
                        Sign a message to chat with the six players. No
                        transaction or fee.
                      </p>
                      <button onClick={join} disabled={joining}>
                        {joining ? "Waiting for wallet…" : "Join match chat"}
                      </button>
                    </>
                  ) : (
                    <p>Only seated players can join chat.</p>
                  )}
                </div>
              )}
              {menu && (
                <div className={"chatMenu " + menu}>
                  <button
                    aria-label="Close chat options"
                    className="closeMenu"
                    onClick={() => setMenu("")}
                  >
                    <X />
                  </button>
                  {menu === "phrases"
                    ? phrases.map((text) => (
                        <button
                          key={text}
                          onClick={() => send({ kind: "text", text })}
                        >
                          {text}
                        </button>
                      ))
                    : menu === "emoji"
                      ? reactions.map((text) => (
                          <button
                            key={text}
                            onClick={() => send({ kind: "emoji", text })}
                          >
                            {text}
                          </button>
                        ))
                      : seats
                          .filter((i) => i !== seat)
                          .map((i) => (
                            <button
                              key={i}
                              aria-pressed={active(muted, i)}
                              onClick={() => {
                                if (!active(muted, i))
                                  queue((q) => q.filter((e) => e.from !== i));
                                mute((m) => m ^ (1 << i));
                              }}
                            >
                              {active(muted, i) ? <VolumeX /> : <Volume2 />}
                              {who(i)}
                            </button>
                          ))}
                </div>
              )}
            </>
          )}
          {error && (
            <div role="status" className="chatError">
              {error}
            </div>
          )}
        </section>
      )}
    </>
  );
}
