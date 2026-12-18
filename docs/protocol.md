# Protocol v1

## Gameplay

A match has six seats with three credits and one Radar use each. A hidden shuffle places five reds, four greens and eleven greys. Credits cannot be replenished or redeemed. The public state records the remaining tile mask, survivor mask, credits, positions, fatigue, pot and earned balances. The 20 bits of a mask run left to right from A1 to E4.

With N survivors and B intact tiles there must be R = N − 1 reds and S = B − N + 1 safe tiles. Every distinct broken red removes one distinct survivor. Test for a champion first. Otherwise collapse starts when S ≤ N, equivalently B ≤ 2N − 1, and remains active. Quiet turns simply use up safe blocks. In the worst case the opening consumes six tiles, at most fourteen additional turns consume tiles and at most three all-hold turns use the champion's finite credits. The upper bound is 18 turns, provided resolution transactions keep arriving.

**Landing.** Submit one full ordering of all intact tiles, padded with 255, and a bid no larger than the available balance. Primary winners are allocated before fallback seats. A contested primary uses the maximum bid, then the largest seed-derived priority. Only its winner pays. Losing seats take their first free choice in ascending order of a distinct priority keyed with tile 255. No extra charge applies. All pins reveal together. A timeout ranks all intact tiles in row order and bids zero.

**Radar.** Before locking, scan a legal 2 × 2 region for any intact red. The stored clue includes origin, turn and intact mask. The private historical answer never changes. A now-spent red may explain an earlier positive answer.

**Collapse.** Start hovering at the last landing. Move up to one cell in both axes, wrapping at both edges. Hovering over holes and shared destinations are legal. Staying twice consecutively is illegal. Choose a smash within squared toroidal distance four of the new location, or spend one credit to hold. A timeout uses the first legal destination and target in row-major order. Even if the wizard must move there is a legal smash for every possible origin and last target.

Move everybody first. Each distinct target breaks once. Matching red waves to victims repeatedly selects the nearest remaining wave–wizard pair and removes that wizard from further consideration. Equally close waves use ascending tile order. Equal victim distances use the isolated **DemoTie** resolver, which chooses the minimum seed-derived priority among those candidates and sets the wave's bit in the transcript. This rule is provisional. There is no feint duel. A new ruleset and a competitive tie policy are required before a production launch.

**Money.** Each eliminated wizard adds 10,000,000 lamports to the current pot. Divide the pot equally among all distinct green beneficiaries, including same-turn elimination victims who smashed green. Integer division leaves dust for the next turn. With no beneficiaries carry the entire pot. The final survivor gets their stake plus the balance. Previously earned rewards remain payable. Gross liabilities exclude rent and network fees. Claims debit both the vault and its liability and mark the seat claimed. Closing freezes the permanent record and keeps its rent.

The exact opening probability is C(15,6)/C(20,6). Enumerating all 15,504 red masks with fixed distinct blind picks gives 12.9128% quiet openings, 57.3529% collapse, 42.6471% landing finishes and 2.8718 mean collapse entrants. These are blind-play regression checks. Private knowledge and bidding change the observed mix.

## Account boundaries

The sole program uses canonical PDA seeds. The account model packs related public data together to reduce cross-program calls.

- **GameConfig** uses `config`. It fixes the supported devnet profile. Immutable v1 constants and the ruleset version are copied or bound to each game. There is no update instruction.
- **Vault** uses `vault, creator, nonce_le64`. This is also the public match identifier. It holds SOL, lobby, roster, commitments, the authenticated VRF result, settlement entitlements and claim bits. It stays on Solana.
- **Arena** uses `arena, vault`. It holds the public roster, submission bitmasks, deadlines, compact player state, outcomes and final disclosure. Only this public account is delegated. Finalization requires the exact PDA to be back under the program's ownership.
- **SecretBoard** uses `private, arena, 6`. The rollup creates this ephemeral account and its private permission atomically. The authority is a PDA. No wallet is a member. It holds the six secrets, shuffled layout, pending choices, Radar records and transcript.
- **Pocket** uses `private, arena, seat` for seats zero through five. Each account combines that player's intel and action receipt. The sole wallet member has read access. Scoped session signing does not grant membership or withdrawal rights.

Private accounts exist only on the rollup. The sponsor's extra 400,000 lamports cover ephemeral rent independently of deposits. Public Arena allocates 6,144 bytes, the private board 4,608 bytes and each pocket 128 bytes. Replay uses at most 18 × 165 bytes for turns. Public outcomes use 38 bytes per turn. The deployed instruction interfaces are in [the Anchor IDL](../packages/sdk/src/idl.json).

## Randomness and trust

The Oracle callback requires a scoped signer for this program, the correct match PDA, a pending request and an unexpired deadline. Each commitment hashes the domain, version, vault address, player public key and a fresh 32-byte secret. The board derives from the version, vault, authenticated VRF bytes and all secrets in canonical seat order. A SHA-256 counter stream drives rejection-sampled Fisher–Yates. A domain-separated hash of the seed salts the board commitment. Every permission must be active before secrets can be submitted.

The trust model assumes the approved private validator, the integrity of its permission system, the deployed program and at least one unknown secret. The SDK checks TEE integrity, signs an authentication challenge and keeps tokens in memory. Peers can see public lock flags and outcomes. Privacy probes check private account reads, returned transaction instructions and encoded payloads. These checks cannot rule out every side channel, malicious firmware or future service changes.

The terminal disclosure is 192 bytes of seat secrets, 40 bytes of board data, 42 bytes of Radar evidence and a sequence of 165-byte turn records. Each turn holds six 21-byte actions, one automatic-action bitmap and a 38-byte result. The independent verifier reconstructs the board, rankings, movement, waves, Radar, payouts and outstanding withdrawals. It checks the permanent program-owned callback record as the source of VRF bytes. It does not independently prove the oracle cryptography, wall-clock timing or an unrecorded permission violation. Retain the on-chain address and compare the initial commitment when observing a live game.

## Failure recovery

1. Run `pnpm cli status <address>` and restart `pnpm keeper <address>`. Either may use another healthy devnet RPC. Check the transaction signature and current account owner before retrying an ambiguous confirmation. Keeper steps re-read state. The on-chain phase, turn and claim protections reject duplicate mutations.
2. An incomplete lobby expires after 300 seconds. The randomness window lasts 120 seconds after roster lock, followed by 120 seconds of private setup after fulfillment. A setup failure before delegation allows cancellation on the base layer. After delegation, abort expired initialization on the private rollup, commit and undelegate the aborted record, then cancel and claim refunds on Solana.
3. After a board has been committed, a timeout can supply public deterministic actions for missing seats after 30 seconds. Rejoin with the same wallet. Eliminated players retain winnings and may observe. An expired session may be replaced by its owner.
4. If the rollup is unreachable, keep stakes escrowed. Restore service and reconcile the delegated state first. There is deliberately no administrator withdrawal, blind refund or forced champion. An unrecoverable loss of delegated state can strand devnet funds. The ordinary disconnect guarantee assumes a functioning chain, rollup and a caller willing to submit transitions.
5. After the final result returns, run settlement once, let wallets claim their own entitlements, then close when the liability reaches zero. V1 contains no fee recipient or sweep operation.

Implementation references include [MagicBlock permissions](https://docs.magicblock.gg/pages/get-started/use-cases/privacy), [simultaneous moves](https://docs.magicblock.gg/pages/templates/rock-paper-scissors), [VRF](https://docs.magicblock.gg/pages/templates/onchain-dice) and [the MagicBlock examples](https://github.com/magicblock-labs/magicblock-examples).

