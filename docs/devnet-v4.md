# The Last Curse on Solana Devnet

**22 December 2026** · [Hackathon demo](../apps/web/public/pitch/Wizard-Island.mp4) · [Submission details](hackathon.md) · [Hosting](hosting.md) · [Watch Voyage](../../prepdocs/wizard-island-design/27-devnet/voyage.webm) · [All recordings](../../prepdocs/wizard-island-design/27-devnet/README.md) · [Lyra’s guide](devnet-v4/Lyras-Guide.md) · [Pitch deck](devnet-v4/Wizard-Island.pptx)

The v4 program is live on Devnet. Four matches settled **0.24 test SOL**. An expired setup returned another **0.06 test SOL**. Each of the five vaults closed with all six seats claimed and zero outstanding liability. Fees and account rent are separate.

The production web build and chat relay were tested on loopback. Public web hosting and an always-on keeper are still outstanding. Use test wallets only.

## Release identity

| Item | Verified value |
| --- | --- |
| Program | [73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un](https://explorer.solana.com/address/73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un?cluster=devnet) |
| Configuration | [6L1g9zUr1DaTciygtAZv5V3PMYoTKwpup29jHBenmkSt](https://explorer.solana.com/address/6L1g9zUr1DaTciygtAZv5V3PMYoTKwpup29jHBenmkSt?cluster=devnet) |
| Transactions | [Deploy](https://explorer.solana.com/tx/5SMGUUwFHWhxf9i1fmpNACvUuvgey2wc8KHXRCLh5hYPXyxyyYuc2Vo1vCgeR2fY9QZf9q4FYFAHjQWapaXjTMXx?cluster=devnet) · [Initialize config](https://explorer.solana.com/tx/3muLvCfT7bLtdACVPoXmeaS8M6Jqi51GE6RKMD2NvFRCq38wHk9LWDKRyZ533LuorfzqM6nTy4md9EpdCDYmqHS6?cluster=devnet) |
| Rules | Version 4, six seats, 10,000,000 lamports each, `demo_ties=false` |
| Downloaded program | 428,088 bytes, identical to the tested Devnet build |
| SHA-256 | `6acf7f097b3e998a59fa4da58887813dd490cc7f11aeb8d7322468a21d2d40c4` |

New matches use v4 exclusively. [Older links](devnet.md) remain available for replays and outstanding claims. The [deployment script](../scripts/deploy-v4.sh) checks Devnet, program identity and the tested hash. It refuses an occupied address. **Do not redeploy to start a game.**

## What the wallets received

Each entry is one seat in order, measured in units of **0.01 test SOL**. A zero denotes a completed zero-value claim. Permanent records remain readable after close.

| Vault | Turns | Seats 1–6 | Evidence |
| --- | ---: | --- | --- |
| [Hackathon](https://explorer.solana.com/address/DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my?cluster=devnet) | 7 | 0, 0, 6, 0, 0, 0 | [Accounts](../tests/fixtures/DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my.json) · [Create](https://explorer.solana.com/tx/5DPkQVyrDsxRnpVRWAnDvm47Pbp15jc8RoiDdEWqA3dqYQRi3Jw4UoYmiBEiFw7t3dtJGQNZougBPNjy6jrcHMq1?cluster=devnet) · [Delegate](https://explorer.solana.com/tx/5nuZfZQwtrWHD62MZnW4xW8bRJAQ3HU1X8XaUSjWw1pKCPBxF1Xb7jEB9LY78xBKjKBtFncZZv1icwt9xTn4AHmU?cluster=devnet) · [Settle](https://explorer.solana.com/tx/3TT7y9PHzy8hGKFHwyg4VPDmH8wjFnQwoM71x7GrhGURTn81oVNRCTbppadpNsMNHp4v5xUfm4eTeY7XR7HFw2vC?cluster=devnet) · [Close](https://explorer.solana.com/tx/2CekDKcPKu4oxzKcMighXu3XzgzfWABif3AAT7T2Rf8deEPiM7iwuZB6RivuGRfgxXHwmYr3YGoDwyySdazSaLpd?cluster=devnet) |
| [Voyage](https://explorer.solana.com/address/Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm?cluster=devnet) | 5 | 0, 0, 4, 0, 0, 2 | [Accounts](../tests/fixtures/Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm.json) · [Create](https://explorer.solana.com/tx/3t8pXGCsXP6gTBgBhddVvKQKnyEXTWKhydidhUgQo9DGoSmeP784uPDZE8vBRxqCg7SwEepc2Df7YFAFzh9nvN7?cluster=devnet) · [Settle](https://explorer.solana.com/tx/2Y7sTR4XZ5Tbb7nFrXPnNqBbxSQA4BdRgazWYwxnZZ17kZJhgynDfSpvWHd6BAhvdEyG4rpVLU5vb7FynwvtE6JV?cluster=devnet) · [Close](https://explorer.solana.com/tx/4g4ddf51zy7G5uHEzTqT6KV5U4QsXd8uuXTDHFmgFfEQcgUNTVaV6truhru7yFDqnWTRNxbferY7TG61R2phvnKt?cluster=devnet) |
| [Crossing](https://explorer.solana.com/address/BftUHC82NTWMFpvRgiBWGXthAJshJi1HFojZLoPSwZYi?cluster=devnet) | 4 | 0, 0, 1, 0, 2, 3 | [Accounts](../tests/fixtures/BftUHC82NTWMFpvRgiBWGXthAJshJi1HFojZLoPSwZYi.json) · [Create](https://explorer.solana.com/tx/53pS5WJmXsBFa9KBppewDZFLScWJZnDHS74sJ8UDXb6Vq8MpoJPfFC21CNwoFXtYMAr996fKwSw4bg8QLoeNSqqP?cluster=devnet) · [Settle](https://explorer.solana.com/tx/nZbuKtrBs4wfcHFfcaA1nNYzy3jq7BeKRsb4cSohs8hvaLk8jbNeJZiQuVLbm1wPGak4FJD9fASQ6vYGGzi7w5j?cluster=devnet) · [Close](https://explorer.solana.com/tx/64rHfB9Vz6bqWDMxGhrokfF82GAFTpVZitNUQ2XvsCsWAfYB2Q4Ujxtu4FN2xPqWeiqenEbuC4fsSbUqDuwRX9kx?cluster=devnet) |
| [Missed pin](https://explorer.solana.com/address/GwdSxDFvZCJ7Jo6N89o3GWBPcm24jLhL2crnrWYHZsaU?cluster=devnet) | 5 | 0, 0, 0, 6, 0, 0 | [Accounts](../tests/fixtures/GwdSxDFvZCJ7Jo6N89o3GWBPcm24jLhL2crnrWYHZsaU.json) · [Create](https://explorer.solana.com/tx/3wgosaGbA49miAdrRxHA2xRAGQWJtV79CRP9erxFAqh4K57so7cxrm88LyRU6bZ99NSL4wAesN5ktwmS3j3yt941?cluster=devnet) · [Settle](https://explorer.solana.com/tx/478iUCzmR1SL7Ygx559chMWrksJjpi951bdM2LL6Y2N7zwZNnTtg8VzrpmxquhNRWEFfA1kdNTGo4xFJkyesRv5s?cluster=devnet) · [Close](https://explorer.solana.com/tx/sHxPwQ4y2gLJ6TYnbZ9LxJDwfJhHjUdhCysXRaKcnsUCdGtC5L4UbwjBjUdvjkU9XZrQAWqvekoLZxF1epZiu49?cluster=devnet) |
| [Expired setup](https://explorer.solana.com/address/8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3?cluster=devnet) | 0 | 1, 1, 1, 1, 1, 1 | [Accounts](../tests/fixtures/8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3.json) · [Create](https://explorer.solana.com/tx/3uiGBACZBadGMtEitc7kGPd5uaXkhGYw7vL6aGu6Pf8fcTrZABbp7sQpJ1t3L1yZ7AfNcnS7NBg4bFyXh11Nxe9Z?cluster=devnet) · [Release](https://explorer.solana.com/tx/4cGC2dfxNReLcDcVyZaYMpCfskWNKdiWmMimhLVNEnvWZoi5vwPjt1tqRhQjZctqUo5sd9zxmGTstgXu8QN35RGW?cluster=devnet) · [Close](https://explorer.solana.com/tx/yPfXPLDDdw4A8ndQicvowR8hJW4B8yMJ3uryL7MresCzCXGUwSMAbyysrPY4LLHrDDLS14bC8w5xptdenU9pDq6?cluster=devnet) |

In the [hackathon match](http://127.0.0.1:4173/#DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my), both finalists ended on B4, three tiles from E4. Sage correctly predicted the final curse. The verifier reproduced all seven turns and the 0.06 test SOL payout. [Watch by chapter locally](http://127.0.0.1:4173/pitch/).

On **Voyage**, two Excaliburs met at B2. Rune two won. The losing wizard’s backup was D2, a red. The later retreat from B4 to C4 eliminated the sixth seat, which kept the treasure from A2 and A4. The third seat won 0.04 test SOL and the sixth kept 0.02. **Missed pin** deliberately withheld seat six’s first choice. The keeper advanced it after the deadline. **Expired setup** let private setup expire before play, returned the arena and refunded each depositor.

## Watch or verify

From the `wizard-island` directory, install the locked workspace including development dependencies. The web server uses `tsx` and the checked-in Practice build.

```sh
pnpm install --frozen-lockfile
cd apps/web
npm run build
npm start
```

[Open Voyage locally](http://127.0.0.1:4173/#Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm), select **Watch match** if prompted, then **Verify replay** and **Turn history**. A spectator needs no wallet. [Open the refund record](http://127.0.0.1:4173/#8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3) to check the six receipts and return to Devnet.

In another terminal at the project root, the first command checks the saved account data offline. The second reads Voyage from Devnet. The last refreshes the five public fixtures, which may eventually become unavailable if Devnet resets.

```sh
node --import tsx --test tests/integration/devnet-v4.test.ts
npm run cli -- verify Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm
npm run evidence -- \
  DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my \
  Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm \
  BftUHC82NTWMFpvRgiBWGXthAJshJi1HFojZLoPSwZYi \
  GwdSxDFvZCJ7Jo6N89o3GWBPcm24jLhL2crnrWYHZsaU \
  8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3
```

## Run a new game

1. Start the web server. For remote players, put one process behind HTTPS, forward both the game and `/island-chat` to it and share the same origin. The server defaults to `127.0.0.1:4173` and accepts `HOST` and `PORT`. Restart after building. A restart clears chat.
2. Select **Multiplayer · Devnet**. The only release is **Last Curse · v4**. Create a match and share its link. Each of six distinct Devnet wallets joins and deposits 0.01 test SOL. A host who wants a seat must join too. Keep the same browser profile for private setup.
3. Run `npm run keeper -- MATCH_ADDRESS` from the project root with a funded Devnet fee payer. Replace `MATCH_ADDRESS` with the vault after the link’s hash. Each player must still submit their match secret, make decisions and claim. The keeper handles public transitions. Players can also advance a ready stage from the UI.
4. Follow [Lyra’s instructions](devnet-v4/Lyras-Guide.md) through the reveal, return to Solana, settlement and claims. Check the vault before closing and verify the replay.

To repeat the automated scenarios, run **one command per new match**. They spend test SOL. The default sponsor is `~/.config/solana/id.json`. Set `WIZARD_WALLET` to select a dedicated Devnet keypair.

```sh
SESSION_TEST=1 KEEPER_TEST=1 GROUP_BOTS=1 npm run cli -- demo-v4
SESSION_TEST=1 KEEPER_TEST=1 GROUP_BOTS=1 OFFLINE_SEAT=5 npm run cli -- demo-v4
npm run cli -- refund-demo-v4
```

If a run stops, inspect `npm run cli -- status MATCH_ADDRESS` and append that address to the original demo command with the same wallet directory. Before repeating an uncertain create, check the transaction and whether the vault exists. The client retries identical signed bytes on Solana when the signature is still missing. It does not resend private gameplay this way. Never share the wallet directory, live seeds, session tokens or raw logs.

## Verification and limits

- The automated wallets executed deposits, roster lock, randomness, private setup, seed submissions, timed play, reveal, return, reconciliation, claims and closure. The trials included access checks, temporary signing and reconnection. The independent verifier reproduced all 21 turns and gross payouts from the returned public records.
- The production browser verified both Voyage and the hackathon match, rendered the expired setup and authenticated two seated test wallets with the chat relay. Browser signatures used a test provider. A human six-player session with installed Phantom or Solflare extensions remains untested.
- Three live games finished in Landing. The seven-turn game reached Collapse and ended on a correct prediction. The v4 emulator ran 26 six-wallet games covering solo and shared endings. In a separate sample of 2,048 Practice timeout games, 1,326 reached Collapse and 48 shared victory. These counts describe the test inputs, not expected player odds.
- All 127 tests passed, covering 35 Rust tests, 46 integration tests and 46 [desktop browser tests](../apps/web/tests). TypeScript, Rust formatting, the production web build and binary comparison passed. See [build and test commands](../README.md#build-and-test).
- The Solana vault holds the deposits. MagicBlock’s private rollup processes the delegated arena and private choices. The match disclosure makes the board, match secrets and actions public at the end. Replay checks use the recorded randomness and cannot establish operator integrity or timing independently. If the rollup cannot return the arena, resolve that outage before settlement. An expired setup refund still needs the returned state after delegation.

