"use client";

import {
  formatSkillDescription,
  type Attribute,
  type PosCategory,
  type Rank,
  type SkillType,
  type SubSkillEffect,
  type WordMasterEntry,
} from "@/types/game";

export interface VocabPackDef {
  id: string;
  version: number;
  name: string;
  subtitle: string;
  description: string;
  badgeLabel: string;
  accentColor: string;
  costPoints: number;
  allowFreeDaily: boolean;
  cardCount: number;
  expectedWordCount: number;
  jsonPath: string;
}

interface RawVocabPackWord {
  term: string;
  reading: string;
  pos: PosCategory;
  rank: Rank;
  attribute: Attribute;
  cost: number;
  baseAtk: number;
  baseDef: number;
  skillType: SkillType;
  skillPower: number;
  subSkill?: SubSkillEffect;
}

interface RawVocabPackJson {
  id: string;
  version: number;
  words: RawVocabPackWord[];
}

export const VOCAB_PACK_DEFS: VocabPackDef[] = [
  {
    id: "vocab_v1",
    version: 1,
    name: "新出語彙パック v1",
    subtitle: "未知の言葉と出会う拡張パック第1弾",
    description:
      "なじみある語から希少な難語まで幅広く収録した新出語彙パック第1弾。",
    badgeLabel: "新出語彙・v1",
    accentColor: "#7AC7A2",
    costPoints: 100,
    allowFreeDaily: true,
    cardCount: 4,
    expectedWordCount: 200,
    jsonPath: "/packs/vocab_v1.json",
  },
  {
    id: "vocab_v2",
    version: 2,
    name: "新出語彙パック v2",
    subtitle: "未知の言葉と出会う拡張パック第2弾",
    description:
      "日常の周辺語から深淵の難語まで幅広く収録した新出語彙パック第2弾。",
    badgeLabel: "新出語彙・v2",
    accentColor: "#69A3D9",
    costPoints: 100,
    allowFreeDaily: true,
    cardCount: 4,
    expectedWordCount: 200,
    jsonPath: "/packs/vocab_v2.json",
  },
];

const VOCAB_DEF_BY_ID = new Map<string, VocabPackDef>(
  VOCAB_PACK_DEFS.map((d) => [d.id, d])
);

const vocabWordsCache = new Map<string, WordMasterEntry[]>();
const vocabFetchPromises = new Map<string, Promise<WordMasterEntry[]>>();

export function getVocabPackDef(packId: string): VocabPackDef | undefined {
  return VOCAB_DEF_BY_ID.get(packId);
}

export function getCachedVocabPackWords(packId: string): WordMasterEntry[] | null {
  return vocabWordsCache.get(packId) ?? null;
}

function hydrateRawWord(packId: string, raw: RawVocabPackWord): WordMasterEntry {
  return {
    term: raw.term,
    reading: raw.reading,
    pos: raw.pos,
    rank: raw.rank,
    attribute: raw.attribute,
    cost: raw.cost,
    baseAtk: raw.baseAtk,
    baseDef: raw.baseDef,
    skillType: raw.skillType,
    skillPower: raw.skillPower,
    skillDesc: formatSkillDescription(raw.skillType, raw.skillPower, raw.subSkill),
    subSkill: raw.subSkill,
    themePack: packId,
  };
}

/**
 * Lazily fetches and caches a static vocabulary pack JSON (e.g. /packs/vocab_v1.json).
 */
export async function loadVocabPackWords(packId: string): Promise<WordMasterEntry[]> {
  const cached = vocabWordsCache.get(packId);
  if (cached) return cached;
  if (typeof window === "undefined") return [];

  const def = VOCAB_DEF_BY_ID.get(packId);
  if (!def) return [];

  let inflight = vocabFetchPromises.get(packId);
  if (!inflight) {
    inflight = fetch(def.jsonPath)
      .then(async (res) => {
        if (!res.ok) return [];
        const json = (await res.json()) as Partial<RawVocabPackJson>;
        if (!Array.isArray(json.words)) return [];
        const entries = json.words
          .filter(
            (w): w is RawVocabPackWord =>
              Boolean(w && typeof w.term === "string" && typeof w.reading === "string")
          )
          .map((w) => hydrateRawWord(def.id, w));
        vocabWordsCache.set(packId, entries);
        return entries;
      })
      .catch(() => {
        vocabFetchPromises.delete(packId);
        return [];
      });
    vocabFetchPromises.set(packId, inflight);
  }
  return inflight;
}

export async function loadAllVocabPacks(): Promise<Record<string, WordMasterEntry[]>> {
  const entries = await Promise.all(
    VOCAB_PACK_DEFS.map(async (def) => [def.id, await loadVocabPackWords(def.id)] as const)
  );
  return Object.fromEntries(entries);
}
