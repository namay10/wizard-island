import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import nacl from "tweetnacl";
import { Connection, PublicKey } from "@solana/web3.js";
import {
  account,
  DEVNET,
  LEGACY,
  PROGRAM,
} from "../../../packages/sdk/src/index.ts";
import {
  cooldown,
  invitation,
  readAction,
  type Event,
} from "../src/socialProtocol.ts";

type Room = {
  history: Event[];
  sequence: number;
  nextCast: number[];
  nextMessage: number[];
  expires: number;
};
type Session = { match: string; seat: number; expires: number };
const lifetime = 2 * 60 * 60 * 1000;
const key = () => randomBytes(32).toString("hex");
const connection = new Connection(DEVNET, "confirmed");
async function seatFor(match: string, player: string) {
  const key = new PublicKey(match);
  const owner = (await connection.getAccountInfo(key))?.owner;
  const vault = await account(
    connection,
    key,
    "Vault",
    owner?.equals(LEGACY) ? LEGACY : PROGRAM,
  );
  if (vault.count !== 6) return -1;
  return vault.players.findIndex((p: PublicKey) => p.toBase58() === player);
}
// Single-process, bounded, in-memory rooms. No transaction signing, no
// private gameplay data, no public chat history or bearer tokens in URLs.
export function relay(lookup = seatFor, clock = Date.now) {
  const sessions = new Map<string, Session>();
  const challenges = new Map<
    string,
    { match: string; player: string; expires: number }
  >();
  const rooms = new Map<string, Room>();
  const attempts = new Map<string, { count: number; expires: number }>();
  let sweep = 0;
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const reply = (status: number, body: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    const fail = (code: number, error: string) => reply(code, { error });
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    )
      return fail(400, "Use a JSON request.");
    if (req.headers["sec-fetch-site"] === "cross-site")
      return fail(403, "Use the game tab.");
    const now = clock();
    if (now >= sweep) {
      for (const map of [sessions, challenges, rooms, attempts]) {
        for (const [id, value] of map) if (value.expires <= now) map.delete(id);
      }
      sweep = now + 30000;
    }
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) return fail(413, "Message too long.");
      }
      const input = JSON.parse(raw);
      if (input.op === "challenge") {
        const match = new PublicKey(input.match).toBase58();
        const player = new PublicKey(input.player).toBase58();
        const ip = req.socket.remoteAddress ?? "unknown";
        let limit = attempts.get(ip);
        if (!limit || limit.expires <= now) {
          limit = { count: 0, expires: now + 60000 };
          attempts.set(ip, limit);
        }
        if (++limit.count > 30 || challenges.size >= 1000)
          return fail(429, "Try joining in a minute.");
        const nonce = key();
        challenges.set(nonce, { match, player, expires: now + 120000 });
        return reply(200, { nonce });
      }
      if (input.op === "join") {
        const proof = challenges.get(input.nonce);
        challenges.delete(input.nonce);
        if (!proof || proof.expires <= now)
          return fail(401, "Invitation expired. Rejoin chat.");
        const { match, player } = proof;
        const signature = Buffer.from(input.signature, "base64");
        if (
          signature.length !== 64 ||
          !nacl.sign.detached.verify(
            Buffer.from(invitation(match, player, input.nonce)),
            signature,
            new PublicKey(player).toBytes(),
          )
        )
          return fail(403, "Wallet signature unavailable.");
        const seat = await lookup(match, player).catch(() => -1);
        if (!Number.isInteger(seat) || seat < 0 || seat >= 6)
          return fail(403, "Could not verify a player seat in this match.");
        if (rooms.size >= 500 && !rooms.has(match))
          return fail(503, "Chat rooms are full.");
        const token = key();
        sessions.set(token, { match, seat, expires: now + lifetime });
        if (!rooms.has(match))
          rooms.set(match, {
            history: [],
            sequence: 0,
            nextCast: Array(6).fill(0),
            nextMessage: Array(6).fill(0),
            expires: now + lifetime,
          });
        rooms.get(match)!.expires = now + lifetime;
        return reply(200, { token, seat });
      }
      const token =
        req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1] ?? "";
      const session = sessions.get(token);
      if (!session || session.expires <= now)
        return fail(401, "Rejoin match chat.");
      const { seat, match } = session;
      const room = rooms.get(match)!;
      if (input.op === "leave") {
        sessions.delete(token);
        return reply(200, {});
      }
      if (input.op === "send") {
        const action = readAction(input.action, seat);
        if (!action) return fail(400, "That action is unavailable.");
        const times = action.kind === "cast" ? room.nextCast : room.nextMessage;
        if (times[seat] > now)
          return fail(429, "Wait a moment before sending again.");
        times[seat] = now + (action.kind === "cast" ? cooldown : 700);
        room.history.push({
          ...action,
          id: ++room.sequence,
          from: seat,
          at: now,
        });
        if (room.history.length > 60) room.history.shift();
      } else if (input.op !== "poll") return fail(400, "Unknown chat action.");
      const after = Number.isSafeInteger(input.after) ? input.after : 0;
      return reply(200, {
        now,
        nextCast: room.nextCast[seat],
        events: room.history.filter((e) => e.id > after),
      });
    } catch {
      return fail(400, "Invalid chat request.");
    }
  };
}
