# Wizard Island · Collapse redesign

**Desktop playtest implementation · 21 December 2026.** Practice includes both finales. The separate Devnet v3 trial uses Final duel. Classic v2 remains the default for new Devnet matches. The ten-player comparison is pending. See the [Landing rules](GAME-RULES.md) and [scenario checks](docs/collapse-checks.md).

**The goal** is for a first-time player to point at the board before a strike and explain who is in danger, then understand exactly why someone fell. A player who paid attention during Landing should be able to set a trap.

## What changes

| Classic v2 | Practice and trial rules |
| --- | --- |
| Players commit a move and strike together. | Move secretly, reveal everyone, then strike secretly. |
| Opposite edges connect. | Solid edges. Allow a second step only when every normal destination is out of range. |
| Surviving refunds the cost of Hold. | Spend 1 saved credit, earn no new credits and smash before holding again. |
| Equal distances trigger a hidden draw. | Show who attacked, who dodged farther and how an exact tie will resolve. |
| Several blasts can be hard to follow. | Keep the existing one-victim-per-red rule. Animate and explain each hit in order. |
| Both finalists can be forced to smash the only tile. | Let the last red power a short duel between them. |

Keep the 5 × 4 island, its original colours, Landing spells, credit prices, sword duels, rewards and ghost spectators. No new powers, currency or mobile work.

## 1. Let players read the board

After a Landing, check for a winner first. Otherwise, enter Collapse when the number of intact safe tiles is at most the number of survivors. Give survivors their final Landing credit. Leave the remaining tiles in place and use each wizard's last landing position.

Lyra's first line should fit on screen with the board visible.

> “Move first. Then break a stone. If it's red, the closest wizard falls, even if someone else broke it.”

| Stage | Time budget | What the player sees and decides |
| --- | ---: | --- |
| Move | 12 s | Select a destination privately. Preview every stone within reach from it. |
| Reveal | 2 s | All wizards fly together. Leave faint marks at their starting positions. |
| Smash | 18 s | Pick an intact tile or Hold privately. Show the nearest wizard, distance and any tie. |
| Resolve | Up to 16 s | Release spells together. Show each broken tile, each wave, the reason for each elimination and the updated balances. |

Close a decision as soon as everyone locks. Reserve animation time separately. A reconnect uses the remaining server time. Reduced motion replaces flights with position markers and numbered impacts. Preserve the player's camera and zoom.

**Example.** Five stones remain, including two reds. Elio at A2 can smash C2 or A3. Rowan is at D2 and Sage at E4. If C2 is red, Rowan is nearest. If A3 is red, Elio is nearest. A clue suggesting treasure at A3 now gives Elio a reason to consider the risk.

When hovering over C2, show **“If C2 is red, Rowan is closest · 1 tile.”** When tied, name the tied wizards and explain how striking could help. Other strikes are still secret. Say “Another wave could change this” when multiple reds remain. Never label a move safe from all attacks.

Keep private spell evidence available in a small history panel. Preserve the original cast area, turn and tiles already broken since then. A past Radar hit could have come from a red that is gone. Turquoise indicates verified information, violet a player's claim and gold treasure. Carry the last Moonflower result through the transition. No new spells are drawn.

## 2. Solid borders without stranded players

Use straight-line distances on the flat board. Two squares straight or one diagonal are in range. Two diagonal steps are out of range. The camera angle never changes these distances.

1. Hover one square in any direction, including diagonally, or stay unless you stayed last turn. Wizards can share a position, cross holes and hover above intact tiles.
2. Offer only destinations from which at least one intact stone is within radius 2. Apply this even if the player can afford Hold. This keeps the next decision open and hides the intention to Hold.
3. **If there are no such destinations**, extend the same flight to two steps. Highlight only valid destinations and tell the player “No stone in reach. Fly up to two spaces this turn.” No extra turn, free Hold or credit cost.

For example, from A1 with just E1 and E2 intact, the second step opens C1 and C2. Both can attack. When at least two stones remain, two steps always suffice on this board. With just one stone, go directly to the finale in section 4.

**Hold** costs 1 credit and skips only your strike. You can still be hit. No survival income during Collapse. Hold again only after smashing a stone, including one someone else also smashed. A unanimous Hold spends everyone's credit and forces everyone to attack next turn. Staying in place and holding are separate decisions.

## 3. Make every elimination explainable

Reveal all strikes together. Multiple hits on one tile break it once. Grey disappears quietly. Preserve the current green payout for every wizard who struck green, including a wizard eliminated in that same resolution.

For every distinct red, find its closest living wizard. Resolve the shortest of those distances first. Equal wave distances follow board order, A1 through E1, then A2 and so on. Remove the victim and recalculate every pending wave. Previously launched strikes still count if their caster falls.

**For a tie at the same red, apply these rules in order.** Stop as soon as one victim remains.

1. **Strike advantage.** Among the nearest wizards, spare those who struck this red if at least one tied wizard did not. If everyone or nobody in the tie attacked it, continue. A lone nearest attacker still falls.
2. **Dodge advantage.** Of those still tied, the wizard who gained the least distance from this red takes the hit. With equal finishing distances, compare starting distances. The one who started farther away gained less. Display both distances.
3. **Exact tie.** With two wizards still alive, finish the pending wave through the duel below. With more alive, use the visible order of portraits. Start in final Landing tile order, hit the first remaining tied wizard and rotate the first portrait to the end after each turn, skipping ghosts. Display that order before movement. Nobody chooses another player's elimination.

**Example with two reds.** Elio at E2 smashes C2. Sage at E3 smashes C3. Rowan at B2 holds. C2 hits Rowan first, one square away. C3 would also have hit Rowan, so it recalculates. Sage is two squares away and Elio is farther. Sage falls to the second wave. Show both paths and name the new target before the second impact.

## 4. Give the last red a decision

**Recommended experiment.** If a turn starts with exactly one stone, it must be red and exactly two wizards remain. Skip Move, Smash and Hold. Let the two wizards fight over the direction of its blast. This removes the forced attack and the corner-to-corner movement exception. It also gives up any distance advantage carried into that turn, which needs a playtest.

If two wizards still have multiple stones, keep normal play. If a red breaks during ordinary play, honour distance, strike and dodge advantages. Only an unresolved tie with two living wizards pauses that wave for a duel. Never start a second duel after a decisive hit.

### The final duel

The red hovers between the two portraits. Two luminous paths lead left and right across the island. Keep the board visible and show one instruction for the player's current role.

1. The first remaining wizard in the visible order casts. The other dodges. Both secretly signal left or right within **5 seconds**.
2. Reveal both signals together. Each has **3 seconds** to keep their direction or spend one of two feints to reverse it secretly. Skip this decision when neither has a feint left.
3. Matching directions score for the caster. Different directions score for the dodger. Show both final paths, award the point and swap roles.
4. **First to two wins.** At most three exchanges. The pending red eliminates the loser exactly once. Settle any green shares and the remaining prize pool once. No swords or credits are spent.

**Comparison version.** Let both wizards make one final secret step before the lone red explodes automatically. Since neither wizard needs to smash it, drop the range requirement for this step. The nearer wizard falls. Only equal distances trigger the duel. This preserves position, but the result can already be forced when one wizard starts much farther away. Test both versions on the same boards.

## 5. Build in stages

| Stage | Deliverable | Ready to advance when |
| --- | --- | --- |
| 1 · Baseline | Record the current Practice introduction, edge move, Hold, shared strike, two waves and final tie. Save the seeds, positions and desktop captures. | Anyone can reproduce each case. |
| 2 · Engine | Add versioned rules in `crates/game-engine`. Separate move and strike commitments, track previous positions and Holds, and emit an ordered explanation for every wave. | Geometry, progress, accounting and tie cases in the [checklist](docs/collapse-checks.md) pass. Old rules still replay. |
| 3 · Playable Practice | Update `crates/practice`, the WASM bridge, `model.ts` and Practice bots. Add an opt-in desktop test mode with ordinary turns and a simple functional finale. | A six-wizard game finishes with human inputs or entirely on timeouts. Bots use only public facts and their own clues. |
| 4 · Presentation | Update `Game.tsx`, `Island.tsx`, `Tiles.tsx`, `Guide.tsx` and `Sequence.tsx`. Add range previews, private clue history, two-stage clocks and numbered replays. Polish the final duel on the island. | The same situations read correctly in 3D, 2D, keyboard and reduced-motion modes. Capture matching after views. |
| 5 · Playtest | Run the newcomer and balance checks below. Compare the two finale variants with the same starting boards. | Select the finale, tie rules and timings before committing the live format. |
| 6 · Multiplayer | Version the program state, private receipts, SDK, keeper and independent verifier. Exercise a six-seat local VM match, disconnects, late actions and settlement. | Practice, local program and replay agree on every outcome and balance. Historical records still verify. |
| 7 · Devnet candidate | Prepare a separate Devnet test release, then record a real Collapse match, a finale, a reconnect and a full settlement. Preserve a route back to the previous version for new games. | Six clients can finish, replay and claim. Existing games keep their original rules through settlement. |

## 6. Decide whether to ship

- **Comprehension.** Give ten first-time players three short boards without coaching. Target at least eight who can predict a single hit, explain a redirected second wave and say whether Hold protects them.
- **Fairness.** Mirror the same boards, exchange seats and reverse starting roles. Measure how often portrait order decides a death, who benefits from the dodge rule and whether several players repeatedly target one rival. Review every case where order determines a match outcome.
- **Pacing.** Track how often players time out at each stage, how many turns pass without a broken tile and the time from the last stone to victory. Compare the finale variants on perceived control as well as duration.
- **Visual quality.** Review before and after at 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080. Check shared positions, five waves, long names, collapsed and open chat, centred headers and fixed panel heights. No animation may consume a player's input window.

The first milestone worth playing is one complete Practice match with readable moves, meaningful Holds and a working finale. Collect feedback there before investing in final effects or changing live matches.
