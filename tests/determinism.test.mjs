// BotArena determinism tests.
// Extracts the pure core from game/index.html (between the CORE markers)
// and verifies it under Node — no browser, no network, no dependencies.
//
// Run:  node tests/determinism.test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "game", "index.html"), "utf8");

const start = html.indexOf("/* === CORE START ===");
const end = html.indexOf("/* === CORE END === */");
assert.ok(start >= 0 && end > start, "core markers not found in index.html");
const coreSource = html.slice(start, end);

// The core must not reach for nondeterministic or network APIs.
for (const banned of ["Math.random", "Date.now", "new Date", "fetch(", "XMLHttpRequest"]) {
  assert.ok(!coreSource.includes(banned), `core must not use ${banned}`);
}
assert.ok(!/https?:\/\//.test(html), "index.html must contain no network URLs");

// Evaluate the core in isolation and grab its export.
const moduleShim = { exports: {} };
new Function("module", "exports", coreSource + "\nmodule.exports = BotArenaCore;")(
  moduleShim, moduleShim.exports);
const C = moduleShim.exports;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// --- Order book: exactly 30 orders, capacity 1-5, payout 8-28, seed-stable
for (const seed of ["botarena-001", "alpha", "12345", "seed-deadbeef", ""]) {
  const orders = C.generateOrders(seed);
  ok(orders.length === 30, `seed ${seed}: exactly 30 orders`);
  for (const o of orders) {
    ok(Number.isInteger(o.capacity) && o.capacity >= 1 && o.capacity <= 5,
       `order ${o.id} capacity in 1..5`);
    ok(Number.isInteger(o.payout) && o.payout >= 8 && o.payout <= 28,
       `order ${o.id} payout in 8..28`);
  }
  assert.deepEqual(C.generateOrders(seed), orders);
  checks++;
}
assert.notDeepEqual(C.generateOrders("a"), C.generateOrders("b"));
checks++;

// --- At least 4 built-in deterministic bots, each with v1 + v2
ok(C.BOT_DEFS.length >= 4, "at least 4 built-in bots");
for (const bot of C.BOT_DEFS) {
  ok(bot.versions.v1 && bot.versions.v2, `${bot.id} has v1 and v2`);
}

// --- Match determinism: same inputs -> byte-identical log + hash, every pairing
for (const a of C.BOT_DEFS) {
  for (const b of C.BOT_DEFS) {
    for (const version of ["v1", "v2"]) {
      const opts = { seed: "determinism-check", botAId: a.id, botAVersion: version,
                     botBId: b.id, botBVersion: version };
      const log1 = C.simulateMatch(opts);
      const log2 = C.simulateMatch(opts);
      assert.deepEqual(log1, log2);
      ok(log1.hash === log2.hash && /^[0-9a-f]{16}$/.test(log1.hash),
         `${a.id} vs ${b.id} ${version}: stable 16-hex hash`);
      ok(log1.rounds.length === 30 && log1.orders.length === 30, "30 rounds/orders");
      // Sealed-bid invariants: legal bids, capacity respected, scores add up.
      let capA = 0, capB = 0, netA = 0, netB = 0;
      for (const r of log1.rounds) {
        ok(r.bidA >= 0 && r.bidA < r.payout, "bidA legal");
        ok(r.bidB >= 0 && r.bidB < r.payout, "bidB legal");
        if (r.winner === "A") { capA += r.capacity; netA += r.payout - r.bidA; }
        if (r.winner === "B") { capB += r.capacity; netB += r.payout - r.bidB; }
        if (r.winner && r.bidA === r.bidB && r.bidA > 0) ok(r.tieBreak, "ties flagged");
      }
      ok(capA <= C.FLEET_CAPACITY && capB <= C.FLEET_CAPACITY, "fleet capacity respected");
      ok(netA === log1.final.scoreA && netB === log1.final.scoreB, "final scores add up");
    }
  }
}

// Different seed -> different match (orders at least).
ok(C.simulateMatch({ seed: "s1", botAId: "greedy", botBId: "adaptive" }).hash !==
   C.simulateMatch({ seed: "s2", botAId: "greedy", botBId: "adaptive" }).hash,
   "different seeds produce different hashes");

// --- Export / import round-trip + tamper detection
const exported = C.simulateMatch({ seed: "export-me", botAId: "sprinter",
                                   botAVersion: "v1", botBId: "conservative", botBVersion: "v2" });
const imported = JSON.parse(JSON.stringify(exported));
const verdict = C.verifyLog(imported);
ok(verdict.ok, "exported log verifies after JSON round-trip: " + verdict.errors.join("; "));

const tampered = JSON.parse(JSON.stringify(exported));
tampered.rounds[0].bidA += 1;
ok(!C.verifyLog(tampered).ok, "tampered bid is rejected");

const tamperedScore = JSON.parse(JSON.stringify(exported));
tamperedScore.final.scoreA += 100;
ok(!C.verifyLog(tamperedScore).ok, "tampered final score is rejected");

// --- Round-robin leaderboard: deterministic, complete
const rr1 = C.runRoundRobin({ baseSeed: "botarena-001", version: "v2", seedsPerPair: 4 });
const rr2 = C.runRoundRobin({ baseSeed: "botarena-001", version: "v2", seedsPerPair: 4 });
assert.deepEqual(rr1, rr2); checks++;
const pairs = (C.BOT_DEFS.length * (C.BOT_DEFS.length - 1)) / 2;
ok(rr1.matches.length === pairs * 4, "round-robin plays every pairing");
ok(rr1.rows.length === C.BOT_DEFS.length, "leaderboard lists every bot");
for (const row of rr1.rows) {
  ok(row.played === (C.BOT_DEFS.length - 1) * 4, `${row.id} played all opponents`);
  ok(row.won + row.drawn + row.lost === row.played, `${row.id} W+D+L = played`);
  ok(row.points === row.won * 3 + row.drawn, `${row.id} points = 3W + D`);
}
for (let i = 1; i < rr1.rows.length; i++) {
  ok(rr1.rows[i - 1].points >= rr1.rows[i].points, "leaderboard sorted by points");
}

// --- Version comparison: same seed => identical orders in all three matches
for (const bot of C.BOT_DEFS) {
  const cmp = C.compareVersions({ seed: "version-lab", botId: bot.id, opponentId: "balanced" });
  ok(cmp.sameOrders, `${bot.id}: v1/v2 faced identical order book`);
  assert.deepEqual(cmp.headToHead.orders, cmp.v1VsRef.orders);
  assert.deepEqual(cmp.v1VsRef.orders, cmp.v2VsRef.orders);
  checks += 2;
  ok(cmp.headToHead.botA.version === "v1" && cmp.headToHead.botB.version === "v2",
     `${bot.id}: head-to-head is v1 vs v2`);
  const cmp2 = C.compareVersions({ seed: "version-lab", botId: bot.id, opponentId: "balanced" });
  assert.deepEqual(cmp, cmp2); checks++;
}

console.log(`BotArena determinism tests: all ${checks} checks passed.`);
console.log("Leaderboard sample (base seed botarena-001, v2, 4 seeds/pair):");
for (const [i, r] of rr1.rows.entries()) {
  console.log(`  ${i + 1}. ${r.name} — ${r.points} pts, ${r.won}W/${r.drawn}D/${r.lost}L, ` +
              `net ${r.netScored}, diff ${r.netDiff >= 0 ? "+" : ""}${r.netDiff}`);
}
