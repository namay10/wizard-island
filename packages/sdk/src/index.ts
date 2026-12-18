import { BorshCoder, type Idl } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  PublicKey,
  Keypair,
  TransactionInstruction,
  Transaction,
  ComputeBudgetProgram,
  SYSVAR_SLOT_HASHES_PUBKEY,
} from "@solana/web3.js";
import {
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
  delegationRecordPdaFromDelegatedAccount,
  delegationMetadataPdaFromDelegatedAccount,
  permissionPdaFromAccount,
  getAuthToken,
  verifyTeeRpcIntegrity,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import nacl from "tweetnacl";
import { sha256 } from "@noble/hashes/sha2";
import { Buffer } from "buffer";
export type Wallet =
  | Keypair
  | {
      readonly publicKey: PublicKey;
      signMessage(message: Uint8Array): Promise<Uint8Array>;
      signTransaction(tx: Transaction): Promise<Transaction>;
    };
import idl from "./idl.json" with { type: "json" };
export const PROGRAM = new PublicKey(idl.address);
export const TEE = "https://devnet-tee.magicblock.app";
export const DEVNET =
  (typeof process !== "undefined" ? process.env.DEVNET_RPC : undefined) ??
  "https://rpc.magicblock.app/devnet";
export const STAKE = 10_000_000;
export const NONE = 255;
export const coder = new BorshCoder(idl as Idl);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function hash(...parts: (string | Uint8Array)[]) {
  const h = sha256.create();
  for (const p of parts) h.update(typeof p === "string" ? Buffer.from(p) : p);
  return Buffer.from(h.digest());
}
export function commitment(
  vault: PublicKey,
  wallet: PublicKey,
  secret: Uint8Array,
) {
  if (secret.length !== 32) throw Error("Secret must be 32 bytes");
  return hash(
    "wizard/join",
    Buffer.of(1),
    vault.toBuffer(),
    wallet.toBuffer(),
    secret,
  );
}
export function pda(name: string, ...parts: Uint8Array[]) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(name), ...parts],
    PROGRAM,
  )[0];
}
export function deriveVault(creator: PublicKey, nonce: bigint) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(nonce);
  return pda("vault", creator.toBuffer(), buf);
}
export const arenaOf = (vault: PublicKey) => pda("arena", vault.toBuffer());
export const slotOf = (vault: PublicKey, i: number) =>
  pda("private", arenaOf(vault).toBuffer(), Buffer.of(i));
export type InstructionName = (typeof idl.instructions)[number]["name"];
export function instruction(
  name: InstructionName,
  payer: PublicKey,
  vault: PublicKey,
  args: Record<string, any> = {},
) {
  const spec = idl.instructions.find((x) => x.name === name);
  if (!spec) throw Error("Unknown instruction");
  for (const arg of spec.args) {
    const value = args[arg.name];
    if (
      arg.type === "u8" &&
      (!Number.isInteger(value) || value < 0 || value > 255)
    )
      throw Error("Invalid byte argument " + arg.name);
    if (
      typeof arg.type === "object" &&
      "array" in arg.type &&
      (value?.length !== arg.type.array[1] ||
        !Array.from(value as number[]).every(
          (x) => Number.isInteger(x) && x >= 0 && x < 256,
        ))
    )
      throw Error("Invalid byte array " + arg.name);
  }
  const arena = arenaOf(vault);
  const slot = slotOf(vault, args.index ?? args.seat ?? 6);
  const keys: Record<string, PublicKey> = {
    payer,
    vault,
    arena,
    board: slotOf(vault, 6),
    pocket: slot,
    slot,
    config: pda("config"),
    permission: permissionPdaFromAccount(slot),
    program_identity: pda("identity"),
    vrf_program_identity: PublicKey.findProgramAddressSync(
      [Buffer.from("identity"), PROGRAM.toBuffer()],
      new PublicKey("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"),
    )[0],
    slot_hashes: SYSVAR_SLOT_HASHES_PUBKEY,
    buffer_arena: delegateBufferPdaFromDelegatedAccountAndOwnerProgram(
      arena,
      PROGRAM,
    ),
    delegation_record_arena: delegationRecordPdaFromDelegatedAccount(arena),
    delegation_metadata_arena: delegationMetadataPdaFromDelegatedAccount(arena),
  };
  const metas = spec.accounts.map((a: any) => {
    const pubkey =
      keys[a.name] ?? (a.address ? new PublicKey(a.address) : null);
    if (!pubkey) throw Error("Unresolved " + a.name);
    return { pubkey, isSigner: !!a.signer, isWritable: !!a.writable };
  });
  const data = coder.instruction.encode(
    name,
    name === "create_match"
      ? {
          nonce: new (anchor.BN ?? Reflect.get(anchor, "default").BN)(
            args.nonce.toString(),
          ),
        }
      : args,
  );
  return new TransactionInstruction({ programId: PROGRAM, keys: metas, data });
}
export const tiles = Array.from({ length: 20 }, (_, i) => i);
export const seats = tiles.slice(0, 6);
export const active = (mask: number, i: number) => (mask & (1 << i)) !== 0;
export const intactTiles = (mask: number) =>
  tiles.filter((t) => active(mask, t));
export function rank(intact: number, preferences: number[]) {
  const legal = intactTiles(intact);
  if (
    new Set(preferences).size !== preferences.length ||
    preferences.some((t) => !legal.includes(t))
  )
    throw Error("Invalid or duplicate tile");
  return [
    ...preferences,
    ...legal.filter((t) => !preferences.includes(t)),
    ...Array(20 - legal.length).fill(NONE),
  ] as number[];
}
export function distance(a: number, b: number) {
  const x = Math.abs((a % 5) - (b % 5)),
    y = Math.abs(Math.floor(a / 5) - Math.floor(b / 5));
  return Math.min(x, 5 - x) ** 2 + Math.min(y, 4 - y) ** 2;
}
export function moves(
  pos: number,
  stayed: boolean,
  intact: number,
  credits: number,
) {
  return tiles
    .filter((t) => distance(pos, t) <= 2 && (!stayed || pos !== t))
    .flatMap((dest) =>
      [
        ...intactTiles(intact).filter((t) => distance(dest, t) <= 4),
        ...(credits ? [NONE] : []),
      ].map((target) => ({ dest, target })),
    );
}
export function state(data: Uint8Array) {
  if (data.length !== 76) throw Error("Invalid game state");
  const b = Buffer.from(data);
  return {
    phase: b[0],
    turn: b[1],
    alive: b[2],
    intact: b.readUInt32LE(3),
    credits: [...b.subarray(7, 13)],
    pos: [...b.subarray(13, 19)],
    stayed: b[19],
    pot: Number(b.readBigUInt64LE(20)),
    earned: seats.map((i) => Number(b.readBigUInt64LE(28 + i * 8))),
  };
}
export function outcome(data: Uint8Array) {
  const b = Buffer.from(data);
  if (b.length !== 38) throw Error("Invalid outcome");
  return {
    assigned: [...b.subarray(0, 6)],
    red: b.readUInt32LE(6),
    green: b.readUInt32LE(10),
    spent: b.readUInt32LE(14),
    eliminated: b[18],
    paid: b[19],
    share: Number(b.readBigUInt64LE(20)),
    tied: b.readUInt32LE(28),
    victims: [...b.subarray(32)],
  };
}
export function radar(data: Uint8Array) {
  const b = Buffer.from(data);
  if (b.length !== 7) throw Error("Invalid radar record");
  return { turn: b[0], origin: b[1], intact: b.readUInt32LE(2), found: !!b[6] };
}
export async function send(
  conn: Connection,
  wallet: Wallet,
  ...ix: TransactionInstruction[]
) {
  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    recentBlockhash: blockhash,
    feePayer: wallet.publicKey,
  }).add(...ix);
  const signed =
    "signTransaction" in wallet ? await wallet.signTransaction(tx) : tx;
  if ("secretKey" in wallet) signed.sign(wallet);
  const sig = await conn.sendRawTransaction(signed.serialize(), {
    preflightCommitment: "confirmed",
    maxRetries: 3,
  });
  for (let i = 0; i < 60; i++) {
    const status = (await conn.getSignatureStatuses([sig])).value[0];
    if (status?.err) throw Error(sig + " failed " + JSON.stringify(status.err));
    if (status && status.confirmationStatus !== "processed") return sig;
    await sleep(400);
  }
  throw Error("Check confirmation before retrying " + sig);
}
export async function account(conn: Connection, key: PublicKey, type: string) {
  const info = await conn.getAccountInfo(key);
  if (!info?.owner.equals(PROGRAM))
    throw Error(type + " unavailable or delegated");
  return coder.accounts.decode(type, info.data);
}
const privateOps = new Set([
  "authorize_session",
  "open_private",
  "submit_secret",
  "initialize_board",
  "scan",
  "submit_landing",
  "submit_collapse",
  "resolve_turn",
  "resolve_timeout",
  "finish_match",
  "abort_setup",
  "commit_result",
]);
let attestation: Promise<void> | undefined;
export async function privateConnection(wallet: Wallet) {
  await (attestation ??= verifyTeeRpcIntegrity(TEE));
  const auth = await getAuthToken(TEE, wallet.publicKey, async (msg) =>
    "signMessage" in wallet
      ? wallet.signMessage(msg)
      : nacl.sign.detached(msg, wallet.secretKey),
  );
  const url = TEE + "?token=" + encodeURIComponent(auth.token);
  return new Connection(url, {
    commitment: "confirmed",
    wsEndpoint: url.replace(/^https:/, "wss:"),
  });
}
export class Client {
  private rollup?: Promise<Connection>;
  private session?: Client;
  async authorize(seat: number) {
    const key = Keypair.generate(),
      session = new Client(key, this.vault, this.base);
    await session.er();
    const sig = await this.play("authorize_session", {
      seat,
      session: key.publicKey,
    });
    this.session = session;
    return sig;
  }
  async revoke(seat: number) {
    const sig = await this.play("authorize_session", {
      seat,
      session: PublicKey.default,
    });
    this.session = undefined;
    return sig;
  }
  forgetSession() {
    this.session = undefined;
  }
  get hasSession() {
    return !!this.session;
  }
  constructor(
    readonly wallet: Wallet,
    readonly vault: PublicKey,
    readonly base = new Connection(DEVNET, "confirmed"),
  ) {}
  get key() {
    return this.wallet.publicKey;
  }
  get arena() {
    return arenaOf(this.vault);
  }
  er() {
    return (this.rollup ??= privateConnection(this.wallet));
  }
  lobby() {
    return account(this.base, this.vault, "Vault");
  }
  async game(base = false) {
    return account(base ? this.base : await this.er(), this.arena, "Arena");
  }
  async resume() {
    const v = await this.lobby(),
      seat = v.players.findIndex((p: PublicKey) => p.equals(this.key));
    const g = await this.game(
      v.stage !== 4 ||
        (await this.base.getAccountInfo(this.arena))?.owner.equals(PROGRAM),
    );
    const pocket =
      seat >= 0 && v.stage === 4 && g.opened === 127 && g.phase < 4
        ? await account(await this.er(), slotOf(this.vault, seat), "Pocket")
        : undefined;
    return {
      seat,
      stage: v.stage,
      phase: g.phase,
      turn: g.turn,
      deadline: Number(g.deadline) || Number(v.deadline),
      locked: g.locked,
      received: g.received,
      boardHash: Buffer.from(g.board_hash).toString("hex"),
      state: g.state.length ? state(g.state) : null,
      radar: pocket?.radar.length ? radar(pocket.radar) : null,
      action: pocket?.turn === g.turn ? [...pocket.action] : null,
      due: v.due.map(Number),
    };
  }
  async subscribe(listener: (g: any) => void) {
    const conn = await this.er();
    const sub = conn.onAccountChange(
      this.arena,
      (a) => listener(coder.accounts.decode("Arena", a.data)),
      "confirmed",
    );
    return () => conn.removeAccountChangeListener(sub);
  }
  ix(name: InstructionName, args: Record<string, any> = {}) {
    return instruction(name, this.key, this.vault, args);
  }
  async l1(name: InstructionName, args: Record<string, any> = {}) {
    if (privateOps.has(name))
      throw Error("Private operation requires the authenticated rollup");
    return send(
      this.base,
      this.wallet,
      ComputeBudgetProgram.setComputeUnitLimit({ units: 750000 }),
      this.ix(name, args),
    );
  }
  async play(name: InstructionName, args: Record<string, any> = {}) {
    if (
      this.session &&
      ["scan", "submit_landing", "submit_collapse"].includes(name)
    )
      return send(
        await this.session.er(),
        this.session.wallet,
        this.session.ix(name, args),
      );
    if (!privateOps.has(name)) throw Error("Base-layer operation required");
    return send(await this.er(), this.wallet, this.ix(name, args));
  }
  async join(secret: Buffer) {
    return this.l1("join_match", {
      commitment: [...commitment(this.vault, this.key, secret)],
    });
  }
  async reveal(secret: Buffer) {
    return this.play("submit_secret", { secret: [...secret] });
  }
  async land(
    seat: number,
    turn: number,
    intact: number,
    bid: number,
    preferences: number[],
  ) {
    return this.play("submit_landing", {
      seat,
      turn,
      bid,
      tiles: rank(intact, preferences),
    });
  }
  async cast(seat: number, turn: number, dest: number, target: number) {
    return this.play("submit_collapse", { seat, turn, dest, target });
  }
  async scan(seat: number, turn: number, origin: number) {
    return this.play("scan", { seat, turn, origin });
  }
}
