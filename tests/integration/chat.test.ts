import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { Keypair } from "@solana/web3.js";
import nacl from "tweetnacl";
import { relay } from "../../apps/web/server/relay.ts";
import { invitation, cooldown } from "../../apps/web/src/socialProtocol.ts";

function fixture() {
  const seats = Array.from({ length: 6 }, () => Keypair.generate());
  const matches = seats.slice(0, 2).map((key) => key.publicKey.toBase58());
  let now = 10000;
  const serve = relay(
    async (room, player) =>
      matches.includes(room)
        ? seats.findIndex((k) => k.publicKey.toBase58() === player)
        : -1,
    () => now,
  );
  async function post(body: object, token = "", status = 200) {
    const req = Object.assign(Readable.from([JSON.stringify(body)]), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
      },
      socket: { remoteAddress: "127.0.0.1" },
    });
    let output = "";
    const res = {
      statusCode: 0,
      setHeader() {},
      end(text: string) {
        output = text;
      },
    };
    await serve(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
    );
    assert.equal(res.statusCode, status, output);
    return JSON.parse(output);
  }
  async function proof(key: Keypair, match = matches[0], signer = key) {
    const player = key.publicKey.toBase58();
    const { nonce } = await post({ op: "challenge", match, player });
    const signature = Buffer.from(
      nacl.sign.detached(
        Buffer.from(invitation(match, player, nonce)),
        signer.secretKey,
      ),
    ).toString("base64");
    return { op: "join", nonce, signature };
  }
  async function join(seat: number, room = 0) {
    const result = await post(await proof(seats[seat], matches[room]));
    assert.equal(result.seat, seat);
    return result.token as string;
  }
  return {
    post,
    proof,
    join,
    seats,
    tick: (ms: number) => {
      now += ms;
    },
  };
}

test("match chat authenticates one-time signatures and expires membership", async () => {
  const { post, proof, seats, tick } = fixture();
  await post({ op: "poll" }, "", 401);
  await post(await proof(seats[1], undefined, seats[2]), "", 403);
  await post(await proof(Keypair.generate()), "", 403);
  const expired = await proof(seats[1]);
  tick(121000);
  await post(expired, "", 401);
  const request = await proof(seats[2]);
  const { token } = await post(request);
  await post(request, "", 401);
  await post({ op: "poll" }, token);
  tick(7200001);
  await post({ op: "poll" }, token, 401);
});

test("two seated clients exchange messages and spells only in their match", async () => {
  const { post, join, tick } = fixture();
  const alice = await join(0),
    bob = await join(1),
    elsewhere = await join(0, 1);
  const say = {
    op: "send",
    action: { kind: "text", text: " Good luck! ", from: 4 },
  };
  await post(say, alice);
  await post(say, alice, 429);
  await post({ op: "send", action: { kind: "emoji", text: "🔥" } }, bob);
  const cast = {
    op: "send",
    action: { kind: "cast", to: 1, from: 2, attack: "Fireball" },
  };
  await post(cast, alice);
  const { events } = await post({ op: "poll" }, bob);
  assert.deepEqual(events, [
    { kind: "text", text: "Good luck!", from: 0, at: 10000, id: 1 },
    { kind: "emoji", text: "🔥", from: 1, at: 10000, id: 2 },
    { kind: "cast", to: 1, from: 0, at: 10000, id: 3 },
  ]);
  assert.deepEqual((await post({ op: "poll", after: 2 }, bob)).events, [
    events[2],
  ]);
  assert.deepEqual((await post({ op: "poll" }, elsewhere)).events, []);
  await post(cast, await join(0), 429);
  tick(cooldown);
  assert.equal((await post(cast, alice)).events.length, 4);
  await post({ op: "leave" }, bob);
  await post({ op: "poll" }, bob, 401);
});

test("chat validates messages and targets and bounds history", async () => {
  const { post, join, tick } = fixture();
  const token = await join(0);
  for (const action of [
    { kind: "cast", to: 0 },
    { kind: "cast", to: 6 },
    { kind: "cast", to: 1.2 },
    { kind: "emoji", text: "no" },
    { kind: "text", text: " " },
    { kind: "text", text: "a".repeat(141) },
    { kind: "move", to: 2 },
  ]) {
    await post({ op: "send", action }, token, 400);
  }
  for (let i = 0; i < 65; i++) {
    await post(
      { op: "send", action: { kind: "text", text: "Test " + i } },
      token,
    );
    tick(800);
  }
  const { events } = await post({ op: "poll" }, token);
  assert.equal(events.length, 60);
  assert.equal(events[0].text, "Test 5");
});
