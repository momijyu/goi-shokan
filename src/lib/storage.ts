"use client";

import {
  getWordMaster,
  INITIAL_POOL_TERMS,
  THEME_PACKS,
} from "@/data/words";
import { evaluateKanjiDifficulty } from "@/data/kanjiLevels";
import { createProceduralCard, type MinedCardResult } from "@/lib/analyzer";
import type { RunState } from "@/lib/battleEngine";
import { getTodayJstDateKey, hashStringToSeed } from "@/lib/bignum";
import { getRunRankingBucketKey } from "@/lib/rankings";
import { getValidationCatalog, VALID_RELIC_ID_SET } from "@/lib/rankingCatalog";
import {
  compareShallowestInfRankings,
  sanitizeRelicIds,
  sanitizeRunHistoryEntry,
  VALID_STAGE_IDS,
} from "@/lib/rankingValidation";
import {
  formatSkillDescription,
  type DailyHighLowState,
  type DeckPreset,
  type EncounteredWordEntry,
  type OwnedWord,
  type PlayerSaveData,
  type RunHistoryEntry,
  type WordLearningStatus,
  type WordMasterEntry,
} from "@/types/game";

export const STORAGE_KEY = "goi_shokan_save_v1";
const ACTIVE_RUN_STORAGE_KEY = "goi_shokan_active_run_v1";

function serializeWithInfinity(value: unknown): string {
  return JSON.stringify(value, (_key, val) => (val === Infinity ? "__INF__" : val));
}

function parseWithInfinity<T>(raw: string): T {
  return JSON.parse(raw, (_key, val) => (val === "__INF__" ? Infinity : val)) as T;
}

function buildDefaultOwnedWords(): Record<string, OwnedWord> {
  const map: Record<string, OwnedWord> = {};
  const now = "2026-01-01T00:00:00.000Z";
  for (const term of INITIAL_POOL_TERMS) {
    const master = getWordMaster(term);
    if (!master) continue;
    map[term] = {
      ...master,
      obtainCount: 1,
      firstSnippet: "初期支給の言霊",
      firstDiscoveredAt: now,
    };
  }
  return map;
}

export function createInitialSaveData(): PlayerSaveData {
  return {
    guestName: "名無しの召喚士",
    ownedWords: buildDefaultOwnedWords(),
    encounteredWords: {},
    wordLearningStatus: {},
    deckPoolTerms: [...INITIAL_POOL_TERMS],
    aceTerm: "示唆",
    deckPresets: [],
    activePresetId: null,
    unlockedAchievements: [],
    clearedStages: [],
    discoveredRelics: [],
    encounteredEnemies: [],
    runHistories: [],
    bestRunRecords: {},
    bestDamage: 0,
    totalSummons: 0,
    packPoints: INITIAL_PACK_POINTS,
    lastFreePackDate: null,
    totalPacksOpened: 0,
    dailyHighLow: null,
    recentTextHashes: [],
    tutorialDismissed: false,
    fastDungeonMode: false,
  };
}

export const INITIAL_PACK_POINTS = 1000;

export function getPackPoints(data: Pick<PlayerSaveData, "packPoints">): number {
  return typeof data.packPoints === "number" && Number.isFinite(data.packPoints)
    ? Math.max(0, Math.floor(data.packPoints))
    : INITIAL_PACK_POINTS;
}

export function hasDailyFreePackAvailable(
  data: Pick<PlayerSaveData, "lastFreePackDate">,
  todayKey = getTodayJstDateKey()
): boolean {
  return data.lastFreePackDate !== todayKey;
}

export function calcRunPackPointReward(
  clearedStages: string[],
  history: Pick<RunHistoryEntry, "stageId" | "cleared" | "reachedFloor">
): number {
  const floorPts = Math.max(1, Math.floor(history.reachedFloor)) * 10;
  const clearPts = history.cleared ? 100 : 0;
  const firstClearPts =
    history.cleared && !clearedStages.includes(history.stageId) ? 60 : 0;
  return floorPts + clearPts + firstClearPts;
}

function hasValidCardStats(word: Partial<WordMasterEntry>): boolean {
  return (
    typeof word.rank === "string" &&
    typeof word.attribute === "string" &&
    typeof word.cost === "number" &&
    Number.isFinite(word.cost) &&
    typeof word.baseAtk === "number" &&
    Number.isFinite(word.baseAtk) &&
    typeof word.baseDef === "number" &&
    Number.isFinite(word.baseDef) &&
    typeof word.skillType === "string" &&
    typeof word.skillPower === "number" &&
    Number.isFinite(word.skillPower)
  );
}

function normalizeStoredWordEntry<T extends WordMasterEntry>(key: string, word: T): T {
  const master = getWordMaster(key);
  let synced: T = master ? { ...word, ...master } : { ...word };
  if (!master && synced.rank !== "F" && !hasValidCardStats(synced)) {
    const kDiff = evaluateKanjiDifficulty(synced.term);
    const inferredWordType =
      synced.rank === "UR" &&
      /^[\u4e00-\u9faf]+$/.test(synced.term) &&
      (kDiff.nonJoyoCount >= 2 ||
        kDiff.kanjiCount >= 4 ||
        (kDiff.nonJoyoCount === 1 && kDiff.kanjiCount >= 2))
        ? "UNKNOWN"
        : "KNOWN";
    synced = {
      ...synced,
      ...createProceduralCard(
        synced.term,
        synced.reading,
        synced.pos,
        "",
        inferredWordType
      ),
    };
  }
  const wasLegacySquare = (synced.skillType as string) === "square_mult";
  if (wasLegacySquare) {
    synced.skillType = "mult_next";
    synced.skillPower = 2.2;
  }
  if (master || synced.rank !== "F" || !synced.skillDesc || wasLegacySquare) {
    synced.skillDesc = formatSkillDescription(
      synced.skillType,
      synced.skillPower,
      synced.subSkill
    );
  }
  return synced;
}

function clampOwnedWords(
  owned: Record<string, OwnedWord>
): Record<string, OwnedWord> {
  const result: Record<string, OwnedWord> = {};
  for (const [key, word] of Object.entries(owned)) {
    if (!word || typeof word.term !== "string") continue;
    const synced = normalizeStoredWordEntry(key, word);
    result[key] = {
      ...synced,
      obtainCount: Math.max(1, word.obtainCount || 1),
    };
  }
  return result;
}

function clampEncounteredWords(
  encountered: Record<string, EncounteredWordEntry>
): Record<string, EncounteredWordEntry> {
  const result: Record<string, EncounteredWordEntry> = {};
  const fallbackNow = new Date().toISOString();
  for (const [key, word] of Object.entries(encountered)) {
    if (!word || typeof word.term !== "string" || !word.term.trim()) continue;
    const synced = normalizeStoredWordEntry(key, word);
    result[key] = {
      ...synced,
      encounterCount: Math.max(
        1,
        typeof word.encounterCount === "number" && Number.isFinite(word.encounterCount)
          ? Math.floor(word.encounterCount)
          : 1
      ),
      firstEncounteredAt:
        typeof word.firstEncounteredAt === "string"
          ? word.firstEncounteredAt
          : fallbackNow,
      lastEncounteredAt:
        typeof word.lastEncounteredAt === "string"
          ? word.lastEncounteredAt
          : fallbackNow,
      lastRunId: typeof word.lastRunId === "string" ? word.lastRunId : undefined,
    };
  }
  return result;
}

function isBetterRunRecord(next: RunHistoryEntry, prev: RunHistoryEntry): boolean {
  return compareShallowestInfRankings(next, prev) < 0;
}

function mergeBestRunRecords(
  existing: Record<string, RunHistoryEntry>,
  entries: RunHistoryEntry[]
): Record<string, RunHistoryEntry> {
  const map: Record<string, RunHistoryEntry> = { ...existing };
  for (const entry of entries) {
    if (!entry || entry.maxDamage <= 0) continue;
    const key = getRunRankingBucketKey(entry);
    const prev = map[key];
    if (!prev || isBetterRunRecord(entry, prev)) {
      map[key] = entry;
    }
  }
  // Keep all non-daily buckets and at most the latest 30 daily buckets
  const dailyKeys = Object.keys(map)
    .filter((k) => k.startsWith("daily_"))
    .sort()
    .reverse();
  for (const oldKey of dailyKeys.slice(30)) {
    delete map[oldKey];
  }
  return map;
}

function sanitizeWordLearningStatus(
  raw: unknown
): Record<string, WordLearningStatus> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, WordLearningStatus> = {};
  for (const [term, val] of Object.entries(raw)) {
    if (
      typeof term === "string" &&
      term.trim() &&
      (val === "known" || val === "learning" || val === "mastered")
    ) {
      result[term] = val;
    }
  }
  return result;
}

export function loadSaveData(): PlayerSaveData {
  if (typeof window === "undefined") return createInitialSaveData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialSaveData();
      window.localStorage.setItem(STORAGE_KEY, serializeWithInfinity(initial));
      return initial;
    }
    const parsed = parseWithInfinity<Partial<PlayerSaveData>>(raw);
    const defaults = createInitialSaveData();
    const validationCatalog = getValidationCatalog();
    const safeHistories = Array.isArray(parsed.runHistories)
      ? parsed.runHistories
          .map((h) => sanitizeRunHistoryEntry(h, validationCatalog))
          .filter((h): h is RunHistoryEntry => Boolean(h))
      : defaults.runHistories;
    const ownedWords = clampOwnedWords({
      ...defaults.ownedWords,
      ...(parsed.ownedWords ?? {}),
    });
    const encounteredWords =
      parsed.encounteredWords &&
      typeof parsed.encounteredWords === "object" &&
      !Array.isArray(parsed.encounteredWords)
        ? clampEncounteredWords(parsed.encounteredWords)
        : {};
    const safePresets = Array.isArray(parsed.deckPresets)
      ? parsed.deckPresets
          .filter(
            (p): p is DeckPreset =>
              Boolean(p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.deckPoolTerms))
          )
          .slice(0, 8)
          .map((p) => {
            const validPool = Array.from(
              new Set(p.deckPoolTerms.filter((t) => Boolean(ownedWords[t])))
            ).slice(0, 30);
            const paddedPool =
              validPool.length >= 6
                ? validPool
                : Array.from(new Set([...validPool, ...INITIAL_POOL_TERMS])).slice(0, 30);
            const validAce =
              p.aceTerm && ownedWords[p.aceTerm] ? p.aceTerm : paddedPool[0];
            return {
              ...p,
              name: p.name.trim().slice(0, 20) || "プリセット",
              deckPoolTerms: paddedPool,
              aceTerm: validAce,
            };
          })
      : [];
    const safeActivePresetId =
      parsed.activePresetId && safePresets.some((p) => p.id === parsed.activePresetId)
        ? parsed.activePresetId
        : null;

    const rawPool = Array.isArray(parsed.deckPoolTerms) ? parsed.deckPoolTerms : [];
    const filteredPool = Array.from(
      new Set(rawPool.filter((t) => Boolean(ownedWords[t])))
    ).slice(0, 30);
    const validPool =
      filteredPool.length >= 6
        ? filteredPool
        : Array.from(
            new Set([
              ...filteredPool,
              ...INITIAL_POOL_TERMS.filter((t) => Boolean(ownedWords[t])),
              ...Object.keys(ownedWords),
            ])
          ).slice(0, Math.max(6, filteredPool.length));
    const validAceTerm =
      parsed.aceTerm && ownedWords[parsed.aceTerm]
        ? parsed.aceTerm
        : validPool[0] ?? defaults.aceTerm;

    const existingBestMapRaw =
      parsed.bestRunRecords && typeof parsed.bestRunRecords === "object"
        ? parsed.bestRunRecords
        : {};
    const existingBestMap: Record<string, RunHistoryEntry> = {};
    for (const [bucketKey, rec] of Object.entries(existingBestMapRaw)) {
      const sanitized = sanitizeRunHistoryEntry(rec, validationCatalog);
      if (sanitized) {
        existingBestMap[bucketKey] = sanitized;
      }
    }
    const mergedBestRecords = mergeBestRunRecords(existingBestMap, safeHistories);

    const validStageSet = new Set<string>(VALID_STAGE_IDS);
    const safeClearedStages = Array.isArray(parsed.clearedStages)
      ? Array.from(
          new Set(
            parsed.clearedStages.filter(
              (s): s is string => typeof s === "string" && validStageSet.has(s)
            )
          )
        )
      : [];
    const safeDiscoveredRelics = Array.isArray(parsed.discoveredRelics)
      ? Array.from(
          new Set(
            parsed.discoveredRelics.filter(
              (id): id is string =>
                typeof id === "string" && VALID_RELIC_ID_SET.has(id)
            )
          )
        )
      : [];

    const maxValidRecordDamage = Math.max(
      0,
      ...safeHistories.map((h) => h.maxDamage),
      ...Object.values(mergedBestRecords).map((h) => h.maxDamage)
    );
    const rawBestDamage =
      typeof parsed.bestDamage === "number" &&
      !Number.isNaN(parsed.bestDamage) &&
      parsed.bestDamage >= 0
        ? parsed.bestDamage
        : 0;
    // Prevent arbitrary Infinity injection in localStorage when no valid run recorded Infinity
    const safeBestDamage =
      !Number.isFinite(rawBestDamage) && Number.isFinite(maxValidRecordDamage)
        ? maxValidRecordDamage
        : Math.max(rawBestDamage, maxValidRecordDamage);

    const merged: PlayerSaveData = {
      ...defaults,
      ...parsed,
      guestName:
        typeof parsed.guestName === "string" && parsed.guestName.trim()
          ? parsed.guestName.trim().slice(0, 16)
          : defaults.guestName,
      bestDamage: safeBestDamage,
      clearedStages: safeClearedStages,
      discoveredRelics: safeDiscoveredRelics,
      runHistories: safeHistories,
      bestRunRecords: mergedBestRecords,
      ownedWords,
      encounteredWords,
      wordLearningStatus: sanitizeWordLearningStatus(parsed.wordLearningStatus),
      deckPoolTerms: validPool,
      aceTerm: validAceTerm,
      deckPresets: safePresets,
      activePresetId: safeActivePresetId,
      packPoints: getPackPoints(parsed),
      lastFreePackDate:
        typeof parsed.lastFreePackDate === "string"
          ? parsed.lastFreePackDate
          : null,
      totalPacksOpened:
        typeof parsed.totalPacksOpened === "number"
          ? Math.max(0, Math.floor(parsed.totalPacksOpened))
          : 0,
      dailyHighLow: sanitizeDailyHighLowState(parsed.dailyHighLow),
      recentTextHashes: parsed.recentTextHashes ?? [],
      fastDungeonMode: Boolean(parsed.fastDungeonMode),
    };
    merged.unlockedAchievements = checkCollectionAchievements(merged);
    return merged;
  } catch {
    return createInitialSaveData();
  }
}

export function saveSaveData(data: PlayerSaveData): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeWithInfinity(data));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function saveActiveRunState(run: RunState | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!run) {
      window.localStorage.removeItem(ACTIVE_RUN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        ACTIVE_RUN_STORAGE_KEY,
        serializeWithInfinity(run)
      );
    }
  } catch {
    // Ignore storage quota issues safely
  }
}

export function loadActiveRunState(): RunState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseWithInfinity<Partial<RunState>>(raw);
    const validStageSet = new Set<string>(VALID_STAGE_IDS);
    const validationCatalog = getValidationCatalog();
    if (
      !parsed ||
      typeof parsed.runId !== "string" ||
      !parsed.runId.trim() ||
      typeof parsed.stageId !== "string" ||
      !validStageSet.has(parsed.stageId) ||
      typeof parsed.floor !== "number" ||
      !Number.isFinite(parsed.floor) ||
      parsed.floor < 1 ||
      parsed.floor > 9999 ||
      typeof parsed.playerHp !== "number" ||
      !Number.isFinite(parsed.playerHp) ||
      parsed.playerHp < 0 ||
      typeof parsed.playerMaxHp !== "number" ||
      !Number.isFinite(parsed.playerMaxHp) ||
      parsed.playerMaxHp <= 0 ||
      typeof parsed.maxDamageDealt !== "number" ||
      Number.isNaN(parsed.maxDamageDealt) ||
      parsed.maxDamageDealt < 0 ||
      !Array.isArray(parsed.deck) ||
      parsed.deck.length < 1 ||
      !parsed.enemy
    ) {
      return null;
    }
    const { valid: validRelics, invalidIds, duplicateNonRepeatable } = sanitizeRelicIds(
      parsed.relicIds,
      validationCatalog.validRelicIds,
      validationCatalog.repeatableRelicIds
    );
    if (invalidIds.length > 0 || duplicateNonRepeatable.length > 0) {
      return null;
    }
    return {
      ...parsed,
      startedAtMs:
        typeof parsed.startedAtMs === "number" && Number.isFinite(parsed.startedAtMs)
          ? parsed.startedAtMs
          : Date.now(),
      firstInfFloor:
        typeof parsed.firstInfFloor === "number" && Number.isFinite(parsed.firstInfFloor)
          ? Math.floor(parsed.firstInfFloor)
          : null,
      firstInfElapsedMs:
        typeof parsed.firstInfElapsedMs === "number" && Number.isFinite(parsed.firstInfElapsedMs)
          ? Math.max(0, Math.floor(parsed.firstInfElapsedMs))
          : null,
      relicIds: validRelics,
    } as RunState;
  } catch {
    return null;
  }
}

export function checkCollectionAchievements(data: PlayerSaveData): string[] {
  const unlocked = new Set(data.unlockedAchievements);
  const ownedCount = Object.keys(data.ownedWords).length;
  const urCount = Object.values(data.ownedWords).filter(
    (w) => w.rank === "UR"
  ).length;

  // Collection & excavation milestones
  if (data.totalSummons >= 1) unlocked.add("first_summon");
  if (data.totalSummons >= 10) unlocked.add("summon_10");
  if (data.totalSummons >= 30) unlocked.add("summon_30");
  if (ownedCount >= 30) unlocked.add("collect_30");
  if (ownedCount >= 60) unlocked.add("collect_60");
  if (ownedCount >= 100) unlocked.add("collect_100");
  if (ownedCount >= 150) unlocked.add("collect_150");
  if (urCount >= 1) unlocked.add("discover_ur");
  if (urCount >= 5) unlocked.add("discover_ur_5");

  const completedPacks = THEME_PACKS.filter((pack) =>
    pack.terms.every((t) => Boolean(data.ownedWords[t]))
  ).length;
  if (completedPacks >= 1) unlocked.add("pack_complete");
  if (completedPacks >= 3) unlocked.add("pack_complete_3");

  // Relic discovery milestones
  const relicCount = data.discoveredRelics.length;
  if (relicCount >= 15) unlocked.add("relic_15");
  if (relicCount >= 40) unlocked.add("relic_40");
  if (relicCount >= 70) unlocked.add("relic_all_70");

  // Output milestones (backfill from bestDamage)
  if (data.bestDamage >= 10_000) unlocked.add("dmg_man");
  if (data.bestDamage >= 100_000_000) unlocked.add("dmg_oku");
  if (data.bestDamage >= 1_000_000_000_000) unlocked.add("dmg_cho");
  if (data.bestDamage >= 1e16) unlocked.add("dmg_kei");
  if (data.bestDamage >= 1e20) unlocked.add("dmg_gai");
  if (data.bestDamage >= 1e68) unlocked.add("dmg_muryo");

  // Stage & Endless milestones (backfill from clearedStages & runHistories)
  if (data.clearedStages.includes("stage_1")) unlocked.add("clear_stage_1");
  if (data.clearedStages.includes("stage_2")) unlocked.add("clear_stage_2");
  if (data.clearedStages.includes("stage_3")) unlocked.add("clear_stage_3");
  if (data.clearedStages.includes("stage_random")) unlocked.add("clear_random");
  if (data.clearedStages.includes("stage_impromptu")) {
    unlocked.add("clear_impromptu");
  }

  for (const h of data.runHistories) {
    if (h.cleared && h.isDaily) unlocked.add("daily_clear");
    if (h.reachedFloor >= 20) unlocked.add("endless_20");
    if (h.reachedFloor >= 50) unlocked.add("endless_50");
    if (h.reachedFloor >= 100) unlocked.add("endless_100");
    if (h.relicIds.some((id) => id.startsWith("white_revelation"))) {
      unlocked.add("white_revelation");
    }
    if (h.relicIds.some((id) => id.startsWith("black_pact_"))) {
      unlocked.add("black_covenant");
    }
  }

  return Array.from(unlocked);
}

export function getTextSignature(text: string): string {
  const normalized = text.replace(/\s+/g, "").trim();
  return `${normalized.length}_${hashStringToSeed(normalized)}`;
}

function mergePackCardsIntoOwnedWords(
  currentOwned: Record<string, OwnedWord>,
  pack: MinedCardResult[],
  now: string
): {
  nextOwned: Record<string, OwnedWord>;
  newTerms: string[];
  upgradedTerms: string[];
} {
  const nextOwned = { ...currentOwned };
  const newTerms: string[] = [];
  const upgradedTerms: string[] = [];

  for (const item of pack) {
    const term = item.entry.term;
    const prev = nextOwned[term];
    if (prev) {
      const nextCount = prev.obtainCount + 1;
      upgradedTerms.push(term);
      nextOwned[term] = item.isRepeatedPenalty
        ? {
            ...prev,
            obtainCount: nextCount,
          }
        : {
            ...prev,
            ...item.entry,
            obtainCount: nextCount,
            firstSnippet: prev.firstSnippet,
            firstDiscoveredAt: prev.firstDiscoveredAt,
            isUnknownGenerated: item.isUnknownGenerated,
          };
    } else {
      nextOwned[term] = {
        ...item.entry,
        obtainCount: 1,
        firstSnippet: item.snippet,
        firstDiscoveredAt: now,
        isUnknownGenerated: item.isUnknownGenerated,
      };
      newTerms.push(term);
    }
  }

  return { nextOwned, newTerms, upgradedTerms };
}

export function applyMiningPackToSave(
  current: PlayerSaveData,
  pack: MinedCardResult[],
  rawText: string,
  options?: { registerNewOnlyOnDuplicate?: boolean }
): {
  next: PlayerSaveData;
  newTerms: string[];
  upgradedTerms: string[];
  isDuplicateText: boolean;
  earnedPackPoints: number;
} {
  const sig = getTextSignature(rawText);
  const recent = current.recentTextHashes ?? [];
  const now = new Date().toISOString();

  if (recent.includes(sig)) {
    if (options?.registerNewOnlyOnDuplicate) {
      const nextOwned = { ...current.ownedWords };
      const newTerms: string[] = [];
      for (const item of pack) {
        const term = item.entry.term;
        if (!nextOwned[term]) {
          nextOwned[term] = {
            ...item.entry,
            obtainCount: 1,
            firstSnippet: item.snippet,
            firstDiscoveredAt: now,
            isUnknownGenerated: item.isUnknownGenerated,
          };
          newTerms.push(term);
        }
      }
      if (newTerms.length > 0) {
        const updated: PlayerSaveData = {
          ...current,
          ownedWords: nextOwned,
        };
        updated.unlockedAchievements = checkCollectionAchievements(updated);
        saveSaveData(updated);
        return {
          next: updated,
          newTerms,
          upgradedTerms: [],
          isDuplicateText: true,
          earnedPackPoints: 0,
        };
      }
    }
    return {
      next: current,
      newTerms: [],
      upgradedTerms: [],
      isDuplicateText: true,
      earnedPackPoints: 0,
    };
  }

  const { nextOwned, newTerms, upgradedTerms } = mergePackCardsIntoOwnedWords(
    current.ownedWords,
    pack,
    now
  );
  const newNonFCount = pack.filter(
    (item) => newTerms.includes(item.entry.term) && item.entry.rank !== "F"
  ).length;
  const earnedPackPoints = newNonFCount * 10;

  const updated: PlayerSaveData = {
    ...current,
    ownedWords: nextOwned,
    totalSummons: current.totalSummons + 1,
    packPoints: getPackPoints(current) + earnedPackPoints,
    recentTextHashes: [sig, ...recent].slice(0, 5),
  };
  updated.unlockedAchievements = checkCollectionAchievements(updated);
  saveSaveData(updated);
  return {
    next: updated,
    newTerms,
    upgradedTerms,
    isDuplicateText: false,
    earnedPackPoints,
  };
}

export function applyRandomPackToSave(
  current: PlayerSaveData,
  pack: MinedCardResult[],
  options: { useFreeDaily: boolean; pointCost: number; packCount?: number }
): {
  ok: boolean;
  next: PlayerSaveData;
  newTerms: string[];
  upgradedTerms: string[];
} {
  const packCount = Math.max(1, Math.floor(options.packCount ?? 1));
  const todayKey = getTodayJstDateKey();
  const currentPts = getPackPoints(current);
  const canUseFree =
    packCount === 1 &&
    options.useFreeDaily &&
    hasDailyFreePackAvailable(current, todayKey);
  const totalCost = canUseFree ? 0 : options.pointCost * packCount;
  if (!canUseFree && currentPts < totalCost) {
    return { ok: false, next: current, newTerms: [], upgradedTerms: [] };
  }

  const now = new Date().toISOString();
  const { nextOwned, newTerms, upgradedTerms } = mergePackCardsIntoOwnedWords(
    current.ownedWords,
    pack,
    now
  );

  const updated: PlayerSaveData = {
    ...current,
    ownedWords: nextOwned,
    packPoints: canUseFree ? currentPts : Math.max(0, currentPts - totalCost),
    lastFreePackDate: canUseFree ? todayKey : current.lastFreePackDate ?? null,
    totalPacksOpened: (current.totalPacksOpened ?? 0) + packCount,
  };
  updated.unlockedAchievements = checkCollectionAchievements(updated);
  saveSaveData(updated);
  return { ok: true, next: updated, newTerms, upgradedTerms };
}

export function addPackPointsInSave(
  current: PlayerSaveData,
  delta: number
): PlayerSaveData {
  const updated: PlayerSaveData = {
    ...current,
    packPoints: Math.max(0, getPackPoints(current) + Math.floor(delta)),
  };
  saveSaveData(updated);
  return updated;
}

export function updateDeckPoolInSave(
  current: PlayerSaveData,
  deckPoolTerms: string[],
  aceTerm: string
): PlayerSaveData {
  const next: PlayerSaveData = {
    ...current,
    deckPoolTerms: deckPoolTerms.slice(0, 30),
    aceTerm,
  };
  saveSaveData(next);
  return next;
}

export const MAX_DECK_PRESETS = 8;

export function isPresetSyncedWithSave(
  save: PlayerSaveData,
  preset: DeckPreset
): boolean {
  if (preset.aceTerm !== save.aceTerm) return false;
  if (preset.deckPoolTerms.length !== save.deckPoolTerms.length) return false;
  const setA = new Set(save.deckPoolTerms);
  return preset.deckPoolTerms.every((t) => setA.has(t));
}

export function saveDeckPresetInSave(
  current: PlayerSaveData,
  params: { id?: string; name?: string }
): PlayerSaveData {
  const existing = current.deckPresets ?? [];
  const pool = current.deckPoolTerms.slice(0, 30);
  const ace = current.aceTerm;
  const now = new Date().toISOString();

  if (params.id) {
    const updatedPresets = existing.map((p) =>
      p.id === params.id
        ? {
            ...p,
            name: params.name?.trim().slice(0, 20) || p.name,
            deckPoolTerms: pool,
            aceTerm: ace,
            updatedAt: now,
          }
        : p
    );
    const next: PlayerSaveData = {
      ...current,
      deckPresets: updatedPresets,
      activePresetId: params.id,
    };
    saveSaveData(next);
    return next;
  }

  if (existing.length >= MAX_DECK_PRESETS) return current;
  const newId = `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const fallbackName = `プリセット ${existing.length + 1}`;
  const newPreset: DeckPreset = {
    id: newId,
    name: params.name?.trim().slice(0, 20) || fallbackName,
    deckPoolTerms: pool,
    aceTerm: ace,
    updatedAt: now,
  };
  const next: PlayerSaveData = {
    ...current,
    deckPresets: [...existing, newPreset],
    activePresetId: newId,
  };
  saveSaveData(next);
  return next;
}

export function applyDeckPresetInSave(
  current: PlayerSaveData,
  presetId: string
): PlayerSaveData {
  const preset = (current.deckPresets ?? []).find((p) => p.id === presetId);
  if (!preset) return current;
  const validPool = preset.deckPoolTerms.filter((t) => Boolean(current.ownedWords[t]));
  const finalPool =
    validPool.length >= 6
      ? validPool.slice(0, 30)
      : Array.from(new Set([...validPool, ...current.deckPoolTerms])).slice(0, 30);
  const finalAce =
    current.ownedWords[preset.aceTerm] && finalPool.includes(preset.aceTerm)
      ? preset.aceTerm
      : finalPool[0] ?? current.aceTerm;

  const next: PlayerSaveData = {
    ...current,
    deckPoolTerms: finalPool,
    aceTerm: finalAce,
    activePresetId: preset.id,
  };
  saveSaveData(next);
  return next;
}

export function deleteDeckPresetInSave(
  current: PlayerSaveData,
  presetId: string
): PlayerSaveData {
  const remaining = (current.deckPresets ?? []).filter((p) => p.id !== presetId);
  const next: PlayerSaveData = {
    ...current,
    deckPresets: remaining,
    activePresetId: current.activePresetId === presetId ? null : current.activePresetId,
  };
  saveSaveData(next);
  return next;
}

export function recordRunResultInSave(
  current: PlayerSaveData,
  params: {
    history: RunHistoryEntry;
    discoveredRelics: string[];
    encounteredEnemies: string[];
    hadWhiteRevelation: boolean;
    hadBlackCovenant?: boolean;
    hadFCardInDeck: boolean;
    englishCardCount?: number;
    deckSize?: number;
  }
): PlayerSaveData {
  const unlocked = new Set(current.unlockedAchievements);
  const {
    history,
    hadWhiteRevelation,
    hadBlackCovenant = false,
    hadFCardInDeck,
    englishCardCount = 0,
    deckSize = 99,
  } = params;

  if (history.maxDamage >= 10_000) unlocked.add("dmg_man");
  if (history.maxDamage >= 100_000_000) unlocked.add("dmg_oku");
  if (history.maxDamage >= 1_000_000_000_000) unlocked.add("dmg_cho");
  if (history.maxDamage >= 1e16) unlocked.add("dmg_kei");
  if (history.maxDamage >= 1e20) unlocked.add("dmg_gai");
  if (history.maxDamage >= 1e68) unlocked.add("dmg_muryo");
  if (hadWhiteRevelation) unlocked.add("white_revelation");
  if (hadBlackCovenant) unlocked.add("black_covenant");
  if (history.cleared && history.stageId === "stage_1") unlocked.add("clear_stage_1");
  if (history.cleared && history.stageId === "stage_2") unlocked.add("clear_stage_2");
  if (history.cleared && history.stageId === "stage_3") unlocked.add("clear_stage_3");
  if (history.cleared && history.stageId === "stage_random") {
    unlocked.add("clear_random");
  }
  if (history.cleared && history.stageId === "stage_impromptu") {
    unlocked.add("clear_impromptu");
  }
  if (history.cleared && history.isDaily) unlocked.add("daily_clear");
  if (history.reachedFloor >= 20) unlocked.add("endless_20");
  if (history.reachedFloor >= 50) unlocked.add("endless_50");
  if (history.reachedFloor >= 100) unlocked.add("endless_100");
  if (history.cleared && hadFCardInDeck) unlocked.add("f_build_win");
  if (history.cleared && englishCardCount >= 3) unlocked.add("english_deck_win");
  if (history.cleared && deckSize <= 8) unlocked.add("minimalist_win");

  const earnedPackPoints = calcRunPackPointReward(current.clearedStages, history);
  const clearedStages = history.cleared
    ? Array.from(new Set([...current.clearedStages, history.stageId]))
    : current.clearedStages;

  const next: PlayerSaveData = {
    ...current,
    clearedStages,
    packPoints: getPackPoints(current) + earnedPackPoints,
    discoveredRelics: Array.from(
      new Set([...current.discoveredRelics, ...params.discoveredRelics])
    ),
    encounteredEnemies: Array.from(
      new Set([...current.encounteredEnemies, ...params.encounteredEnemies])
    ),
    runHistories: [
      history,
      ...current.runHistories.filter((h) => h.id !== history.id),
    ].slice(0, 30),
    bestRunRecords: mergeBestRunRecords(
      current.bestRunRecords ?? {},
      [history]
    ),
    bestDamage: Math.max(current.bestDamage, history.maxDamage),
    unlockedAchievements: Array.from(unlocked),
  };

  next.unlockedAchievements = checkCollectionAchievements(next);
  saveSaveData(next);
  return next;
}

export function recordEncounteredWordsInSave(
  current: PlayerSaveData,
  entries: WordMasterEntry[],
  runId: string
): PlayerSaveData {
  if (!runId || entries.length === 0) return current;
  const existingMap = current.encounteredWords ?? {};
  let changed = false;
  const nextMap: Record<string, EncounteredWordEntry> = { ...existingMap };
  const now = new Date().toISOString();

  for (const entry of entries) {
    if (!entry || !entry.term) continue;
    const prev = nextMap[entry.term];
    if (prev && prev.lastRunId === runId) continue;

    const baseMaster: WordMasterEntry = {
      term: entry.term,
      reading: entry.reading,
      pos: entry.pos,
      rank: entry.rank,
      attribute: entry.attribute,
      cost: entry.cost,
      baseAtk: entry.baseAtk,
      baseDef: entry.baseDef,
      skillType: entry.skillType,
      skillPower: entry.skillPower,
      skillDesc: entry.skillDesc,
      subSkill: entry.subSkill,
      themePack: entry.themePack,
    };

    nextMap[entry.term] = prev
      ? {
          ...prev,
          ...baseMaster,
          encounterCount: prev.encounterCount + 1,
          lastEncounteredAt: now,
          lastRunId: runId,
        }
      : {
          ...baseMaster,
          encounterCount: 1,
          firstEncounteredAt: now,
          lastEncounteredAt: now,
          lastRunId: runId,
        };
    changed = true;
  }

  if (!changed) return current;
  const next: PlayerSaveData = {
    ...current,
    encounteredWords: nextMap,
  };
  saveSaveData(next);
  return next;
}

export const WORD_QUIZ_FIRST_MASTERY_POINTS = 15;
export const DAILY_HIGH_LOW_BASE_POINTS = 150;
export const DAILY_HIGH_LOW_STEP_POINTS = 10;

export function calcDailyHighLowReward(streak: number): number {
  if (!Number.isFinite(streak) || streak < 1) return 0;
  return DAILY_HIGH_LOW_BASE_POINTS + Math.floor(streak) * DAILY_HIGH_LOW_STEP_POINTS;
}

export function calcDailyHighLowMissReward(streak: number): number {
  const pending = calcDailyHighLowReward(streak);
  return pending > 0 ? Math.floor(pending / 2) : 0;
}

function sanitizeDailyHighLowState(raw: unknown): DailyHighLowState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Partial<DailyHighLowState>;
  if (typeof rec.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) {
    return null;
  }
  const status =
    rec.status === "in_progress" ||
    rec.status === "cashed_out" ||
    rec.status === "busted" ||
    rec.status === "exhausted"
      ? rec.status
      : "in_progress";
  const streak =
    typeof rec.streak === "number" && Number.isFinite(rec.streak)
      ? Math.max(0, Math.floor(rec.streak))
      : 0;
  const awardedPoints =
    typeof rec.awardedPoints === "number" && Number.isFinite(rec.awardedPoints)
      ? Math.max(0, Math.floor(rec.awardedPoints))
      : 0;
  const currentTerm =
    typeof rec.currentTerm === "string" && rec.currentTerm.trim()
      ? rec.currentTerm.trim()
      : null;
  const usedTerms = Array.isArray(rec.usedTerms)
    ? Array.from(
        new Set(
          rec.usedTerms.filter(
            (t): t is string => typeof t === "string" && t.trim().length > 0
          )
        )
      )
    : [];
  return {
    date: rec.date,
    status,
    streak,
    awardedPoints,
    currentTerm,
    usedTerms,
  };
}

export function getTodayDailyHighLowState(
  data: Pick<PlayerSaveData, "dailyHighLow">,
  todayKey = getTodayJstDateKey()
): DailyHighLowState {
  if (data.dailyHighLow && data.dailyHighLow.date === todayKey) {
    return data.dailyHighLow;
  }
  return {
    date: todayKey,
    status: "in_progress",
    streak: 0,
    awardedPoints: 0,
    currentTerm: null,
    usedTerms: [],
  };
}

export function hasDailyHighLowAvailable(
  data: Pick<PlayerSaveData, "dailyHighLow">,
  todayKey = getTodayJstDateKey()
): boolean {
  return getTodayDailyHighLowState(data, todayKey).status === "in_progress";
}

export function setDailyHighLowCurrentTermInSave(
  current: PlayerSaveData,
  term: string,
  todayKey = getTodayJstDateKey()
): PlayerSaveData {
  const prev = getTodayDailyHighLowState(current, todayKey);
  if (prev.status !== "in_progress" || prev.currentTerm === term) {
    return current;
  }
  const next: PlayerSaveData = {
    ...current,
    dailyHighLow: {
      ...prev,
      currentTerm: term,
    },
  };
  saveSaveData(next);
  return next;
}

export function resolveDailyHighLowAnswerInSave(
  current: PlayerSaveData,
  term: string,
  isCorrect: boolean,
  todayKey = getTodayJstDateKey()
): {
  next: PlayerSaveData;
  streak: number;
  awardedPoints: number;
  status: DailyHighLowState["status"];
} {
  const prev = getTodayDailyHighLowState(current, todayKey);
  if (prev.status !== "in_progress") {
    return {
      next: current,
      streak: prev.streak,
      awardedPoints: prev.awardedPoints,
      status: prev.status,
    };
  }

  const nextUsed = prev.usedTerms.includes(term)
    ? prev.usedTerms
    : [...prev.usedTerms, term];

  if (isCorrect) {
    const nextStreak = prev.streak + 1;
    const nextLearning = {
      ...(current.wordLearningStatus ?? {}),
      [term]: "mastered" as WordLearningStatus,
    };
    const next: PlayerSaveData = {
      ...current,
      wordLearningStatus: nextLearning,
      dailyHighLow: {
        date: todayKey,
        status: "in_progress",
        streak: nextStreak,
        awardedPoints: 0,
        currentTerm: null,
        usedTerms: nextUsed,
      },
    };
    saveSaveData(next);
    return {
      next,
      streak: nextStreak,
      awardedPoints: 0,
      status: "in_progress",
    };
  }

  const awarded = calcDailyHighLowMissReward(prev.streak);
  const next: PlayerSaveData = {
    ...current,
    packPoints: getPackPoints(current) + awarded,
    dailyHighLow: {
      date: todayKey,
      status: "busted",
      streak: prev.streak,
      awardedPoints: awarded,
      currentTerm: null,
      usedTerms: nextUsed,
    },
  };
  saveSaveData(next);
  return {
    next,
    streak: prev.streak,
    awardedPoints: awarded,
    status: "busted",
  };
}

export function cashOutDailyHighLowInSave(
  current: PlayerSaveData,
  todayKey = getTodayJstDateKey(),
  exhausted = false
): {
  next: PlayerSaveData;
  awardedPoints: number;
  status: DailyHighLowState["status"];
} {
  const prev = getTodayDailyHighLowState(current, todayKey);
  if (prev.status !== "in_progress" || prev.streak < 1) {
    return {
      next: current,
      awardedPoints: prev.awardedPoints,
      status: prev.status,
    };
  }
  const awarded = calcDailyHighLowReward(prev.streak);
  const status: DailyHighLowState["status"] = exhausted ? "exhausted" : "cashed_out";
  const next: PlayerSaveData = {
    ...current,
    packPoints: getPackPoints(current) + awarded,
    dailyHighLow: {
      ...prev,
      status,
      awardedPoints: awarded,
      currentTerm: null,
    },
  };
  saveSaveData(next);
  return {
    next,
    awardedPoints: awarded,
    status,
  };
}

export function setWordLearningStatusInSave(
  current: PlayerSaveData,
  term: string,
  status: WordLearningStatus | null
): PlayerSaveData {
  if (!term) return current;
  const nextMap: Record<string, WordLearningStatus> = {
    ...(current.wordLearningStatus ?? {}),
  };
  if (status === null) {
    if (!nextMap[term]) return current;
    delete nextMap[term];
  } else {
    if (nextMap[term] === status) return current;
    nextMap[term] = status;
  }
  const next: PlayerSaveData = {
    ...current,
    wordLearningStatus: nextMap,
  };
  saveSaveData(next);
  return next;
}

export function completeWordQuizInSave(
  current: PlayerSaveData,
  term: string
): { next: PlayerSaveData; rewardPoints: number } {
  if (!term) return { next: current, rewardPoints: 0 };
  const prevStatus = current.wordLearningStatus?.[term];
  const rewardPoints =
    prevStatus === "mastered" ? 0 : WORD_QUIZ_FIRST_MASTERY_POINTS;
  const next: PlayerSaveData = {
    ...current,
    wordLearningStatus: {
      ...(current.wordLearningStatus ?? {}),
      [term]: "mastered",
    },
    packPoints: getPackPoints(current) + rewardPoints,
  };
  saveSaveData(next);
  return { next, rewardPoints };
}

export function setFastDungeonModeInSave(
  current: PlayerSaveData,
  enabled: boolean
): PlayerSaveData {
  if (Boolean(current.fastDungeonMode) === enabled) return current;
  const next: PlayerSaveData = {
    ...current,
    fastDungeonMode: enabled,
  };
  saveSaveData(next);
  return next;
}

export function resetAllSaveData(): PlayerSaveData {
  const fresh = createInitialSaveData();
  saveSaveData(fresh);
  saveActiveRunState(null);
  return fresh;
}
