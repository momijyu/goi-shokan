"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getDictFileUrl } from "@/lib/dictConfig";

export interface WordDefinitionLookupResult {
  defs: string[];
  source: "wordnet" | "derived" | "wiktionary" | null;
}

export interface MeaningQuizChoice {
  text: string;
  isCorrect: boolean;
}

export interface MeaningQuizQuestion {
  term: string;
  choices: MeaningQuizChoice[];
  source: "wordnet" | "derived" | "wiktionary";
}

/**
 * Fetches a possibly-gzipped static text dictionary asset and returns UTF-8 text.
 */
export async function fetchPossiblyGzippedText(url: string): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const isGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
    if (isGzipMagic && typeof DecompressionStream !== "undefined") {
      const stream = new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).text();
    }
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return null;
  }
}

let wordNetDefsPromise: Promise<Map<string, string[]>> | null = null;
let cachedWordNetMap: Map<string, string[]> | null = null;
const wordNetListeners = new Set<() => void>();

function notifyWordNetReady() {
  wordNetListeners.forEach((fn) => fn());
}

function subscribeWordNetReady(listener: () => void): () => void {
  wordNetListeners.add(listener);
  return () => {
    wordNetListeners.delete(listener);
  };
}

function getWordNetMapSnapshot(): Map<string, string[]> | null {
  return cachedWordNetMap;
}

const SERVER_WORDNET_SNAPSHOT: Map<string, string[]> | null = null;

/**
 * Lazily loads Japanese WordNet v2.1 definitions from /dict/wnja_defs.tsv.gz.
 */
export async function getWordNetDefinitionsMap(): Promise<Map<string, string[]>> {
  if (typeof window === "undefined") return new Map();
  if (!wordNetDefsPromise) {
    wordNetDefsPromise = fetchPossiblyGzippedText(getDictFileUrl("wnja_defs.tsv.gz"))
      .then((text) => {
        const map = new Map<string, string[]>();
        if (!text) return map;
        const lines = text.split("\n");
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!line || line.startsWith("#")) continue;
          const parts = line.split("\t");
          const term = parts[0];
          const defs = parts.slice(1).filter(Boolean);
          if (term && defs.length > 0) {
            map.set(term, defs);
          }
        }
        return map;
      })
      .catch(() => new Map<string, string[]>())
      .then((map) => {
        cachedWordNetMap = map;
        notifyWordNetReady();
        return map;
      });
  }
  return wordNetDefsPromise;
}

const ORTHOGRAPHY_ALIASES: Record<string, string[]> = {
  儚い: ["果敢無い"],
  悲しい: ["哀しい"],
  良い: ["善い"],
  悔しい: ["口惜しい"],
  未曾有: ["未曽有"],
  生贄: ["生け贄", "犠牲"],
};

const wiktionaryCache = new Map<string, string[]>();

const WIKTIONARY_STOP_SECTIONS = new Set([
  "中国語",
  "朝鮮語",
  "韓国語",
  "英語",
  "古典日本語",
  "翻訳",
  "関連語",
  "類義語",
  "対義語",
  "参照",
  "脚注",
  "出典",
  "参考文献",
  "活用",
  "発音",
  "異表記",
  "諸言語への影響",
]);

const WIKTIONARY_SKIP_HEADERS = new Set([
  "日本語",
  "名詞",
  "固有名詞",
  "代名詞",
  "動詞",
  "形容詞",
  "形容動詞",
  "副詞",
  "連体詞",
  "接続詞",
  "感動詞",
  "助詞",
  "助動詞",
  "接頭辞",
  "接尾辞",
  "成句",
  "熟語",
  "慣用句",
  "語源",
  "用法",
  "和語の漢字表記",
]);

function extractJapaneseWiktionaryDefs(extract: string, term: string): string[] {
  const lines = extract.split("\n").map((l) => l.trim());
  let inJapanese = !lines.includes("日本語");
  let skipSubsection = false;
  const defs: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    if (line === "日本語") {
      inJapanese = true;
      skipSubsection = false;
      continue;
    }
    if (!inJapanese) continue;

    if (WIKTIONARY_STOP_SECTIONS.has(line)) {
      if (line === "中国語" || line === "朝鮮語" || line === "韓国語" || line === "英語") {
        break;
      }
      skipSubsection = true;
      continue;
    }
    if (WIKTIONARY_SKIP_HEADERS.has(line)) {
      skipSubsection = line === "語源" || line === "用法";
      continue;
    }
    if (skipSubsection) continue;

    // Skip headword echo lines (e.g. "一刀両断（いっとうりょうだん）") and meta notices
    if (
      line === term ||
      line.startsWith(`${term}（`) ||
      line.startsWith(`${term}(`) ||
      line.startsWith(`${term} `) ||
      line.endsWith("も参照。") ||
      line.startsWith("（") ||
      line.startsWith("「") ||
      line.startsWith("『") ||
      line.startsWith("*") ||
      line.startsWith("・") ||
      /^(類義語|対義語|関連語|発音|活用|例文|用例)[:：]/.test(line)
    ) {
      continue;
    }
    // Skip literary quote citations like "...（太宰治『...』）"
    if (/（[^）]*『[^』]+』[^）]*）$/.test(line)) {
      continue;
    }
    if (line.length < 4) continue;

    const cleaned = line.length > 120 ? `${line.slice(0, 118)}…` : line;
    if (!defs.includes(cleaned)) {
      defs.push(cleaned);
    }
    if (defs.length >= 3) break;
  }

  return defs;
}

async function lookupWiktionaryDefinitions(term: string): Promise<string[]> {
  if (typeof window === "undefined") return [];
  const cached = wiktionaryCache.get(term);
  if (cached) return cached;

  try {
    const url = `https://ja.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(
      term
    )}&origin=*&format=json`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { missing?: string; extract?: string }> };
    };
    const pages = data.query?.pages;
    if (!pages) return [];
    const page = Object.values(pages)[0];
    if (!page || "missing" in page || !page.extract) {
      wiktionaryCache.set(term, []);
      return [];
    }
    const defs = extractJapaneseWiktionaryDefs(page.extract, term);
    wiktionaryCache.set(term, defs);
    return defs;
  } catch {
    return [];
  }
}

const SUFFIX_FALLBACK_RULES: [string, string][] = [
  ["的", "のような性質・傾向を帯びたさま"],
  ["性", "としての性質・度合い"],
  ["化", "へと変化・移行すること"],
  ["感", "を伴う感覚・印象"],
];

function lookupWordNetSync(
  map: Map<string, string[]>,
  term: string
): WordDefinitionLookupResult {
  const direct = map.get(term) ?? map.get(term.toLowerCase());
  if (direct && direct.length > 0) {
    return { defs: direct, source: "wordnet" };
  }

  const aliases = ORTHOGRAPHY_ALIASES[term] ?? [];
  for (const alt of aliases) {
    const found = map.get(alt);
    if (found && found.length > 0) {
      return { defs: found, source: "wordnet" };
    }
  }

  // Fallback for common Japanese compound suffixes (〇〇的 / 〇〇性 / 〇〇化 / 〇〇感)
  for (const [suffix, desc] of SUFFIX_FALLBACK_RULES) {
    if (term.endsWith(suffix) && term.length >= 3) {
      const stem = term.slice(0, -suffix.length);
      const stemDefs = map.get(stem);
      if (stemDefs && stemDefs.length > 0) {
        return {
          defs: [`「${stem}」${desc}`, `${stem}：${stemDefs[0]}`],
          source: "derived",
        };
      }
    }
  }

  return { defs: [], source: null };
}

/**
 * React hook returning the first cached WordNet definition for `term`,
 * triggering the one-time background dictionary load when `enabled` is true.
 */
export function useWordNetDefinition(
  term: string,
  enabled = true
): { def: string | null; ready: boolean } {
  const map = useSyncExternalStore(
    subscribeWordNetReady,
    getWordNetMapSnapshot,
    () => SERVER_WORDNET_SNAPSHOT
  );

  useEffect(() => {
    if (enabled && !cachedWordNetMap) {
      void getWordNetDefinitionsMap();
    }
  }, [enabled]);

  if (!enabled || !map) {
    return { def: null, ready: Boolean(map) };
  }
  const hit = lookupWordNetSync(map, term);
  return {
    def: hit.defs[0] ?? null,
    ready: true,
  };
}

export async function lookupWordDefinitions(
  term: string
): Promise<WordDefinitionLookupResult> {
  const map = await getWordNetDefinitionsMap();
  const localHit = lookupWordNetSync(map, term);
  if (localHit.defs.length > 0) {
    return localHit;
  }

  // On-demand fallback via Japanese Wiktionary MediaWiki API (not bundled in repo)
  const wiktDefs = await lookupWiktionaryDefinitions(term);
  if (wiktDefs.length > 0) {
    return { defs: wiktDefs, source: "wiktionary" };
  }

  return { defs: [], source: null };
}

function formatQuizChoiceText(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  return cleaned.length > 76 ? `${cleaned.slice(0, 74)}…` : cleaned;
}

function pickBestQuizDefinition(defs: string[], term: string): string | null {
  if (defs.length === 0) return null;
  const nonLeaky = defs.find((d) => !d.includes(term) && d.length >= 6);
  const chosen = nonLeaky ?? defs[0];
  return chosen ? formatQuizChoiceText(chosen) : null;
}

/**
 * Builds a 4-choice meaning quiz for `targetTerm` using WordNet / Wiktionary glosses.
 */
export async function generateMeaningQuiz(
  targetTerm: string,
  candidateTerms: string[] = []
): Promise<MeaningQuizQuestion | null> {
  const map = await getWordNetDefinitionsMap();
  const targetResult = await lookupWordDefinitions(targetTerm);
  if (targetResult.defs.length === 0 || !targetResult.source) {
    return null;
  }

  const correctText = pickBestQuizDefinition(targetResult.defs, targetTerm);
  if (!correctText) return null;

  const targetDefsLower = new Set(targetResult.defs.map((d) => d.trim()));
  const distractorTexts: string[] = [];
  const usedTexts = new Set<string>([correctText]);

  const tryAddDistractor = (candidateTerm: string, rawDefs: string[] | undefined) => {
    if (!rawDefs || rawDefs.length === 0 || candidateTerm === targetTerm) return;
    if (rawDefs.some((d) => targetDefsLower.has(d.trim()))) return;
    const text = pickBestQuizDefinition(rawDefs, candidateTerm);
    if (!text || usedTexts.has(text) || text.includes(targetTerm)) return;
    usedTexts.add(text);
    distractorTexts.push(text);
  };

  // Prefer candidate terms from the player's own pool / packs first (shuffled)
  const shuffledCandidates = [...candidateTerms].sort(() => Math.random() - 0.5);
  for (const cand of shuffledCandidates) {
    if (distractorTexts.length >= 3) break;
    const hit = lookupWordNetSync(map, cand);
    tryAddDistractor(cand, hit.defs);
  }

  // Fill remaining distractors from random WordNet entries
  if (distractorTexts.length < 3 && map.size > 10) {
    const keys = Array.from(map.keys());
    let attempts = 0;
    while (distractorTexts.length < 3 && attempts < 120) {
      attempts += 1;
      const randKey = keys[Math.floor(Math.random() * keys.length)];
      if (!randKey || randKey.length < 2) continue;
      tryAddDistractor(randKey, map.get(randKey));
    }
  }

  if (distractorTexts.length < 3) {
    return null;
  }

  const choices: MeaningQuizChoice[] = [
    { text: correctText, isCorrect: true },
    ...distractorTexts.slice(0, 3).map((text) => ({ text, isCorrect: false })),
  ].sort(() => Math.random() - 0.5);

  return {
    term: targetTerm,
    choices,
    source: targetResult.source,
  };
}
