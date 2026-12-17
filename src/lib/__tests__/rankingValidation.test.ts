import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  compareFastestInfRankings,
  compareShallowestInfRankings,
  detectSuspiciousRun,
  sanitizeRelicIds,
  sanitizeRunHistoryEntry,
  STAGE_MIN_CLEAR_FLOORS,
  VALID_STAGE_IDS,
  validateRunConsistency,
  type ValidationCatalog,
} from "../rankingValidation";

function makeCatalog(todayJstDateKey = "2026-12-07"): ValidationCatalog {
  return {
    validRelicIds: new Set([
      "yamabiko",
      "kotodama_fountain",
      "blessing_flat_1000",
      "blessing_mult_2",
    ]),
    repeatableRelicIds: new Set(["blessing_flat_1000", "blessing_mult_2"]),
    todayJstDateKey,
  };
}

test("accepts valid stage_1 clear run and endless Infinity run with repeatable relics", () => {
  const catalog = makeCatalog();
  const clearRun = validateRunConsistency(
    {
      runId: "run_1765000000_abcd",
      playerName: "テスト召喚士",
      stageId: "stage_1",
      stageName: "第一層：口癖の沼地",
      isDaily: false,
      dailyDate: null,
      cleared: true,
      reachedFloor: 5,
      maxDamage: 12500,
      relicIds: ["yamabiko", "kotodama_fountain"],
    },
    catalog
  );
  assert.equal(clearRun.ok, true);

  const endlessInfRun = validateRunConsistency(
    {
      runId: "run_1765000001_efgh",
      playerName: "無間走者",
      stageId: "stage_3",
      stageName: "第三層：文豪の深淵",
      isDaily: true,
      dailyDate: "2026-12-07",
      cleared: true,
      reachedFloor: 32,
      maxDamage: Infinity,
      relicIds: ["yamabiko", "blessing_mult_2", "blessing_mult_2"],
    },
    catalog
  );
  assert.equal(endlessInfRun.ok, true);
  assert.equal(
    detectSuspiciousRun(
      {
        reachedFloor: 32,
        maxDamage: Infinity,
        relicIds: ["yamabiko", "blessing_mult_2", "blessing_mult_2"],
        cleared: true,
      },
      { deckSize: 18, relicCount: 3, encounteredEnemyCount: 32 }
    ).isFlagged,
    false
  );
});

test("rejects impossible stageId, early clear floor, and daily date mismatches", () => {
  const catalog = makeCatalog("2026-12-07");

  const badStage = validateRunConsistency(
    {
      runId: "run_valid_1",
      playerName: "A",
      stageId: "stage_999",
      stageName: "偽ステージ",
      isDaily: false,
      cleared: false,
      reachedFloor: 1,
      maxDamage: 100,
      relicIds: [],
    },
    catalog
  );
  assert.equal(badStage.ok, false);
  if (!badStage.ok) assert.equal(badStage.code, "invalid_stage_id");

  const earlyClear = validateRunConsistency(
    {
      runId: "run_valid_2",
      playerName: "A",
      stageId: "stage_3",
      stageName: "第三層",
      isDaily: false,
      cleared: true,
      reachedFloor: 2,
      maxDamage: 5000,
      relicIds: ["yamabiko"],
    },
    catalog
  );
  assert.equal(earlyClear.ok, false);
  if (!earlyClear.ok) assert.equal(earlyClear.code, "cleared_before_boss_floor");

  const futureDaily = validateRunConsistency(
    {
      runId: "run_valid_3",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: true,
      dailyDate: "2026-12-20",
      cleared: false,
      reachedFloor: 3,
      maxDamage: 500,
      relicIds: [],
    },
    catalog
  );
  assert.equal(futureDaily.ok, false);
  if (!futureDaily.ok) assert.equal(futureDaily.code, "future_daily_date");

  const unexpectedDailyDate = validateRunConsistency(
    {
      runId: "run_valid_4",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      dailyDate: "2026-12-07",
      cleared: false,
      reachedFloor: 3,
      maxDamage: 500,
      relicIds: [],
    },
    catalog
  );
  assert.equal(unexpectedDailyDate.ok, false);
  if (!unexpectedDailyDate.ok) assert.equal(unexpectedDailyDate.code, "unexpected_daily_date");
});

test("rejects unknown or duplicated non-repeatable relics and implausible relic counts", () => {
  const catalog = makeCatalog();

  const sanitized = sanitizeRelicIds(
    ["yamabiko", "yamabiko", "fake_relic", "blessing_mult_2", "blessing_mult_2"],
    catalog.validRelicIds,
    catalog.repeatableRelicIds
  );
  assert.deepEqual(sanitized.valid, ["yamabiko", "blessing_mult_2", "blessing_mult_2"]);
  assert.deepEqual(sanitized.invalidIds, ["fake_relic"]);
  assert.deepEqual(sanitized.duplicateNonRepeatable, ["yamabiko"]);

  const badRelicSubmit = validateRunConsistency(
    {
      runId: "run_valid_5",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      cleared: false,
      reachedFloor: 1,
      maxDamage: 500,
      relicIds: ["fake_relic"],
    },
    catalog
  );
  assert.equal(badRelicSubmit.ok, false);
  if (!badRelicSubmit.ok) assert.equal(badRelicSubmit.code, "unknown_relic_id");

  const tooManyRelics = validateRunConsistency(
    {
      runId: "run_valid_6",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      cleared: false,
      reachedFloor: 1,
      maxDamage: 500,
      relicIds: Array.from({ length: 10 }, () => "blessing_mult_2"),
    },
    catalog
  );
  assert.equal(tooManyRelics.ok, false);
  if (!tooManyRelics.ok) assert.equal(tooManyRelics.code, "implausible_relic_count");
});

test("flags suspicious low-floor Infinity/extreme damage and runProof mismatches", () => {
  const floor1Inf = detectSuspiciousRun({
    reachedFloor: 1,
    maxDamage: Infinity,
    relicIds: [],
    cleared: false,
  });
  assert.equal(floor1Inf.isFlagged, true);
  assert.ok(floor1Inf.reasons.includes("low_floor_extreme_damage"));

  const proofMismatch = detectSuspiciousRun(
    {
      reachedFloor: 10,
      maxDamage: 1e12,
      relicIds: ["yamabiko"],
      cleared: true,
    },
    { deckSize: 2, relicCount: 5, encounteredEnemyCount: 0 }
  );
  assert.equal(proofMismatch.isFlagged, true);
  assert.deepEqual(proofMismatch.reasons, [
    "invalid_deck_size",
    "relic_count_mismatch",
    "missing_enemy_encounters",
  ]);
});

test("sanitizeRunHistoryEntry drops tampered localStorage history entries", () => {
  const catalog = makeCatalog();
  assert.equal(
    sanitizeRunHistoryEntry(
      {
        id: "run_tampered_1",
        stageId: "stage_1",
        stageName: "第一層",
        isDaily: false,
        cleared: true,
        reachedFloor: 1,
        maxDamage: 99999999,
        relicIds: [],
        createdAt: "2026-12-07T00:00:00.000Z",
      },
      catalog
    ),
    null
  );

  assert.equal(
    sanitizeRunHistoryEntry(
      {
        id: "run_tampered_2",
        stageId: "stage_1",
        stageName: "第一層",
        isDaily: false,
        cleared: false,
        reachedFloor: 3,
        maxDamage: Number.NaN,
        relicIds: [],
        createdAt: "2026-12-07T00:00:00.000Z",
      },
      catalog
    ),
    null
  );

  const valid = sanitizeRunHistoryEntry(
    {
      id: "run_clean_1",
      stageId: "stage_2",
      stageName: "第二層",
      isDaily: false,
      cleared: true,
      reachedFloor: 6,
      maxDamage: 42000.9,
      relicIds: ["yamabiko"],
      createdAt: "2026-12-07T00:00:00.000Z",
    },
    catalog
  );
  assert.ok(valid);
  assert.equal(valid.maxDamage, 42000);
});

test("STAGE_MIN_CLEAR_FLOORS and SQL anti-cheat migration stay in sync with enemies.ts and relics.ts", () => {
  const repoRoot = process.cwd();
  const enemiesSrc = fs.readFileSync(path.join(repoRoot, "src/data/enemies.ts"), "utf8");
  const relicsSrc = fs.readFileSync(path.join(repoRoot, "src/data/relics.ts"), "utf8");
  const migrationSql = fs.readFileSync(
    path.join(repoRoot, "supabase/migration_issue_35_anti_cheat.sql"),
    "utf8"
  );

  assert.equal(VALID_STAGE_IDS.length, 5);
  assert.equal(STAGE_MIN_CLEAR_FLOORS.stage_1, 5);
  assert.equal(STAGE_MIN_CLEAR_FLOORS.stage_2, 6);
  assert.equal(STAGE_MIN_CLEAR_FLOORS.stage_3, 7);
  assert.ok(enemiesSrc.includes('id: "stage_1"'));

  const relicIds = Array.from(relicsSrc.matchAll(/id:\s*"([^"]+)"/g), (m) => m[1]);
  assert.equal(relicIds.length, 84);
  for (const relicId of relicIds) {
    assert.ok(
      migrationSql.includes(`'${relicId}'`),
      `Missing relic ID '${relicId}' in migration_issue_35_anti_cheat.sql`
    );
  }
});

test("shallowest_inf and fastest_inf ranking comparators and validation enforce new Inf rules", () => {
  const catalog = makeCatalog();
  const inf11Slow = {
    maxDamage: Infinity,
    reachedFloor: 15,
    firstInfFloor: 11,
    firstInfElapsedMs: 420_000,
    cleared: true,
    createdAt: "2026-12-12T00:00:00.000Z",
  };
  const inf11Fast = {
    maxDamage: Infinity,
    reachedFloor: 11,
    firstInfFloor: 11,
    firstInfElapsedMs: 240_000,
    cleared: true,
    createdAt: "2026-12-12T01:00:00.000Z",
  };
  const inf17Faster = {
    maxDamage: Infinity,
    reachedFloor: 30,
    firstInfFloor: 17,
    firstInfElapsedMs: 150_000,
    cleared: true,
    createdAt: "2026-12-12T02:00:00.000Z",
  };
  const infLegacy = {
    maxDamage: Infinity,
    reachedFloor: 10,
    firstInfFloor: null,
    firstInfElapsedMs: null,
    cleared: true,
    createdAt: "2026-12-11T00:00:00.000Z",
  };
  const finiteHigh = {
    maxDamage: 1e120,
    reachedFloor: 80,
    firstInfFloor: null,
    firstInfElapsedMs: null,
    cleared: true,
    createdAt: "2026-12-12T00:00:00.000Z",
  };

  // Shallowest Inf: Inf > finite, 11F beats 17F, same 11F picks shorter time, recorded beats legacy null
  const shallowestSorted = [
    finiteHigh,
    infLegacy,
    inf17Faster,
    inf11Slow,
    inf11Fast,
  ].sort(compareShallowestInfRankings);
  assert.deepEqual(
    shallowestSorted,
    [inf11Fast, inf11Slow, inf17Faster, infLegacy, finiteHigh]
  );

  // Fastest Inf: pure elapsed time ascending regardless of firstInfFloor
  const fastestSorted = [inf11Slow, inf17Faster, inf11Fast, infLegacy].sort(
    compareFastestInfRankings
  );
  assert.deepEqual(fastestSorted, [inf17Faster, inf11Fast, inf11Slow, infLegacy]);

  const badFloorOrder = validateRunConsistency(
    {
      runId: "run_inf_bad_floor",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      cleared: true,
      reachedFloor: 10,
      maxDamage: Infinity,
      firstInfFloor: 12,
      relicIds: ["yamabiko", "tengen_equation"],
    },
    catalog
  );
  assert.equal(badFloorOrder.ok, false);
  if (!badFloorOrder.ok) assert.equal(badFloorOrder.code, "invalid_first_inf_floor");

  const unexpectedInfOnFinite = validateRunConsistency(
    {
      runId: "run_finite_with_inf_floor",
      playerName: "A",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      cleared: true,
      reachedFloor: 10,
      maxDamage: 50000,
      firstInfFloor: 8,
      relicIds: ["yamabiko"],
    },
    catalog
  );
  assert.equal(unexpectedInfOnFinite.ok, false);
  if (!unexpectedInfOnFinite.ok) {
    assert.equal(unexpectedInfOnFinite.code, "unexpected_first_inf_floor");
  }

  const sanitizedInf = sanitizeRunHistoryEntry(
    {
      id: "run_inf_clean",
      stageId: "stage_1",
      stageName: "第一層",
      isDaily: false,
      cleared: true,
      reachedFloor: 20,
      maxDamage: Infinity,
      firstInfFloor: 11,
      firstInfElapsedMs: 245000,
      elapsedMs: 500000,
      relicIds: ["yamabiko"],
      createdAt: "2026-12-12T00:00:00.000Z",
    },
    catalog
  );
  assert.ok(sanitizedInf);
  assert.equal(sanitizedInf.firstInfFloor, 11);
  assert.equal(sanitizedInf.firstInfElapsedMs, 245000);
  assert.equal(sanitizedInf.elapsedMs, 500000);
});
