import assert from "node:assert/strict";
import test from "node:test";
import { generateEndlessEnemy, getStageDef } from "../../data/enemies";
import { getWordMaster } from "../../data/words";
import {
  formatCombatAlignedNumber,
  formatDefenseMetricNumber,
  formatEnemyIntentLabel,
  formatDurationMs,
  formatIntegerWithCommas,
  formatPercentOfRemaining,
} from "../bignum";
import {
  buildCardRewardsFromSave,
  calcIncomingDamageAgainstShield,
  chooseCardReward,
  chooseRelicReward,
  computeEnemyDefenseMult,
  endPlayerTurn,
  evaluateDeckBalance,
  getCommandOutputPreview,
  getEnemyCurrentIntent,
  getRepeatableRelicStepMultiplier,
  getTurnsUntilShieldShred,
  playCardFromHand,
  resolveLibraryQuizBonus,
  startNewRun,
} from "../battleEngine";
import {
  calcDailyHighLowMissReward,
  calcDailyHighLowReward,
  calcRunPackPointReward,
  cashOutDailyHighLowInSave,
  getPackPoints,
  hasDailyHighLowAvailable,
  resolveDailyHighLowAnswerInSave,
} from "../storage";
import { pickBestDefinitionForSkill } from "../wordDefinitions";
import type { PlayerSaveData, WordMasterEntry } from "../../types/game";

function makeTestSave(terms: string[], aceTerm: string): PlayerSaveData {
  const ownedWords: PlayerSaveData["ownedWords"] = {};
  for (const term of terms) {
    const master = getWordMaster(term);
    if (!master) continue;
    ownedWords[term] = {
      ...master,
      obtainCount: 1,
      firstSnippet: "",
      firstDiscoveredAt: "2026-12-12T00:00:00.000Z",
    };
  }
  return {
    guestName: "テスト",
    ownedWords,
    deckPoolTerms: terms,
    aceTerm,
    unlockedAchievements: [],
    clearedStages: [],
    discoveredRelics: [],
    encounteredEnemies: [],
    runHistories: [],
    bestDamage: 0,
    totalSummons: 0,
  };
}

function makeWord(
  term: string,
  overrides: Partial<WordMasterEntry> = {}
): WordMasterEntry {
  return {
    term,
    reading: "てすと",
    pos: "noun",
    rank: "R",
    attribute: "logic",
    cost: 1,
    baseAtk: 15,
    baseDef: 15,
    skillType: "mult_next",
    skillPower: 1.5,
    skillDesc: "次カード ×1.5",
    ...overrides,
  };
}

test("generateEndlessEnemy transitions smoothly from stage 1 boss HP and alternates endless boss gimmicks", () => {
  const rng = () => 0.1;
  const depth1 = generateEndlessEnemy(1, 550, rng);
  assert.equal(depth1.isBoss, false);
  assert.equal(depth1.maxHp, 852);
  assert.equal(depth1.gimmickType, "heavy_dampen");

  const depth3Boss = generateEndlessEnemy(3, 550, rng);
  assert.equal(depth3Boss.isBoss, true);
  assert.equal(depth3Boss.gimmickType, "repeat_resist");

  const depth6Boss = generateEndlessEnemy(6, 550, rng);
  assert.equal(depth6Boss.isBoss, true);
  assert.equal(depth6Boss.gimmickType, "combo_armor");
});

test("getRepeatableRelicStepMultiplier keeps first copy full and tapers duplicates", () => {
  assert.equal(getRepeatableRelicStepMultiplier("blessing_mult_2", 0), 4.2);
  assert.equal(getRepeatableRelicStepMultiplier("blessing_mult_2", 1), 2.3);
  assert.equal(getRepeatableRelicStepMultiplier("blessing_mult_2", 2), 1.7);
  assert.ok(getRepeatableRelicStepMultiplier("blessing_mult_2", 3) < 1.7);

  assert.equal(getRepeatableRelicStepMultiplier("blessing_exp_015", 0), 5.5);
  assert.equal(getRepeatableRelicStepMultiplier("blessing_exp_015", 1), 2.8);

  const run = startNewRun(
    makeTestSave(["思う", "守る", "盾", "剣", "光", "言葉"], "思う"),
    "stage_1",
    false
  );
  const rewardRun = {
    ...run,
    phase: "reward_relic" as const,
    relicIds: ["blessing_mult_2"],
    permanentMultBonus: 4.2,
  };
  const afterSecond = chooseRelicReward(rewardRun, {
    id: "blessing_mult_2",
    name: "極光の結晶",
    rankLabel: "重複可",
    category: "scaling",
    isRepeatable: true,
    description: "",
    flavor: "",
  });
  assert.equal(afterSecond.permanentMultBonus, Number((4.2 * 2.3).toFixed(4)));
});

test("computeEnemyDefenseMult and playCardFromHand apply repeat_resist on consecutive same-term attacks and reset on another card", () => {
  assert.equal(computeEnemyDefenseMult("repeat_resist", 0, 2, false, 0), 1);
  assert.equal(computeEnemyDefenseMult("repeat_resist", 0, 2, false, 1), 0.55);
  assert.equal(computeEnemyDefenseMult("repeat_resist", 0, 2, false, 2), 0.25);
  assert.equal(computeEnemyDefenseMult("repeat_resist", 0, 2, true, 2), 1);

  const run = startNewRun(
    makeTestSave(["剣", "盾", "思う", "守る", "光", "言葉"], "剣"),
    "stage_1",
    false
  );
  const cardA = run.hand[0];
  const cardB = run.hand.find((c) => c.term !== cardA.term)!;
  const repeatBossRun = {
    ...run,
    energy: 10,
    enemy: generateEndlessEnemy(3, 50000, () => 0.1),
    enemyHp: 100000,
    enemyShield: 0,
    lastDamageTermInBattle: null,
    consecutiveSameTermAttackCount: 0,
  };

  const previewFirst = getCommandOutputPreview(repeatBossRun, cardA);
  const afterFirst = playCardFromHand(repeatBossRun, cardA.instanceId, "attack");
  assert.equal(afterFirst.lastDamageTermInBattle, cardA.term);
  assert.equal(afterFirst.consecutiveSameTermAttackCount, 1);
  assert.ok(previewFirst.attackHpDamage > 0);
  assert.ok(previewFirst.attackHpPercent > 0);

  // Put another instance of cardA.term into hand to simulate consecutive reuse of the same word
  const secondInstance = { ...cardA, instanceId: `${cardA.instanceId}_copy` };
  const beforeSecond = {
    ...afterFirst,
    hand: [secondInstance, ...afterFirst.hand],
  };
  const previewSecond = getCommandOutputPreview(beforeSecond, secondInstance);
  assert.ok(previewSecond.attackHpDamage < previewFirst.attackHpDamage);

  // Playing a different card in between resets consecutive same-term resistance
  const afterOther = playCardFromHand(
    { ...beforeSecond, hand: [cardB, secondInstance] },
    cardB.instanceId,
    "guard"
  );
  assert.equal(afterOther.lastDamageTermInBattle, null);
  assert.equal(afterOther.consecutiveSameTermAttackCount, 0);

  const previewAfterReset = getCommandOutputPreview(afterOther, secondInstance);
  const nonRepeatSameState = {
    ...afterOther,
    enemy: { ...afterOther.enemy, gimmickType: undefined },
  };
  const previewWithoutGimmick = getCommandOutputPreview(
    nonRepeatSameState,
    secondInstance
  );
  assert.equal(
    previewAfterReset.attackHpDamage,
    previewWithoutGimmick.attackHpDamage
  );
  assert.ok(previewAfterReset.attackHpDamage >= previewFirst.attackHpDamage);
});

test("evaluateDeckBalance flags missing defense and low-cost tempo accurately", () => {
  const lowDefHeavyPool = [
    makeWord("重1", { cost: 3, baseAtk: 40, baseDef: 2 }),
    makeWord("重2", { cost: 3, baseAtk: 42, baseDef: 2 }),
    makeWord("重3", { cost: 2, baseAtk: 35, baseDef: 3 }),
    makeWord("重4", { cost: 3, baseAtk: 38, baseDef: 2 }),
    makeWord("重5", { cost: 2, baseAtk: 30, baseDef: 4 }),
    makeWord("重6", { cost: 2, baseAtk: 32, baseDef: 3 }),
  ];
  const badReport = evaluateDeckBalance(lowDefHeavyPool);
  const defAxis = badReport.axes.find((a) => a.key === "defense");
  const tempoAxis = badReport.axes.find((a) => a.key === "tempo");
  assert.equal(defAxis?.level, "low");
  assert.equal(tempoAxis?.level, "low");
  assert.ok(badReport.tips.length >= 1);
});

test("pickBestDefinitionForSkill prefers skill-aligned glosses and avoids circular glosses", () => {
  const puppetGloss = pickBestDefinitionForSkill(
    [
      "お金のための性交に従事している女性",
      "人形師によって糸で上から操作される人の小さな人形",
      "他人のために、いやなことや悪いことをさせられる人",
    ],
    "mimic_last",
    "傀儡"
  );
  assert.equal(
    puppetGloss,
    "人形師によって糸で上から操作される人の小さな人形"
  );

  const trembleGloss = pickBestDefinitionForSkill(
    ["震えるか、震動する", "寒さなどにより震える", "震動であるかのように動く"],
    "draw",
    "震える"
  );
  assert.notEqual(trembleGloss, "震えるか、震動する");
});

test("resolveLibraryQuizBonus upgrades the target card and decrements library actions", () => {
  const run = startNewRun(
    makeTestSave(["思う", "守る", "盾", "剣", "光", "言葉"], "思う"),
    "stage_1",
    false
  );
  const libraryRun = {
    ...run,
    phase: "event_library" as const,
    libraryActionsRemaining: 2,
  };
  const targetTerm = libraryRun.deck[0].term;
  const beforePlus = libraryRun.deck[0].plusLevel;
  const afterWin = resolveLibraryQuizBonus(libraryRun, targetTerm, true);
  assert.equal(afterWin.deck[0].plusLevel, beforePlus + 1);
  assert.equal(afterWin.libraryActionsRemaining, 1);
});

test("buildCardRewardsFromSave guarantees 2 pool cards + 1 never-before-seen trial card on boss victory", () => {
  const poolTerms = ["思う", "守る", "盾", "剣", "光", "言葉"];
  const save = makeTestSave(poolTerms, "思う");
  const baseRun = startNewRun(save, "stage_1", false);
  const bossRun = {
    ...baseRun,
    floor: 8,
    isEndless: true,
    enemy: generateEndlessEnemy(3, 550, () => 0.1),
  };

  const withRewards = buildCardRewardsFromSave(bossRun, save);
  assert.equal(withRewards.cardChoices.length, 3);
  const trialChoice = withRewards.cardChoices.find((c) =>
    c.instanceId.includes("_unseen_")
  );
  assert.ok(trialChoice, "Boss reward should include an unseen trial slot");
  assert.equal(trialChoice.isTemporaryTrial, true);
  assert.equal(save.ownedWords[trialChoice.term], undefined);
  assert.equal(withRewards.offeredUnseenEntriesInRun?.length, 1);
  assert.equal(withRewards.offeredUnseenEntriesInRun?.[0].term, trialChoice.term);
  assert.equal(withRewards.offeredUnseenEntriesInRun?.[0].floor, 8);
});

test("combat number formatters add commas for player HP, defense metrics, and align scientific scale above 1e72", () => {
  assert.equal(formatIntegerWithCommas(101214042437), "101,214,042,437");
  assert.equal(formatDefenseMetricNumber(4208298), "4,208,298");
  assert.equal(formatDefenseMetricNumber(4095844), "4,095,844");
  assert.equal(formatDefenseMetricNumber(112454), "112,454");
  assert.equal(formatDefenseMetricNumber(1.5e13), "1.50e13");
  assert.equal(formatPercentOfRemaining(2.94e210, 2.94e211), "10%");
  assert.equal(formatPercentOfRemaining(5e209, 2.94e211), "1.7%");
  assert.equal(formatPercentOfRemaining(1e200, 2.94e211), "<1%");

  // Below 1e72 scale: Japanese units
  assert.equal(formatCombatAlignedNumber(1.33e57, false), "13.3阿僧祇");
  // Above 1e72 scale: multiplier aligns with scientific notation instead of mixing 阿僧祇 vs e211
  assert.equal(formatCombatAlignedNumber(1.33e57, true), "1.33e57");
  assert.equal(formatCombatAlignedNumber(2.94e211, true), "2.94e211");
});

test("singing_chalice grants flat +15 maxHP on reward skip instead of compounding 10%", () => {
  const save = makeTestSave(["思う", "守る", "盾", "剣", "光", "言葉"], "思う");
  const baseRun = startNewRun(save, "stage_1", false);
  const chaliceRewardRun = {
    ...baseRun,
    phase: "reward_card" as const,
    playerMaxHp: 1000,
    playerHp: 900,
    relicIds: ["singing_chalice"],
    permanentMultBonus: 1,
  };
  const afterSkip = chooseCardReward(chaliceRewardRun, null);
  assert.equal(afterSkip.playerMaxHp, 1015);
  assert.equal(afterSkip.permanentMultBonus, 1.22);
});

test("formatEnemyIntentLabel prevents double scientific suffix like 1.01e24e+24 (#90)", () => {
  assert.equal(formatEnemyIntentLabel("深淵撃 1.01e+24", 1.01e24), "深淵撃 1.01e24");
  assert.equal(formatEnemyIntentLabel("強襲 42", 1.01e24), "強襲 1.01e24");
  assert.equal(formatEnemyIntentLabel("攻撃 1,234", 4208298), "攻撃 4,208,298");

  const save = makeTestSave(["思う", "守る", "盾", "剣", "光", "言葉"], "思う");
  const run = startNewRun(save, "stage_1", false);
  const giantAtkRun = {
    ...run,
    enemy: generateEndlessEnemy(10, 50000, () => 0.1),
    enemyAtkBonus: 1.01e24,
  };
  const intent = getEnemyCurrentIntent(giantAtkRun);
  assert.ok(!intent.label.includes("e+24e") && !intent.label.includes("e24e+24"));
  assert.ok(intent.label.includes("1.01e24"));
});

test("getCommandOutputPreview calculates post-action projected incoming damage (#91)", () => {
  const save = makeTestSave(["盾", "剣", "思う", "守る", "光", "言葉"], "盾");
  const baseRun = startNewRun(save, "stage_1", false);
  const shieldCard = baseRun.hand.find((c) => c.term === "盾") ?? baseRun.hand[0];
  const testRun = {
    ...baseRun,
    energy: 5,
    playerHp: 50,
    playerMaxHp: 100,
    playerShield: 0,
    enemy: {
      ...baseRun.enemy,
      maxHp: 5000,
      pattern: [{ type: "attack" as const, value: 40, label: "強撃 40" }],
    },
    enemyHp: 5000,
    enemyIntentIdx: 0,
  };

  const preview = getCommandOutputPreview(testRun, shieldCard);
  assert.ok(preview.guardShield > 0);
  assert.equal(
    preview.guardPostProjectedDamage,
    Math.max(0, 40 - preview.guardShield)
  );
  assert.ok(preview.guardPostProjectedDamage < 40);
});

test("buildCardRewardsFromSave also guarantees 1 unowned trial card on normal non-boss floors (#93)", () => {
  const save = makeTestSave(["思う", "守る", "盾", "剣", "光", "言葉"], "思う");
  const baseRun = startNewRun(save, "stage_1", false);
  const normalFloorRun = {
    ...baseRun,
    floor: 2,
    enemy: { ...baseRun.enemy, isBoss: false },
  };
  const withRewards = buildCardRewardsFromSave(normalFloorRun, save);
  assert.equal(withRewards.cardChoices.length, 3);
  const trialChoice = withRewards.cardChoices.find((c) => c.isTemporaryTrial);
  assert.ok(trialChoice, "Normal battle reward should include an unowned trial slot");
  assert.equal(save.ownedWords[trialChoice.term], undefined);
});

test("logic_shield_core caps battleGuardMult scaling at 4.5 and shield_shred telegraphs & breaks 65% shield (#94)", () => {
  const save = makeTestSave(["盾", "守る", "思う", "剣", "光", "言葉"], "盾");
  const baseRun = startNewRun(save, "stage_1", false);
  const card = baseRun.hand[0];
  let cur = {
    ...baseRun,
    energy: 30,
    relicIds: ["logic_shield_core"],
    battleGuardMult: 3.8,
  };
  for (let i = 0; i < 4; i++) {
    const copy = { ...card, instanceId: `guard_test_${i}` };
    cur = playCardFromHand(
      { ...cur, hand: [copy] },
      copy.instanceId,
      "guard"
    );
  }
  assert.equal(cur.battleGuardMult, 4.5);
  assert.ok(cur.battleMult > 2.5);

  // Stage 2 elite golem_jargon uses shield_shred in a 3-turn countdown cycle
  const stage2 = getStageDef("stage_2");
  const golem = stage2.enemies.find((e) => e.id === "golem_jargon")!;
  assert.ok(golem.pattern.some((p) => p.type === "shield_shred"));

  const shredRun = {
    ...baseRun,
    enemy: golem,
    enemyHp: golem.maxHp,
    enemyIntentIdx: 0,
    playerHp: 100,
    playerMaxHp: 100,
    playerShield: 100,
  };
  assert.equal(getTurnsUntilShieldShred(shredRun), 3);

  const imminentRun = { ...shredRun, enemyIntentIdx: 2 };
  assert.equal(getTurnsUntilShieldShred(imminentRun), 1);
  const shredIntent = getEnemyCurrentIntent(imminentRun);
  assert.equal(shredIntent.type, "shield_shred");
  // 100 shield -> 65% shredded (remaining 35) vs 24 atk => 0 HP damage
  assert.equal(calcIncomingDamageAgainstShield(shredIntent, 100), 0);
  // vs 50 shield -> 65% shredded = 32 lost, remaining 18 vs 24 atk => 6 HP damage
  assert.equal(calcIncomingDamageAgainstShield(shredIntent, 50), 6);

  const afterTurn = endPlayerTurn({ ...imminentRun, playerShield: 50 });
  assert.equal(afterTurn.playerHp, 94);
});

test("playCardFromHand produces concise 1-line summary and expandable details on retriggers (#95)", () => {
  const save = makeTestSave(["森羅万象", "盾", "思う", "守る", "光", "言葉"], "森羅万象");
  const baseRun = startNewRun(save, "stage_1", false);
  const card = { ...getWordMaster("森羅万象")!, instanceId: "shinra_1", plusLevel: 0 };
  const retriggerRun = {
    ...baseRun,
    energy: 10,
    nextCardRetrigger: 1,
    relicIds: ["tengen_equation"],
    totalCardsPlayedInRun: 7, // next play triggers tengen_equation on 8th card
    hand: [card],
  };
  const next = playCardFromHand(retriggerRun, card.instanceId, "skill");
  const topEntry = next.logEntries?.[0];
  assert.ok(topEntry);
  assert.ok(topEntry.summary.includes("森羅万象") && topEntry.summary.includes("×2回"));
  assert.ok(topEntry.summary.includes("戦闘倍率"));
  assert.ok(
    topEntry.details &&
      topEntry.details.some((d) => d.includes("連続発動：2回")) &&
      topEntry.details.some((d) => d.includes("天元の方程式"))
  );
});

test("calcRunPackPointReward scales uncapped by floor*10 plus 100 clear bonus (300F = 3100pt)", () => {
  assert.equal(
    calcRunPackPointReward(["stage_1"], {
      stageId: "stage_1",
      cleared: true,
      reachedFloor: 300,
    }),
    3100
  );
  assert.equal(
    calcRunPackPointReward([], {
      stageId: "stage_1",
      cleared: true,
      reachedFloor: 300,
    }),
    3160
  );
  assert.equal(
    calcRunPackPointReward(["stage_1"], {
      stageId: "stage_1",
      cleared: true,
      reachedFloor: 5,
    }),
    150
  );
  assert.equal(
    calcRunPackPointReward([], {
      stageId: "stage_1",
      cleared: false,
      reachedFloor: 3,
    }),
    30
  );
});

test("daily high-and-low awards 150 + streak*10 on cash-out, half on miss, and has no streak cap", () => {
  assert.equal(calcDailyHighLowReward(0), 0);
  assert.equal(calcDailyHighLowReward(1), 160);
  assert.equal(calcDailyHighLowReward(5), 200);
  assert.equal(calcDailyHighLowReward(15), 300);
  assert.equal(calcDailyHighLowMissReward(0), 0);
  assert.equal(calcDailyHighLowMissReward(5), 100);

  const baseSave = makeTestSave(
    ["示唆", "剣", "盾", "思う", "守る", "光", "言葉", "論理", "感情", "感覚", "物質", "追撃"],
    "示唆"
  );
  const day1 = "2026-12-13";
  const day2 = "2026-12-14";
  assert.equal(hasDailyHighLowAvailable(baseSave, day1), true);

  // 5 consecutive correct answers -> cash out 200 pt
  let cur = baseSave;
  const streakTerms = ["示唆", "剣", "盾", "思う", "守る"];
  for (const term of streakTerms) {
    const r = resolveDailyHighLowAnswerInSave(cur, term, true, day1);
    assert.equal(r.status, "in_progress");
    cur = r.next;
  }
  assert.equal(cur.dailyHighLow?.streak, 5);
  assert.equal(getPackPoints(cur), 1000); // pending until cash out or miss
  const cashed = cashOutDailyHighLowInSave(cur, day1);
  assert.equal(cashed.status, "cashed_out");
  assert.equal(cashed.awardedPoints, 200);
  assert.equal(getPackPoints(cashed.next), 1200);
  assert.equal(hasDailyHighLowAvailable(cashed.next, day1), false);
  assert.equal(hasDailyHighLowAvailable(cashed.next, day2), true);

  // Miss on day 2 after 12 wins -> half of (150 + 12*10) = 135 pt
  let day2Save = cashed.next;
  for (let i = 0; i < 12; i++) {
    day2Save = resolveDailyHighLowAnswerInSave(day2Save, `word_${i}`, true, day2).next;
  }
  const busted = resolveDailyHighLowAnswerInSave(day2Save, "word_12", false, day2);
  assert.equal(busted.status, "busted");
  assert.equal(busted.awardedPoints, 135);
  assert.equal(getPackPoints(busted.next), 1335);
  assert.equal(hasDailyHighLowAvailable(busted.next, day2), false);

  // Miss on Q1 (streak 0) -> 0 pt
  const instantMiss = resolveDailyHighLowAnswerInSave(baseSave, "示唆", false, day1);
  assert.equal(instantMiss.status, "busted");
  assert.equal(instantMiss.awardedPoints, 0);
  assert.equal(getPackPoints(instantMiss.next), 1000);
});

test("firstInfFloor and firstInfElapsedMs lock on the first Infinity hit and formatDurationMs formats times", () => {
  assert.equal(formatDurationMs(12_340), "12.3秒");
  assert.equal(formatDurationMs(252_000), "4分12秒");
  assert.equal(formatDurationMs(3_785_000), "1時間03分05秒");
  assert.equal(formatDurationMs(null), "--");

  const save = makeTestSave(["剣", "盾", "思う", "守る", "光", "言葉"], "剣");
  const baseRun = startNewRun(save, "stage_1", false);
  const card = baseRun.hand[0];
  const floor11Run = {
    ...baseRun,
    floor: 11,
    startedAtMs: Date.now() - 185_000,
    battleMult: 1e308,
    energy: 10,
    enemyHp: 1e308,
    enemyShield: 0,
  };
  const afterFirstInf = playCardFromHand(floor11Run, card.instanceId, "attack");
  assert.equal(afterFirstInf.maxDamageDealt, Infinity);
  assert.equal(afterFirstInf.firstInfFloor, 11);
  assert.ok(
    afterFirstInf.firstInfElapsedMs != null &&
      afterFirstInf.firstInfElapsedMs >= 180_000
  );

  // Reaching deeper floor and hitting Infinity again does NOT overwrite firstInfFloor
  const card2 = afterFirstInf.hand[0] ?? { ...card, instanceId: "copy_2" };
  const floor17Run = {
    ...afterFirstInf,
    floor: 17,
    phase: "battle" as const,
    hand: [card2],
    enemyHp: 1e308,
    energy: 10,
    battleMult: 1e308,
  };
  const afterLaterInf = playCardFromHand(floor17Run, card2.instanceId, "attack");
  assert.equal(afterLaterInf.firstInfFloor, 11);
  assert.equal(afterLaterInf.firstInfElapsedMs, afterFirstInf.firstInfElapsedMs);
});
