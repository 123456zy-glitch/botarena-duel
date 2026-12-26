[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/123456zy-glitch/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/123456zy-glitch/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# 🤖 BotArena — Sealed-Bid Delivery Duels

A single-file browser game where two bot strategies secretly bid on the same
**30 delivery orders**. Every match is fully deterministic: same seed in,
same orders, same bids, same result out — every time, on every machine.

**No build step, no dependencies, no network.** Open `game/index.html` in any
modern browser (double-click it, or serve the folder statically) and play.

## Rules

- A match is exactly **30 orders**, generated deterministically from the seed.
  Each order needs **1–5 capacity** and pays **8–28 points**.
- Each bot has a **fleet capacity of 40** for the whole match. Winning an
  order consumes its capacity; a bot whose fleet can't fit an order must pass.
  With roughly 90 capacity of orders on the board, nobody can take everything —
  selectivity is the game.
- Bids are **sealed**: each round, both bots bid without seeing the other's
  current bid (`0` = pass). Highest bid wins, **pays its own bid**, and banks
  the payout, so profit = payout − bid. Bids are capped below the payout, so
  a win always profits at least 1 point.
- Exact bid ties are broken by a deterministic coin derived from the seed.
- Final score is total net profit. Higher net wins.

## The bots

Six built-in deterministic strategies, each in two tunings (**v1** original,
**v2** retuned). A bot is a pure function of the visible state — current order,
remaining fleet, scores, future orders, and past revealed bids. Bots never see
the opponent's sealed bid and never see the seed.

| Bot | Strategy |
|---|---|
| 🤑 Greedy Golem | Bids in proportion to value density (payout ÷ capacity); skips thin orders |
| 🛡️ Margin Guard | Only contests dense orders, bids low, protects margin and fleet |
| 🔥 Blitz Baron | Bids high early to seize volume; eases off as its fleet fills |
| 🎯 Adaptive Sniper | Predicts the opponent's bid ratio from history and bids just enough to beat it |
| ⚖️ Balanced Broker | Prices orders against the average density still to come (opportunity cost) |
| 🐆 Small-Order Sprinter | Fierce on capacity 1–2 orders, mostly ignores bulky ones |

## Features

- **Match setup** — pick any two bots/versions and a seed; swap sides; derive
  the next seed deterministically.
- **Seed + log hash** — every match displays its seed, an order-book hash, and
  a 16-hex-character fingerprint of the seed plus the full match log. Change
  one bid and the hash changes.
- **Step-by-step replay** — play/pause, prev/next, scrub slider, jump-to-start/
  end, and click any row in the round log to jump to that round. The order
  board, scores, and fleet bars update per round, with each round's sealed
  bids revealed and explained (including tie-breaks).
- **Leaderboard (round-robin)** — every bot plays every other bot over several
  seeds derived from a base seed, alternating sides to cancel tie-break bias.
  Win = 3 pts, draw = 1 pt; ties broken by net difference, then net scored.
  The table carries its own hash, so re-running proves it reproduced exactly.
- **Version lab** — compare **v1 vs v2 of the same strategy on the same seed**:
  head-to-head, plus each version against the same reference opponent. All
  three matches share an identical order-book hash, proving only the bidding
  changed. (Spoiler: the retune doesn't always win — that's the point.)
- **JSON export/import** — export the current match (seed, bots, all 30 orders,
  every bid, final score, hash) to the clipboard or a `.json` file. Import
  re-simulates the match from the seed and **rejects** logs whose hash or
  rounds don't match, so a tampered log can't sneak through. A verified import
  loads rewound to round 0, ready to replay.

## Determinism

The game core (between the `CORE START` / `CORE END` markers in
`game/index.html`) contains no DOM access, no clocks, and no ambient
randomness:

- Orders and tie-break coins come from a seeded **mulberry32** PRNG.
- Hashes are a cyrb53-style fingerprint over canonical (key-sorted) JSON.
- Bots are pure functions of visible state and history.

So a seed plus two bot/version choices completely determines a match, and an
exported log can be verified by anyone, anywhere, offline.

## Tests

The Node test-suite extracts the core straight out of `game/index.html` and
verifies order ranges (30 orders, capacity 1–5, payout 8–28), byte-identical
re-simulation for every bot pairing and version, bid legality, fleet-capacity
and score accounting, export/import round-trips, tamper rejection, round-robin
completeness and sorting, and same-seed version comparisons. It also asserts
the file contains no network URLs and the core uses no nondeterministic APIs.

```sh
node tests/determinism.test.mjs
```

Sample output (base seed `botarena-001`, all v2, 4 seeds per pairing):

```
1. Greedy Golem        — 46 pts, 15W/1D/4L
2. Adaptive Sniper     — 34 pts, 11W/1D/8L
3. Blitz Baron         — 30 pts, 10W/0D/10L
4. Small-Order Sprinter— 24 pts,  8W/0D/12L
5. Margin Guard        — 24 pts,  8W/0D/12L
6. Balanced Broker     — 21 pts,  7W/0D/13L
```

## Project layout

```
botarena/
├── game/
│   └── index.html            # the whole app: inline CSS + JS, zero network
├── tests/
│   └── determinism.test.mjs  # Node tests over the extracted core
├── README.md
└── LICENSE                   # MIT
```

## License

MIT — see [LICENSE](LICENSE).
