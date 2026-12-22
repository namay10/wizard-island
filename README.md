# LastCurse

A six-player game of deduction, bluffing and survival on a floating island. Lyra needs your help to break an ancient curse. Seek treasure, read your rivals and survive the final curse to become the island’s guardian.

[Play LastCurse](https://wizard-island.vercel.app) · [Pitch and demo](https://wizard-island.vercel.app/pitch/)

## How to play

The island has **20 stones in a 5 × 4 grid**, including **five hidden red curses**. Choose Practice to play against bots, or join a six-player Devnet match. Each Devnet player deposits **0.01 test SOL**. Desktop and laptop screens are recommended.

Each normal round:

1. Use a clue or bluff to decide where to land.
2. Pick a stone, rank backup choices and lock your pin.
3. Resolve any contested stones, then reveal the landings.

**Grey is safe. Green awards treasure. Red eliminates you.** Revealed stones leave play, so the island shrinks while your knowledge grows. Eliminated players can still chat and watch.

## Contested stones

If players choose the same stone, they have **three seconds to retreat or duel**. Retreating players choose another available stone. If they clash again, they duel.

Duels cost no credits. Each player chooses a sword; the strongest wins the stone. Tied leaders draw distinct runes, with the highest winning. Played swords are spent for the match; an empty hand receives a reusable weak wooden sword. Losers land on available backups.

## Credits and powers

Start with **two credits**. Surviving a normal round earns one more, up to five. Each round offers three powers; you may use **one for two credits**, or save your credits. Credits have no cash value.

| Power | Effect |
| --- | --- |
| Radar | Check whether a 2 × 2 region contains a red stone. |
| Stone Whisperer | Ask whether one stone is grey. |
| Sacrificial Stone | Offer three stones; an owl privately rules out one, preferring red. |
| Forbidden Knowledge | See two colours, but avoid both stones that round. |
| Moonflower | Plant a region; survive to learn a remaining green there next round, if any. |
| Reconstruction | Ask a broken stone how many intact edge neighbours share its colour. |
| False Prophecy | Privately check safety, then publish a blessing or curse that may be a bluff. |
| Borrowed Time | Gain ten extra seconds to reconsider your pin after seeing non-borrowers’ pins. |

**Turquoise** identifies verified clues, **violet** identifies player claims, and **gold** identifies treasure. Chat, reactions and portrait attacks add personality; visual attacks do not affect gameplay.

## Collapse and the final curse

When safe stones are no more numerous than surviving wizards, the game becomes **Move → Reveal → Smash → Detonate**. Red stones become weapons.

- Move on the same grid and optionally predict a red stone in secret. The board has solid borders.
- After positions appear, choose a stone within striking range to smash. Holding costs one saved credit and cannot be used twice consecutively. Collapse grants no new credits or powers.
- An exploding red targets the closest wizard. Distance ties favour a wizard who struck that red, then one who predicted it correctly, then one who moved farther away from it. Blasts resolve sequentially, checking the remaining survivors.
- Unresolved ties with three or more survivors use original landing proximity, then board order.
- When only the final red remains, it explodes immediately. The last survivor wins. If the final two remain indistinguishable under the tie rules, they share victory and split the remaining pot; earlier treasure awards stand.

The winner’s elemental magic restores Lyra’s island. Shared winners restore it together. This ending is a cosmetic reward, requiring no saved credits or powers.

## Devnet play

Connect a Devnet wallet and invite five other players using the match link. Keep the same browser through setup. Solana holds the deposits and settles payouts; MagicBlock supplies randomness and a private Ephemeral Rollup for hidden gameplay. After settlement, anyone can inspect the replay and verify the result without connecting a wallet.

This is a **Devnet game using test SOL**.
