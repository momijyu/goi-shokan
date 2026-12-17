import { generateEndlessEnemy, getStageDef, type StageDef } from "@/data/enemies";
import {
  BLACK_COVENANT_RELICS,
  getRelicDef,
  NORMAL_RELICS,
  REPEATABLE_RELICS,
  WHITE_REVELATION_RELICS,
} from "@/data/relics";
import {
  getWordMaster,
  WORD_MASTER_LIST,
} from "@/data/words";
import {
  createSeededRng,
  formatDefenseMetricNumber,
  formatEnemyIntentLabel,
  formatJapaneseNumber,
  getTodayJstDateKey,
  hashStringToSeed,
} from "@/lib/bignum";
import {
  getScaledSkillMultStep,
  PLUS_STAT_STEP,
  SELF_HARM_MULT_HP_STEP,
  type Attribute,
  type BattleCard,
  type CommandRole,
  type EnemyDef,
  type EnemyIntent,
  type EnemyIntentType,
  type PlayerSaveData,
  type RelicDef,
  type WordMasterEntry,
} from "@/types/game";

export const MAX_HAND_SIZE = 10;

export type RunDeckMode = "standard" | "random" | "impromptu";
export type RandomDeckStyle = "chaos" | "mult" | "self_harm" | "chain";

export const RANDOM_STYLE_META: {
  id: RandomDeckStyle;
  label: string;
  description: string;
}[] = [
  {
    id: "chaos",
    label: "おまかせ（全語彙）",
    description: "全語彙マスターから完全無作為に初期デッキ・報酬を抽選",
  },
  {
    id: "mult",
    label: "乗算・重撃",
    description: "戦闘乗算・次札乗算・貫通・再発動系を中心に選出",
  },
  {
    id: "self_harm",
    label: "自傷・背水『不』",
    description: "自傷・背水・『不』反転と『不』カードが必ず混ざる即席構成",
  },
  {
    id: "chain",
    label: "連鎖・手数",
    description: "ドロー・コスト回復・スキル連鎖・追撃系を中心に選出",
  },
];

export interface StartRunOptions {
  mode?: RunDeckMode;
  randomStyle?: RandomDeckStyle;
  impromptuEntries?: WordMasterEntry[];
}

export type RunPhase =
  | "battle"
  | "reward_card"
  | "reward_relic"
  | "event_covenant"
  | "event_library"
  | "stage_clear"
  | "gameover";

export interface BattleLogEntry {
  id: string;
  summary: string;
  details?: string[];
}
export interface OutputBreakdown {
  baseOutput: number;
  flatAdd: number;
  multiplier: number;
  retriggers: number;
  finalOutput: number;
  role: CommandRole;
  cardTerm: string;
  didDamage?: boolean;
  didShield?: boolean;
}

export interface RunState {
  runId: string;
  stageId: string;
  stageName: string;
  isDaily: boolean;
  dailyDate?: string | null;
  runMode: RunDeckMode;
  randomStyle?: RandomDeckStyle;
  impromptuPool?: WordMasterEntry[];
  rngSeed: number;
  rngStep: number;
  phase: RunPhase;
  floor: number;
  totalStageFloors: number;
  isEndless: boolean;
  turn: number;
  cardsPlayedThisTurn: number;
  prevTurnCardsPlayed: number;
  totalCardsPlayedInBattle: number;
  totalCardsPlayedInRun: number;
  totalAttacksPlayedInRun: number;
  tengenPermanentMult: number;
  permanentFlatAdd: number;
  permanentBaseMult: number;
  permanentMultBonus: number;

  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  energy: number;
  carryOverEnergy: number;
  maxEnergy: number;

  deck: BattleCard[];
  drawPile: BattleCard[];
  hand: BattleCard[];
  discardPile: BattleCard[];
  playedThisTurn: BattleCard[];
  relicIds: string[];

  // Battle-scoped scaling state
  battleFlatAdd: number;
  battleMult: number;
  battleGuardMult: number;
  nextCardMult: number;
  nextCardRetrigger: number;
  nextAttackMult: number;
  nextAttackFlatAdd: number;
  nextFInverted: boolean;
  nextFInvertMult: number;
  pendingSelfHarmPctAfterAttack: number;
  selfHarmHpTotalInBattle: number;
  selfHarmCountInBattle: number;
  skillsPlayedThisTurn: number;
  attacksPlayedThisTurn: number;
  guardsPlayedInBattle: number;
  energySpentThisTurn: number;
  attrsPlayedThisTurn: Attribute[];
  posPlayedThisTurn: string[];
  lastCombatAction: { role: "attack" | "guard"; output: number } | null;
  lastAttrPlayed: Attribute | null;
  attrsPlayedThisBattle: Attribute[];
  fourElementsTriggeredThisBattle: boolean;
  firstAttackUsedInBattle: boolean;
  firstCost2PlusUsedThisTurn: boolean;
  penNibReady: boolean;
  enemyWeakenPct: number;
  freeExtremeUsedThisTurn: boolean;
  highRankCostDiscountThisTurn: number;
  englishCostDiscountThisTurn: number;
  nextCardCostDiscountThisTurn: number;
  zeroCostTriggersThisTurn: number;
  tsuneRebelDrawsThisTurn: number;
  librarySkillDrawsThisTurn: number;
  vowShieldAttackCountThisTurn: number;
  survivorFangHealsThisTurn: number;
  sereneHealTriggersThisTurn: number;
  compassTriggeredThisTurn: boolean;
  whiteRingTriggeredThisTurn: boolean;
  staircaseStep: 0 | 1 | 2 | 3;
  cardCostOverrides: Record<string, number>;
  mummifiedZeroIds: string[];
  lastDamageTermInBattle?: string | null;
  consecutiveSameTermAttackCount?: number;
  offeredUnseenEntriesInRun?: { term: string; floor: number }[];

  // Enemy state
  enemy: EnemyDef;
  enemyHp: number;
  enemyShield: number;
  enemyAtkBonus: number;
  enemyIntentIdx: number;

  // Rewards & Events
  ownedVocabularyCount: number;
  cardChoices: BattleCard[];
  relicChoices: RelicDef[];
  covenantRefusedCount: number;
  covenantIsWhite: boolean;
  covenantOfferedRelic: RelicDef | null;
  covenantOfferedBlack: RelicDef | null;
  covenantOfferedWhite: RelicDef | null;
  libraryActionsRemaining: number;

  // Logs & Stats
  startedAtMs?: number;
  firstInfFloor?: number | null;
  firstInfElapsedMs?: number | null;
  lastOutput: OutputBreakdown | null;
  maxDamageDealt: number;
  encounteredEnemyIds: string[];
  logs: string[];
  logEntries?: BattleLogEntry[];
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function toBattleCard(
  entry: WordMasterEntry,
  plusLevel: number,
  suffix: string,
  isTemporaryTrial = false
): BattleCard {
  return {
    ...entry,
    instanceId: `${entry.term}_${suffix}_${Math.random().toString(36).slice(2, 7)}`,
    plusLevel,
    isTemporaryTrial,
  };
}

function pickEnemyForFloor(
  stage: StageDef,
  floor: number,
  isEndless: boolean,
  rng: () => number
): EnemyDef {
  if (isEndless) {
    const endlessDepth = floor - stage.totalFloors;
    return generateEndlessEnemy(endlessDepth, stage.boss.maxHp, rng);
  }
  if (floor >= stage.totalFloors) {
    return stage.boss;
  }
  const pool = stage.enemies;
  const idx = Math.floor(rng() * pool.length);
  const picked = pool[idx];
  const scale = 1 + (floor - 1) * 0.18;
  const earlyMult =
    stage.earlyHalfHpFloors && floor <= stage.earlyHalfHpFloors ? 0.5 : 1;
  return {
    ...picked,
    maxHp: Math.max(1, Math.floor(picked.maxHp * scale * earlyMult)),
  };
}

function getEnemyBaseMaxAtk(enemy: EnemyDef): number {
  const atkValues = enemy.pattern
    .filter((p) => p.type === "attack" || p.type === "heavy_attack")
    .map((p) => p.value);
  return atkValues.length > 0 ? Math.max(...atkValues) : 20;
}

export function getEnemyCurrentIntent(state: RunState): EnemyIntent {
  const base = state.enemy.pattern[state.enemyIntentIdx % state.enemy.pattern.length];
  const isEnragedOverride =
    state.turn >= 6 &&
    state.enemyAtkBonus > 0 &&
    base.type !== "attack" &&
    base.type !== "heavy_attack" &&
    base.type !== "shield_shred";
  if (
    base.type === "attack" ||
    base.type === "heavy_attack" ||
    base.type === "shield_shred" ||
    isEnragedOverride
  ) {
    const baseAtk = isEnragedOverride ? getEnemyBaseMaxAtk(state.enemy) : base.value;
    const sereneMult = state.relicIds.includes("white_revelation_serene") ? 0.7 : 1;
    const redBullMult = state.relicIds.includes("red_bull_idol") ? 0.75 : 1;
    const berserkMult = state.relicIds.includes("black_pact_berserk_stone") ? 1.45 : 1;
    // Weaken reduces the enemy's base attack, while bonus ATK from enrage/buffs bypasses weaken
    const weakenedBase = Math.floor(
      baseAtk *
        sereneMult *
        redBullMult *
        berserkMult *
        (1 - state.enemyWeakenPct / 100)
    );
    const totalAtk = Math.max(1, weakenedBase + Math.floor(state.enemyAtkBonus * berserkMult));
    const resolvedType: EnemyIntentType = isEnragedOverride ? "heavy_attack" : base.type;
    const resolvedLabel = isEnragedOverride
      ? `激昂強襲 ${formatDefenseMetricNumber(totalAtk)}`
      : formatEnemyIntentLabel(base.label, totalAtk);
    return {
      type: resolvedType,
      value: totalAtk,
      label: resolvedLabel,
    };
  }
  return base;
}

export function isAttackEnemyIntent(type: EnemyIntentType): boolean {
  return type === "attack" || type === "heavy_attack" || type === "shield_shred";
}

export function calcIncomingDamageAgainstShield(
  intent: EnemyIntent,
  playerShield: number
): number {
  if (!isAttackEnemyIntent(intent.type)) return 0;
  const effectiveShield =
    intent.type === "shield_shred"
      ? Math.max(0, playerShield - Math.floor(playerShield * 0.65))
      : playerShield;
  return Math.max(0, intent.value - effectiveShield);
}

/**
 * Returns how many turns until the enemy next uses `shield_shred` (1 = end of this turn,
 * 2 = next enemy turn, 3 = 2 turns ahead), or null if the enemy lacks `shield_shred`.
 */
export function getTurnsUntilShieldShred(state: RunState): number | null {
  const len = state.enemy.pattern.length;
  if (len === 0) return null;
  for (let offset = 0; offset < len; offset++) {
    const p = state.enemy.pattern[(state.enemyIntentIdx + offset) % len];
    if (p.type === "shield_shred") {
      return offset + 1;
    }
  }
  return null;
}

function pickRandomByRarity(
  ownedList: WordMasterEntry[],
  rank: "N" | "R",
  count: number,
  rng: () => number,
  excludeTerm?: string
): WordMasterEntry[] {
  const ownedPool = shuffleWithRng(
    ownedList.filter((w) => w.rank === rank && w.term !== excludeTerm),
    rng
  );
  const picked: WordMasterEntry[] = ownedPool.slice(0, count);
  if (picked.length < count) {
    const used = new Set(picked.map((p) => p.term));
    const fallbackPool = shuffleWithRng(
      WORD_MASTER_LIST.filter(
        (w) => w.rank === rank && w.term !== excludeTerm && !used.has(w.term)
      ),
      rng
    );
    picked.push(...fallbackPool.slice(0, count - picked.length));
  }
  return picked;
}

const STYLE_SKILL_MAP: Record<Exclude<RandomDeckStyle, "chaos">, Set<WordMasterEntry["skillType"]>> = {
  mult: new Set(["mult_battle", "mult_next", "pierce_burst", "retrigger_next"]),
  self_harm: new Set([
    "desperation_mult",
    "sacrifice_mult",
    "vengeance_flat",
    "self_harm_mult",
    "curse_stack",
    "moroha_edge",
    "f_resonance",
    "f_invert",
    "f_sacrifice",
    "chaos_curse",
  ]),
  chain: new Set([
    "draw",
    "energy",
    "skill_chain",
    "cost_amp",
    "pursuit_combo",
    "diversity_mult",
    "mimic_last",
    "accumulate_cards",
    "retrigger_next",
    "english_link",
    "english_discount",
  ]),
};

function matchesRandomStyle(word: WordMasterEntry, style: RandomDeckStyle): boolean {
  if (style === "chaos") return true;
  return STYLE_SKILL_MAP[style].has(word.skillType);
}

function buildRandomStarterDeck(
  style: RandomDeckStyle,
  save: PlayerSaveData,
  rng: () => number
): BattleCard[] {
  const picked: WordMasterEntry[] = [];
  const used = new Set<string>();

  const pickFrom = (candidates: WordMasterEntry[], count: number) => {
    const shuffled = shuffleWithRng(
      candidates.filter((w) => !used.has(w.term)),
      rng
    );
    for (const item of shuffled.slice(0, count)) {
      used.add(item.term);
      picked.push(item);
    }
  };

  if (style === "chaos") {
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank === "N"), 3);
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank === "R"), 2);
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank === "SR"), 1);
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank === "SSR" || w.rank === "UR"), 1);
  } else if (style === "self_harm") {
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => w.cost <= 1 && (w.rank === "N" || w.rank === "R")
      ),
      2
    );
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank === "F"), 1);
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => matchesRandomStyle(w, "self_harm") && w.rank !== "F" && w.rank !== "SSR"
      ),
      3
    );
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => matchesRandomStyle(w, "self_harm") && (w.rank === "SSR" || w.rank === "SR")
      ),
      1
    );
  } else {
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => w.cost <= 1 && (w.rank === "N" || w.rank === "R") && matchesRandomStyle(w, style)
      ),
      2
    );
    pickFrom(
      WORD_MASTER_LIST.filter((w) => w.cost <= 1 && (w.rank === "N" || w.rank === "R")),
      1
    );
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => matchesRandomStyle(w, style) && (w.rank === "R" || w.rank === "SR")
      ),
      3
    );
    pickFrom(
      WORD_MASTER_LIST.filter(
        (w) => matchesRandomStyle(w, style) && (w.rank === "SSR" || w.rank === "UR")
      ),
      1
    );
  }

  if (picked.length < 7) {
    pickFrom(WORD_MASTER_LIST.filter((w) => w.rank !== "F"), 7 - picked.length);
  }

  return picked.map((entry, i) =>
    toBattleCard(entry, 0, `rand_${style}_${i}`, !save.ownedWords[entry.term])
  );
}

function buildImpromptuStarterDeck(
  entries: WordMasterEntry[],
  rng: () => number
): { deck: BattleCard[]; pool: WordMasterEntry[] } {
  const uniqueMap = new Map<string, WordMasterEntry>();
  for (const e of entries) {
    if (!uniqueMap.has(e.term)) uniqueMap.set(e.term, e);
  }
  const pool = Array.from(uniqueMap.values());
  if (pool.length === 0) {
    const fallback = WORD_MASTER_LIST.slice(0, 6);
    return {
      deck: fallback.map((e, i) => toBattleCard(e, 0, `imp_fb_${i}`, false)),
      pool: fallback,
    };
  }

  const deck: BattleCard[] = [];
  if (pool.length <= 6) {
    pool.forEach((entry, i) => {
      deck.push(toBattleCard(entry, 0, `imp_${i}`, false));
    });
    const cycled = shuffleWithRng(pool, rng);
    let idx = 0;
    while (deck.length < 6) {
      const entry = cycled[idx % cycled.length];
      deck.push(toBattleCard(entry, 0, `imp_dup_${idx}`, false));
      idx += 1;
    }
    return { deck, pool };
  }

  const lowCost = shuffleWithRng(pool.filter((w) => w.cost <= 1), rng);
  const higher = pool.filter((w) => w.cost > 1);
  const chosen: WordMasterEntry[] = [];
  const used = new Set<string>();

  for (const w of lowCost.slice(0, 4)) {
    used.add(w.term);
    chosen.push(w);
  }
  for (const w of [...higher, ...lowCost]) {
    if (chosen.length >= 7) break;
    if (!used.has(w.term)) {
      used.add(w.term);
      chosen.push(w);
    }
  }
  return {
    deck: chosen.map((entry, i) => toBattleCard(entry, 0, `imp_${i}`, false)),
    pool,
  };
}

function applyOpeningEnemyGimmick(
  enemy: EnemyDef,
  discardPile: BattleCard[],
  relicIds: string[],
  floor: number,
  logs: string[]
): void {
  if (enemy.gimmickType !== "curse_aura") return;
  if (relicIds.includes("white_revelation_pure")) {
    logs.unshift("無垢なる刃が【口癖汚染】の『不』混入を弾き返した！");
    return;
  }
  const curseWord = getWordMaster("やばい");
  if (curseWord) {
    discardPile.push(toBattleCard(curseWord, 0, `aura_${floor}`));
    logs.unshift(
      `${enemy.name} の特性【口癖汚染】：捨札に『不：やばい』が1枚混入！`
    );
  }
}

function extractOpeningAceCard(
  drawPile: BattleCard[],
  runMode: RunDeckMode
): BattleCard | null {
  if (runMode !== "standard") return null;
  const aceIdx = drawPile.findIndex((c) => c.instanceId.includes("_ace_"));
  if (aceIdx === -1) return null;
  return drawPile.splice(aceIdx, 1)[0];
}

export function computeEnemyDefenseMult(
  gimmickType: EnemyDef["gimmickType"],
  cardsPlayedThisTurn: number,
  cardCost: number,
  ignoreReduction: boolean,
  repeatAttackCount = 0
): number {
  let defenseMult = 1;
  if (gimmickType === "combo_armor") {
    defenseMult *= cardsPlayedThisTurn < 3 ? 0.65 : 1.4;
  }
  if (gimmickType === "heavy_dampen" && cardCost >= 2) {
    defenseMult *= 0.6;
  }
  if (gimmickType === "repeat_resist") {
    if (repeatAttackCount === 1) {
      defenseMult *= 0.55;
    } else if (repeatAttackCount >= 2) {
      defenseMult *= 0.25;
    }
  }
  if (ignoreReduction && defenseMult < 1) {
    defenseMult = 1;
  }
  return defenseMult;
}

export function startNewRun(
  save: PlayerSaveData,
  stageId: string,
  isDaily: boolean,
  options?: StartRunOptions
): RunState {
  const stage = getStageDef(stageId);
  const dailyDate = isDaily ? getTodayJstDateKey() : null;
  const seed = dailyDate
    ? hashStringToSeed(`daily_${dailyDate}`)
    : hashStringToSeed(`${Date.now()}_${Math.random()}`);
  const rng = createSeededRng(seed);

  const runMode: RunDeckMode =
    options?.mode ??
    (stage.id === "stage_random"
      ? "random"
      : stage.id === "stage_impromptu"
        ? "impromptu"
        : "standard");
  const randomStyle: RandomDeckStyle = options?.randomStyle ?? "chaos";

  let deck: BattleCard[] = [];
  let impromptuPool: WordMasterEntry[] | undefined;

  if (runMode === "random") {
    deck = buildRandomStarterDeck(randomStyle, save, rng);
  } else if (runMode === "impromptu" && options?.impromptuEntries?.length) {
    const built = buildImpromptuStarterDeck(options.impromptuEntries, rng);
    deck = built.deck;
    impromptuPool = built.pool;
  } else {
    const aceOwned =
      save.ownedWords[save.aceTerm] ??
      getWordMaster(save.aceTerm) ??
      getWordMaster("示唆")!;

    const ownedList = Object.values(save.ownedWords);
    // Build randomized starter deck from owned words by rarity quota: 常×4 + 良×2 + エース×1
    const starterNormals = pickRandomByRarity(ownedList, "N", 4, rng, aceOwned.term);
    const starterRares = pickRandomByRarity(ownedList, "R", 2, rng, aceOwned.term);

    deck = [...starterNormals, ...starterRares].map((entry, i) =>
      toBattleCard(entry, 0, `start_${i}`)
    );
    deck.push(toBattleCard(aceOwned, 0, "ace"));
  }

  const ownedListCount = Object.keys(save.ownedWords).length;
  const enemyRng = createSeededRng(seed ^ 0x9e3779b9);
  const firstEnemy = pickEnemyForFloor(stage, 1, false, enemyRng);
  const drawPile = shuffleWithRng(deck, rng);
  const openingAce = extractOpeningAceCard(drawPile, runMode);
  const openingLimit = Math.min(MAX_HAND_SIZE, 5);
  const nonAceCount = Math.max(0, openingLimit - (openingAce ? 1 : 0));
  const drawnRest = drawPile.slice(0, nonAceCount);
  const hand = openingAce ? [openingAce, ...drawnRest] : drawnRest;
  const remainingDraw = drawPile.slice(drawnRest.length);
  const initialDiscard: BattleCard[] = [];
  const startLogs = [`第1階：${firstEnemy.name} が立ちはだかる！`];
  applyOpeningEnemyGimmick(firstEnemy, initialDiscard, [], 1, startLogs);

  const styleMeta = RANDOM_STYLE_META.find((s) => s.id === randomStyle);
  const resolvedStageName = dailyDate
    ? `日替わり迷宮 (${dailyDate})`
    : runMode === "random" && styleMeta && randomStyle !== "chaos"
      ? `${stage.name}（${styleMeta.label}）`
      : stage.name;

  return {
    runId: `run_${Date.now()}`,
    stageId: stage.id,
    stageName: resolvedStageName,
    isDaily,
    dailyDate,
    runMode,
    randomStyle: runMode === "random" ? randomStyle : undefined,
    impromptuPool,
    rngSeed: seed,
    rngStep: 10,
    phase: "battle",
    floor: 1,
    totalStageFloors: stage.totalFloors,
    isEndless: false,
    turn: 1,
    cardsPlayedThisTurn: 0,
    prevTurnCardsPlayed: 0,
    totalCardsPlayedInBattle: 0,
    totalCardsPlayedInRun: 0,
    totalAttacksPlayedInRun: 0,
    tengenPermanentMult: 1,
    permanentFlatAdd: 0,
    permanentBaseMult: 1,
    permanentMultBonus: 1,
    playerHp: 80,
    playerMaxHp: 80,
    playerShield: 0,
    energy: 3,
    carryOverEnergy: 0,
    maxEnergy: 3,
    deck,
    drawPile: remainingDraw,
    hand,
    discardPile: initialDiscard,
    playedThisTurn: [],
    relicIds: [],
    battleFlatAdd: 0,
    battleMult: 1,
    battleGuardMult: 1,
    nextCardMult: 1,
    nextCardRetrigger: 0,
    nextAttackMult: 1,
    nextAttackFlatAdd: 0,
    nextFInverted: false,
    nextFInvertMult: 1,
    pendingSelfHarmPctAfterAttack: 0,
    selfHarmHpTotalInBattle: 0,
    selfHarmCountInBattle: 0,
    skillsPlayedThisTurn: 0,
    attacksPlayedThisTurn: 0,
    guardsPlayedInBattle: 0,
    energySpentThisTurn: 0,
    attrsPlayedThisTurn: [],
    posPlayedThisTurn: [],
    lastCombatAction: null,
    lastAttrPlayed: null,
    attrsPlayedThisBattle: [],
    fourElementsTriggeredThisBattle: false,
    firstAttackUsedInBattle: false,
    firstCost2PlusUsedThisTurn: false,
    penNibReady: false,
    enemyWeakenPct: 0,
    freeExtremeUsedThisTurn: false,
    highRankCostDiscountThisTurn: 0,
    englishCostDiscountThisTurn: 0,
    nextCardCostDiscountThisTurn: 0,
    zeroCostTriggersThisTurn: 0,
    tsuneRebelDrawsThisTurn: 0,
    librarySkillDrawsThisTurn: 0,
    vowShieldAttackCountThisTurn: 0,
    survivorFangHealsThisTurn: 0,
    sereneHealTriggersThisTurn: 0,
    compassTriggeredThisTurn: false,
    whiteRingTriggeredThisTurn: false,
    staircaseStep: 0,
    cardCostOverrides: {},
    mummifiedZeroIds: [],
    lastDamageTermInBattle: null,
    consecutiveSameTermAttackCount: 0,
    offeredUnseenEntriesInRun: [],
    enemy: firstEnemy,
    enemyHp: firstEnemy.maxHp,
    enemyShield: 0,
    enemyAtkBonus: 0,
    enemyIntentIdx: 0,
    ownedVocabularyCount: ownedListCount,
    cardChoices: [],
    relicChoices: [],
    covenantRefusedCount: 0,
    covenantIsWhite: false,
    covenantOfferedRelic: null,
    covenantOfferedBlack: null,
    covenantOfferedWhite: null,
    libraryActionsRemaining: 0,
    startedAtMs: Date.now(),
    firstInfFloor: null,
    firstInfElapsedMs: null,
    lastOutput: null,
    maxDamageDealt: 0,
    encounteredEnemyIds: [firstEnemy.id],
    logs: startLogs,
    logEntries: startLogs.map((summary, idx) => ({
      id: `init_${idx}`,
      summary,
    })),
  };
}

export function getHandLimit(relicIds: string[]): number {
  return relicIds.includes("black_pact_truncate") ? 6 : MAX_HAND_SIZE;
}

export function getTurnMaxEnergy(relicIds: string[], turn = 1): number {
  let energy = 3;
  if (relicIds.includes("kotodama_fountain")) energy += 1;
  if (relicIds.includes("black_pact_glass")) energy += 2;
  if (relicIds.includes("white_revelation_apex")) energy += 1;
  if (relicIds.includes("black_pact_blitz") && turn <= 2) energy += 3;
  if (relicIds.includes("black_pact_choker")) energy += 3;
  if (relicIds.includes("black_pact_berserk_stone")) energy += 2;
  if (relicIds.includes("calm_teapot") && turn === 1) energy += 2;
  if (relicIds.includes("white_revelation_astral") && turn % 2 === 0) energy += 2;
  energy += relicIds.filter((id) => id === "blessing_mult_2").length;
  if (relicIds.includes("empty_pocket")) energy -= 1;
  if (relicIds.includes("black_pact_solo")) energy -= 1;
  return Math.max(1, energy);
}

export function getTurnDrawCount(
  relicIds: string[],
  isTurnOne: boolean,
  turn = 1,
  prevTurnCardsPlayed = 99,
  leftoverBonusDraw = 0
): number {
  let count = 5;
  if (relicIds.includes("chi_honryu")) count += 2;
  if (relicIds.includes("white_revelation_apex")) count += 1;
  if (relicIds.includes("black_pact_chaos_eye")) count += 2;
  count += relicIds.filter((id) => id === "blessing_mult_2").length;
  if (isTurnOne && relicIds.includes("sokudoku_master")) count += 3;
  if (isTurnOne && relicIds.includes("black_pact_glass")) count += 1;
  if (!isTurnOne && relicIds.includes("calm_teapot") && prevTurnCardsPlayed <= 3) {
    count += 2;
  }
  if (!isTurnOne && relicIds.includes("white_revelation_astral") && turn % 2 === 0) {
    count += 2;
  }
  count += leftoverBonusDraw;
  return Math.max(3, count);
}

export function isEnglishCardTerm(term: string): boolean {
  return /^[A-Za-z][A-Za-z0-9-]*$/.test(term);
}

export function getEffectiveCardCost(state: RunState, card: BattleCard): number {
  if (state.relicIds.includes("first_zero") && state.cardsPlayedThisTurn === 0) {
    return 0;
  }
  if (state.mummifiedZeroIds.includes(card.instanceId)) {
    return 0;
  }
  const hasTsuneRebel = state.relicIds.includes("tsune_rebel");
  const hasWhiteOmega = state.relicIds.includes("white_revelation_omega");
  if (hasTsuneRebel && card.rank === "N") return 0;
  if (hasWhiteOmega && card.rank === "SSR" && !state.freeExtremeUsedThisTurn) return 0;

  const hasOverride = state.cardCostOverrides[card.instanceId] !== undefined;
  const baseCost = hasOverride
    ? state.cardCostOverrides[card.instanceId]
    : card.cost;
  let effective =
    baseCost -
    state.nextCardCostDiscountThisTurn -
    (isEnglishCardTerm(card.term) ? state.englishCostDiscountThisTurn : 0);
  if (
    state.relicIds.includes("black_pact_heavy") &&
    (card.rank === "N" || card.rank === "R")
  ) {
    effective = hasOverride ? Math.min(3, effective + 1) : effective + 1;
  }
  if (state.relicIds.includes("white_revelation_foresight") && state.turn === 1) {
    effective -= 1;
  }
  if (
    state.relicIds.includes("tsune_resonator") &&
    state.highRankCostDiscountThisTurn > 0 &&
    (card.rank === "SR" || card.rank === "SSR" || card.rank === "UR")
  ) {
    effective -= state.highRankCostDiscountThisTurn;
  }
  return Math.max(0, effective);
}

export interface CommandOutputPreview {
  attackDamage: number;
  attackHpDamage: number;
  attackHpPercent: number;
  attackRetriggers: number;
  attackLethal: boolean;
  attackPostProjectedDamage: number;
  attackPostLethal: boolean;
  guardShield: number;
  guardRetriggers: number;
  guardPostProjectedDamage: number;
  guardPostLethal: boolean;
  skillDamage: number;
  skillHpDamage: number;
  skillHpPercent: number;
  skillShield: number;
  skillRetriggers: number;
  skillPostProjectedDamage: number;
  skillPostLethal: boolean;
}

function calcPostActionIncoming(resState: RunState): {
  projectedDamage: number;
  lethal: boolean;
} {
  if (resState.enemyHp <= 0 || resState.phase !== "battle") {
    return { projectedDamage: 0, lethal: false };
  }
  const intentAfter = getEnemyCurrentIntent(resState);
  const projectedDamage = calcIncomingDamageAgainstShield(
    intentAfter,
    resState.playerShield
  );
  return {
    projectedDamage,
    lethal: projectedDamage >= resState.playerHp,
  };
}

function cloneStateForPreview(state: RunState, minEnergy: number): RunState {
  return {
    ...state,
    energy: Math.max(state.energy, minEnergy),
    enemy: { ...state.enemy },
    relicIds: [...state.relicIds],
    deck: [...state.deck],
    drawPile: [...state.drawPile],
    hand: [...state.hand],
    discardPile: [...state.discardPile],
    playedThisTurn: [...state.playedThisTurn],
    attrsPlayedThisTurn: [...state.attrsPlayedThisTurn],
    posPlayedThisTurn: [...state.posPlayedThisTurn],
    attrsPlayedThisBattle: [...state.attrsPlayedThisBattle],
    mummifiedZeroIds: [...state.mummifiedZeroIds],
    cardCostOverrides: { ...state.cardCostOverrides },
    logs: [],
    logEntries: [],
  };
}

/**
 * Dry-runs playCardFromHand for Attack / Skill / Guard on an isolated snapshot
 * so the UI can show exact expected damage/shield numbers (including all active
 * battle/next-card multipliers, retriggers, enemy gimmicks, and relics).
 */
export function getCommandOutputPreview(
  state: RunState,
  card: BattleCard
): CommandOutputPreview {
  if (state.phase !== "battle") {
    return {
      attackDamage: 0,
      attackHpDamage: 0,
      attackHpPercent: 0,
      attackRetriggers: 1,
      attackLethal: false,
      attackPostProjectedDamage: 0,
      attackPostLethal: false,
      guardShield: 0,
      guardRetriggers: 1,
      guardPostProjectedDamage: 0,
      guardPostLethal: false,
      skillDamage: 0,
      skillHpDamage: 0,
      skillHpPercent: 0,
      skillShield: 0,
      skillRetriggers: 1,
      skillPostProjectedDamage: 0,
      skillPostLethal: false,
    };
  }

  const cost = getEffectiveCardCost(state, card);
  const hasOverclock = state.relicIds.includes("overclock");
  const minEnergy = state.energy >= cost || hasOverclock ? state.energy : cost;

  const atkRes = playCardFromHand(
    cloneStateForPreview(state, minEnergy),
    card.instanceId,
    "attack"
  );
  const attackDamage = atkRes.lastOutput?.didDamage ? atkRes.lastOutput.finalOutput : 0;
  const attackHpDamage = Math.max(0, state.enemyHp - atkRes.enemyHp);
  const attackHpPercent =
    state.enemyHp > 0
      ? Math.min(100, (attackHpDamage / state.enemyHp) * 100)
      : 0;
  const attackRetriggers = atkRes.lastOutput?.retriggers ?? 1;
  const attackLethal = attackDamage > 0 && atkRes.enemyHp <= 0;
  const atkPost = calcPostActionIncoming(atkRes);

  let guardShield = 0;
  let guardRetriggers = 1;
  let guardPost = calcPostActionIncoming(state);
  if (!state.relicIds.includes("black_pact_solo")) {
    const guardRes = playCardFromHand(
      cloneStateForPreview(state, minEnergy),
      card.instanceId,
      "guard"
    );
    guardShield = guardRes.lastOutput?.didShield ? guardRes.lastOutput.finalOutput : 0;
    guardRetriggers = guardRes.lastOutput?.retriggers ?? 1;
    guardPost = calcPostActionIncoming(guardRes);
  }

  const skillRes = playCardFromHand(
    cloneStateForPreview(state, minEnergy),
    card.instanceId,
    "skill"
  );
  const skillDamage = skillRes.lastOutput?.didDamage ? skillRes.lastOutput.finalOutput : 0;
  const skillHpDamage = Math.max(0, state.enemyHp - skillRes.enemyHp);
  const skillHpPercent =
    state.enemyHp > 0
      ? Math.min(100, (skillHpDamage / state.enemyHp) * 100)
      : 0;
  const skillShield = skillRes.lastOutput?.didShield ? skillRes.lastOutput.finalOutput : 0;
  const skillRetriggers = skillRes.lastOutput?.retriggers ?? 1;
  const skillPost = calcPostActionIncoming(skillRes);

  return {
    attackDamage,
    attackHpDamage,
    attackHpPercent,
    attackRetriggers,
    attackLethal,
    attackPostProjectedDamage: atkPost.projectedDamage,
    attackPostLethal: atkPost.lethal,
    guardShield,
    guardRetriggers,
    guardPostProjectedDamage: guardPost.projectedDamage,
    guardPostLethal: guardPost.lethal,
    skillDamage,
    skillHpDamage,
    skillHpPercent,
    skillShield,
    skillRetriggers,
    skillPostProjectedDamage: skillPost.projectedDamage,
    skillPostLethal: skillPost.lethal,
  };
}

/**
 * Returns a human-readable live preview of what a conditional/scaling skill
 * will produce right now if activated from hand.
 */
export function getDynamicSkillPreview(
  state: RunState,
  card: BattleCard
): string | null {
  const otherHand = state.hand.filter((c) => c.instanceId !== card.instanceId);
  switch (card.skillType) {
    case "cost_amp": {
      const nextSpent = Math.min(
        12,
        state.energySpentThisTurn + getEffectiveCardCost(state, card)
      );
      const mult = Math.pow(card.skillPower, nextSpent);
      return `今すぐ発動時：消費コスト${nextSpent}分 → 次攻撃 ×${mult.toFixed(2)}`;
    }
    case "skill_chain": {
      const stacks = Math.min(10, state.skillsPlayedThisTurn);
      const mult = Math.pow(card.skillPower, stacks);
      return `今すぐ発動時：スキル${stacks}回分 → 次攻撃 ×${mult.toFixed(2)}`;
    }
    case "accumulate_cards": {
      const stacks = Math.min(15, state.totalCardsPlayedInBattle);
      const mult = Math.pow(card.skillPower, stacks);
      return `今すぐ発動時：使用${stacks}枚分 → 次攻撃 ×${mult.toFixed(2)}`;
    }
    case "diversity_mult": {
      const attrs = new Set([...state.attrsPlayedThisTurn, card.attribute]);
      const step = getScaledSkillMultStep("diversity_mult", card.skillPower);
      const mult = Math.pow(step, attrs.size);
      return `今すぐ発動時：${attrs.size}属性 → 戦闘倍率 ×${mult.toFixed(2)}`;
    }
    case "guard_stock": {
      const stacks = Math.min(16, state.guardsPlayedInBattle);
      const mult = 1 + stacks * card.skillPower;
      return `今すぐ発動時：防御${stacks}回 → 次攻撃 ×${mult.toFixed(1)}`;
    }
    case "pursuit_combo": {
      const stacks = Math.min(8, state.attacksPlayedThisTurn);
      const mult = Math.pow(card.skillPower, stacks);
      return `今すぐ発動時：攻撃${stacks}回 → 次攻撃 ×${mult.toFixed(2)}`;
    }
    case "vengeance_flat": {
      const bonus = state.selfHarmHpTotalInBattle * card.skillPower;
      return `今すぐ発動時：自傷累計${state.selfHarmHpTotalInBattle}HP → 次攻撃倍率 +${bonus.toFixed(1)}`;
    }
    case "self_harm_mult": {
      const stacks =
        state.selfHarmHpTotalInBattle > 0
          ? Math.min(10, Math.ceil(state.selfHarmHpTotalInBattle / SELF_HARM_MULT_HP_STEP))
          : 0;
      const step = getScaledSkillMultStep("self_harm_mult", card.skillPower);
      const mult = Math.pow(step, stacks);
      return `今すぐ発動時：自傷累計${state.selfHarmHpTotalInBattle}HP（${stacks}段階） → 戦闘倍率 ×${mult.toFixed(2)}`;
    }
    case "curse_stack": {
      const stacks = Math.min(12, state.selfHarmCountInBattle);
      const mult = Math.pow(card.skillPower, stacks);
      return `今すぐ発動時：自傷${stacks}回 → 戦闘倍率 ×${mult.toFixed(2)}`;
    }
    case "f_resonance": {
      const otherF = Math.min(6, otherHand.filter((c) => c.rank === "F").length);
      const mult = Math.pow(card.skillPower, otherF);
      return `今すぐ発動時：他手札の『不』${otherF}枚 → 戦闘倍率 ×${mult.toFixed(2)}`;
    }
    case "f_sacrifice": {
      const hasF = otherHand.some((c) => c.rank === "F");
      return hasF
        ? `今すぐ発動時：手札の『不』を1枚除外 → 次攻撃 ×${card.skillPower}`
        : "今すぐ発動時：手札に『不』がないため不発";
    }
    case "desperation_mult": {
      const pct = Math.round((state.playerHp / state.playerMaxHp) * 100);
      const ok = state.playerHp <= state.playerMaxHp * 0.5;
      return ok
        ? `発動条件達成（現在HP ${pct}% / 50%以下）→ 次攻撃 ×${card.skillPower}`
        : `条件未達成（現在HP ${pct}% / 50%以下が必要）`;
    }
    case "sacrifice_mult": {
      const sacLoss = Math.min(
        Math.max(0, state.playerHp - 1),
        Math.max(1, Math.floor(state.playerHp * 0.4))
      );
      return `今すぐ発動時：HP -${sacLoss} 消費・盾+${sacLoss} → 次攻撃 ×${card.skillPower}`;
    }
    case "english_link": {
      const engCount = Math.min(
        8,
        otherHand.filter((c) => /^[A-Za-z][A-Za-z0-9-]*$/.test(c.term)).length + 1
      );
      const step = getScaledSkillMultStep("english_link", card.skillPower);
      const mult = Math.pow(step, engCount);
      return `今すぐ発動時：対象英語${engCount}枚 → 戦闘倍率 ×${mult.toFixed(2)}`;
    }
    case "mimic_last": {
      if (!state.lastCombatAction) {
        return "今すぐ発動時：直前に『こうげき』か『ぼうぎょ』がないため不発";
      }
      const val = Math.max(
        1,
        Math.floor(state.lastCombatAction.output * card.skillPower)
      );
      const label = state.lastCombatAction.role === "attack" ? "ダメージ" : "シールド";
      return `今すぐ発動時：直前行動の${Math.round(card.skillPower * 100)}% → ${formatJapaneseNumber(val).text} ${label}`;
    }
    default:
      return null;
  }
}

function drawCards(
  drawPile: BattleCard[],
  discardPile: BattleCard[],
  count: number,
  rng: () => number
): {
  drawn: BattleCard[];
  nextDraw: BattleCard[];
  nextDiscard: BattleCard[];
  reshuffleCount: number;
} {
  let d = [...drawPile];
  let disc = [...discardPile];
  const drawn: BattleCard[] = [];
  let reshuffleCount = 0;

  for (let i = 0; i < count; i++) {
    if (d.length === 0) {
      if (disc.length === 0) break;
      d = shuffleWithRng(disc, rng);
      disc = [];
      reshuffleCount += 1;
    }
    const top = d.shift();
    if (top) drawn.push(top);
  }
  return { drawn, nextDraw: d, nextDiscard: disc, reshuffleCount };
}

function drawIntoHand(
  nextDraw: BattleCard[],
  nextDiscard: BattleCard[],
  nextHand: BattleCard[],
  desiredCount: number,
  rng: () => number,
  handLimit = MAX_HAND_SIZE,
  hasWhiteBlank = false
): {
  nextDraw: BattleCard[];
  nextDiscard: BattleCard[];
  nextHand: BattleCard[];
  newlyDrawn: BattleCard[];
  reshuffleCount: number;
} {
  let d = nextDraw;
  let disc = nextDiscard;
  let hand = nextHand;
  const newlyDrawn: BattleCard[] = [];
  let totalReshuffles = 0;
  let toDraw = desiredCount;
  let safety = 0;

  while (toDraw > 0 && hand.length < handLimit && safety < handLimit) {
    safety += 1;
    const capacity = Math.max(0, handLimit - hand.length);
    const actualCount = Math.min(toDraw, capacity);
    if (actualCount <= 0) break;
    const res = drawCards(d, disc, actualCount, rng);
    d = res.nextDraw;
    disc = res.nextDiscard;
    totalReshuffles += res.reshuffleCount;
    if (res.drawn.length === 0) break;
    hand = [...hand, ...res.drawn];
    newlyDrawn.push(...res.drawn);
    toDraw = hasWhiteBlank ? res.drawn.filter((c) => c.rank === "F").length : 0;
  }

  return {
    nextDraw: d,
    nextDiscard: disc,
    nextHand: hand,
    newlyDrawn,
    reshuffleCount: totalReshuffles,
  };
}

function applyDrawRelicEffects(
  state: RunState,
  newlyDrawn: BattleCard[],
  reshuffleCount: number,
  rng: () => number
): void {
  if (reshuffleCount > 0 && state.relicIds.includes("sundial_gear")) {
    state.energy += 2 * reshuffleCount;
    state.battleMult *= Math.pow(1.45, reshuffleCount);
    state.logs.unshift(
      `日時計の歯車：リシャッフル${reshuffleCount}回によりコスト+${2 * reshuffleCount} ＆ 戦闘乗算！`
    );
  }
  if (state.relicIds.includes("black_pact_chaos_eye") && newlyDrawn.length > 0) {
    const nextOverrides = { ...state.cardCostOverrides };
    for (const c of newlyDrawn) {
      nextOverrides[c.instanceId] = Math.floor(rng() * 4); // 0..3
    }
    state.cardCostOverrides = nextOverrides;
  }
  if (state.relicIds.includes("white_revelation_blank") && newlyDrawn.length > 0) {
    const fDrawn = newlyDrawn.filter((c) => c.rank === "F").length;
    if (fDrawn > 0) {
      state.battleMult *= Math.pow(1.45, fDrawn);
      state.logs.unshift(`白紙の調律：『不』${fDrawn}枚を調和し戦闘乗算 ×${Math.pow(1.45, fDrawn).toFixed(2)}！`);
    }
  }
}

function healPlayer(
  state: RunState,
  rawAmount: number,
  applyBloodMeatScale = true
): number {
  const scaled =
    applyBloodMeatScale && state.relicIds.includes("blood_meat_relic")
      ? Math.floor(rawAmount * 1.5)
      : Math.floor(rawAmount);
  const clamped = Math.max(0, scaled);
  const prevHp = state.playerHp;
  state.playerHp = Math.min(state.playerMaxHp, state.playerHp + clamped);
  const actualHealed = Math.max(0, state.playerHp - prevHp);
  if (
    actualHealed > 0 &&
    state.phase === "battle" &&
    state.enemyHp > 0 &&
    state.relicIds.includes("white_revelation_serene") &&
    state.sereneHealTriggersThisTurn < 2
  ) {
    state.sereneHealTriggersThisTurn += 1;
    state.battleMult *= 1.3;
    state.logs.unshift("常世の静謐：回復の息吹により戦闘乗算 ×1.3！");
  }
  return actualHealed;
}

function applySelfHarm(state: RunState, rawLoss: number): number {
  const prevHp = state.playerHp;
  const clampedLoss = Math.max(0, Math.floor(rawLoss));
  const nextHp = Math.max(1, prevHp - clampedLoss);
  const actualLost = Math.max(0, prevHp - nextHp);
  state.playerHp = nextHp;
  if (clampedLoss > 0) {
    state.selfHarmCountInBattle += 1;
    state.selfHarmHpTotalInBattle += actualLost;
    if (actualLost > 0 && state.relicIds.includes("pain_transmute")) {
      state.battleMult *= 1.4;
      state.permanentMultBonus *= 1.06;
    }
    if (actualLost > 0 && state.relicIds.includes("adversity_helm")) {
      const helmShield = Math.max(1, Math.floor(state.playerMaxHp * 0.18));
      state.playerShield += helmShield;
      state.nextAttackMult *= 1.6;
    }
  }
  return actualLost;
}

function applyDamageToEnemy(
  state: RunState,
  rawDmg: number,
  isPierce: boolean
): void {
  if (!Number.isFinite(rawDmg)) {
    if (!Number.isNaN(rawDmg) && rawDmg > 0) {
      if (!isPierce) state.enemyShield = 0;
      state.enemyHp = 0;
    }
    return;
  }
  let dmg = Math.max(1, Math.floor(rawDmg));
  if (!isPierce && state.enemyShield > 0) {
    const absorbed = Math.min(state.enemyShield, dmg);
    state.enemyShield -= absorbed;
    dmg -= absorbed;
  }
  state.enemyHp = Math.max(0, state.enemyHp - dmg);
}

export function playCardFromHand(
  prevState: RunState,
  cardInstanceId: string,
  role: CommandRole,
  save?: PlayerSaveData
): RunState {
  if (prevState.phase !== "battle") return prevState;
  if (role === "guard" && prevState.relicIds.includes("black_pact_solo")) {
    return prevState;
  }
  if (
    prevState.relicIds.includes("black_pact_choker") &&
    prevState.cardsPlayedThisTurn >= 6
  ) {
    return prevState;
  }
  const cardIndex = prevState.hand.findIndex((c) => c.instanceId === cardInstanceId);
  if (cardIndex === -1) return prevState;

  const card = prevState.hand[cardIndex];
  const cost = getEffectiveCardCost(prevState, card);
  const hasOverclock = prevState.relicIds.includes("overclock");

  if (prevState.energy < cost && !hasOverclock) {
    return prevState;
  }

  const state: RunState = {
    ...prevState,
    logs: [...prevState.logs],
    logEntries: [...(prevState.logEntries ?? [])],
  };
  const preLogCount = state.logs.length;
  const baselineBattleMult = state.battleMult;
  let rngStep = state.rngStep;
  const getRng = () => {
    const r = createSeededRng(state.rngSeed + rngStep * 7919);
    rngStep += 1;
    return r;
  };

  // Pay energy or HP via overclock
  let hpCost = 0;
  if (state.energy >= cost) {
    state.energy -= cost;
  } else {
    const shortage = cost - state.energy;
    state.energy = 0;
    hpCost = shortage * 4;
    const lost = applySelfHarm(state, hpCost);
    state.logs.unshift(`禁断の過積載：HPを ${lost} 削って発動！`);
  }
  state.energySpentThisTurn += cost;
  if (!state.attrsPlayedThisTurn.includes(card.attribute)) {
    state.attrsPlayedThisTurn = [...state.attrsPlayedThisTurn, card.attribute];
  }
  if (!state.posPlayedThisTurn.includes(card.pos)) {
    state.posPlayedThisTurn = [...state.posPlayedThisTurn, card.pos];
  }
  if (
    state.relicIds.includes("compass_erudition") &&
    !state.compassTriggeredThisTurn &&
    state.posPlayedThisTurn.length >= 3
  ) {
    state.compassTriggeredThisTurn = true;
    state.permanentMultBonus = Number((state.permanentMultBonus * 1.25).toFixed(4));
    state.battleMult *= 1.6;
    state.logs.unshift("博識の羅針盤発動！永続乗算 ×1.25 ＆ 戦闘乗算 ×1.6！");
  }

  if (
    state.relicIds.includes("white_revelation_omega") &&
    card.rank === "SSR" &&
    cost === 0 &&
    !state.freeExtremeUsedThisTurn
  ) {
    state.freeExtremeUsedThisTurn = true;
  }
  if (
    state.relicIds.includes("tsune_resonator") &&
    state.highRankCostDiscountThisTurn > 0 &&
    (card.rank === "SR" || card.rank === "SSR" || card.rank === "UR")
  ) {
    state.highRankCostDiscountThisTurn = 0;
  }
  if (state.nextCardCostDiscountThisTurn > 0) {
    state.nextCardCostDiscountThisTurn = 0;
  }
  if (
    state.relicIds.includes("zero_cost_engine") &&
    cost === 0 &&
    state.zeroCostTriggersThisTurn < 3
  ) {
    state.zeroCostTriggersThisTurn += 1;
    state.energy += 1;
    state.battleMult *= 1.25;
  }
  if (state.relicIds.includes("blood_ink_pact")) {
    applySelfHarm(state, 4);
    state.battleMult *= 1.25;
    state.playerShield += Math.max(1, Math.floor(state.playerMaxHp * 0.04));
  }
  if (state.relicIds.includes("empty_pocket") && state.energy === 0) {
    state.battleMult = state.battleMult * 1.7;
  }

  // Remove played card from hand -> playedThisTurn (prevent infinite same-turn reshuffle!)
  let nextHand = [...state.hand];
  nextHand.splice(cardIndex, 1);
  let nextDraw = [...state.drawPile];
  let nextDiscard = [...state.discardPile];
  const nextPlayedThisTurn = [...state.playedThisTurn, card];

  const handLimit = getHandLimit(state.relicIds);
  const hasWhiteBlank = state.relicIds.includes("white_revelation_blank");
  const isPureNoFDeck =
    state.relicIds.includes("white_revelation_pure") &&
    !state.deck.some((c) => c.rank === "F") &&
    (card.rank === "N" || card.rank === "R");
  const isRhythmBeat =
    state.relicIds.includes("white_revelation_rhythm") &&
    (state.totalCardsPlayedInRun + 1) % 5 === 0;

  const penNibActiveThisPlay =
    role === "attack" &&
    state.relicIds.includes("fountain_pen_nib") &&
    state.penNibReady;
  if (penNibActiveThisPlay) {
    state.penNibReady = false;
  }

  const firstAttackRedBullActive =
    role === "attack" &&
    state.relicIds.includes("red_bull_idol") &&
    !state.firstAttackUsedInBattle;

  // Determine retrigger count (capped cleanly at 12)
  let retriggers = 1 + state.nextCardRetrigger;
  state.nextCardRetrigger = 0;

  if (state.relicIds.includes("yamabiko") && state.cardsPlayedThisTurn === 0) {
    retriggers += 1;
  }
  if (state.relicIds.includes("black_pact_echo")) {
    retriggers += 2;
  }
  if (state.relicIds.includes("black_pact_rot")) {
    retriggers += 1;
  }
  if (
    state.relicIds.includes("black_pact_truncate") &&
    role === "attack" &&
    state.attacksPlayedThisTurn === 0
  ) {
    retriggers += 2;
  }
  if (state.relicIds.includes("black_pact_blitz") && state.turn <= 2) {
    retriggers += 1;
  }
  if (
    state.relicIds.includes("black_pact_berserk_stone") &&
    state.cardsPlayedThisTurn < 2
  ) {
    retriggers += 1;
  }
  if (
    state.relicIds.includes("white_revelation_omega") &&
    (card.rank === "SSR" || card.rank === "UR")
  ) {
    retriggers += 1;
  }
  if (state.relicIds.includes("white_revelation_foresight") && state.turn === 1) {
    retriggers += 1;
  }
  if (isPureNoFDeck) {
    retriggers += 1;
  }
  if (isRhythmBeat) {
    retriggers += 1;
  }
  if (
    state.relicIds.includes("ancient_necronomicon") &&
    !state.firstCost2PlusUsedThisTurn &&
    card.cost >= 2
  ) {
    state.firstCost2PlusUsedThisTurn = true;
    retriggers += 1;
  }
  if (penNibActiveThisPlay) {
    retriggers += 1;
  }

  const plusBonus = Math.max(0, card.plusLevel) * PLUS_STAT_STEP;
  const rawBase =
    (role === "guard" ? card.baseDef : card.baseAtk) + plusBonus;

  if (state.relicIds.includes("kensan_wedge") && rawBase >= 80) {
    retriggers += 1;
  }
  if (
    state.relicIds.includes("desperate_bell") &&
    state.playerHp <= state.playerMaxHp * 0.5
  ) {
    retriggers += 1;
  }
  if (state.relicIds.includes("minimalist_art") && state.deck.length <= 10) {
    retriggers += 1;
  }
  const isWeakBaseCard = card.baseAtk <= 30 && card.baseDef <= 30;
  if (state.relicIds.includes("jakusha_reversal") && isWeakBaseCard) {
    retriggers += 1;
  }
  const hasBrokenBlade = state.relicIds.includes("broken_blade_rust");
  if (hasBrokenBlade && (card.rank === "N" || card.rank === "R")) {
    retriggers += 1;
  }
  retriggers = Math.min(12, retriggers);

  let totalDamageThisAction = 0;
  let totalShieldThisAction = 0;
  let lastBreakdown: OutputBreakdown | null = null;

  const hasLotus = state.relicIds.includes("deichu_hasu");
  const hasSnowball = state.relicIds.includes("yukidaruma");
  const hasYoji = state.relicIds.includes("yoji_curse");
  const hasTwoKanji = state.relicIds.includes("two_kanji_blade");
  const hasKyokuten = state.relicIds.includes("kyokuten_art");
  const hasBlackDouble = state.relicIds.includes("black_pact_double");
  const hasBlackBloodwrite = state.relicIds.includes("black_pact_bloodwrite");
  const hasBlackSolo = state.relicIds.includes("black_pact_solo");
  const hasBlackHeavy = state.relicIds.includes("black_pact_heavy");
  const hasBlackBlitz = state.relicIds.includes("black_pact_blitz");
  const hasBlackRot = state.relicIds.includes("black_pact_rot");
  const hasBlackChoker = state.relicIds.includes("black_pact_choker");
  const hasWhiteApex = state.relicIds.includes("white_revelation_apex");
  const hasTsuneRebel = state.relicIds.includes("tsune_rebel");
  const hasEmotionDetonator = state.relicIds.includes("emotion_detonator");
  const hasLogicWall = state.relicIds.includes("logic_shield_core");
  const hasHeavyGravity = state.relicIds.includes("heavy_gravity");
  const hasSenpenBanka = state.relicIds.includes("senpen_banka");
  const hasWhiteLibrary = state.relicIds.includes("white_revelation_library");
  const hasEmeraldEcho = state.relicIds.includes("emerald_echo");
  const hasIronWallArt = state.relicIds.includes("iron_wall_art");
  const hasAbundantDeck = state.relicIds.includes("abundant_deck");
  const hasMinimalistArt = state.relicIds.includes("minimalist_art");
  const hasDesperateBell = state.relicIds.includes("desperate_bell");
  const hasTsuneResonator = state.relicIds.includes("tsune_resonator");
  const hasJakusha = state.relicIds.includes("jakusha_reversal");

  if (hasTsuneResonator && card.rank === "N") {
    state.highRankCostDiscountThisTurn += 1;
  }
  if (state.relicIds.includes("rank_staircase")) {
    if (card.rank === "N" && state.staircaseStep === 0) {
      state.staircaseStep = 1;
    } else if (card.rank === "R" && state.staircaseStep === 1) {
      state.staircaseStep = 2;
    } else if (
      (card.rank === "SR" || card.rank === "SSR" || card.rank === "UR") &&
      state.staircaseStep === 2
    ) {
      state.staircaseStep = 3;
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.35).toFixed(4));
      state.battleMult = state.battleMult * 3.0;
      state.nextCardRetrigger = Math.min(4, state.nextCardRetrigger + 1);
      state.logs.unshift("階梯の詠唱（永続）発動！永続初期乗算 ×1.35 ＆ 戦闘乗算 ×3.0 ＆ 次カード再発動+1！");
    }
  }

  const isFourKanji = /^[\u4e00-\u9faf]{4,}$/.test(card.term);
  const isTwoKanji = /^[\u4e00-\u9faf]{2}$/.test(card.term);
  const fCardsCount = [...nextHand, ...nextDraw, ...nextDiscard, ...nextPlayedThisTurn].filter(
    (c) => c.rank === "F"
  ).length;
  const handCountAtPlay = prevState.hand.length;

  const isFInverted = card.rank === "F" && state.nextFInverted;
  const fInvertMultVal = isFInverted ? Math.max(2, state.nextFInvertMult) : 1;
  if (isFInverted) {
    state.nextFInverted = false;
    state.nextFInvertMult = 1;
  }
  const attackBuffMult = role === "attack" ? state.nextAttackMult : 1;
  const attackBuffFlat = role === "attack" ? state.nextAttackFlatAdd : 0;
  if (role === "attack") {
    state.nextAttackMult = 1;
    state.nextAttackFlatAdd = 0;
  }

  for (let r = 0; r < retriggers; r++) {
    // 1. On-play relic triggers (once per card play on r === 0)
    if (r === 0 && hasSnowball && state.lastAttrPlayed === card.attribute) {
      state.battleMult *= 1.5;
    }
    if (r === 0 && hasYoji && isFourKanji) {
      state.battleMult *= 2.0;
    }
    if (r === 0 && hasTwoKanji && isTwoKanji) {
      state.permanentFlatAdd += 50;
      state.battleFlatAdd += 50;
      state.battleMult *= 1.45;
    }
    if (r === 0 && hasKyokuten && (card.rank === "SSR" || card.rank === "UR")) {
      state.battleMult *= 2.2;
    }
    if (r === 0 && hasHeavyGravity && card.cost >= 3) {
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.08).toFixed(4));
      state.battleMult *= 1.85;
    }
    if (hasWhiteApex && r === 0) {
      state.battleMult *= 1.08;
    }
    if (hasBlackBloodwrite && r === 0) {
      state.battleMult *= 1.35;
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.06).toFixed(4));
    }
    if (
      hasBlackHeavy &&
      r === 0 &&
      (card.rank === "SSR" || card.rank === "UR")
    ) {
      state.battleMult *= 3.2;
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.22).toFixed(4));
    }
    if (isPureNoFDeck && r === 0) {
      state.battleMult *= 1.3;
    }
    if (hasWhiteBlank && card.rank === "F" && r === 0) {
      state.battleMult *= 1.45;
    }
    if (isRhythmBeat && r === 0) {
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.15).toFixed(4));
    }
    if (
      hasTsuneRebel &&
      card.rank === "N" &&
      r === 0 &&
      state.tsuneRebelDrawsThisTurn < 3
    ) {
      state.tsuneRebelDrawsThisTurn += 1;
      const drawnRes = drawIntoHand(
        nextDraw,
        nextDiscard,
        nextHand,
        1,
        getRng(),
        handLimit,
        hasWhiteBlank
      );
      nextDraw = drawnRes.nextDraw;
      nextDiscard = drawnRes.nextDiscard;
      nextHand = drawnRes.nextHand;
      applyDrawRelicEffects(state, drawnRes.newlyDrawn, drawnRes.reshuffleCount, getRng());
    }
    if (r === 0 && hasTsuneResonator && card.rank === "N") {
      state.battleMult *= 1.3;
    }
    if (r === 0 && hasJakusha && isWeakBaseCard) {
      state.permanentFlatAdd += 60;
      state.battleFlatAdd += 60;
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.04).toFixed(4));
    }
    if (r === 0 && hasWhiteLibrary && role === "skill") {
      state.battleMult *= 1.2;
      if ((state.librarySkillDrawsThisTurn ?? 0) < 3) {
        state.librarySkillDrawsThisTurn = (state.librarySkillDrawsThisTurn ?? 0) + 1;
        const drawnRes = drawIntoHand(
          nextDraw,
          nextDiscard,
          nextHand,
          1,
          getRng(),
          handLimit,
          hasWhiteBlank
        );
        nextDraw = drawnRes.nextDraw;
        nextDiscard = drawnRes.nextDiscard;
        nextHand = drawnRes.nextHand;
        applyDrawRelicEffects(state, drawnRes.newlyDrawn, drawnRes.reshuffleCount, getRng());
      }
    }
    if (hasEmeraldEcho && card.attribute === "sense" && r === 0) {
      state.enemyWeakenPct = Math.min(75, state.enemyWeakenPct + 15);
      state.nextCardRetrigger = Math.min(11, state.nextCardRetrigger + 1);
    }

    // 2. Role & attribute bonuses
    let attrMult = 1;
    if (role === "attack" && (card.attribute === "emotion" || card.attribute === "sense")) {
      attrMult = 1.25;
    }
    if (role === "guard" && (card.attribute === "logic" || card.attribute === "matter")) {
      attrMult = 1.25;
    }
    if (r === 0 && hasEmotionDetonator && role === "attack" && card.attribute === "emotion") {
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.03).toFixed(4));
      state.battleMult *= 1.4;
    }
    if (
      r === 0 &&
      role === "attack" &&
      state.relicIds.includes("white_revelation_vow") &&
      state.playerShield > 0 &&
      state.vowShieldAttackCountThisTurn < 2
    ) {
      state.vowShieldAttackCountThisTurn += 1;
      state.battleMult *= 1.35;
    }
    // Snapshot <=50% HP before survivor_fang heals so the heal doesn't erase its own ×2.2 multiplier
    const isUnderHalfForSurvivorFang =
      role === "attack" &&
      state.relicIds.includes("survivor_fang") &&
      state.playerHp <= state.playerMaxHp * 0.5;
    if (
      r === 0 &&
      isUnderHalfForSurvivorFang &&
      state.survivorFangHealsThisTurn < 2
    ) {
      state.survivorFangHealsThisTurn += 1;
      healPlayer(state, Math.max(1, Math.floor(state.playerMaxHp * 0.06)));
    }

    // F-rank handling
    let fMult = 1;
    if (card.rank === "F") {
      if (isFInverted) {
        fMult = fInvertMultVal;
      } else if (!hasLotus && !hasWhiteBlank) {
        if (r === 0) applySelfHarm(state, 3);
        attrMult = 0.6;
      } else if (hasLotus && fCardsCount > 0) {
        fMult = Math.pow(1.8, Math.min(6, fCardsCount));
      }
    } else if (hasLotus && fCardsCount > 0) {
      fMult = Math.pow(1.8, Math.min(6, fCardsCount));
    }

    const pactBaseMult =
      state.permanentBaseMult *
      (hasBlackDouble ? 4.5 : 1) *
      (hasBlackRot ? 3.0 : 1) *
      (hasBlackBlitz ? (state.turn <= 2 ? 6.0 : 0.5) : 1) *
      (hasBlackChoker ? 5.5 : 1) *
      (hasBlackSolo && role === "attack" ? 5.5 : 1) *
      (isRhythmBeat ? 3.0 : 1) *
      (penNibActiveThisPlay ? 2.5 : 1) *
      (firstAttackRedBullActive ? 3.0 : 1) *
      (isUnderHalfForSurvivorFang ? 2.2 : 1) *
      (role === "attack" &&
      state.relicIds.includes("white_revelation_sanctuary") &&
      state.playerShield > 0
        ? 1.8
        : 1);
    const abundantFlatAdd = hasAbundantDeck ? state.deck.length * 20 : 0;
    const fBlessingCopies = state.relicIds.filter(
      (id) => id === "blessing_f_2000"
    ).length;
    const fBlessingFlatAdd =
      fBlessingCopies > 0 ? fCardsCount * 400 * fBlessingCopies : 0;
    const fBlessingMult =
      fBlessingCopies > 0 && fCardsCount > 0
        ? Math.pow(1.35, Math.min(8, fCardsCount) * fBlessingCopies)
        : 1;
    const abundantMult = hasAbundantDeck ? 1 + state.deck.length * 0.15 : 1;
    const minimalistMult = hasMinimalistArt && state.deck.length <= 10 ? 2.5 : 1;
    const senpenMult = hasSenpenBanka && handCountAtPlay >= 6 ? 2.5 : 1;
    const desperateMult =
      hasDesperateBell && state.playerHp <= state.playerMaxHp * 0.5 ? 3.0 : 1;
    const chainTurnMult =
      state.cardsPlayedThisTurn >= 2 ? 1 + (state.cardsPlayedThisTurn - 1) * 0.2 : 1;
    const brokenBladeMult = hasBrokenBlade
      ? card.rank === "N" || card.rank === "R"
        ? 2.0
        : card.rank === "SSR" || card.rank === "UR"
          ? 0.5
          : 1
      : 1;

    const calcOffenseResult = (effectiveBattleMult: number) => {
      const nextBaseOutput =
        (rawBase +
          state.battleFlatAdd +
          abundantFlatAdd +
          fBlessingFlatAdd +
          attackBuffFlat) *
        pactBaseMult;
      const nextCombinedMult = Math.max(
        0.5,
        effectiveBattleMult *
          state.nextCardMult *
          attackBuffMult *
          attrMult *
          fMult *
          fBlessingMult *
          abundantMult *
          minimalistMult *
          senpenMult *
          desperateMult *
          chainTurnMult *
          brokenBladeMult
      );
      const rawVal = nextBaseOutput * nextCombinedMult;
      const val = Number.isNaN(rawVal)
        ? 1
        : Number.isFinite(rawVal)
          ? Math.max(1, Math.floor(rawVal))
          : Infinity;
      return {
        baseOutput: nextBaseOutput,
        combinedMult: nextCombinedMult,
        outputValue: val,
      };
    };

    let { baseOutput, combinedMult, outputValue } = calcOffenseResult(
      state.battleMult
    );

    // Defense scaling stays in a balanced HP-aligned range while scaling sustainably with permanent multipliers
    const guardPactEchoMult = state.relicIds.includes("black_pact_echo") ? 0.5 : 1;
    const guardFMult = card.rank === "F" && isFInverted ? fInvertMultVal : 1;
    const sanctuaryGuardMult = state.relicIds.includes("white_revelation_sanctuary")
      ? 1.5
      : 1;
    const vowGuardMult = state.relicIds.includes("white_revelation_vow") ? 1.6 : 1;
    const guardMult = Number(
      (
        attrMult *
        guardFMult *
        guardPactEchoMult *
        brokenBladeMult *
        state.battleGuardMult *
        state.nextCardMult *
        sanctuaryGuardMult *
        vowGuardMult
      ).toFixed(2)
    );
    const totalPermMult = Math.max(
      1,
      state.tengenPermanentMult * state.permanentMultBonus
    );
    const permDefenseScale = 1 + Math.log10(totalPermMult) * 1.1;
    const guardSustainedBase =
      (rawBase + Math.floor(state.playerMaxHp * 0.08)) * permDefenseScale;

    if (role === "attack") {
      // Consume nextCardMult on first attack trigger
      state.nextCardMult = 1;

      const priorRepeatCount =
        state.lastDamageTermInBattle === card.term
          ? state.consecutiveSameTermAttackCount ?? 0
          : 0;
      const enemyDefenseMult = computeEnemyDefenseMult(
        state.enemy.gimmickType,
        state.cardsPlayedThisTurn,
        card.cost,
        hasBlackSolo,
        priorRepeatCount
      );

      // Pierce or normal shield absorption
      const isPierce =
        card.attribute === "logic" && (card.rank === "SSR" || card.rank === "UR");
      const rawEffective = outputValue * enemyDefenseMult;
      const effectiveAttackOutput = Number.isFinite(rawEffective)
        ? Math.max(1, Math.floor(rawEffective))
        : Infinity;
      applyDamageToEnemy(state, effectiveAttackOutput, isPierce);
      totalDamageThisAction += effectiveAttackOutput;
    } else if (role === "guard") {
      state.nextCardMult = 1;
      const shieldGain = Math.max(1, Math.floor(guardSustainedBase * guardMult));
      state.playerShield += shieldGain;
      totalShieldThisAction += shieldGain;
      if (r === 0 && hasLogicWall) {
        if (state.battleGuardMult < 4.5) {
          state.battleGuardMult = Number(
            Math.min(4.5, state.battleGuardMult * 1.25).toFixed(4)
          );
        }
        state.battleMult *= 1.3;
      }
      if (r === 0 && hasIronWallArt && card.attribute === "matter") {
        state.battleGuardMult *= 1.35;
        state.battleMult *= 1.35;
      }
    } else {
      // SKILL execution (draw / energy / weaken / retrigger grants run once on r === 0 to stop infinite loops!)
      switch (card.skillType) {
        case "draw": {
          if (r === 0) {
            const res = drawIntoHand(
              nextDraw,
              nextDiscard,
              nextHand,
              card.skillPower,
              getRng(),
              handLimit,
              hasWhiteBlank
            );
            nextDraw = res.nextDraw;
            nextDiscard = res.nextDiscard;
            nextHand = res.nextHand;
            applyDrawRelicEffects(state, res.newlyDrawn, res.reshuffleCount, getRng());
          }
          break;
        }
        case "energy":
          if (r === 0) {
            state.energy += card.skillPower;
          }
          break;
        case "mult_next":
          state.nextCardMult *= card.skillPower;
          break;
        case "mult_battle":
          state.battleMult *= card.skillPower;
          break;
        case "retrigger_next":
          if (r === 0) {
            const nextTotalActivations = retriggers * (1 + card.skillPower);
            state.nextCardRetrigger = Math.min(
              11,
              state.nextCardRetrigger + (nextTotalActivations - 1)
            );
          }
          break;
        case "weaken":
          if (r === 0) {
            state.enemyWeakenPct = Math.min(75, state.enemyWeakenPct + card.skillPower);
          }
          break;
        case "pierce_burst": {
          state.battleMult = state.battleMult * card.skillPower;
          ({ baseOutput, combinedMult, outputValue } = calcOffenseResult(
            state.battleMult
          ));
          state.nextCardMult = 1;
          const priorRepeatCount =
            state.lastDamageTermInBattle === card.term
              ? state.consecutiveSameTermAttackCount ?? 0
              : 0;
          const burstDefenseMult = computeEnemyDefenseMult(
            state.enemy.gimmickType,
            state.cardsPlayedThisTurn,
            card.cost,
            hasBlackSolo,
            priorRepeatCount
          );
          const rawBurst = outputValue * burstDefenseMult;
          const burstDmg = Number.isNaN(rawBurst)
            ? 1
            : Number.isFinite(rawBurst)
              ? Math.max(1, Math.floor(rawBurst))
              : Infinity;
          applyDamageToEnemy(state, burstDmg, true);
          totalDamageThisAction += burstDmg;
          break;
        }
        case "chaos_curse":
          if (
            card.rank !== "F" &&
            r === 0 &&
            !hasLotus &&
            !hasWhiteBlank &&
            !isFInverted
          ) {
            applySelfHarm(state, 3);
          }
          state.nextCardMult *= isFInverted
            ? card.skillPower * fInvertMultVal
            : card.skillPower;
          break;
        case "english_link": {
          const engInHand = nextHand.filter((c) =>
            isEnglishCardTerm(c.term)
          ).length;
          const stacks = Math.min(8, engInHand + 1);
          const step = getScaledSkillMultStep("english_link", card.skillPower);
          state.battleMult *= Math.pow(step, stacks);
          if (r === 0) {
            const res = drawIntoHand(
              nextDraw,
              nextDiscard,
              nextHand,
              1,
              getRng(),
              handLimit,
              hasWhiteBlank
            );
            nextDraw = res.nextDraw;
            nextDiscard = res.nextDiscard;
            nextHand = res.nextHand;
            applyDrawRelicEffects(state, res.newlyDrawn, res.reshuffleCount, getRng());
          }
          break;
        }
        case "english_discount":
          if (r === 0) {
            state.nextCardCostDiscountThisTurn = Math.min(
              3,
              state.nextCardCostDiscountThisTurn + 1
            );
            state.englishCostDiscountThisTurn = Math.min(
              3,
              state.englishCostDiscountThisTurn + 1
            );
          }
          state.battleMult *= card.skillPower;
          break;
        case "english_purge": {
          if (r === 0) {
            const purgeFromPile = (pile: BattleCard[]): BattleCard | null => {
              const idx = pile.findIndex((c) => c.rank === "F");
              if (idx === -1) return null;
              return pile.splice(idx, 1)[0];
            };
            const purged =
              purgeFromPile(nextHand) ??
              purgeFromPile(nextDraw) ??
              purgeFromPile(nextDiscard);
            if (purged) {
              state.logs.unshift(
                `英語浄化：『不：${purged.term}』をこの戦闘から除外した！`
              );
            }
          }
          state.battleMult = state.battleMult * card.skillPower;
          break;
        }
        case "desperation_mult":
          if (r === 0 && state.playerHp <= state.playerMaxHp * 0.5) {
            state.nextAttackMult *= card.skillPower;
          }
          break;
        case "sacrifice_mult":
          if (r === 0) {
            const sacLoss = Math.max(1, Math.floor(state.playerHp * 0.4));
            const actual = applySelfHarm(state, sacLoss);
            state.playerShield += actual;
            state.nextAttackMult *= card.skillPower;
            state.logs.unshift(
              `生贄：HPを ${actual} 捧げて同値の盾を得、次攻撃 ×${card.skillPower}！`
            );
          }
          break;
        case "vengeance_flat":
          if (r === 0) {
            const bonus = state.selfHarmHpTotalInBattle * card.skillPower;
            state.nextAttackMult *= 1 + bonus;
            state.logs.unshift(`復讐：次攻撃倍率 +${bonus.toFixed(1)}！`);
          }
          break;
        case "f_resonance":
          if (r === 0) {
            const handF = Math.min(
              6,
              nextHand.filter((c) => c.rank === "F").length
            );
            if (handF > 0) {
              state.battleMult = state.battleMult * Math.pow(card.skillPower, handF);
            }
          }
          break;
        case "f_invert":
          if (r === 0) {
            state.nextFInverted = true;
            state.nextFInvertMult = card.skillPower;
          }
          break;
        case "f_sacrifice":
          if (r === 0) {
            const fIdx = nextHand.findIndex((c) => c.rank === "F");
            if (fIdx !== -1) {
              const sacrificed = nextHand.splice(fIdx, 1)[0];
              state.nextAttackMult *= card.skillPower;
              state.logs.unshift(
                `不の犠牲：『${sacrificed.term}』を戦闘除外し、次攻撃 ×${card.skillPower}！`
              );
            }
          }
          break;
        case "curse_stack":
          if (r === 0 && state.selfHarmCountInBattle > 0) {
            const stacks = Math.min(12, state.selfHarmCountInBattle);
            state.battleMult = state.battleMult * Math.pow(card.skillPower, stacks);
          }
          break;
        case "moroha_edge":
          if (r === 0) {
            state.nextAttackMult *= card.skillPower;
            state.pendingSelfHarmPctAfterAttack = Math.min(
              24,
              state.pendingSelfHarmPctAfterAttack + 8
            );
          }
          break;
        case "accumulate_cards":
          if (r === 0 && state.totalCardsPlayedInBattle > 0) {
            const stacks = Math.min(15, state.totalCardsPlayedInBattle);
            state.nextAttackMult *= Math.pow(card.skillPower, stacks);
          }
          break;
        case "skill_chain":
          if (r === 0 && state.skillsPlayedThisTurn > 0) {
            const stacks = Math.min(10, state.skillsPlayedThisTurn);
            state.nextAttackMult *= Math.pow(card.skillPower, stacks);
          }
          break;
        case "cost_amp":
          if (r === 0 && state.energySpentThisTurn > 0) {
            const stacks = Math.min(12, state.energySpentThisTurn);
            state.nextAttackMult *= Math.pow(card.skillPower, stacks);
          }
          break;
        case "diversity_mult":
          if (r === 0) {
            const step = getScaledSkillMultStep("diversity_mult", card.skillPower);
            state.battleMult *= Math.pow(step, state.attrsPlayedThisTurn.length);
          }
          break;
        case "guard_stock":
          if (r === 0 && state.guardsPlayedInBattle > 0) {
            const capped = Math.min(16, state.guardsPlayedInBattle);
            state.nextAttackMult *= 1 + capped * card.skillPower;
          }
          break;
        case "mimic_last":
          if (r === 0 && state.lastCombatAction) {
            const rawMimic = state.lastCombatAction.output * card.skillPower;
            const mimicOut = Number.isFinite(rawMimic)
              ? Math.max(1, Math.floor(rawMimic))
              : Infinity;
            const pctLabel = Math.round(card.skillPower * 100);
            if (state.lastCombatAction.role === "attack") {
              const priorRepeatCount =
                state.lastDamageTermInBattle === card.term
                  ? state.consecutiveSameTermAttackCount ?? 0
                  : 0;
              const mimicDefMult = computeEnemyDefenseMult(
                state.enemy.gimmickType,
                state.cardsPlayedThisTurn,
                card.cost,
                hasBlackSolo,
                priorRepeatCount
              );
              const adjustedMimic = Number.isFinite(mimicOut * mimicDefMult)
                ? Math.max(1, Math.floor(mimicOut * mimicDefMult))
                : Infinity;
              applyDamageToEnemy(state, adjustedMimic, false);
              totalDamageThisAction += adjustedMimic;
              state.logs.unshift(
                `模倣再現！直前攻撃の${pctLabel}%（${formatJapaneseNumber(adjustedMimic).text} DMG）！`
              );
            } else {
              state.playerShield += mimicOut;
              totalShieldThisAction += mimicOut;
              state.logs.unshift(
                `模倣再現！直前防御の${pctLabel}%（盾 +${formatJapaneseNumber(mimicOut).text}）！`
              );
            }
          }
          break;
        case "pursuit_combo":
          if (r === 0 && state.attacksPlayedThisTurn > 0) {
            const stacks = Math.min(8, state.attacksPlayedThisTurn);
            state.nextAttackMult *= Math.pow(card.skillPower, stacks);
          }
          break;
        case "self_harm_mult":
          if (r === 0 && state.selfHarmHpTotalInBattle > 0) {
            const stacks = Math.min(
              10,
              Math.ceil(state.selfHarmHpTotalInBattle / SELF_HARM_MULT_HP_STEP)
            );
            const step = getScaledSkillMultStep("self_harm_mult", card.skillPower);
            state.battleMult *= Math.pow(step, stacks);
          }
          break;
      }

      if (card.subSkill) {
        switch (card.subSkill.type) {
          case "draw": {
            if (r === 0) {
              const subDraw = drawIntoHand(
                nextDraw,
                nextDiscard,
                nextHand,
                card.subSkill.power,
                getRng(),
                handLimit,
                hasWhiteBlank
              );
              nextDraw = subDraw.nextDraw;
              nextDiscard = subDraw.nextDiscard;
              nextHand = subDraw.nextHand;
              applyDrawRelicEffects(
                state,
                subDraw.newlyDrawn,
                subDraw.reshuffleCount,
                getRng()
              );
            }
            break;
          }
          case "energy":
            if (r === 0) {
              state.energy += card.subSkill.power;
            }
            break;
          case "mult_next":
            state.nextCardMult *= card.subSkill.power;
            break;
          case "mult_battle":
            state.battleMult *= card.subSkill.power;
            break;
          case "weaken":
            if (r === 0) {
              state.enemyWeakenPct = Math.min(
                75,
                state.enemyWeakenPct + card.subSkill.power
              );
            }
            break;
          case "retrigger_next":
            if (r === 0) {
              const nextTotalActivations = retriggers * (1 + card.subSkill.power);
              state.nextCardRetrigger = Math.min(
                11,
                state.nextCardRetrigger + (nextTotalActivations - 1)
              );
            }
            break;
        }
      }
    }

    lastBreakdown = {
      baseOutput: role === "guard" ? Math.floor(rawBase) : Math.floor(baseOutput),
      flatAdd: role === "guard" ? 0 : state.battleFlatAdd,
      multiplier: role === "guard" ? guardMult : combinedMult,
      retriggers,
      finalOutput:
        role === "attack" || totalDamageThisAction > 0
          ? totalDamageThisAction
          : role === "guard" || totalShieldThisAction > 0
            ? totalShieldThisAction
            : Math.floor(combinedMult),
      role,
      cardTerm: card.term,
      didDamage: totalDamageThisAction > 0,
      didShield: totalShieldThisAction > 0,
    };
  }
  state.lastAttrPlayed = card.attribute;

  if (role === "attack" && state.pendingSelfHarmPctAfterAttack > 0) {
    const morohaLoss = Math.max(
      1,
      Math.floor((state.playerMaxHp * state.pendingSelfHarmPctAfterAttack) / 100)
    );
    const actual = applySelfHarm(state, morohaLoss);
    state.pendingSelfHarmPctAfterAttack = 0;
    state.logs.unshift(`諸刃の反動！HPを ${actual} 失った！`);
  }
  if (role === "attack") {
    if (!state.firstAttackUsedInBattle) {
      state.firstAttackUsedInBattle = true;
    }
    state.attacksPlayedThisTurn += 1;
    state.totalAttacksPlayedInRun += 1;
    state.lastCombatAction = { role: "attack", output: totalDamageThisAction };
    if (
      state.relicIds.includes("fountain_pen_nib") &&
      state.totalAttacksPlayedInRun % 6 === 0
    ) {
      state.penNibReady = true;
      state.logs.unshift("万年筆の先：次の『こうげき』が再発動+1 ＆ 出力 ×2.5！");
    }
    if (
      state.relicIds.includes("pinwheel_blade") &&
      state.attacksPlayedThisTurn % 3 === 0
    ) {
      state.battleMult *= 1.5;
      const pinShield = Math.max(1, Math.floor(state.playerMaxHp * 0.12));
      state.playerShield += pinShield;
      state.logs.unshift(`風車の太刀：3連撃達成！乗算×1.5 ＆ 盾+${pinShield}！`);
    }
  } else if (role === "guard") {
    state.guardsPlayedInBattle += 1;
    state.lastCombatAction = { role: "guard", output: totalShieldThisAction };
  } else {
    state.skillsPlayedThisTurn += 1;
    if (totalDamageThisAction > 0 && card.skillType !== "mimic_last") {
      state.lastCombatAction = { role: "attack", output: totalDamageThisAction };
    }
  }

  // 白き天啓：言霊の環 (3+ attrs in one turn -> energy+2, draw 2, permanent mult x1.22)
  if (
    state.relicIds.includes("white_revelation_ring") &&
    !state.whiteRingTriggeredThisTurn &&
    state.attrsPlayedThisTurn.length >= 3
  ) {
    state.whiteRingTriggeredThisTurn = true;
    state.energy += 2;
    state.permanentMultBonus = Number((state.permanentMultBonus * 1.22).toFixed(4));
    state.battleMult = state.battleMult * 1.22;
    const ringDraw = drawIntoHand(
      nextDraw,
      nextDiscard,
      nextHand,
      2,
      getRng(),
      handLimit,
      hasWhiteBlank
    );
    nextDraw = ringDraw.nextDraw;
    nextDiscard = ringDraw.nextDiscard;
    nextHand = ringDraw.nextHand;
    applyDrawRelicEffects(state, ringDraw.newlyDrawn, ringDraw.reshuffleCount, getRng());
    state.logs.unshift("言霊の環発動！コスト+2・2枚ドロー ＆ 永続乗算 ×1.22！");
  }

  // 包帯の写本 (SR/SSR/UR発動時、手札の他札1枚のコストを今ターン0にする)
  if (
    state.relicIds.includes("mummified_codex") &&
    (card.rank === "SR" || card.rank === "SSR" || card.rank === "UR")
  ) {
    const candidates = nextHand.filter(
      (c) => !state.mummifiedZeroIds.includes(c.instanceId) && getEffectiveCardCost(state, c) > 0
    );
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(getRng()() * candidates.length)];
      state.mummifiedZeroIds = [...state.mummifiedZeroIds, picked.instanceId];
      state.logs.unshift(`包帯の写本：『${picked.term}』のコストが今ターン0になった！`);
    }
  }

  state.hand = nextHand;
  state.drawPile = nextDraw;
  state.discardPile = nextDiscard;
  state.playedThisTurn = nextPlayedThisTurn;
  state.cardsPlayedThisTurn += 1;
  state.totalCardsPlayedInBattle += 1;
  state.totalCardsPlayedInRun += 1;

  // 連環のインク瓶 (ラン累計6枚ごとに1ドロー & コスト+1)
  if (
    state.relicIds.includes("ink_bottle_chain") &&
    state.totalCardsPlayedInRun % 6 === 0
  ) {
    state.energy += 1;
    const inkDraw = drawIntoHand(
      state.drawPile,
      state.discardPile,
      state.hand,
      1,
      getRng(),
      handLimit,
      hasWhiteBlank
    );
    state.drawPile = inkDraw.nextDraw;
    state.discardPile = inkDraw.nextDiscard;
    state.hand = inkDraw.nextHand;
    applyDrawRelicEffects(state, inkDraw.newlyDrawn, inkDraw.reshuffleCount, getRng());
    state.logs.unshift("連環のインク瓶発動！1枚ドロー ＆ コスト+1！");
  }

  // Four Elements harmony check
  if (!state.attrsPlayedThisBattle.includes(card.attribute)) {
    state.attrsPlayedThisBattle = [...state.attrsPlayedThisBattle, card.attribute];
  }
  if (
    state.relicIds.includes("four_elements") &&
    !state.fourElementsTriggeredThisBattle &&
    state.attrsPlayedThisBattle.length >= 4
  ) {
    state.fourElementsTriggeredThisBattle = true;
    state.battleMult = state.battleMult * 3.5;
    state.permanentMultBonus = Number((state.permanentMultBonus * 1.85).toFixed(4));
    state.logs.unshift(
      "四属性の調和発動！戦闘乗算×3.5 ＆ 永続初期乗算 ×1.85！"
    );
  }

  // 一気呵成 (4th card in turn)
  if (state.relicIds.includes("ikkikasei") && state.cardsPlayedThisTurn === 4) {
    state.battleMult = state.battleMult * 2.5;
    state.nextCardRetrigger = Math.min(11, state.nextCardRetrigger + 1);
    state.logs.unshift("一気呵成発動！乗算×2.5 ＆ 次カード再発動+1！");
  }

  // 天元の方程式 (Persistent across run: every 8 cards played multiplies permanent start mult by 1.45)
  if (
    state.relicIds.includes("tengen_equation") &&
    state.totalCardsPlayedInRun % 8 === 0
  ) {
    state.tengenPermanentMult = Number((state.tengenPermanentMult * 1.45).toFixed(4));
    state.battleMult = state.battleMult * 1.45;
    state.logs.unshift(
      `天元の方程式（永続）発動！永続乗算 ×${formatJapaneseNumber(state.tengenPermanentMult).text}（8枚達成×1.45）！`
    );
  }

  // 対数の螺旋 (Every 10 cards across run -> permanent mult x1.38)
  if (
    state.relicIds.includes("logarithm_spiral") &&
    state.totalCardsPlayedInRun % 10 === 0
  ) {
    state.permanentMultBonus = Number((state.permanentMultBonus * 1.38).toFixed(4));
    state.battleMult = state.battleMult * 1.38;
    state.logs.unshift("対数の螺旋発動！永続初期乗算 ×1.38 ＆ 戦闘乗算 ×1.38！");
  }

  state.rngStep = rngStep;
  state.lastOutput = lastBreakdown;

  if (totalDamageThisAction > 0) {
    if (state.lastDamageTermInBattle === card.term) {
      state.consecutiveSameTermAttackCount =
        (state.consecutiveSameTermAttackCount ?? 0) + 1;
    } else {
      state.lastDamageTermInBattle = card.term;
      state.consecutiveSameTermAttackCount = 1;
    }
  } else if (
    state.lastDamageTermInBattle &&
    card.term !== state.lastDamageTermInBattle
  ) {
    // Playing any other card (shield/skill) clears consecutive same-term resistance
    state.lastDamageTermInBattle = null;
    state.consecutiveSameTermAttackCount = 0;
  }

  if (totalDamageThisAction > state.maxDamageDealt) {
    state.maxDamageDealt = totalDamageThisAction;
  }

  const newSubLogCount = Math.max(0, state.logs.length - preLogCount);
  const actionSubLogs = state.logs.slice(0, newSubLogCount);
  state.logs = state.logs.slice(newSubLogCount);

  if (
    !Number.isFinite(totalDamageThisAction) &&
    totalDamageThisAction > 0 &&
    state.firstInfFloor == null
  ) {
    const now = Date.now();
    const startedAt =
      typeof state.startedAtMs === "number" &&
      Number.isFinite(state.startedAtMs)
        ? state.startedAtMs
        : now;
    state.firstInfFloor = state.floor;
    state.firstInfElapsedMs = Math.max(0, Math.round(now - startedAt));
  }

  const formattedDmg = formatJapaneseNumber(totalDamageThisAction).text;
  const formattedDef = formatDefenseMetricNumber(totalShieldThisAction);
  const multGainRatio =
    baselineBattleMult > 0 ? state.battleMult / baselineBattleMult : 1;
  const hasMultGain = Number.isFinite(multGainRatio) && multGainRatio > 1.01;
  const multGainSuffix = hasMultGain
    ? `（戦闘倍率 ×${formatJapaneseNumber(multGainRatio).text}）`
    : "";
  const countPrefix = retriggers > 1 ? ` ×${retriggers}回` : "";

  let summary: string;
  if (role === "attack") {
    summary = `『${card.term}』${countPrefix || "で攻撃"} → ${formattedDmg} ダメージ${multGainSuffix}`;
  } else if (role === "guard") {
    summary = `『${card.term}』${countPrefix || "で防御"} → 盾 +${formattedDef}${multGainSuffix}`;
  } else if (totalDamageThisAction > 0) {
    summary = `『${card.term}』${countPrefix || "スキル"} → ${formattedDmg} ダメージ${multGainSuffix}`;
  } else if (totalShieldThisAction > 0) {
    summary = `『${card.term}』${countPrefix || "スキル"} → 盾 +${formattedDef}${multGainSuffix}`;
  } else if (hasMultGain) {
    summary = `『${card.term}』${countPrefix || "スキル"} → 戦闘倍率 ×${formatJapaneseNumber(multGainRatio).text}（累計 ×${formatJapaneseNumber(state.battleMult).text}）`;
  } else {
    summary = `『${card.term}』${countPrefix || "スキル"} → ${card.skillDesc}`;
  }

  const details: string[] = [];
  if (retriggers > 1) {
    details.push(`連続発動：${retriggers}回`);
  }
  if (hasMultGain) {
    details.push(
      `戦闘倍率変化：×${formatJapaneseNumber(baselineBattleMult).text} → ×${formatJapaneseNumber(state.battleMult).text}`
    );
  }
  if (role === "skill") {
    details.push(`スキル効果：${card.skillDesc}`);
  }
  details.push(...actionSubLogs);

  state.logs.unshift(summary);
  state.logs = state.logs.slice(0, 20);
  state.logEntries = [
    {
      id: `act_${state.totalCardsPlayedInRun}_${rngStep}`,
      summary,
      details: details.length > 0 ? details : undefined,
    },
    ...(state.logEntries ?? []),
  ].slice(0, 20);

  // Check Victory!
  if (state.enemyHp <= 0) {
    return handleEnemyDefeated(state, save);
  }

  return state;
}

function handleEnemyDefeated(prev: RunState, save?: PlayerSaveData): RunState {
  const state = { ...prev, logs: [...prev.logs] };
  state.logs.unshift(`${state.enemy.name} を撃破した！`);

  // Standard victory recovery (12% MaxHP, halved to 6% under black_pact_ascetic)
  const baseVictoryPct = state.relicIds.includes("black_pact_ascetic") ? 0.06 : 0.12;
  const baseVictoryHealed = healPlayer(
    state,
    Math.max(1, Math.floor(state.playerMaxHp * baseVictoryPct))
  );
  if (baseVictoryHealed > 0) {
    state.logs.unshift(`勝利休息：HPが ${baseVictoryHealed} 回復した。`);
  }

  if (
    state.relicIds.includes("blood_meat_relic") &&
    state.playerHp <= state.playerMaxHp * 0.5
  ) {
    const meatHeal = healPlayer(
      state,
      Math.max(1, Math.floor(state.playerMaxHp * 0.25))
    );
    if (meatHeal > 0) {
      state.logs.unshift(`渇血の肉片：ピンチのため追加でHP +${meatHeal} 回復！`);
    }
  }

  if (state.relicIds.includes("life_spell")) {
    state.playerMaxHp += 12;
    const lifeHeal = healPlayer(
      state,
      Math.max(1, Math.floor(state.playerMaxHp * 0.15))
    );
    state.logs.unshift(`生命の綴り：最大HP +12、HP ${lifeHeal} 回復！`);
  }

  if (state.relicIds.includes("alembic_remnant") && state.energy > 0) {
    const cappedEnergy = Math.min(12, state.energy);
    const mult = Math.pow(1.15, cappedEnergy);
    state.permanentMultBonus = Number((state.permanentMultBonus * mult).toFixed(4));
    state.logs.unshift(
      `残余の錬金釜：余剰コスト${state.energy}により永続乗算 ×${mult.toFixed(2)}！`
    );
  }

  // Check if stage boss defeated (and not yet in endless)
  if (!state.isEndless && state.floor >= state.totalStageFloors) {
    state.phase = "stage_clear";
    return state;
  }

  return {
    ...buildCardRewardsForRun(state, save),
    phase: "reward_card",
  };
}

function pickUnseenWordForReward(
  state: RunState,
  save: PlayerSaveData | undefined,
  excludeTerms: Set<string>,
  rng: () => number
): WordMasterEntry | null {
  const seenInRun = new Set(
    (state.offeredUnseenEntriesInRun ?? []).map((e) => e.term)
  );
  const encountered = save?.encounteredWords ?? {};
  const owned = save?.ownedWords ?? {};
  const nonF = WORD_MASTER_LIST.filter(
    (w) => w.rank !== "F" && !excludeTerms.has(w.term) && !seenInRun.has(w.term)
  );
  const neverSeen = nonF.filter((w) => !owned[w.term] && !encountered[w.term]);
  if (neverSeen.length > 0) {
    return neverSeen[Math.floor(rng() * neverSeen.length)];
  }
  const unowned = nonF.filter((w) => !owned[w.term]);
  if (unowned.length > 0) {
    return unowned[Math.floor(rng() * unowned.length)];
  }
  if (nonF.length > 0) {
    return nonF[Math.floor(rng() * nonF.length)];
  }
  return null;
}

function appendOfferedUnseenEntry(
  prev: { term: string; floor: number }[] | undefined,
  term: string,
  floor: number
): { term: string; floor: number }[] {
  const existing = prev ?? [];
  if (existing.some((e) => e.term === term)) return existing;
  return [...existing, { term, floor }];
}

function buildRandomCardRewards(
  state: RunState,
  save?: PlayerSaveData
): RunState {
  let rngStep = state.rngStep;
  const rng = createSeededRng(state.rngSeed + rngStep * 7919);
  rngStep += 1;

  const style = state.randomStyle ?? "chaos";
  const allNonF = WORD_MASTER_LIST.filter((w) => w.rank !== "F");
  const stylePool =
    style === "chaos"
      ? allNonF
      : WORD_MASTER_LIST.filter((w) => matchesRandomStyle(w, style));
  const styledShuffled = shuffleWithRng(
    stylePool.length >= 2 ? stylePool : allNonF,
    rng
  );
  const fullShuffled = shuffleWithRng(WORD_MASTER_LIST, rng);

  const choices: BattleCard[] = [];
  const used = new Set<string>();
  const addChoice = (entry: WordMasterEntry, idx: number) => {
    used.add(entry.term);
    const isUnowned = save ? !save.ownedWords[entry.term] : true;
    choices.push(
      toBattleCard(entry, 0, `rand_rew_${state.floor}_${idx}`, isUnowned)
    );
  };

  for (const cand of styledShuffled) {
    if (choices.length >= 2) break;
    if (!used.has(cand.term)) addChoice(cand, choices.length);
  }

  let nextUnseenEntries = state.offeredUnseenEntriesInRun;
  if (state.enemy.isBoss) {
    const unseenPick = pickUnseenWordForReward(state, save, used, rng);
    if (unseenPick) {
      used.add(unseenPick.term);
      choices.push(toBattleCard(unseenPick, 0, `unseen_${state.floor}`, true));
      nextUnseenEntries = appendOfferedUnseenEntry(
        nextUnseenEntries,
        unseenPick.term,
        state.floor
      );
    }
  }

  for (const cand of fullShuffled) {
    if (choices.length >= 3) break;
    if (!used.has(cand.term)) addChoice(cand, choices.length);
  }

  return {
    ...state,
    cardChoices: choices,
    offeredUnseenEntriesInRun: nextUnseenEntries,
    rngStep,
  };
}

function buildImpromptuCardRewards(state: RunState): RunState {
  let rngStep = state.rngStep;
  const rng = createSeededRng(state.rngSeed + rngStep * 7919);
  rngStep += 1;

  const pool = state.impromptuPool ?? [];
  if (pool.length === 0) {
    return buildRandomCardRewards(state);
  }

  const inDeckTerms = new Set(state.deck.map((c) => c.term));
  const unseen = shuffleWithRng(
    pool.filter((w) => !inDeckTerms.has(w.term)),
    rng
  );
  const seen = shuffleWithRng(pool, rng);
  const choices: BattleCard[] = [];
  const pickedTerms = new Set<string>();

  for (const entry of unseen) {
    if (choices.length >= 3) break;
    pickedTerms.add(entry.term);
    choices.push(
      toBattleCard(entry, 0, `imp_rew_${state.floor}_${choices.length}`, true)
    );
  }

  const upgradeBonus = state.floor >= 3 ? 3 : 2;
  for (const entry of seen) {
    if (choices.length >= 3) break;
    if (!pickedTerms.has(entry.term)) {
      pickedTerms.add(entry.term);
      choices.push(
        toBattleCard(
          entry,
          upgradeBonus,
          `imp_up_${state.floor}_${choices.length}`,
          true
        )
      );
    }
  }

  // If sentence had fewer than 3 distinct words, offer higher-upgraded variations of those words
  let dupIdx = 0;
  while (choices.length < 3) {
    const entry = seen[dupIdx % seen.length];
    choices.push(
      toBattleCard(
        entry,
        upgradeBonus + Math.floor(dupIdx / seen.length) + 1,
        `imp_extra_${state.floor}_${choices.length}`,
        true
      )
    );
    dupIdx += 1;
  }

  return {
    ...state,
    cardChoices: choices,
    rngStep,
  };
}

export function buildCardRewardsForRun(
  state: RunState,
  save?: PlayerSaveData
): RunState {
  if (state.runMode === "random") {
    return buildRandomCardRewards(state, save);
  }
  if (state.runMode === "impromptu") {
    return buildImpromptuCardRewards(state);
  }
  if (save) {
    return buildCardRewardsFromSave(state, save);
  }
  const rng = createSeededRng(state.rngSeed + state.rngStep * 7919);
  const shuffled = shuffleWithRng(WORD_MASTER_LIST, rng);
  return {
    ...state,
    cardChoices: shuffled
      .slice(0, 3)
      .map((c, i) => toBattleCard(c, 0, `rew_${state.floor}_${i}`, false)),
    rngStep: state.rngStep + 1,
  };
}

export function buildCardRewardsFromSave(
  state: RunState,
  save: PlayerSaveData
): RunState {
  let rngStep = state.rngStep;
  const rng = createSeededRng(state.rngSeed + rngStep * 7919);
  rngStep += 1;

  const ownedPool: (WordMasterEntry & { obtainCount?: number })[] = save.deckPoolTerms
    .map((t): (WordMasterEntry & { obtainCount?: number }) | undefined =>
      save.ownedWords[t] ?? getWordMaster(t)
    )
    .filter((x): x is WordMasterEntry & { obtainCount?: number } => Boolean(x));

  const fallbackPool: (WordMasterEntry & { obtainCount?: number })[] =
    ownedPool.length >= 3 ? ownedPool : WORD_MASTER_LIST;
  const shuffledOwned = shuffleWithRng(fallbackPool, rng);
  const choices: BattleCard[] = [];
  const used = new Set<string>();

  for (const pick of shuffledOwned) {
    if (choices.length >= 2) break;
    if (!used.has(pick.term)) {
      used.add(pick.term);
      choices.push(toBattleCard(pick, 0, `pool_${state.floor}_${choices.length}`, false));
    }
  }

  // 3rd slot:
  // On Boss floors AND normal floors, offer 1 unowned trial word ("未所持・初見の語彙")
  // when available so players continuously encounter new vocabulary even outside boss fights.
  let nextUnseenEntries = state.offeredUnseenEntriesInRun;
  const unseenPick = pickUnseenWordForReward(state, save, used, rng);
  if (unseenPick) {
    used.add(unseenPick.term);
    const idPrefix = state.enemy.isBoss
      ? `unseen_${state.floor}`
      : `trial_${state.floor}`;
    choices.push(toBattleCard(unseenPick, 0, idPrefix, true));
    if (!save.encounteredWords?.[unseenPick.term]) {
      nextUnseenEntries = appendOfferedUnseenEntry(
        nextUnseenEntries,
        unseenPick.term,
        state.floor
      );
    }
  }

  if (choices.length < 3) {
    const extra = shuffledOwned.find((p) => !used.has(p.term));
    if (extra) {
      choices.push(toBattleCard(extra, 0, `pool_${state.floor}_3`, false));
    }
  }

  return {
    ...state,
    cardChoices: choices,
    offeredUnseenEntriesInRun: nextUnseenEntries,
    rngStep,
  };
}

function drawTurnOpeningHand(
  drawPile: BattleCard[],
  discardPile: BattleCard[],
  relicIds: string[],
  desiredCount: number,
  noiseSuffix: string,
  rng: () => number,
  existingHand: BattleCard[] = []
): {
  hand: BattleCard[];
  nextDraw: BattleCard[];
  nextDiscard: BattleCard[];
  newlyDrawn: BattleCard[];
  reshuffleCount: number;
} {
  const handLimit = getHandLimit(relicIds);
  const hasWhiteBlank = relicIds.includes("white_revelation_blank");
  const hasBlackDouble = relicIds.includes("black_pact_double");
  const maxDrawCapacity = hasBlackDouble ? Math.max(0, handLimit - 1) : handLimit;
  const drawTarget = Math.min(desiredCount, Math.max(0, maxDrawCapacity - existingHand.length));
  const res = drawIntoHand(
    drawPile,
    discardPile,
    existingHand,
    drawTarget,
    rng,
    maxDrawCapacity,
    hasWhiteBlank
  );
  const hand = [...res.nextHand];
  const newlyDrawn = [...res.newlyDrawn];
  if (hasBlackDouble && hand.length < handLimit) {
    const noise = getWordMaster("えっと");
    if (noise) {
      const noiseCard = toBattleCard(noise, 0, noiseSuffix);
      hand.push(noiseCard);
      newlyDrawn.push(noiseCard);
    }
  }
  return {
    hand,
    nextDraw: res.nextDraw,
    nextDiscard: res.nextDiscard,
    newlyDrawn,
    reshuffleCount: res.reshuffleCount,
  };
}

export function endPlayerTurn(prev: RunState): RunState {
  if (prev.phase !== "battle") return prev;
  const state: RunState = { ...prev, logs: [...prev.logs] };
  let rngStep = state.rngStep;
  const getRng = () => {
    const r = createSeededRng(state.rngSeed + rngStep * 7919);
    rngStep += 1;
    return r;
  };

  // Black Pact bloodwrite: leftover cards in hand deal 8% current HP self-harm each (min HP 1)
  if (state.relicIds.includes("black_pact_bloodwrite") && state.hand.length > 0) {
    const rawLoss = Math.max(1, Math.floor(state.playerHp * 0.08 * state.hand.length));
    const lost = applySelfHarm(state, rawLoss);
    if (lost > 0) {
      state.logs.unshift(
        `血文字の呪縛：残手札${state.hand.length}枚によりHP -${lost}（最低HP1）`
      );
    }
  }

  // White Flow: leftover cards boost next turn draw & permanent multiplier
  let flowDrawBonus = 0;
  if (state.relicIds.includes("white_revelation_flow") && state.hand.length > 0) {
    flowDrawBonus = Math.min(3, state.hand.length);
    const flowMult = Math.pow(1.05, flowDrawBonus);
    state.permanentMultBonus = Number((state.permanentMultBonus * flowMult).toFixed(4));
    state.logs.unshift(
      `流転の書庫：残手札${state.hand.length}枚により次Tドロー+${flowDrawBonus} ＆ 永続乗算 ×${flowMult.toFixed(2)}！`
    );
  }

  // Iron Anchor Amulet: gain 20% MaxHP shield if ending turn with 0 shield
  if (state.relicIds.includes("iron_anchor_amulet") && state.playerShield === 0) {
    const anchorShield = Math.max(1, Math.floor(state.playerMaxHp * 0.2));
    state.playerShield += anchorShield;
    state.logs.unshift(`鉄錨の護符：無防備を補いシールド +${anchorShield}！`);
  }

  // Execute enemy intent
  const intent = getEnemyCurrentIntent(state);
  const keepHand = state.relicIds.includes("bookmark_keep");
  const retainedHand = keepHand ? [...state.hand] : [];
  const nextDiscard = keepHand
    ? [...state.discardPile, ...state.playedThisTurn]
    : [...state.discardPile, ...state.hand, ...state.playedThisTurn];
  const nextDraw = [...state.drawPile];
  state.playedThisTurn = [];

  if (keepHand) {
    const keepIds = new Set(retainedHand.map((c) => c.instanceId));
    const filteredOverrides: Record<string, number> = {};
    for (const [id, val] of Object.entries(state.cardCostOverrides)) {
      if (keepIds.has(id)) filteredOverrides[id] = val;
    }
    state.cardCostOverrides = filteredOverrides;
  } else {
    state.cardCostOverrides = {};
  }

  switch (intent.type) {
    case "shield_shred": {
      const shredded = Math.floor(state.playerShield * 0.65);
      state.playerShield = Math.max(0, state.playerShield - shredded);
      let dmg = intent.value;
      const absorbed = Math.min(state.playerShield, dmg);
      state.playerShield -= absorbed;
      dmg -= absorbed;
      state.playerHp = Math.max(0, state.playerHp - dmg);
      const line = `${state.enemy.name} の ${intent.label}！（盾65%破壊 -${formatDefenseMetricNumber(shredded)} / 盾吸収 ${formatDefenseMetricNumber(absorbed)} / 実ダメージ ${formatDefenseMetricNumber(dmg)}）`;
      state.logs.unshift(line);
      state.logEntries = [
        { id: `turn_${state.turn}_${rngStep}`, summary: line },
        ...(state.logEntries ?? []),
      ].slice(0, 20);
      break;
    }
    case "attack":
    case "heavy_attack": {
      let dmg = intent.value;
      const absorbed = Math.min(state.playerShield, dmg);
      state.playerShield -= absorbed;
      dmg -= absorbed;
      state.playerHp = Math.max(0, state.playerHp - dmg);
      const line = `${state.enemy.name} の ${intent.label}！（盾吸収 ${formatDefenseMetricNumber(absorbed)} / 実ダメージ ${formatDefenseMetricNumber(dmg)}）`;
      state.logs.unshift(line);
      state.logEntries = [
        { id: `turn_${state.turn}_${rngStep}`, summary: line },
        ...(state.logEntries ?? []),
      ].slice(0, 20);
      break;
    }
    case "defend": {
      state.enemyShield += intent.value;
      const line = `${state.enemy.name} がシールド +${formatDefenseMetricNumber(intent.value)} を展開！`;
      state.logs.unshift(line);
      state.logEntries = [
        { id: `turn_${state.turn}_${rngStep}`, summary: line },
        ...(state.logEntries ?? []),
      ].slice(0, 20);
      break;
    }
    case "buff": {
      state.enemyAtkBonus += intent.value;
      const line = `${state.enemy.name} の攻撃力が +${formatDefenseMetricNumber(intent.value)} 上昇！`;
      state.logs.unshift(line);
      state.logEntries = [
        { id: `turn_${state.turn}_${rngStep}`, summary: line },
        ...(state.logEntries ?? []),
      ].slice(0, 20);
      break;
    }
    case "curse_f": {
      if (state.relicIds.includes("white_revelation_pure")) {
        const line = "無垢なる刃が『不』混入妨害を無効化した！";
        state.logs.unshift(line);
        state.logEntries = [
          { id: `turn_${state.turn}_${rngStep}`, summary: line },
          ...(state.logEntries ?? []),
        ].slice(0, 20);
        break;
      }
      const curseWord = getWordMaster("やばい")!;
      for (let i = 0; i < intent.value; i++) {
        nextDiscard.push(toBattleCard(curseWord, 0, `curse_${state.turn}_${i}`));
      }
      const line = `${state.enemy.name} の妨害！山札に『不：やばい』が ${intent.value} 枚混入！`;
      state.logs.unshift(line);
      state.logEntries = [
        { id: `turn_${state.turn}_${rngStep}`, summary: line },
        ...(state.logEntries ?? []),
      ].slice(0, 20);
      break;
    }
  }

  if (state.playerHp <= 0) {
    state.phase = "gameover";
    state.hand = [];
    state.discardPile = nextDiscard;
    state.drawPile = nextDraw;
    state.rngStep = rngStep;
    return state;
  }

  // White Serene: heal 15% MaxHP at end of turn
  if (
    state.relicIds.includes("white_revelation_serene") &&
    !state.relicIds.includes("black_pact_ascetic")
  ) {
    const sereneHeal = healPlayer(
      state,
      Math.max(1, Math.floor(state.playerMaxHp * 0.15))
    );
    if (sereneHeal > 0) {
      state.logs.unshift(`常世の静謐：HPを ${sereneHeal} 回復した。`);
    }
  }

  // Anti-stall enrage: from Turn 4 onward, enemy ATK ramps exponentially relative to its max base ATK so stall/guard loops reach lethal cleanly
  if (state.turn >= 4) {
    const baseEnemyAtk = getEnemyBaseMaxAtk(state.enemy);
    const baseStep = Math.max(18, Math.floor(baseEnemyAtk * 0.45));
    const enrageGain = Math.floor(baseStep * Math.pow(1.75, state.turn - 4));
    if (enrageGain > 0) {
      state.enemyAtkBonus += enrageGain;
      state.logs.unshift(
        `${state.enemy.name} の長期戦激昂！攻撃力 +${formatDefenseMetricNumber(enrageGain)}（累計 +${formatDefenseMetricNumber(state.enemyAtkBonus)}）`
      );
    }
  }

  // Next turn setup
  const finishedTurnCards = state.cardsPlayedThisTurn;
  state.prevTurnCardsPlayed = finishedTurnCards;
  state.turn += 1;
  state.cardsPlayedThisTurn = 0;

  const hasSanctuary = state.relicIds.includes("white_revelation_sanctuary");
  const hasAdamant = state.relicIds.includes("adamant_scale");
  const shieldCarryRate = Math.max(
    hasAdamant ? 0.75 : 0,
    hasSanctuary ? 0.6 : 0
  );
  const carryShield =
    shieldCarryRate > 0 ? Math.floor(state.playerShield * shieldCarryRate) : 0;
  state.playerShield = carryShield;
  if (carryShield > 0) {
    state.logs.unshift(`シールド持ち越し：+${formatDefenseMetricNumber(carryShield)} を次ターンへ継承！`);
  }

  const carryEnergy = state.relicIds.includes("ice_hourglass")
    ? Math.min(8, Math.max(0, state.energy))
    : 0;
  state.carryOverEnergy = carryEnergy;

  state.enemyWeakenPct = 0;
  state.freeExtremeUsedThisTurn = false;
  state.highRankCostDiscountThisTurn = 0;
  state.englishCostDiscountThisTurn = 0;
  state.nextCardCostDiscountThisTurn = 0;
  state.zeroCostTriggersThisTurn = 0;
  state.tsuneRebelDrawsThisTurn = 0;
  state.librarySkillDrawsThisTurn = 0;
  state.vowShieldAttackCountThisTurn = 0;
  state.survivorFangHealsThisTurn = 0;
  state.sereneHealTriggersThisTurn = 0;
  state.firstCost2PlusUsedThisTurn = false;
  state.compassTriggeredThisTurn = false;
  state.whiteRingTriggeredThisTurn = false;
  state.staircaseStep = 0;
  state.skillsPlayedThisTurn = 0;
  state.attacksPlayedThisTurn = 0;
  state.energySpentThisTurn = 0;
  state.attrsPlayedThisTurn = [];
  state.posPlayedThisTurn = [];
  state.mummifiedZeroIds = [];
  state.enemyIntentIdx += 1;

  if (
    state.relicIds.includes("white_revelation_astral") &&
    state.turn % 2 === 0
  ) {
    state.battleMult *= 1.8;
    state.logs.unshift("星詠みの連環発動！偶数ターンによりコスト+2・ドロー+2 ＆ 戦闘乗算 ×1.8！");
  }

  // Black Pact blitz turn 3+ penalty: inject 2 F cards
  if (state.relicIds.includes("black_pact_blitz") && state.turn >= 3) {
    const curseWord = getWordMaster("やばい");
    if (curseWord) {
      nextDiscard.push(toBattleCard(curseWord, 0, `blitz_f_${state.turn}_0`));
      nextDiscard.push(toBattleCard(curseWord, 0, `blitz_f_${state.turn}_1`));
      state.logs.unshift("刹那の暴走（反動）：山札へ『不：やばい』2枚混入！");
    }
  }

  const drawCount = getTurnDrawCount(
    state.relicIds,
    false,
    state.turn,
    finishedTurnCards,
    flowDrawBonus
  );
  const drawnRes = drawTurnOpeningHand(
    nextDraw,
    nextDiscard,
    state.relicIds,
    drawCount,
    `pact_f_${state.turn}`,
    getRng(),
    retainedHand
  );
  state.hand = drawnRes.hand;
  state.drawPile = drawnRes.nextDraw;
  state.discardPile = drawnRes.nextDiscard;

  const turnEnergy = getTurnMaxEnergy(state.relicIds, state.turn);
  state.maxEnergy = turnEnergy;
  state.energy = turnEnergy + carryEnergy;
  if (carryEnergy > 0) {
    state.logs.unshift(`氷結の砂時計：余剰コスト +${carryEnergy} を持ち越し！`);
  }
  applyDrawRelicEffects(state, drawnRes.newlyDrawn, drawnRes.reshuffleCount, getRng());
  state.rngStep = rngStep;
  state.logs = state.logs.slice(0, 20);
  return state;
}

export function chooseCardReward(
  prev: RunState,
  card: BattleCard | null
): RunState {
  if (prev.phase !== "reward_card") return prev;
  const state = { ...prev, deck: [...prev.deck], logs: [...prev.logs] };
  if (card) {
    state.deck.push(card);
  } else {
    if (state.relicIds.includes("black_pact_ascetic")) {
      const hpBoost = Math.max(4, Math.floor(state.playerMaxHp * 0.1));
      state.playerMaxHp += hpBoost;
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + hpBoost);
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.45).toFixed(4));
      state.logs.unshift(
        `禁欲の代償発動！カード見送りにより永続乗算 ×1.45 ＆ 最大HP +${hpBoost}！`
      );
    } else {
      const healed = healPlayer(state, 6);
      state.logs.unshift(`報酬を見送り、呼吸を整えて HP+${healed} 回復した。`);
    }
    if (state.relicIds.includes("singing_chalice")) {
      const chaliceHp = 15;
      state.playerMaxHp += chaliceHp;
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + chaliceHp);
      state.permanentMultBonus = Number((state.permanentMultBonus * 1.22).toFixed(4));
      state.logs.unshift(
        `響きの聖杯発動！見送りにより最大HP +${chaliceHp} ＆ 永続乗算 ×1.22！`
      );
    }
  }

  // In Endless mode, relics drop only every 3 battles (on '無間の主' boss defeat)
  if (state.isEndless) {
    const endlessDepth = state.floor - state.totalStageFloors;
    if (endlessDepth % 3 !== 0) {
      state.relicChoices = [];
      return advanceToNextFloorOrEvent(state);
    }
  }

  // Roll 3 unowned normal relics (Endless bosses guarantee 2 unique + 1 repeatable slot)
  let rngStep = state.rngStep;
  const nextRand = () => {
    const r = createSeededRng(state.rngSeed + rngStep * 7919);
    rngStep += 1;
    return r();
  };

  const availableUnique = NORMAL_RELICS.filter(
    (r) => !state.relicIds.includes(r.id)
  );
  const shuffledUnique = shuffleWithRng(availableUnique, () => nextRand());
  const shuffledRepeat = shuffleWithRng(REPEATABLE_RELICS, () => nextRand());

  const choices: RelicDef[] = [];
  if (state.isEndless) {
    choices.push(...shuffledUnique.slice(0, 2));
    for (const rep of shuffledRepeat) {
      if (choices.length >= 3) break;
      choices.push(rep);
    }
  } else if (shuffledUnique.length >= 3) {
    if (
      state.stageId === "stage_3" &&
      state.floor >= 5 &&
      shuffledRepeat.length > 0 &&
      nextRand() < 0.4
    ) {
      choices.push(shuffledUnique[0], shuffledUnique[1], shuffledRepeat[0]);
    } else {
      choices.push(...shuffledUnique.slice(0, 3));
    }
  } else {
    choices.push(...shuffledUnique);
    for (const rep of shuffledRepeat) {
      if (choices.length >= 3) break;
      choices.push(rep);
    }
  }
  state.relicChoices = choices;
  state.rngStep = rngStep;

  if (state.relicChoices.length > 0) {
    state.phase = "reward_relic";
    return state;
  }
  return advanceToNextFloorOrEvent(state);
}

export type RepeatableMultRelicId =
  | "blessing_mult_2"
  | "blessing_exp_015"
  | "blessing_flat_1000";

const REPEATABLE_MULT_TIERS: Record<RepeatableMultRelicId, [number, number, number]> = {
  blessing_mult_2: [4.2, 2.3, 1.7],
  blessing_exp_015: [5.5, 2.8, 1.9],
  blessing_flat_1000: [2.8, 1.9, 1.5],
};

/**
 * Keeps the 1st pickup at full power while gently tapering 2nd+ copies
 * of repeatable permanent multiplier relics to avoid runaway snowballing.
 */
export function getRepeatableRelicStepMultiplier(
  relicId: RepeatableMultRelicId,
  priorOwnedCount: number
): number {
  const tiers = REPEATABLE_MULT_TIERS[relicId];
  if (priorOwnedCount <= 0) return tiers[0];
  if (priorOwnedCount === 1) return tiers[1];
  if (priorOwnedCount === 2) return tiers[2];
  return Math.max(1.25, Number((tiers[0] / (1 + priorOwnedCount * 0.9)).toFixed(2)));
}

export function chooseRelicReward(
  prev: RunState,
  relic: RelicDef | null
): RunState {
  if (prev.phase !== "reward_relic") return prev;
  const priorCount = relic
    ? prev.relicIds.filter((id) => id === relic.id).length
    : 0;
  const crystalMult =
    relic?.id === "blessing_mult_2"
      ? getRepeatableRelicStepMultiplier("blessing_mult_2", priorCount)
      : 1;
  const bookmarkMult =
    relic?.id === "blessing_exp_015"
      ? getRepeatableRelicStepMultiplier("blessing_exp_015", priorCount)
      : 1;
  const inkMult =
    relic?.id === "blessing_flat_1000"
      ? getRepeatableRelicStepMultiplier("blessing_flat_1000", priorCount)
      : 1;

  const state: RunState = {
    ...prev,
    logs: [...prev.logs],
    relicIds: relic ? [...prev.relicIds, relic.id] : prev.relicIds,
    tengenPermanentMult:
      relic?.id === "tengen_equation"
        ? Math.max(1.45, prev.tengenPermanentMult)
        : prev.tengenPermanentMult,
    permanentFlatAdd:
      relic?.id === "blessing_flat_1000"
        ? prev.permanentFlatAdd + 120
        : prev.permanentFlatAdd,
    permanentBaseMult:
      relic?.id === "blessing_flat_1000"
        ? Number((prev.permanentBaseMult * inkMult).toFixed(4))
        : prev.permanentBaseMult,
    permanentMultBonus:
      relic?.id === "blessing_mult_2"
        ? Number((prev.permanentMultBonus * crystalMult).toFixed(4))
        : relic?.id === "blessing_exp_015"
          ? Number((prev.permanentMultBonus * bookmarkMult).toFixed(4))
          : prev.permanentMultBonus,
  };

  if (!relic) {
    if (state.relicIds.includes("black_pact_ascetic")) {
      state.logs.unshift("遺物を見送った（禁欲の代償によりHP回復は無効）。");
    } else {
      const healed = healPlayer(state, 8, true);
      state.logs.unshift(`遺物を受け取らずに見送った（HP +${healed} 回復）。`);
    }
  } else if (relic.id === "blood_ink_pact") {
    state.playerMaxHp += 25;
    state.playerHp += 25;
    state.logs.unshift("『血染めの筆』を獲得！最大HP +25（毎カード自傷HP4＆戦闘乗算×1.25）。");
  } else if (relic.id === "blessing_flat_1000") {
    const copyTag = priorCount > 0 ? `（${priorCount + 1}個目）` : "";
    state.logs.unshift(
      `『剛腕の霊墨』${copyTag}を獲得！永続基礎 ×${inkMult} ＆ 基礎加算 +120！`
    );
  } else if (relic.id === "blessing_mult_2") {
    const copyTag = priorCount > 0 ? `（${priorCount + 1}個目）` : "";
    state.logs.unshift(
      `『極光の結晶』${copyTag}を獲得！永続乗算 ×${crystalMult} ＆ 毎ターン最大コスト+1・ドロー+1！`
    );
  } else if (relic.id === "blessing_exp_015") {
    const hpUp = Math.max(5, Math.floor(state.playerMaxHp * 0.15));
    state.playerMaxHp += hpUp;
    state.playerHp += hpUp;
    const copyTag = priorCount > 0 ? `（${priorCount + 1}個目）` : "";
    state.logs.unshift(
      `『次元の栞』${copyTag}を獲得！永続乗算 ×${bookmarkMult} ＆ 最大HP +${hpUp}！`
    );
  }

  state.logs = state.logs.slice(0, 20);
  return advanceToNextFloorOrEvent(state);
}

export type StagePostEventType = "covenant" | "library" | null;

export function getPostFloorEvent(
  totalStageFloors: number,
  floor: number,
  isEndless: boolean
): StagePostEventType {
  if (!isEndless && floor >= totalStageFloors) return null;
  if (isEndless) {
    const depth = floor - totalStageFloors;
    if (depth % 6 === 2) return "library";
    if (depth % 6 === 5) return "covenant";
    return null;
  }
  if (floor === totalStageFloors - 1) return "library";
  if (totalStageFloors >= 6 && floor === 3) return "library";
  if (floor === 2 || (totalStageFloors >= 7 && floor === 4)) return "covenant";
  return null;
}

function advanceToNextFloorOrEvent(prev: RunState): RunState {
  const state = { ...prev };
  const scheduled = getPostFloorEvent(
    state.totalStageFloors,
    state.floor,
    state.isEndless
  );
  if (
    scheduled &&
    state.phase !== "event_covenant" &&
    state.phase !== "event_library"
  ) {
    let rngStep = state.rngStep;
    const r = createSeededRng(state.rngSeed + rngStep * 7919)();
    rngStep += 1;
    state.rngStep = rngStep;

    if (scheduled === "covenant") {
      const hasBlackPact = state.relicIds.some((id) =>
        id.startsWith("black_pact_")
      );
      const hasWhiteRev = state.relicIds.some((id) =>
        id.startsWith("white_revelation_")
      );
      const blacks = hasWhiteRev
        ? []
        : BLACK_COVENANT_RELICS.filter((b) => !state.relicIds.includes(b.id));
      const whites = hasBlackPact
        ? []
        : WHITE_REVELATION_RELICS.filter((w) => !state.relicIds.includes(w.id));

      if (blacks.length > 0 || whites.length > 0) {
        const r2 = createSeededRng(state.rngSeed + rngStep * 7919)();
        rngStep += 1;
        state.rngStep = rngStep;
        state.covenantOfferedBlack =
          blacks.length > 0
            ? blacks[Math.floor(r * blacks.length) % blacks.length]
            : null;
        state.covenantOfferedWhite =
          whites.length > 0
            ? whites[Math.floor(r2 * whites.length) % whites.length]
            : null;
        state.covenantOfferedRelic =
          state.covenantOfferedBlack ?? state.covenantOfferedWhite;
        state.covenantIsWhite =
          !state.covenantOfferedBlack && Boolean(state.covenantOfferedWhite);
        state.phase = "event_covenant";
        return state;
      }
    }

    state.libraryActionsRemaining = 2;
    state.phase = "event_library";
    return state;
  }

  return proceedNextBattleFloor(state);
}

export function resolveCovenantEvent(
  prev: RunState,
  choice: "black" | "white" | "skip"
): RunState {
  const state = {
    ...prev,
    relicIds: [...prev.relicIds],
    deck: [...prev.deck],
    logs: [...prev.logs],
  };
  const chosen =
    choice === "black"
      ? (state.covenantOfferedBlack ?? (!state.covenantIsWhite ? state.covenantOfferedRelic : null))
      : choice === "white"
        ? (state.covenantOfferedWhite ?? (state.covenantIsWhite ? state.covenantOfferedRelic : null))
        : null;

  if (chosen) {
    state.relicIds.push(chosen.id);
    if (chosen.id === "black_pact_glass") {
      state.playerMaxHp = Math.max(20, Math.floor(state.playerMaxHp / 2));
      state.playerHp = Math.min(state.playerHp, state.playerMaxHp);
    } else if (chosen.id === "black_pact_rot") {
      const noiseWord = getWordMaster("やばい");
      if (noiseWord) {
        const rng = createSeededRng(state.rngSeed + state.rngStep * 7919);
        state.rngStep += 1;
        const candidates = shuffleWithRng(
          state.deck
            .map((c, idx) => ({ c, idx }))
            .filter((x) => x.c.rank !== "F"),
          rng
        );
        const replaceSet = new Set(candidates.slice(0, 2).map((x) => x.idx));
        state.deck = state.deck.map((c, idx) =>
          replaceSet.has(idx)
            ? toBattleCard(noiseWord, 0, `rot_${state.floor}_${idx}`)
            : c
        );
      }
    }
    state.logs.unshift(`祭壇の選択：『${chosen.name}』を獲得！`);
  } else if (state.relicIds.includes("black_pact_ascetic")) {
    state.logs.unshift("祭壇を見送った（禁欲の代償によりHP回復は無効）。");
  } else {
    const healed = healPlayer(state, 10, false);
    state.logs.unshift(`どちらの祭壇も選ばず見送った（HP +${healed} 回復）。`);
  }

  state.covenantOfferedRelic = null;
  state.covenantOfferedBlack = null;
  state.covenantOfferedWhite = null;
  return proceedNextBattleFloor(state);
}

export function resolveLibraryEvent(
  prev: RunState,
  action: "heal" | "remove" | "upgrade" | "purge_all_f" | "leave",
  targetInstanceId?: string
): RunState {
  if (action === "leave" || prev.libraryActionsRemaining <= 0) {
    return proceedNextBattleFloor(prev);
  }

  const state = { ...prev, deck: [...prev.deck], logs: [...prev.logs] };
  let didAct = false;

  if (action === "heal") {
    if (state.relicIds.includes("black_pact_ascetic")) {
      return prev;
    }
    const rawHealAmt = Math.floor(state.playerMaxHp * 0.35);
    const actualHealed = healPlayer(state, rawHealAmt, false);
    state.logs.unshift(`書庫で休息し、HPを ${actualHealed} 回復した。`);
    didAct = true;
  } else if (action === "remove" && targetInstanceId && state.deck.length > 4) {
    const idx = state.deck.findIndex((c) => c.instanceId === targetInstanceId);
    if (idx !== -1) {
      const removed = state.deck.splice(idx, 1)[0];
      state.logs.unshift(`推敲：『${removed.term}』をデッキから削ぎ落とした。`);
      didAct = true;
    }
  } else if (action === "purge_all_f" && state.deck.length > 4) {
    const maxToRemove = state.deck.length - 4;
    let removedCount = 0;
    const kept: BattleCard[] = [];
    for (const c of state.deck) {
      if (c.rank === "F" && removedCount < maxToRemove) {
        removedCount += 1;
      } else {
        kept.push(c);
      }
    }
    if (removedCount > 0) {
      state.deck = kept;
      state.logs.unshift(`一括推敲：劣化カード『不』を ${removedCount} 枚一掃した！`);
      didAct = true;
    }
  } else if (action === "upgrade" && targetInstanceId) {
    const targetCard = state.deck.find((c) => c.instanceId === targetInstanceId);
    state.deck = state.deck.map((c) =>
      c.instanceId === targetInstanceId ? { ...c, plusLevel: c.plusLevel + 3 } : c
    );
    state.logs.unshift(
      targetCard
        ? `推敲強化：『${targetCard.term}』を +3 強化した（計 +${targetCard.plusLevel + 3}）。`
        : "推敲強化：語彙の基礎値が +3 研ぎ澄まされた。"
    );
    didAct = true;
  }

  if (!didAct) return prev;

  state.libraryActionsRemaining = Math.max(0, state.libraryActionsRemaining - 1);
  if (state.libraryActionsRemaining <= 0) {
    return proceedNextBattleFloor(state);
  }
  return state;
}

/**
 * Resolves an optional Meaning Quiz challenge inside the Silent Library event (#67).
 * Correct answers upgrade a deck card (+1) and grant small HP recovery.
 */
export function resolveLibraryQuizBonus(
  prev: RunState,
  targetTerm: string,
  won: boolean
): RunState {
  if (prev.phase !== "event_library" || prev.libraryActionsRemaining <= 0) {
    return prev;
  }
  const state = { ...prev, deck: [...prev.deck], logs: [...prev.logs] };
  if (won) {
    const idx =
      state.deck.findIndex((c) => c.term === targetTerm) !== -1
        ? state.deck.findIndex((c) => c.term === targetTerm)
        : state.deck.findIndex((c) => c.rank !== "F");
    if (idx !== -1) {
      const target = state.deck[idx];
      state.deck[idx] = { ...target, plusLevel: target.plusLevel + 1 };
      const healed = !state.relicIds.includes("black_pact_ascetic")
        ? healPlayer(state, 6, false)
        : 0;
      state.logs.unshift(
        `書庫の意味試練に正解！『${target.term}』が +1 強化された${healed > 0 ? `（HP+${healed}）` : ""}！`
      );
    }
  } else {
    state.logs.unshift(`書庫の意味試練：『${targetTerm}』の意味を取り違えた。`);
  }

  state.libraryActionsRemaining = Math.max(0, state.libraryActionsRemaining - 1);
  if (state.libraryActionsRemaining <= 0) {
    return proceedNextBattleFloor(state);
  }
  return state;
}

export function proceedNextBattleFloor(
  prev: RunState,
  enterEndless = false
): RunState {
  const stage = getStageDef(prev.stageId);
  const nextFloor = prev.floor + 1;
  const isEndless = prev.isEndless || enterEndless;

  const rng = createSeededRng(prev.rngSeed + nextFloor * 1337);
  const enemyRng = createSeededRng(prev.rngSeed + nextFloor * 7919 + 17);
  const nextEnemy = pickEnemyForFloor(stage, nextFloor, isEndless, enemyRng);
  let drawPile = shuffleWithRng(prev.deck, rng);

  if (prev.relicIds.includes("white_revelation_foresight")) {
    const isHighRank = (rank: BattleCard["rank"]) =>
      rank === "UR" || rank === "SSR" || rank === "SR";
    drawPile = [
      ...drawPile.filter((c) => isHighRank(c.rank)),
      ...drawPile.filter((c) => !isHighRank(c.rank)),
    ];
  }

  const openingAce = extractOpeningAceCard(drawPile, prev.runMode);
  const existingOpeningHand = openingAce ? [openingAce] : [];
  const drawCount = getTurnDrawCount(prev.relicIds, true, 1);
  const desiredDrawCount = Math.max(0, drawCount - existingOpeningHand.length);
  const openingRes = drawTurnOpeningHand(
    drawPile,
    [],
    prev.relicIds,
    desiredDrawCount,
    `pact_open_${nextFloor}`,
    rng,
    existingOpeningHand
  );
  const hand = openingRes.hand;
  const remaining = openingRes.nextDraw;
  const initialDiscard: BattleCard[] = [...openingRes.nextDiscard];

  const turnEnergy = getTurnMaxEnergy(prev.relicIds, 1);

  let startMult = 1;
  if (prev.relicIds.includes("black_pact_glass")) startMult *= 7.5;
  if (prev.relicIds.includes("black_pact_truncate")) startMult *= 5.5;
  if (prev.relicIds.includes("black_pact_chaos_eye")) startMult *= 5.5;
  if (prev.relicIds.includes("black_pact_berserk_stone")) startMult *= 2.5;
  if (prev.relicIds.includes("white_revelation_omega")) startMult *= 1.8;
  if (prev.relicIds.includes("library_master")) {
    startMult *= 1 + Math.floor(prev.ownedVocabularyCount / 10) * 0.5;
  }
  startMult = startMult * prev.tengenPermanentMult * prev.permanentMultBonus;

  const initialShield =
    (prev.relicIds.includes("black_pact_rot")
      ? Math.floor(prev.playerMaxHp * 0.25)
      : 0) +
    (prev.relicIds.includes("white_revelation_sanctuary")
      ? Math.floor(prev.playerMaxHp * 0.3)
      : 0) +
    (prev.relicIds.includes("iron_anchor_amulet")
      ? Math.floor(prev.playerMaxHp * 0.35)
      : 0);
  const startFlatAdd = prev.permanentFlatAdd;

  const startLogs = [
    `第${nextFloor}階${isEndless ? "（無間）" : ""}：${nextEnemy.name} 出現！`,
  ];
  applyOpeningEnemyGimmick(
    nextEnemy,
    initialDiscard,
    prev.relicIds,
    nextFloor,
    startLogs
  );

  const nextState: RunState = {
    ...prev,
    phase: "battle",
    floor: nextFloor,
    isEndless,
    turn: 1,
    cardsPlayedThisTurn: 0,
    prevTurnCardsPlayed: 0,
    totalCardsPlayedInBattle: 0,
    playerShield: initialShield,
    energy: turnEnergy,
    carryOverEnergy: 0,
    maxEnergy: turnEnergy,
    drawPile: remaining,
    hand,
    discardPile: initialDiscard,
    playedThisTurn: [],
    battleFlatAdd: startFlatAdd,
    battleMult: startMult,
    battleGuardMult: 1,
    nextCardMult: 1,
    nextCardRetrigger: 0,
    nextAttackMult: 1,
    nextAttackFlatAdd: 0,
    nextFInverted: false,
    nextFInvertMult: 1,
    pendingSelfHarmPctAfterAttack: 0,
    selfHarmHpTotalInBattle: 0,
    selfHarmCountInBattle: 0,
    skillsPlayedThisTurn: 0,
    attacksPlayedThisTurn: 0,
    guardsPlayedInBattle: 0,
    energySpentThisTurn: 0,
    attrsPlayedThisTurn: [],
    posPlayedThisTurn: [],
    lastCombatAction: null,
    lastAttrPlayed: null,
    attrsPlayedThisBattle: [],
    fourElementsTriggeredThisBattle: false,
    firstAttackUsedInBattle: false,
    firstCost2PlusUsedThisTurn: false,
    enemyWeakenPct: 0,
    freeExtremeUsedThisTurn: false,
    highRankCostDiscountThisTurn: 0,
    englishCostDiscountThisTurn: 0,
    nextCardCostDiscountThisTurn: 0,
    zeroCostTriggersThisTurn: 0,
    tsuneRebelDrawsThisTurn: 0,
    librarySkillDrawsThisTurn: 0,
    vowShieldAttackCountThisTurn: 0,
    survivorFangHealsThisTurn: 0,
    sereneHealTriggersThisTurn: 0,
    compassTriggeredThisTurn: false,
    whiteRingTriggeredThisTurn: false,
    staircaseStep: 0,
    cardCostOverrides: {},
    mummifiedZeroIds: [],
    lastDamageTermInBattle: null,
    consecutiveSameTermAttackCount: 0,
    enemy: nextEnemy,
    enemyHp: nextEnemy.maxHp,
    enemyShield: 0,
    enemyAtkBonus: 0,
    enemyIntentIdx: 0,
    libraryActionsRemaining: 0,
    cardChoices: [],
    relicChoices: [],
    lastOutput: null,
    encounteredEnemyIds: Array.from(
      new Set([...prev.encounteredEnemyIds, nextEnemy.id])
    ),
    logs: [...startLogs, ...prev.logs].slice(0, 20),
    logEntries: [
      ...startLogs.map((summary, idx) => ({
        id: `flr_${nextFloor}_${idx}`,
        summary,
      })),
      ...(prev.logEntries ?? []),
    ].slice(0, 20),
  };

  applyDrawRelicEffects(
    nextState,
    [...existingOpeningHand, ...openingRes.newlyDrawn],
    openingRes.reshuffleCount,
    rng
  );
  return nextState;
}

export function getRelicLabels(relicIds: string[]): RelicDef[] {
  return relicIds
    .map((id) => getRelicDef(id))
    .filter((r): r is RelicDef => Boolean(r));
}

export type DeckAxisLevel = "good" | "ok" | "low";

export interface DeckAxisSummary {
  key: "attack" | "defense" | "tempo" | "scaling";
  label: string;
  level: DeckAxisLevel;
  statusLabel: string;
  detail: string;
}

export interface DeckBalanceReport {
  axes: DeckAxisSummary[];
  tips: string[];
}

/**
 * Evaluates a pre-run deck pool on 4 practical combat axes (attack, defense,
 * low-cost tempo, and multiplier/draw support) to highlight blind spots before entry.
 */
export function evaluateDeckBalance(
  poolWords: WordMasterEntry[],
  aceWord?: WordMasterEntry | null
): DeckBalanceReport {
  const seen = new Set<string>();
  const cards: WordMasterEntry[] = [];
  for (const w of [...(aceWord ? [aceWord] : []), ...poolWords]) {
    if (!w || seen.has(w.term)) continue;
    seen.add(w.term);
    cards.push(w);
  }

  const total = Math.max(1, cards.length);
  const avgAtk = cards.reduce((s, w) => s + w.baseAtk, 0) / total;
  const avgDef = cards.reduce((s, w) => s + w.baseDef, 0) / total;
  const heavyAttackers = cards.filter(
    (w) => w.baseAtk >= 14 || w.skillType === "pierce_burst"
  ).length;
  const sturdyDefenders = cards.filter(
    (w) =>
      w.baseDef >= 12 ||
      w.attribute === "matter" ||
      w.skillType === "weaken"
  ).length;
  const lowCostCount = cards.filter((w) => w.cost <= 1).length;
  const lowCostRatio = lowCostCount / total;
  const scalingAndDrawCount = cards.filter(
    (w) =>
      w.skillType !== "chaos_curse" &&
      w.skillType !== "weaken"
  ).length;
  const multSkillCount = cards.filter((w) =>
    [
      "mult_next",
      "mult_battle",
      "retrigger_next",
      "pierce_burst",
      "cost_amp",
      "skill_chain",
      "accumulate_cards",
      "diversity_mult",
      "guard_stock",
      "desperation_mult",
      "sacrifice_mult",
      "moroha_edge",
      "english_link",
    ].includes(w.skillType)
  ).length;

  const attackLevel: DeckAxisLevel =
    avgAtk >= 12 || heavyAttackers >= 3
      ? "good"
      : avgAtk >= 9 || heavyAttackers >= 1
        ? "ok"
        : "low";
  const defenseLevel: DeckAxisLevel =
    avgDef >= 11 && sturdyDefenders >= 3
      ? "good"
      : avgDef >= 8 || sturdyDefenders >= 2
        ? "ok"
        : "low";
  const tempoLevel: DeckAxisLevel =
    lowCostRatio >= 0.45 && lowCostCount >= 3
      ? "good"
      : lowCostRatio >= 0.25 && lowCostCount >= 2
        ? "ok"
        : "low";
  const scalingLevel: DeckAxisLevel =
    multSkillCount >= 3 && scalingAndDrawCount >= 4
      ? "good"
      : multSkillCount >= 1
        ? "ok"
        : "low";

  const statusText = (lv: DeckAxisLevel) =>
    lv === "good" ? "十分" : lv === "ok" ? "標準" : "不足気味";

  const axes: DeckAxisSummary[] = [
    {
      key: "attack",
      label: "攻撃",
      level: attackLevel,
      statusLabel: statusText(attackLevel),
      detail: `平均攻 ${avgAtk.toFixed(1)}`,
    },
    {
      key: "defense",
      label: "防御",
      level: defenseLevel,
      statusLabel: statusText(defenseLevel),
      detail: `平均防 ${avgDef.toFixed(1)}`,
    },
    {
      key: "tempo",
      label: "手数",
      level: tempoLevel,
      statusLabel: statusText(tempoLevel),
      detail: `0〜1コス ${lowCostCount}/${cards.length}`,
    },
    {
      key: "scaling",
      label: "乗算",
      level: scalingLevel,
      statusLabel: statusText(scalingLevel),
      detail: `倍率系 ${multSkillCount}枚`,
    },
  ];

  const tips: string[] = [];
  if (defenseLevel === "low") {
    tips.push("防御が薄めです：『物』属性や防御値の高い語彙を1〜2枚加えると安定します。");
  }
  if (tempoLevel === "low") {
    tips.push("重い札が多めです：コスト0〜1の軽い語彙を増やすと初動や連撃障壁が楽になります。");
  }
  if (attackLevel === "low") {
    tips.push("決定打が控えめです：基礎攻撃の高い札や倍率スキルを1〜2枚混ぜるのがおすすめです。");
  }
  if (scalingLevel === "low") {
    tips.push("乗算・再発動札が少なめです：第2層以降や無間を狙うなら倍率系スキルがあると伸びます。");
  }
  if (tips.length === 0) {
    tips.push("攻守・手数・乗算のバランスが整っています。この編成で問題なく出撃できます。");
  }

  return { axes, tips };
}
