# Hackathon submission

## Description

Would you fight for a stone that could kill you? Six wizards hunt treasure on a floating island with 20 stones and five hidden curses. Spend scarce credits on clues, bluff in chat or duel for a contested stone. When the island starts to collapse, the red stones you avoided become weapons. One correct prediction can decide the match.

Solana Devnet holds the six deposits and settles the result. MagicBlock’s private Ephemeral Rollup keeps the board and pending moves hidden during play. After the reveal, anyone can replay the decisions and check the payouts without connecting a wallet.

## Categories

Choose **Games**, **Privacy** and **Social**, in that order. Privacy covers hidden gameplay. Chat is visible to the relay, and the match record becomes public at the end.

## Pitch & Demo

Use the public address of **/pitch/** on the deployed site. The page includes the film, seven chapter buttons, the deck, captions, a playable game and a link to the recorded match. Open the page in a signed-out browser before submitting. The local link only works on the development machine.

- [Preview the page locally](http://127.0.0.1:4173/pitch/) · [Hosting instructions](hosting.md)
- [Captioned MP4](../apps/web/public/pitch/Wizard-Island.mp4) · [SRT](../apps/web/public/pitch/Wizard-Island.srt) · [PowerPoint](devnet-v4/Wizard-Island.pptx)

If the form requires a video host, upload the MP4 there and use its public watch URL. Captions are already visible in the video. The separate SRT is available for accessibility. Choose the final project name and add your website and accessible repository links separately.

## Explorer link

Paste this transaction in the integration proof field. It delegates the recorded match’s arena to MagicBlock on Solana Devnet.

```text
https://explorer.solana.com/tx/5nuZfZQwtrWHD62MZnW4xW8bRJAQ3HU1X8XaUSjWw1pKCPBxF1Xb7jEB9LY78xBKjKBtFncZZv1icwt9xTn4AHmU?cluster=devnet
```

## On-chain addresses

If there is only one slot, paste the v4 program ID.

```text
73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un
```

| Additional public accounts | Devnet address |
| --- | --- |
| v4 configuration | `6L1g9zUr1DaTciygtAZv5V3PMYoTKwpup29jHBenmkSt` |
| Recorded match vault | `DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my` |

## What the judges can verify

At **0:24**, the owl rules out B2. We choose C2, tie Rowan with Excalibur and lose on runes. Our backup C3 is green, but the pot is empty. At **1:43**, Sage and Zephyr stand together on B4. The last curse erupts three tiles away. Sage predicted E4. Zephyr marked D4. That single choice saves Sage.

Six automated test wallets played the seven-turn Devnet match. One seat played through the browser. The film cuts waiting time, adds music and captions, and labels the Practice sequence at **0:52** showing the other seven powers. It returns to Devnet at **1:22**. The deck’s five-turn Voyage example is an earlier match.

[Vault](https://explorer.solana.com/address/DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my?cluster=devnet) · [Create](https://explorer.solana.com/tx/5DPkQVyrDsxRnpVRWAnDvm47Pbp15jc8RoiDdEWqA3dqYQRi3Jw4UoYmiBEiFw7t3dtJGQNZougBPNjy6jrcHMq1?cluster=devnet) · [Request randomness](https://explorer.solana.com/tx/3f54tqDPD9BQhKiuBnw7vCmAm2PVtZTJNN5TpveeVhsVhxyMg49FMhNtsb7cUDbUyZHAHeP8ZriLACvbEjeroyHj?cluster=devnet) · [Delegate](https://explorer.solana.com/tx/5nuZfZQwtrWHD62MZnW4xW8bRJAQ3HU1X8XaUSjWw1pKCPBxF1Xb7jEB9LY78xBKjKBtFncZZv1icwt9xTn4AHmU?cluster=devnet) · [Settle](https://explorer.solana.com/tx/3TT7y9PHzy8hGKFHwyg4VPDmH8wjFnQwoM71x7GrhGURTn81oVNRCTbppadpNsMNHp4v5xUfm4eTeY7XR7HFw2vC?cluster=devnet) · [Winner’s claim](https://explorer.solana.com/tx/349rEDRy32wJ6o5s1k7jUyrm86e1Z8hGYuMC8nfy3M6B19aW3cLm2t6VUCkMNKMuJirp6fD46Cuj1z1hBDHTFPYS?cluster=devnet) · [Close](https://explorer.solana.com/tx/2CekDKcPKu4oxzKcMighXu3XzgzfWABif3AAT7T2Rf8deEPiM7iwuZB6RivuGRfgxXHwmYr3YGoDwyySdazSaLpd?cluster=devnet)

Sage received **0.06 test SOL** including the original stake, before fees. All six claims cleared. Open [the recorded game locally](http://127.0.0.1:4173/#DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my) and select **Watch match → Verify replay**. The [public account fixture](../tests/fixtures/DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my.json) also supports offline verification with `node --import tsx --test tests/integration/devnet-v4.test.ts` from the project root.
