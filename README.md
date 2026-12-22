# Wizard Island

A six-player strategy game on a persistent 5 × 4 island. The Solana program and browser Practice share the Rust board resolver. Practice and [Devnet v4](docs/devnet-v4.md) use The Last Curse. Each player starts with two credits and can predict a red in Collapse. Exact final ties share victory. A separate TypeScript verifier replays the settled account data.

**Devnet only.** Only historical rules use the seeded final distance tie. No production network or mainnet ruleset is supported. Use test wallets and devnet SOL only.

[Lyra’s guide](docs/devnet-v4/Lyras-Guide.md) · [Pitch deck](docs/devnet-v4/Wizard-Island.pptx) · [Captioned demo](apps/web/public/pitch/Wizard-Island.mp4) · [Submission and proof](docs/hackathon.md) · [Hosting](docs/hosting.md) · [Release and replay checks](docs/devnet-v4.md)

## Play

Run these commands in `wizard-island/`. The workspace uses pnpm 11.25.0 and was tested with Node 25.5.0. For the browser alone, the compiled practice engine and the client IDL are checked in.

```sh
pnpm install --frozen-lockfile
pnpm web
```

Open the printed local address. Practice deals a fresh island against five bots. The first selection starts the clock. Select a tile, rank any backups and lock in. To try an existing on-chain result without a wallet, choose **Devnet**, **View a completed match**, then **Verify replay**.

With dependencies installed, `cd apps/web && npm run dev` also works. **Last Curse · v4** is the only Devnet game available to create or join. If its configuration cannot be verified, try again later. Earlier match links still open for historical replay and outstanding claims. After a production build, open `/pitch/` for the chapter player, downloadable deck and seven-turn replay.

### The Last Curse in Practice and Devnet v4

1. On your first Practice visit Lyra casts her light in a seven-second 3D scene. Press **Skip intro** or Escape to go straight to the island. **Lyra’s story** on the invitation replays it. In 2D or Reduced motion, replay shows an illustration with the same three captions. The first Practice clock starts with your first choice. The live match runs on the rollup clock. Later rounds have one countdown while the remaining tiles return. No second wait follows it.
2. When intact safe stones are no more numerous than survivors, Collapse starts on the same grid. Move privately within 12 seconds. You can hover over a gap, share a space or stay in place once. Edges are solid. Move two steps only if no ordinary move brings a stone within striking range. During Move you may also predict one intact red for free.
3. Once positions appear, take 18 seconds to choose a stone within two tiles to smash. **Hold** costs one saved credit, skips your attack and cannot be used twice in succession. Collapse gives no new credits. Predictions stay secret until resolution.
4. A broken red hits the closest wizard. Resolve the shortest hit first, then board order, checking survivors after every hit. On equal distance, striking that red protects you against a non-striker. Among those still tied, a correct prediction helps next, followed by the greater increase in distance. If three or more are still alive and tied candidates remain, the closest original Landing position is hit, then the earliest tile in row order. This last rule is provisional.
5. If one red is the only stone left after the strikes, it fires immediately. Two indistinguishable finalists share victory. Individual treasure awards stand, each keeps their stake, and the remaining pot is split equally. A spare lamport goes to the earlier final position in row order, then seat if the two positions coincide.
6. The ending uses each winner’s magic. **Replay ending** and **Turn history** are available from the result. Cinematics and motion preferences apply. [See the design record and gameplay captures](../prepdocs/wizard-island-design/25-guardians/README.md).

**Try both endings** by clicking **Practice → Last curse**. Stay on B2, lock, then smash C3. Both wizards share victory. Try the same moves with C2 selected under **Predict red** before locking the move to win alone.

### Earlier rules

The archived [v3 trial](docs/devnet.md) used portrait order and a first-to-two signal duel in unresolved finals. In Practice, expand **Compare earlier finales** to replay the duel and escape experiments. [v3 design](COLLAPSE-PLAN.md) · [Test cases](docs/collapse-checks.md) · [Previous gallery](../prepdocs/wizard-island-design/23-collapse/index.html).

### Desktop controls

The invitation opens Practice or Devnet. Pick a wizard portrait and choose **Start practice**. Each Landing round offers three spells to every player. Click a spell to read its instructions, then choose **Use power**. Reading a spell is free and leaves the Practice clock alone. You can also lock your pin without buying one.

- **Credits** start at 2 in Practice and Devnet v4. Surviving a Landing earns 1, up to 5. Spend both on your first cast and you must survive another round before casting again. One successful cast per Landing costs 2 credits. The draw rotates between rounds. Radar, Sacrificial Stone and Borrowed Time appear in at most one shared offer per match. In v3 and v4, Hold costs 1 saved credit and Collapse gives no income.
- **Contested tiles** give you 3 seconds to retreat (Q, also the default) or duel (E). A sole defender keeps the tile. Retreating wizards have 5 seconds to click another available tile. The default is their first available backup. If they clash again they must duel.
- **Sword duels** cost zero credits. Each wizard chooses one of five swords in 5 seconds, with keys 1–5 or a click. The weakest available sword plays on timeout. Played swords are spent for the rest of the match. An empty hand gets a reusable wooden sword of power 1. Highest power wins. Only tied leaders automatically draw distinct runes. The highest rune wins. Losers land on remaining ranked backups.
- Click a **name** in the roster to inspect swords and credits. **Turn history** records retreats, swords, rune draws, final positions for displaced players and eliminations.
- Click a **rival portrait** to send your wizard’s one signature spell. The eight-second cooldown is shared across targets. These effects are free and have no effect on the board, duels, credits or rewards. Eliminated players become ghosts and keep the chat and spell controls.
- **Wizard chat** has a 140-character input, quick messages and emoji. Collapse it to keep only short speech bubbles and an unread count. The shield mutes messages and incoming casts from individual players. Settings → Interactions hides chat and turns off portrait spells. Practice messages and replies stay in this tab. Bots respond only when prompted.
- **Devnet v1** uses its original sealed bids and credit rules. Its settlement and replay formats are unchanged.

- Drag to orbit, scroll to zoom, and right-drag or Shift-drag to pan. The camera returns to your chosen view after each cloud flight.
- Use **1** for Adventure (48° elevation and 43° rotation), **2** for Tactical, **3** for Cinematic, or **R** to reset. The same views are in **Settings → Board camera**. Use **Skip intro** to go straight to the first selection.
- The recap shows who fell and why. It advances automatically. The next Practice timer starts once the remaining tiles reassemble. Devnet v2 and later reserve presentation time before the next input clock opens. Devnet v1 retains a compact summary.
- Disable **Cinematics** to skip flights or use **Reduced** motion to shorten the reveal too.
- Use Tab and Enter to select tiles. Escape closes a dialog or clears your selection.
- Open Settings for graphics quality, 2D mode, Lyra’s guidance, motion and sound. Music and effects are off by default.

[Preview Lyra in 3D](../prepdocs/wizard-island-design/17-lyra/index.html), [compare the living portraits](../prepdocs/wizard-island-design/15-living-wizards/index.html) or see the [design changelog](../prepdocs/wizard-island-design/DESIGN-CHANGELOG.md). Desktop and laptop layouts target 1280 × 720 and larger. Mobile is deferred.

### Spells

| Spell | What you do |
| --- | --- |
| Radar | Inspect a 2 × 2 square for at least one remaining red. |
| Reconstruction | Select a broken tile. Learn how many intact edge neighbours share its colour. |
| Stone Whisperer | Check whether one intact tile is grey. |
| Sacrificial Stone | Offer three tiles publicly. An owl discards one privately, preferring a red. None is removed from play. |
| Forbidden Knowledge | See two exact colours. You cannot land on either tile this round, including backups. |
| Moonflower | Plant a 2 × 2 region. Survive to the next turn to learn one remaining green there, if any. |
| False Prophecy | Privately check safety and publish a blessing or curse. Violet claims can be bluffs. An undeclared prophecy defaults to a curse at timeout. |
| Borrowed Time | Lock your provisional pin. If the landing timer expires first, the first legal tile becomes your provisional pin. Once everyone locks, you have ten shared seconds to see non-borrowers’ pins. Choose a tile and press **Seal final pin** to change yours, or let the timer keep the provisional pin. If everyone borrows, all casts are refunded and the window is skipped. |

Turquoise marks verified clues, gold marks treasure and violet shows player claims. No new spells are drawn during Collapse. Credits have no cash value.

### Live chat

All participants must open the same game host and match. Run `npm run build` then `npm start` inside `apps/web` to serve the production build and chat together at `http://127.0.0.1:4173`. The production server, Vite development server and Vite preview all include a same-origin relay at `/island-chat`. Separate local servers do not share rooms. A static copy of `dist/` needs a server mounting the POST handler from `apps/web/server/relay.ts` at that path. Use a single server process per room and HTTPS for any shared deployment.

Select **Join match chat** to sign a one-time chat message. This uses the connected player's wallet and does not send a transaction. The relay checks membership against the match Vault on Devnet. Only the six players, including eliminated players, can participate. Unseated viewers can watch the board. Gameplay, verification and settlement work independently of chat.

The relay holds the last 60 events in memory. The UI displays up to 50 messages. A session expires after two hours. A room expires two hours after its last successful join, and restarting the server clears all rooms. The relay can read messages, so keep private information out of chat. Chat history is excluded from the match replay.

### Devnet

For a live game, connect Phantom or Solflare set to devnet. Create a match, copy the match link and join with six different wallets. The creator can play or organize. Each player joins separately. Creating a match pays account rent. Joining deposits 0.01 devnet SOL. Keep the same browser through private setup because the committed secret is stored locally. Quick signing creates a temporary, revocable key for this match. The wallet still signs the secret, session authorization and claims.

Run a keeper for convenient live play. The match address is the Vault PDA printed by the CLI or included after the hash in the match link. In the absence of a keeper the wallet UI offers the next permissionless transition.

```sh
pnpm keeper <match-address>
```

## Run six wallets from the CLI

The default sponsor is `~/.config/solana/id.json`. Override it with `WIZARD_WALLET`. Use a funded devnet test keypair. The sponsor pays account rent, setup costs and transaction fees and funds the test seats. The six separate keypairs in `.wallets/` each sign their own deposit, private actions and claim. The fee payer can spend devnet SOL. The command checks the cluster genesis hash before sending.

```sh
pnpm cli demo-v4
pnpm cli status <match-address>
pnpm cli verify <match-address>
```

If interrupted, resume with `pnpm cli demo-v4 <match-address>` using the same wallet directory. The last created address is in `.wallets/latest`. The default RPC is MagicBlock's devnet endpoint. Set `DEVNET_RPC=https://api.devnet.solana.com` for an alternate connection. Never share wallet files, live secrets, signed tokens or deployment keypairs.

`pnpm cli demo`, `pnpm cli create` and `pnpm cli refund-demo` all use v4. The following independent runs exercise other live scenarios. A fresh VRF result is requested for each match. Random boards can produce different outcomes.

```sh
KEEPER_TEST=1 OFFLINE_SEAT=5 pnpm cli demo-v4
SESSION_TEST=1 GROUP_BOTS=1 KEEPER_TEST=1 pnpm cli demo-v4
pnpm cli refund-demo-v4
```

The offline variant omits the selected seat's opening move. The refund variant deliberately lets private setup expire and waits for the public game account to return before recovering stakes.

## Independent player commands

Each terminal uses its own `WIZARD_WALLET`. Run one keeper alongside the players. Issue each action only during its eligible window. Tiles accept either A1–E4 or 0–19 in row-major order.

```sh
pnpm cli create-v4
pnpm cli join <match-address>
pnpm cli status <match-address>
pnpm cli reveal <match-address>
pnpm cli spell <match-address> "Stone Whisperer" B2
pnpm cli pin <match-address> C4 B3 A1
pnpm cli respond <match-address> duel
pnpm cli respond <match-address> 5
pnpm cli move <match-address> E1 A1
pnpm cli smash <match-address> D1
pnpm cli smash <match-address> hold
pnpm cli tick <match-address>
pnpm cli claim <match-address>
pnpm cli refund <match-address>
```

Use `move` with a destination and an optional suspected red. After positions are revealed, choose one `smash` command, either a legal tile or `hold`.

`reveal` sends the join secret through the authenticated private rollup after all seven permissions are active. A player can reconnect with the original keypair and inspect their seat, lock status, current private action, spell receipt and prior clues. Use `declare <match-address> bless` or `curse` after False Prophecy. Use `respond <match-address> B3` for a replacement or extra pin. A lost pregame secret cannot be recreated. After a setup timeout the correct path is a refund.

## Build and test

The tested toolchain uses Anchor CLI and Anchor Rust 1.0.2, Solana CLI 4.3.0, cargo-build-sbf 4.4.0 with platform tools v1.57, Rust 1.96, MagicBlock Rust SDK 0.16.2, MagicBlock TS SDK 0.14.3 and Anchor TS 0.32.1. Use the checked-in lockfiles. The Anchor macros must match the Rust runtime.

```sh
rustup target add wasm32-unknown-unknown
pnpm build
bash scripts/build-v4.sh
pnpm build:web
V4_RELEASE=1 pnpm test:all
pnpm local-validator
```

- `bash scripts/build-v4.sh` builds v4 twice, targeting SBF v3 for Devnet and v0 for the emulator. `V4_RELEASE=1` exercises the separately addressed v4 program in the VM tests.
- `pnpm build` compiles both the devnet SBF v3 program and the LiteSVM v0 binary from the same source. It rejects drift from the client IDL.
- `pnpm build:web` recompiles practice to WebAssembly and produces `apps/web/dist`.
- `pnpm test:all` runs Rust tests, TypeScript checks, the independent verifier, LiteSVM, browser engine tests and recorded devnet acceptance cases. LiteSVM injects the external VRF, permission and delegation boundary in the host harness. The deployed program contains no fixture instructions.
- `pnpm local-validator` starts an isolated validator on loopback port 18999, checks six v2 deposits, the locked roster and duplicate rejection and stops the validator.
- `pnpm evidence <match-address> ...` downloads only fully claimed, closed public account records, verifies the match or refund and saves regression fixtures. Devnet history may be reset. The fixture tests continue to work offline.

## Desktop regression tests

From the workspace root inside `wizard-island`, use an installed Chrome executable or Playwright's Chromium browser. For example, on macOS run

```sh
CHROMIUM_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" pnpm --filter @wizard-island/web test:desktop
```

The desktop tests launch a loopback Vite server on port 5198. The replay test serves recorded public accounts locally. The deterministic Practice test applies its seed and clock changes only within a test browser context.

## Developer references

- [Mechanics, trust model and recovery](docs/protocol.md)
- [v4 release](docs/devnet-v4.md) and [earlier deployment evidence](docs/devnet.md)
- [Rust engine](crates/game-engine/src/lib.rs), [Anchor handlers](programs/wizard-island/src/lib.rs), [PDA constraints](programs/wizard-island/src/accounts_data.rs) and [transition checks](programs/wizard-island/src/transitions.rs)
- [SDK](packages/sdk/src/index.ts), [replay verifier](packages/verifier/src/index.ts), [CLI](apps/cli/src/index.ts), [keeper](apps/keeper/src/index.ts) and [game UI](apps/web/src/Game.tsx)
- [CI workflow](../.github/workflows/wizard-island.yml)

