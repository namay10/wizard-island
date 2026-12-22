import { LiteSVM, FailedTransactionMetadata } from "litesvm";
import {
  Keypair,
  Transaction,
  PublicKey,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  instruction,
  slotOf,
  arenaOf,
  deriveVault,
  seats,
  coder,
  PROGRAM,
  V3,
  V4,
  commitment,
  type InstructionName,
} from "../../packages/sdk/src/index.ts";
import { strict as assert } from "node:assert";

export class MatchVM {
  readonly svm = new LiteSVM();
  peakUnits = 0;
  readonly players = seats.map((i) =>
    Keypair.fromSeed(Buffer.alloc(32, i + 1)),
  );
  readonly secrets = seats.map((i) => Buffer.alloc(32, i + 100));
  readonly vault: PublicKey;
  readonly arena: PublicKey;
  constructor(
    readonly version = 1,
    readonly program = PROGRAM,
  ) {
    this.vault = deriveVault(this.players[0].publicKey, 1n, program);
    this.arena = arenaOf(this.vault, program);
    this.svm.addProgramFromFile(
      program,
      program.equals(V4)
        ? "target/v4-local/wizard_island.so"
        : program.equals(V3)
          ? "target/v3-local/wizard_island.so"
          : "target/litesvm/wizard_island.so",
    );
    for (const p of this.players) this.svm.airdrop(p.publicKey, 2_000_000_000n);
    this.call("initialize_config");
    this.call(
      version === 4
        ? "create_v4"
        : version === 3
          ? "create_v3"
          : version === 2
            ? "create_v2"
            : "create_match",
      0,
      { nonce: 1n },
    );
  }
  read(key: PublicKey, type: string) {
    return coder.accounts.decode(
      type,
      Buffer.from(this.svm.getAccount(key)!.data),
    );
  }
  lobby() {
    return this.read(this.vault, "Vault");
  }
  game() {
    return this.read(this.arena, "Arena");
  }
  advance(seconds: number) {
    const c = this.svm.getClock();
    c.unixTimestamp += BigInt(seconds);
    this.svm.setClock(c);
  }
  call(
    name: InstructionName,
    i = 0,
    args: Record<string, any> = {},
    fail = false,
    change?: (ix: TransactionInstruction) => void,
  ) {
    const key = this.players[i];
    const ix = instruction(name, key.publicKey, this.vault, args, this.program);
    change?.(ix);
    this.svm.expireBlockhash();
    const tx = new Transaction({
      feePayer: key.publicKey,
      recentBlockhash: this.svm.latestBlockhash(),
    }).add(ix);
    tx.sign(key);
    const r = this.svm.sendTransaction(tx);
    if (r instanceof FailedTransactionMetadata) {
      if (fail) return;
      throw Error(name + " " + r.toString() + " " + r.meta().logs().join("\n"));
    }
    this.peakUnits = Math.max(this.peakUnits, Number(r.computeUnitsConsumed()));
    assert(!fail, "Expected rejection for " + name);
  }
  join(i: number, fail = false) {
    this.call(
      "join_match",
      i,
      {
        commitment: [
          ...commitment(this.vault, this.players[i].publicKey, this.secrets[i]),
        ],
      },
      fail,
    );
  }
  async inject(key: PublicKey, type: string, data: any, size: number) {
    const encoded = await coder.accounts.encode(type, data);
    const bytes = Buffer.alloc(size);
    encoded.copy(bytes);
    this.svm.setAccount(key, {
      owner: this.program,
      data: bytes,
      executable: false,
      lamports: this.svm.getAccount(key)?.lamports ?? 10000000,
      rentEpoch: 0,
    });
  }
  // Inject only the network boundary. No debug instructions exist in the binary.
  async prepare(seed: number) {
    for (const i of seats) this.join(i);
    this.call("lock_roster");
    const v = this.lobby(),
      g = this.game();
    const vrf = [...Buffer.alloc(32, seed)];
    await this.inject(this.vault, "Vault", { ...v, stage: 4, vrf }, 576);
    await this.inject(
      this.arena,
      "Arena",
      {
        ...g,
        players: v.players,
        commitments: v.commitments,
        deadline: v.deadline,
        opened: 127,
        vrf,
      },
      this.version >= 2 ? 8704 : 6144,
    );
    const blank = Buffer.alloc(0);
    await this.inject(
      slotOf(this.vault, 6, this.program),
      "SecretBoard",
      {
        secrets: seats.map(() => [...Buffer.alloc(32)]),
        layout: blank,
        pending: blank,
        history: blank,
      },
      this.version >= 2 ? 5632 : 4608,
    );
    for (const i of seats)
      await this.inject(
        slotOf(this.vault, i, this.program),
        "Pocket",
        {
          radar: blank,
          turn: 0,
          action: blank,
          session: PublicKey.default,
          expires: v.nonce,
        },
        this.version >= 2 ? 192 : 128,
      );
    this.call("submit_secret", 0, { secret: [...this.secrets[1]] }, true);
    for (const i of seats)
      this.call("submit_secret", i, { secret: [...this.secrets[i]] });
    this.call("initialize_board");
  }
}
