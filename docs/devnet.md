# Wizard Island on Solana Devnet

Desktop release, 21 December 2026. Use Devnet test wallets only.

The [v2 program](https://explorer.solana.com/address/22MbfTzAfm39JFeTzwWiCCC2dH9Dg59dFeu9hePVcQnL?cluster=devnet) is a separate deployment. The [deployment transaction](https://explorer.solana.com/tx/3uRBqMWYpcVnphc9U4UusjmaGsZycCifihvAvqDEdpVue4nV3g798iQVRfKzvNjQXKbM1hiU7ZgjXJrswaxm1rHd?cluster=devnet) installed the SBF v3 build. Downloading that program and comparing it byte for byte with the local build succeeded. The [v1 program](https://explorer.solana.com/address/66EmNgjmUQfFXUcrygHDKehHVfUpGnQXK4fMk7wveFzF?cluster=devnet) and its settled records remain available. The client derives accounts from the owner of the selected vault and dispatches replay by the recorded version.

## Local balance change

The local Practice build and newly initialized boards in the updated v2 source start each wizard with 2 credits. The deployed build described here and its existing replays start with 3. Spell costs, survival income and the cap are unchanged.

New v2 boards write a single opening balance byte (2) before the first turn in private history. That puts the first disclosed turn at offset 233. Existing boards continue at offset 232. The verifier checks the length and the balance marker before replaying either ledger. The public turn view, private receipt, 220-byte turn records and v1 layout stay unchanged.

## Six-wallet acceptance

Each run used six local test keypairs, six separate deposits, a fresh VRF result and a delegated MagicBlock private arena. The two fixtures contain only closed, publicly disclosed Vault and Arena accounts. Each match paid out 60,000,000 lamports in total. Every seat claimed, including zero entitlements. Both closed with zero liability.

| Match | Coverage | Gross payouts in Devnet SOL |
| --- | --- | --- |
| [Four turns](https://explorer.solana.com/address/9NZp31WVCmQN4QfRWh3wc4mTgNfzsbBzzjrvh7eMrkt7?cluster=devnet) · [fixture](../tests/fixtures/9NZp31WVCmQN4QfRWh3wc4mTgNfzsbBzzjrvh7eMrkt7.json) | Quick signing, five Excaliburs, retreat, rune tie, Borrowed Time, automatic settlement checks | Seat 0 received 0.055 and seat 1 received 0.005 |
| [Five turns](https://explorer.solana.com/address/D2NZhpwoscL9e9Le1M3PPnCTor4yntzhEoZYTf2wREwQ?cluster=devnet) · [fixture](../tests/fixtures/D2NZhpwoscL9e9Le1M3PPnCTor4yntzhEoZYTf2wREwQ.json) | Seat 5 offline in round one, fresh private reconnect, keeper progression, mid-duel process restart and timeout | Seat 2 received 0.02 and seat 3 received 0.04 |

Together the two live records include successful casts of all eight powers. Both games ended in Landing. Local VM and browser scenarios exercise Collapse. In the second run a sword submission missed the program clock. After handling that explicit preflight rejection, the driver resumed the same match and the keeper advanced it. A network interruption can still cost a timed choice. The driver avoids resending an uncertain transaction.

Peer checks probed access to seat 0's private pocket, the board, the corresponding base-layer accounts and the encoded seed and ranking transactions. The owner could read the receipt. A new authenticated connection recovered the same cast result, primary and backups. These checks cover the endpoints and scenarios exercised. They do not prove service security or establish latency on six different machines.

## How the private rollup works

1. Solana holds the vault, six stakes, roster, commitments and VRF callback. Only the public arena delegates to the configured private validator. Each of the six wallets signs its own private seed submission after all seven permissions are installed.
2. Inside the rollup the program keeps the board, pending inputs and transcript in a private account. Each wallet can read its own pocket. Scoped session keys can sign gameplay actions for one seat for up to 660 seconds. Membership and withdrawal rights remain with the wallet.
3. The public arena exposes the shared draw, turn, step, lock flags, spent sword inventory, public offerings and signed claims. Locked pins and backups stay private during normal selection. Only borrowers receive non-borrowers’ primary pins during the extension. Contested primaries and subsequent claims become public at the corresponding decisions.
4. The keeper runs permissionless transitions as soon as all required seats act or the deadline passes. The program validates the step, turn, signer and clock. A stale advance cannot skip a decision. In the browser a wallet can also advance the match manually. Run a keeper for unattended progression.
5. After victory, the final disclosure publishes the secrets, layout and resolved transcript. The arena commits back to Solana for reconciliation and wallet claims. An independent TypeScript implementation checks the board, deals, powers, duel assignments, waves, public outcomes, credit ledger and liabilities. It cannot establish when a client received an update or independently attest the VRF service.

## Version 2 timing and evidence

The first turn reserves four seconds for arrival, then allows 30 seconds to lock. A later turn reserves 16 seconds before input, or 20 after a sword draw. The client fits reveal, recap and flight into the remaining presentation time. Returning mid-turn restores the authoritative deadline. Each extra window has its own deadline. A disconnected wizard defaults to the original pin during Borrowed Time, retreat on a challenge, the first legal backup on replacement and the weakest available sword on a draw.

| Storage | Layout |
| --- | --- |
| Arena | 8,704 bytes allocated. A 125-byte public state includes the original 76-byte state, current step and masks, three offers, six hands, public signals, primaries, claims and retreat mask. Each public result is 38 bytes plus 24 duel bytes. |
| SecretBoard | 5,632 bytes allocated. Stores the pending match, committed layout, secrets and completed records. |
| Pocket | 192 bytes allocated. The 54-byte personal receipt includes the active cast, bloom, visible pins, knowledge and ranked choices. |
| Disclosure | 232 bytes of seed and layout evidence followed by 220 bytes per resolved turn. Each record includes rankings, spells, extra pins, decisions, replacements, swords, automatic mask, shared offer and duel outcome. |

The [v1 protocol](protocol.md) describes historical sealed bidding and the original data layout. V2 keeps the same escrow, underlying board, settlement, setup recovery and two deferred Collapse behaviours. Repeated unanimous Holds can regenerate credit and reach the 18-turn limit. Equal distances still use DemoTie. This remains a Devnet build.

## Reproduce

Run from the repository root. The first group verifies existing records. The second creates a fresh game and spends test funds on rent, fees and deposits.

```sh
npm run cli -- verify 9NZp31WVCmQN4QfRWh3wc4mTgNfzsbBzzjrvh7eMrkt7
npm run cli -- verify D2NZhpwoscL9e9Le1M3PPnCTor4yntzhEoZYTf2wREwQ
npm test
```

```sh
SESSION_TEST=1 npm run cli -- demo-v2
KEEPER_TEST=1 OFFLINE_SEAT=5 npm run cli -- demo-v2
```

For recovery, append the existing vault address to the same demo command. Keep the original wallet directory. For human matches run `npm run keeper -- <vault-address>` on a trusted host. The keeper uses the selected fee payer. No always-on service is provisioned by this repository. The chat relay is a separate, same-origin web service.

Only the program maintainer needs `bash scripts/deploy-v2.sh`. Build and test first. The script checks the cluster, the pinned address and IDL, uses the ignored v2 program and buffer keypairs and compares the downloaded program with the local artifact.
