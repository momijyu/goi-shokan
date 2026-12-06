"use client";

import { THEME_PACKS, WORD_MASTER_LIST } from "@/data/words";
import { getCachedVocabPackWords, VOCAB_PACK_DEFS } from "@/data/vocabPacks";
import type { MinedCardResult } from "@/lib/analyzer";
import type { Attribute, OwnedWord, Rank, WordMasterEntry } from "@/types/game";

export interface PackCatalogEntry {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  badgeLabel: string;
  accentColor: string;
  costPoints: number;
  allowFreeDaily: boolean;
  cardCount: number;
  themeSlots: number;
  extraThemeChance: number;
  terms: string[];
  isLazyVocabPack?: boolean;
  expectedWordCount?: number;
}

const THEME_PACK_META: Record<
  string,
  {
    subtitle: string;
    badgeLabel: string;
    accentColor: string;
    costPoints: number;
    allowFreeDaily: boolean;
    themeSlots: number;
    extraThemeChance: number;
  }
> = {
  logic_pack: {
    subtitle: "論理・物質寄りの再発動＆貫通札を狙い撃ち",
    badgeLabel: "論理・貫通",
    accentColor: "#69A3D9",
    costPoints: 120,
    allowFreeDaily: true,
    themeSlots: 2,
    extraThemeChance: 0.25,
  },
  emotion_pack: {
    subtitle: "感情・攻撃倍率特化の爆発系カードを厳選",
    badgeLabel: "感情・爆発",
    accentColor: "#E05A47",
    costPoints: 120,
    allowFreeDaily: true,
    themeSlots: 2,
    extraThemeChance: 0.25,
  },
  sense_pack: {
    subtitle: "五感・コスト循環＆敵弱体のコンボ基盤",
    badgeLabel: "五感・循環",
    accentColor: "#57B889",
    costPoints: 120,
    allowFreeDaily: true,
    themeSlots: 2,
    extraThemeChance: 0.25,
  },
  taboo_combo_pack: {
    subtitle: "自傷・『不』反転・模倣など変則戦術向け",
    badgeLabel: "連鎖・反転",
    accentColor: "#B794F4",
    costPoints: 120,
    allowFreeDaily: true,
    themeSlots: 2,
    extraThemeChance: 0.25,
  },
  idiom_pack: {
    subtitle: "『極』四字熟語1枚確定＋共通枠の上位パック",
    badgeLabel: "四字熟語・上位",
    accentColor: "#F4D06F",
    costPoints: 180,
    allowFreeDaily: false,
    themeSlots: 1,
    extraThemeChance: 0.3,
  },
  maniac_pack: {
    subtitle: "難解漢語＆未知語『異』が狙える深淵パック",
    badgeLabel: "難語・異端",
    accentColor: "#F07167",
    costPoints: 180,
    allowFreeDaily: false,
    themeSlots: 1,
    extraThemeChance: 0.3,
  },
};

export const PACK_CATALOG: PackCatalogEntry[] = [
  {
    id: "all_pack",
    name: "万象・闇鍋パック",
    subtitle: "全収録語彙からランダム抽出（迷ったらコレ）",
    description:
      "全157種の語彙マスターから属性・用途を問わず排出される基本パック。1日1回無料で開封可能。",
    badgeLabel: "全属性・闇鍋",
    accentColor: "#E3B94E",
    costPoints: 100,
    allowFreeDaily: true,
    cardCount: 4,
    themeSlots: 4,
    extraThemeChance: 0,
    terms: WORD_MASTER_LIST.map((w) => w.term),
  },
  ...THEME_PACKS.map((tp) => {
    const meta = THEME_PACK_META[tp.id] ?? {
      subtitle: tp.description,
      badgeLabel: "テーマ",
      accentColor: "#E3B94E",
      costPoints: 120,
      allowFreeDaily: true,
      themeSlots: 2,
      extraThemeChance: 0.2,
    };
    return {
      id: tp.id,
      name: tp.name,
      subtitle: meta.subtitle,
      description: tp.description,
      badgeLabel: meta.badgeLabel,
      accentColor: meta.accentColor,
      costPoints: meta.costPoints,
      allowFreeDaily: meta.allowFreeDaily,
      cardCount: 4,
      themeSlots: meta.themeSlots,
      extraThemeChance: meta.extraThemeChance,
      terms: tp.terms,
    };
  }),
  ...VOCAB_PACK_DEFS.map((vp) => ({
    id: vp.id,
    name: vp.name,
    subtitle: vp.subtitle,
    description: vp.description,
    badgeLabel: vp.badgeLabel,
    accentColor: vp.accentColor,
    costPoints: vp.costPoints,
    allowFreeDaily: vp.allowFreeDaily,
    cardCount: vp.cardCount,
    themeSlots: vp.cardCount,
    extraThemeChance: 0,
    terms: [],
    isLazyVocabPack: true,
    expectedWordCount: vp.expectedWordCount,
  })),
];

export function getPackCatalogEntry(packId: string): PackCatalogEntry {
  return PACK_CATALOG.find((p) => p.id === packId) ?? PACK_CATALOG[0];
}

const STANDARD_RANK_WEIGHTS: Record<Rank, number> = {
  N: 34,
  R: 36,
  SR: 22,
  SSR: 7,
  UR: 1,
  F: 0,
};

const GUARANTEE_SR_RANK_WEIGHTS: Record<Rank, number> = {
  N: 0,
  R: 0,
  SR: 76,
  SSR: 20,
  UR: 4,
  F: 0,
};

const MASTER_BY_TERM = new Map<string, WordMasterEntry>(
  WORD_MASTER_LIST.map((w) => [w.term, w])
);

function pickWeightedRank(
  availableRanks: Set<Rank>,
  weights: Record<Rank, number>
): Rank | null {
  const candidates = Array.from(availableRanks).filter((r) => (weights[r] ?? 0) > 0);
  const pool = candidates.length > 0 ? candidates : Array.from(availableRanks);
  if (pool.length === 0) return null;
  const total = pool.reduce((sum, r) => sum + Math.max(1, weights[r] ?? 1), 0);
  let roll = Math.random() * total;
  for (const r of pool) {
    roll -= Math.max(1, weights[r] ?? 1);
    if (roll <= 0) return r;
  }
  return pool[pool.length - 1];
}

function pickCardFromEntries(
  pool: WordMasterEntry[],
  excludedTerms: Set<string>,
  ownedWords: Record<string, OwnedWord>,
  guaranteeSrPlus: boolean
): WordMasterEntry | null {
  const freshPool = pool.filter((w) => !excludedTerms.has(w.term));
  const candidates = freshPool.length > 0 ? freshPool : pool;
  if (candidates.length === 0) return null;

  const availableRanks = new Set(candidates.map((w) => w.rank));
  const weights = guaranteeSrPlus ? GUARANTEE_SR_RANK_WEIGHTS : STANDARD_RANK_WEIGHTS;
  const chosenRank = pickWeightedRank(availableRanks, weights);
  const rankCandidates = chosenRank
    ? candidates.filter((w) => w.rank === chosenRank)
    : candidates;
  const finalPool = rankCandidates.length > 0 ? rankCandidates : candidates;

  // Bias gently toward unowned cards so packs feel rewarding without instant completion
  const weightedItems = finalPool.map((entry) => ({
    entry,
    weight: ownedWords[entry.term] ? 1 : 1.75,
  }));
  const total = weightedItems.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of weightedItems) {
    roll -= item.weight;
    if (roll <= 0) return item.entry;
  }
  return weightedItems[weightedItems.length - 1].entry;
}

export function drawRandomPack(
  packId: string,
  ownedWords: Record<string, OwnedWord>,
  customPool?: WordMasterEntry[]
): {
  pack: PackCatalogEntry;
  packCards: MinedCardResult[];
  attributeCounts: Record<Attribute, number>;
} {
  const pack = getPackCatalogEntry(packId);
  const lazyPool = pack.isLazyVocabPack
    ? customPool ?? getCachedVocabPackWords(pack.id) ?? []
    : null;
  const themeEntries = lazyPool
    ? lazyPool
    : pack.id === "all_pack"
      ? WORD_MASTER_LIST
      : pack.terms
          .map((t) => MASTER_BY_TERM.get(t))
          .filter((w): w is WordMasterEntry => Boolean(w));

  const fallbackPool = lazyPool && lazyPool.length > 0 ? lazyPool : WORD_MASTER_LIST;
  const picked: WordMasterEntry[] = [];
  const excludedTerms = new Set<string>();

  const slotCount = pack.cardCount;
  const extraThemeSlot =
    !pack.isLazyVocabPack &&
    pack.id !== "all_pack" &&
    pack.themeSlots < slotCount &&
    Math.random() < pack.extraThemeChance
      ? 1
      : 0;
  const totalThemeSlots = Math.min(slotCount, pack.themeSlots + extraThemeSlot);

  for (let i = 0; i < slotCount; i++) {
    const isThemeSlot = i < totalThemeSlots;
    const isGuaranteeSlot = i === slotCount - 1;
    const sourcePool = isThemeSlot ? themeEntries : fallbackPool;
    const chosen =
      pickCardFromEntries(sourcePool, excludedTerms, ownedWords, isGuaranteeSlot) ??
      pickCardFromEntries(fallbackPool, excludedTerms, ownedWords, false);
    if (chosen) {
      excludedTerms.add(chosen.term);
      picked.push(chosen);
    }
  }

  const attributeCounts: Record<Attribute, number> = {
    emotion: 0,
    logic: 0,
    sense: 0,
    matter: 0,
  };
  for (const entry of picked) {
    attributeCounts[entry.attribute] += 1;
  }

  const packCards: MinedCardResult[] = picked.map((entry) => ({
    entry,
    snippet: `${pack.name}から召喚`,
    countInText: 1,
    isRepeatedPenalty: false,
    isUnknownGenerated: entry.rank === "UR",
  }));

  return { pack, packCards, attributeCounts };
}

export function drawMultiPack(
  packId: string,
  ownedWords: Record<string, OwnedWord>,
  packCount = 10,
  customPool?: WordMasterEntry[]
): {
  pack: PackCatalogEntry;
  packCards: MinedCardResult[];
  attributeCounts: Record<Attribute, number>;
  packCount: number;
} {
  const count = Math.max(1, Math.floor(packCount));
  const pack = getPackCatalogEntry(packId);
  const simulatedOwned: Record<string, OwnedWord> = { ...ownedWords };
  const allCards: MinedCardResult[] = [];
  const attributeCounts: Record<Attribute, number> = {
    emotion: 0,
    logic: 0,
    sense: 0,
    matter: 0,
  };

  for (let i = 0; i < count; i++) {
    const single = drawRandomPack(packId, simulatedOwned, customPool);
    for (const card of single.packCards) {
      allCards.push(card);
      attributeCounts[card.entry.attribute] += 1;
      if (!simulatedOwned[card.entry.term]) {
        simulatedOwned[card.entry.term] = {
          ...card.entry,
          obtainCount: 1,
          firstSnippet: card.snippet,
          firstDiscoveredAt: "2026-01-01T00:00:00.000Z",
        };
      }
    }
  }

  return { pack, packCards: allCards, attributeCounts, packCount: count };
}
