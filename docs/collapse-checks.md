# Collapse redesign · Evidence and acceptance checks

[Return to the plan](../COLLAPSE-PLAN.md)

## Implementation checks · 21 December 2026

- The Rust suite covers 7,600 two-stone movement cases, 256 fully idle games, all 64 pairs of three-exchange signal sequences with each starting order, five hits on mirrored boards, exhausted feints, simultaneous green and red settlement, shared strikes, attack and dodge advantages and a suspended wave.
- The local six-wallet test runs 16 seeds twice, once with every wallet idle and once with active choices. Both the development program and the separately addressed trial build exercised Move, Smash and all six exchange steps. The tests check private receipts, stale and duplicate actions, late input, all claims, zero liability and tampered transcripts. The VM injects the external randomness and delegation boundary.
- Reproduce with `cargo test --locked --workspace`, `bash scripts/practice.sh`, `bash scripts/build.sh`, `bash scripts/build-v3.sh`, `npm run check`, `npm test` and `V3_RELEASE=1 node --import tsx --test tests/integration/v3.test.ts`. Run `npm run build` and `npm run test:desktop` inside `apps/web`. Set `CHROMIUM_PATH` to local Chrome if needed.
- [Desktop examples](../../prepdocs/wizard-island-design/23-collapse/index.html) and [Devnet records](devnet.md) are separate from the simulations below. The ten-person study remains open. The signal test measures symmetry under equal random choices, not the effects of human strategy or latency.

## Earlier model

The following numbers come from a separate in-memory model under the assumptions described in each section.

## Movement

On a solid 5 × 4 board, let `dx` and `dy` be absolute differences in column and row. A flight of up to `k` steps requires `max(dx, dy) ≤ k`. An attack requires `dx² + dy² ≤ 4`. Use the same squared distance for blasts. Compare exact integers before rounding anything for the screen.

For each origin and each set of intact tiles, first try every one-step destination, including the possibility of staying if permitted. Keep only destinations that can attack at least one intact tile. If that set is empty, repeat with two steps. Ghosts, holes and other wizards never block flight.

| Intact tiles tested | Cases | Needed the second step | Still stranded |
| --- | ---: | ---: | ---: |
| Exactly two, staying permitted | 3,800 | 138 | 0 |
| Exactly two, staying forbidden | 3,800 | 138 | 0 |
| All layouts with 2–11 tiles, both stay states combined, including the rows above | 31,384,200 | 1,204 | 0 |

The two-tile check covers 20 origins × 190 pairs × 2 stay states. Adding a third stone can only add reachable targets. Eleven is the maximum number of intact tiles at Collapse with six survivors. These counts include layouts that may be rare or unreachable in play.

With one stone and staying permitted, 332 of 400 origin–target pairs work in one step, 64 require two and 4 opposite-corner pairs require three. Both proposed finales bypass the need to attack a lone stone from within range.

## Why test two finales

Compare every possible red location and every unordered pair of distinct starting positions away from that tile. Both wizards may stay and each maximises distance from the red. Neither Holds.

| Last-stone rule | Pairs tested | Equal best distances |
| --- | ---: | ---: |
| Solid edges, move just far enough to have a legal strike, extend the flight only when necessary | 3,420 | 2,552 |
| Solid edges, one normal move, automatic blast with no strike requirement | 3,420 | 628 |

The first row allows a third step for the four exceptional paths solely for comparison. These are distance ties before applying any other rule. A low tie count alone does not show a better finale. In the second row, the better-positioned wizard can often force a win. Ask finalists what they could have done differently, including on the preceding turn.

## Progress and economy

With six wizards, every Landing consumes one stone per living wizard. To reproduce the upper bound, start with 20 stones and 6 wizards. After each Landing, subtract the number of wizards who started the turn and branch over every possible survivor count from 1 to that number. Stop on victory. On entering Collapse, count at most one further turn per remaining stone. Every turn with at least one smash consumes at least one stone, even if everyone picks the same target.

This gives at most **11 turns that remove stones**. The eventual winner must pay for every unanimous Hold and can enter with at most 5 credits. With no new credits, at most 5 turns can leave the board untouched. The match therefore takes at most **16 board turns**, within the current limit of 18. This assumes each duel and its pending red count as part of a single board turn, every decision can time out and the keeper continues advancing.

### Model stress checks

Each row used 30,000 simplified matches. Landing chose distinct random tiles with no spell spending or duels. The model assigned five reds, kept other colours equivalent, gave survivors Landing income and applied the proposed movement, Hold and blast rules. It stopped a final duel by assigning a single victim. It did not simulate feints, real player strategy, payouts or network delays.

| Collapse policy | Matches entering Collapse | Longest match entering Collapse | Waves decided by ordinary portrait order | Matches reaching a lone stone | Exact final ties during normal play |
| --- | ---: | ---: | ---: | ---: | ---: |
| Random move, random legal strike or Hold | 17,251 | 11 turns | 369 | 6,084 | 205 |
| Random move, always Hold when allowed | 17,274 | 12 turns | 469 | 5,131 | 341 |
| Everyone times out, first legal destination and target | 17,244 | 11 turns | 3,341 | 6,688 | 2,076 |
| Everyone times out, varied fallback below | 17,244 | 9 turns | 1,138 | 5,213 | 447 |

All four runs preserved one remaining red per survivor beyond the first, valid credit balances and at least one legal move on every ordinary turn. The two timeout runs used the same starting boards. Their results favour varying the fallback over sending every idle wizard towards A1. The random policies used different sequences of boards after their first divergent decisions. Do not infer player win rates from these counts.

## Timeouts and disclosure

- **Move timeout.** Stay when legal. Otherwise take destination number `(seat + turn) mod count` from the legal list in board order. Use zero-based seats and list indices, and the existing one-based board turn.
- **Smash timeout.** Use the same index rule among legal targets from the locked position. Never auto-spend a credit. Show the fallback before the clock expires.
- **Final duel.** If one player misses their initial direction, award that exchange to the player who submitted. If both miss, default both to left and score the match of directions for the caster. A missed feint defaults to keeping the signal. Swap roles after every exchange. Three exchanges maximum, even with both players offline.
- **Clock.** Keep the initial position snapshot until the last wave resolves. Bind every input to the match, rules version, turn, stage, exchange number and seat. A stale signal must never enter a later exchange. Reject late and duplicate inputs. Record separate timeout masks for each decision.
- **Public information.** Show the current stage, deadline, eligible seats and lock flags. Reveal positions only after movement closes. Reveal strikes and Holds together after Smash closes. A pending Hold must not leak through the public balance. During the duel reveal the signals only after both commit or time out. Keep feints private until revealed together.

## Acceptance cases for the implementation

| Case | Required result |
| --- | --- |
| Transition after Landing | Last Landing survivor income is applied once, even when the next phase is Collapse. If only one wizard survives, go straight to victory. |
| A1 with E1 and E2 intact | The legal extended destinations are C1 and C2. Add B1 as an intact stone and the extension disappears. |
| No credits and stayed last turn | At least one legal destination and strike. A second consecutive stay and a paid Hold are rejected. |
| Everyone Holds | Balances fall by one each, no stone breaks, all must smash next turn. A single wizard holding is still exposed to rival blasts. |
| Shared strike | Three wizards striking one red cause one wave and one elimination. A joint strike counts as a smash for each participant. |
| Strike advantage | At B2 and D2 with a red at C2, only B2 attacks it. D2 falls. If both attack, neither gets exclusive protection. |
| Dodge advantage | For C2, one wizard moves B2 → A2 while another stays at E2. Both strike C2. Both finish two tiles away. E2 falls because A2 gained more distance. |
| Two reds | With Rowan at B2, Elio at E2 and Sage at E3, C2 hits Rowan. C3 retargets Sage. Verify caster death never cancels a previously committed wave. |
| Exact tie with three alive | Put a third wizard farther away. Two equidistant wizards move equal amounts and both strike. The order displayed before movement decides which of those two falls. |
| Two living wizards and several stones | Ordinary play continues. When a decisive red breaks, finish on that wave. If still tied after the advantages, suspend only that final wave and resolve it through the duel. |
| Lone stone at turn start | Two survivors, one red. Enter the chosen finale. No Hold, duplicate debit, extra red, repeated duel or second payout. |
| Mixed green and red | Count every eligible green striker, including a wizard eliminated on that turn. Confirm shares, remainder, winner award and total stake conservation. Delay settlement until any pending duel ends. |
| Reconnect and ghosts | Restore only the viewer's private inputs and clues, plus all valid public reveals. Ghosts can watch and chat but never act on the board. |
| All clients idle | The keeper finishes from every stage. Check all-timeout games, both duel roles, reconnect after an earlier wave and session expiry during a long match. |

## Engineering checks before Devnet

1. Keep historical v1 and v2 rules selectable by the stored game version. Include both v2 opening balances in regression tests. Give new games an explicit rules version. Never switch an active game in place.
2. Store pending moves, targets, previous positions, last Hold flags, the visible order, pending hits and any duel exchange privately until their scheduled reveal. Publish the ordered reasons for each hit. Ensure the public and per-seat views can reconstruct a paused turn without charging or eliminating anyone twice.
3. Extend the SDK, Practice bridge, CLI, keeper and independent TypeScript verifier together. Replay movement, timing defaults, wave order, target changes, fees in credits and payouts from recorded actions. Compare every Rust result with the independent replay and reject altered records.
4. Measure maximum serialized sizes against the existing Arena, SecretBoard and Pocket allocations. Exercise worst-case histories, compute limits, clock skew, retries and the existing 660-second session limit. A 16-turn bound does not guarantee a session stays valid. Rehearse renewal or wallet fallback.
5. Run the locked Rust workspace tests, rebuild Practice WASM and the local program, then run type checks, integration tests, the production web build and desktop Playwright tests. Test a mixed six-seat match in the local VM before a separate Devnet trial. Record the exact build and settled fixtures.
6. Save matched before and after captures, short transition clips, timings and the playtest decision in the desktop design record. Keep the original rule guide accurate until the chosen version ships.
