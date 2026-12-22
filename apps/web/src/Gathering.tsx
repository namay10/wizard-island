import React from "react";
import { Check, Copy, UserRound, MoonStar } from "lucide-react";
import { seats, active, intactTiles } from "../../../packages/sdk/src/index.ts";
import { type Live, names } from "./model.ts";
import { LivingPortrait } from "./Character.tsx";
import "./gathering.css";

type Props = {
  live?: Live;
  now: number;
  next?: string;
  busy: string;
  connected: boolean;
  animate: boolean;
  who: (i: number) => string;
  copy: () => void;
  act: () => void;
  open: () => void;
};

export function Gathering({
  live,
  now,
  next,
  busy,
  connected,
  animate,
  who,
  copy,
  act,
  open,
}: Props) {
  const { v, g, seat = -1 } = live ?? {};
  const n = v?.count ?? 0;
  const secured = intactTiles(g?.opened ?? 0).length;
  const seeded = intactTiles(g?.received ?? 0).length;
  const roster = v?.stage === 0 && n < 6;
  const privateStage = v?.stage === 4 && !live?.onBase;
  const stage = !live
    ? -1
    : v.stage === 0
      ? 0
      : v.stage < 3
        ? 1
        : !privateStage || secured < 7
          ? 2
          : 3;
  const expires = Number(privateStage ? g.deadline : v?.deadline) * 1000;
  const left = Math.max(0, Math.ceil((expires - now) / 1000));
  const expired = !!expires && left === 0 && !(v.stage === 0 && n === 6);
  const joinable = roster && !expired;
  const heading = !live
    ? "Finding your island"
    : expired
      ? "Setup time is up"
      : roster
        ? "Gather your party"
        : stage === 0
          ? "Six wizards have answered"
          : stage === 1
            ? "Drawing the island"
            : stage === 2
              ? "Weaving the wards"
              : seeded === 6
                ? "The island awakens"
                : "Seal the board";
  const status = !live
    ? "Reading the vault on Solana"
    : expired
      ? "Setup expired"
      : stage === 0
        ? n + " of 6 wizards seated"
        : stage === 1
          ? v.stage === 1
            ? "Roster locked"
            : "Waiting for randomness"
          : stage === 2
            ? privateStage
              ? secured + " of 7 accounts secured"
              : "Randomness received"
            : seeded + " of 6 private seeds submitted";
  const detail = !live
    ? "This page will update as soon as the match arrives."
    : expired
      ? "A connected wallet can release the deposits after cancellation."
      : roster
        ? seat >= 0
          ? "Your seat is secure. Invite the remaining wizards with this match link."
          : "Each wizard joins with a different wallet and deposits 0.01 test SOL."
        : stage === 0
          ? "Lock the roster to begin. No more seats can be claimed."
          : stage === 1
            ? "A verifiable draw and six private seeds decide where the curses lie."
            : stage === 2
              ? "MagicBlock protects the hidden board and gives each wizard a private view."
              : seeded === 6
                ? "The first Landing begins as soon as the board is ready."
                : seat < 0
                  ? "Each wizard must submit one secret from the browser they joined with."
                  : active(g.received, seat)
                    ? "Your seed is sealed. Waiting for the remaining wizards."
                    : "Submit the match seed saved in this browser. Never enter your recovery phrase.";
  return (
    <section className="ritual" aria-label="Match setup">
      <div className="skyDust" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 100) + "%",
              bottom: ((i * 13) % 44) + "%",
              animationDelay: -i * 1.37 + "s",
              animationDuration: 6 + (i % 6) + "s",
            }}
          />
        ))}
      </div>
      <div className="summons">
        <span className="ritualTag">
          <MoonStar /> Last Curse · Devnet v4
        </span>
        <h2 key={heading}>{heading}</h2>
        <div className="ritualRow" aria-label="Seats">
          {seats.map((i) => {
            const joined = i < n,
              sealed = active(g?.received ?? 0, i),
              mine = seat === i;
            return (
              <div
                key={i}
                className={
                  "summoned" +
                  (joined ? " joined" : "") +
                  (mine ? " mine" : "") +
                  (sealed ? " sealed" : "")
                }
              >
                <div className="medallion">
                  {joined ? (
                    <LivingPortrait
                      index={i}
                      ghost={false}
                      animated={animate}
                      challenged={false}
                    />
                  ) : (
                    <UserRound />
                  )}
                  {sealed && <Check aria-label="Seed sealed" />}
                </div>
                <strong>
                  {joined ? names[i] : "Seat " + (i + 1)}
                  {mine ? " · You" : ""}
                </strong>
                <small>{joined ? who(i) : "Open"}</small>
              </div>
            );
          })}
        </div>
        <ol className="milestones" aria-label="Setup stages">
          {["Party", "Draw", "Wards", "Seeds"].map((l, i) => (
            <li
              key={l}
              className={i < stage ? "complete" : ""}
              aria-current={i === stage ? "step" : undefined}
            >
              {l}
            </li>
          ))}
        </ol>
        <div className="ritualStatus">
          <strong aria-live="polite">{status}</strong>
          {!!expires && left > 0 && (
            <time title="Time left in this setup window">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </time>
          )}
        </div>
        <p>{detail}</p>
        <div className="ritualActions">
          {joinable && (
            <button className="secondary" disabled={!!busy} onClick={copy}>
              <Copy />
              Copy match link
            </button>
          )}
          {next && (
            <button className="gold" disabled={!!busy} onClick={act}>
              {next}
            </button>
          )}
          {!connected && joinable && (
            <button className="gold" onClick={open}>
              Connect to join
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
