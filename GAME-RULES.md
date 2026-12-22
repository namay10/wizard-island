# Wizard Island

Six wizards compete to be the last one standing on a shrinking island. Each round, you can cast a spell for clues, choose where to land and decide whether to fight for a contested tile. **Even a tile that saves you disappears after you land on it.**

## The island

The board has 20 tiles arranged in 5 columns and 4 rows. Their colours are shuffled once at the start of the match and stay hidden until revealed.

| Tile | Count | What happens when you land |
| --- | ---: | --- |
| Grey | 11 | You survive. |
| Green | 4 | You survive and share the prize pool with anyone else who lands on green that round. |
| Red | 5 | You are eliminated. Your stake goes into the prize pool. |

## How a Landing round works

1. **Choose a tile.** You have 30 seconds to place your pin in secret. Rank backup tiles in case another wizard wins your first choice.
2. **Settle any contests.** Wizards who picked the same tile have 3 seconds to retreat or duel. Retreating gives you 5 seconds to choose another available tile. If only one wizard defends the original tile, they keep it.
3. **Reveal the colours.** Once every wizard has a different tile, the occupied tiles reveal their colours and disappear. Eliminated wizards can stay and watch as ghosts.

The last surviving wizard wins the match and collects the remaining prize pool.

### How duels work

You start with five swords of different strengths. Each duelling wizard secretly chooses one within 5 seconds. The strongest sword wins the tile. If the strongest swords tie, those players draw runes and the highest rune wins. The other wizards move to available backup tiles.

Duels cost no credits, but each sword can be used only once per match. Winning a duel still leaves you facing the hidden colour of the tile you fought for.

### When to cast a spell

Everyone sees the same three spell choices each Landing round. The selection changes between rounds. **Radar** tells you whether a 2 × 2 area contains a red tile. **False Prophecy** lets you check a tile privately and then tell the truth or bluff about its safety.

You start with **2 credits**. You can cast one spell per round for 2 credits. Each round you survive earns you 1 credit, up to a maximum of 5. Spend both credits in round one and you'll have just 1 for round two. Save them and you'll have 3.

---

## Why the game needs a separate endgame

Landing rounds require **one distinct tile per surviving wizard**. Every landing removes a tile, but only red tiles remove players. The island can run out of landing spots before anyone wins.

Imagine three wizards are still playing. Of the five remaining tiles, three are safe and two are red. What happens if the game allows another Landing round and all three wizards pick safely?

| | Wizards alive | Safe tiles | Red tiles | Total tiles |
| --- | ---: | ---: | ---: | ---: |
| Before the round | 3 | 3 | 2 | 5 |
| After all three land safely | 3 | 0 | 2 | 2 |

All three wizards survived, but only two tiles remain. Both are red. Even a duel can't create a third landing spot.

That's why **Collapse begins when the number of safe tiles left is equal to or less than the number of surviving wizards**. In this example, the game switches before those last three safe tiles disappear, while the players still have choices.
