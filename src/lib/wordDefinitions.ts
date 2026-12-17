"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  getPilotRewardMeaning,
  getSupplementalDetailDefinitions,
  PILOT_REWARD_MEANINGS,
} from "@/data/pilotRewardMeanings";
import { getDictFileUrl } from "@/lib/dictConfig";
import type { SkillType } from "@/types/game";

export interface WordDefinitionLookupResult {
  defs: string[];
  source: "wordnet" | "derived" | "wiktionary" | "curated" | null;
}

export interface MeaningQuizChoice {
  text: string;
  isCorrect: boolean;
}

export interface MeaningQuizQuestion {
  term: string;
  choices: MeaningQuizChoice[];
  source: "wordnet" | "derived" | "wiktionary" | "curated";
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
  背水之陣: ["背水の陣"],
  諸刃: ["もろは"],
};

const wiktionaryCache = new Map<string, string[]>();

const WIKTIONARY_FOREIGN_LANGUAGES = new Set([
  "中国語",
  "朝鮮語",
  "韓国語",
  "英語",
  "古典日本語",
  "古語",
  "漢文",
  "琉球語",
  "沖縄語",
  "アイヌ語",
  "ベトナム語",
  "フランス語",
  "ドイツ語",
  "スペイン語",
  "イタリア語",
  "ロシア語",
  "ポルトガル語",
  "オランダ語",
  "ラテン語",
  "ギリシア語",
  "アラビア語",
  "タイ語",
  "インドネシア語",
  "モンゴル語",
  "サンスクリット",
  "エスペラント",
]);

const WIKTIONARY_SKIP_SUBSECTIONS = new Set([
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
  "表記",
  "諸言語への影響",
  "語源",
  "由来",
  "用法",
  "用例",
  "例文",
  "和語の漢字表記",
  "解説",
  "備考",
  "参考",
  "派生語",
  "複合語",
  "成語",
  "同音異義語",
]);

const WIKTIONARY_POS_HEADERS = new Set([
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
  "感嘆詞",
  "助詞",
  "助動詞",
  "接頭辞",
  "接尾辞",
  "成句",
  "熟語",
  "慣用句",
  "ことわざ",
  "諺",
  "数詞",
  "助数詞",
  "連語",
  "間投詞",
  "造語要素",
]);

function isWiktionaryPosHeader(line: string): boolean {
  const normalized = line
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/\s+\d+$/, "")
    .trim();
  if (!normalized) return false;
  const tokens = normalized.split(/[・／/,、\s]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((tok) => WIKTIONARY_POS_HEADERS.has(tok));
}

function isWiktionaryPronunciationOrMetaLine(line: string): boolean {
  if (/[↗↘]/.test(line)) return true;
  if (/^IPA(?:\(\?\))?:/i.test(line)) return true;
  if (/^[(（](?:東京式|京阪式|標準語|共通語|発音|アクセント)/.test(line)) {
    return true;
  }
  if (/\[[^\]]+\]\s*[(（](?:頭高|中高|尾高|平板)/.test(line)) {
    return true;
  }
  return false;
}

export function extractWiktionaryRedirectTerm(extract: string): string | null {
  const lines = extract.split("\n").map((l) => l.trim());
  const hasJapaneseHeading = lines.includes("日本語");
  let inJapanese = !hasJapaneseHeading;
  let seenJapaneseHeading = false;

  for (const line of lines) {
    if (!line) continue;
    if (line === "日本語") {
      inJapanese = true;
      seenJapaneseHeading = true;
      continue;
    }
    if (WIKTIONARY_FOREIGN_LANGUAGES.has(line)) {
      if (seenJapaneseHeading) break;
      inJapanese = false;
      continue;
    }
    if (!inJapanese) continue;

    const quotedMatch = line.match(/^[「『]([^「」『』]{1,24})[」』]\s*(?:を|も)?参照[。.]?$/);
    if (quotedMatch?.[1]) {
      return quotedMatch[1].trim();
    }
    const bareMatch = line.match(/^([^\s（(「『:：]{1,24})[\s　]+(?:を|も)?参照[。.]?$/);
    if (bareMatch?.[1]) {
      return bareMatch[1].trim();
    }
  }
  return null;
}

export function extractJapaneseWiktionaryDefs(extract: string, term: string): string[] {
  const lines = extract.split("\n").map((l) => l.trim());
  const hasJapaneseHeading = lines.includes("日本語");
  let inJapanese = !hasJapaneseHeading;
  let seenJapaneseHeading = false;
  let skipSubsection = false;
  const compactTerm = term.replace(/[\s・･]/g, "");
  const defs: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    if (line === "日本語") {
      inJapanese = true;
      seenJapaneseHeading = true;
      skipSubsection = false;
      continue;
    }
    if (WIKTIONARY_FOREIGN_LANGUAGES.has(line)) {
      if (seenJapaneseHeading) break;
      inJapanese = false;
      skipSubsection = false;
      continue;
    }
    if (!inJapanese) continue;

    if (WIKTIONARY_SKIP_SUBSECTIONS.has(line)) {
      skipSubsection = true;
      continue;
    }
    if (isWiktionaryPosHeader(line)) {
      skipSubsection = false;
      continue;
    }
    if (skipSubsection) continue;

    if (isWiktionaryPronunciationOrMetaLine(line)) {
      continue;
    }

    const compactLine = line.replace(/[\s・･]/g, "");
    // Skip headword echo lines (e.g. "一刀両断（いっとうりょうだん）", "縦横 無尽（じゅうおうむじん）", "もろは【両刃・諸刃】")
    if (
      compactLine === compactTerm ||
      compactLine.startsWith(`${compactTerm}（`) ||
      compactLine.startsWith(`${compactTerm}(`) ||
      compactLine.startsWith(`${compactTerm}【`) ||
      line.startsWith(`${term} `) ||
      /(?:も|を)?参照[。.]?$/.test(line) ||
      line.startsWith("(") ||
      line.startsWith("「") ||
      line.startsWith("『") ||
      line.startsWith("*") ||
      line.startsWith("・") ||
      line.startsWith("※") ||
      line.startsWith("―") ||
      line.startsWith("──") ||
      /^(?:類義語|対義語|関連語|発音|活用|例文|用例|出典|由来|注|例)[:：]/.test(line)
    ) {
      continue;
    }

    // Keep definitions that open with a contextual parenthetical gloss (e.g. 明鏡止水:
    // "（「明鏡」とは…）何の邪念も無く…"), while still skipping meta-only parentheticals.
    if (line.startsWith("（")) {
      const closeIdx = line.indexOf("）");
      const inner = closeIdx !== -1 ? line.slice(1, closeIdx) : "";
      const trailing = closeIdx !== -1 ? line.slice(closeIdx + 1).trim() : "";
      const isMetaParen =
        /^(?:東京式|京阪式|発音|アクセント|用例|例文|例|出典|由来)/.test(inner);
      if (closeIdx === -1 || isMetaParen || trailing.length < 4) {
        continue;
      }
    }

    // Skip literary quote citations like "...（種田山頭火『道中記』）"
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

async function fetchWiktionaryExtractFromApi(title: string): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const url = `https://ja.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(
      title
    )}&origin=*&format=json`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { missing?: string; extract?: string }> };
    };
    const pages = data.query?.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0];
    if (!page || "missing" in page || !page.extract) return null;
    return page.extract;
  } catch {
    return null;
  }
}

async function lookupWiktionaryDefinitions(
  term: string,
  customFetcher?: (title: string) => Promise<string | null>
): Promise<string[]> {
  if (!customFetcher) {
    if (typeof window === "undefined") return [];
    const cached = wiktionaryCache.get(term);
    if (cached) return cached;
  }

  const fetchExtract = customFetcher ?? fetchWiktionaryExtractFromApi;
  const tried = new Set<string>();
  const queue = [term, ...(ORTHOGRAPHY_ALIASES[term] ?? [])];

  while (queue.length > 0) {
    const candidate = queue.shift()!;
    if (!candidate || tried.has(candidate)) continue;
    tried.add(candidate);

    const extract = await fetchExtract(candidate);
    if (!extract) continue;

    const defs = extractJapaneseWiktionaryDefs(extract, candidate);
    if (defs.length > 0) {
      if (!customFetcher) wiktionaryCache.set(term, defs);
      return defs;
    }

    const redirectTarget = extractWiktionaryRedirectTerm(extract);
    if (redirectTarget && !tried.has(redirectTarget)) {
      queue.unshift(redirectTarget);
    }
  }

  if (!customFetcher) wiktionaryCache.set(term, []);
  return [];
}

const SUFFIX_FALLBACK_RULES: [string, string][] = [
  ["的", "のような性質・傾向を帯びたさま"],
  ["性", "としての性質・度合い"],
  ["化", "へと変化・移行すること"],
  ["感", "を伴う感覚・印象"],
];

export function lookupWordNetSync(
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

const SKILL_DEFINITION_KEYWORDS: Partial<Record<SkillType, RegExp>> = {
  mimic_last: /模倣|まね|真似|人形|傀儡|操|写|映|代理|身代|似せる|再現/,
  sacrifice_mult: /犠牲|痛|血|傷|命|覚悟|代償|滅|背水|危|刃|死|供/,
  self_harm_mult: /犠牲|痛|血|傷|命|代償|苦|刃|削|自|涙|哀/,
  moroha_edge: /犠牲|痛|血|傷|刃|剣|両刃|危険|諸刃|滅|切/,
  desperation_mult: /危機|窮地|必死|絶望|限界|背水|最後|切迫|起死|立て直/,
  vengeance_flat: /怨|怒|報|復讐|恨|痛み|傷|返|怒り/,
  chaos_curse: /呪|混沌|闇|災|邪|負|不|乱|狂|禍|口癖/,
  f_resonance: /呪|闇|災|邪|負|不|毒|禍|影|不吉|道理|条理/,
  f_invert: /逆転|反転|転|浄|変|呪|負|逆/,
  f_sacrifice: /呪|捨|払|浄|供|犠牲|負|断/,
  curse_stack: /呪|怨|積|闇|災|禍|重|毒/,
  guard_stock: /守|盾|防|壁|城|耐|堅|固|蓄|忍|防ぐ|装甲/,
  weaken: /弱|抑|封|静|衰|鈍|怯|鎮|食い違|誤|冷|曖昧/,
  pierce_burst: /貫|鋭|剣|刃|突|撃|破|斬|砕|刺|断|裂|崩/,
  draw: /知|学|書|記|考|思|読|引|導|繋|見|記憶|開|探/,
  energy: /力|気|源|発|動|勢|巡|速|生|満|走|瞬|閃|光/,
  retrigger_next: /繰|連|重|再|反復|続|推敲|練|磨|完|点睛|果て/,
  skill_chain: /技|連|継|鎖|巧|脈|続|繋|響|重/,
  accumulate_cards: /積|蓄|集|数|重|層|増|因|果|積み/,
  cost_amp: /費|注|投|大|重|力|増|強|奔|流|冴/,
  diversity_mult: /多|多様|彩|豊|交|組|広|全|変化|万華/,
  mult_battle: /永|極|光|輝|天|星|真|核|強|増|世界|体系|根/,
  mult_next: /倍|強|次|増|高|鋭|勢|勝負|懸|決意/,
  pursuit_combo: /追|連|続|速|撃|攻|迫/,
  english_link: /英|外|語|異|繋|連/,
  english_discount: /英|外|語|軽|減|省/,
  english_purge: /英|外|語|浄|払|除/,
};

/**
 * Picks the clearest WordNet definition for a word, preferring glosses whose
 * nuance aligns with the card's `skillType` while avoiding circular glosses.
 */
export function pickBestDefinitionForSkill(
  defs: string[],
  skillType?: SkillType,
  term?: string
): string | null {
  if (defs.length === 0) return null;
  if (defs.length === 1) return defs[0];

  const skillPattern = skillType ? SKILL_DEFINITION_KEYWORDS[skillType] : undefined;
  let best = defs[0];
  let bestScore = -Infinity;

  defs.forEach((raw, idx) => {
    const d = raw.trim();
    if (!d) return;
    let score = 0;
    if (skillPattern && skillPattern.test(d)) {
      score += 12;
    }
    if (d.length >= 8 && d.length <= 44) {
      score += 4;
    } else if (d.length <= 64) {
      score += 2;
    } else if (d.length > 90) {
      score -= 2;
    }
    if (/^[（(【\[]/.test(d)) {
      score -= 3;
    }
    if (term && (d.startsWith(term) || d.includes(`${term}か、`))) {
      score -= 6;
    }
    // Slight preference for earlier entries as tie-breaker
    score -= idx * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  });

  return best;
}

/**
 * React hook returning the best cached WordNet definition for `term`,
 * triggering the one-time background dictionary load when `enabled` is true.
 */
export function useWordNetDefinition(
  term: string,
  enabled = true,
  skillType?: SkillType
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
    def: pickBestDefinitionForSkill(hit.defs, skillType, term),
    ready: true,
  };
}

/**
 * Pure resolver matching the Dungeon Reward Card meaning pathway (no Wiktionary API):
 * checks curated local reward meanings first, then local WordNet (exact, alias, suffix).
 */
export function resolveRewardCardMeaning(
  term: string,
  wordNetMap: Map<string, string[]> | null,
  skillType?: SkillType
): { def: string | null; source: "curated" | "wordnet" | "derived" | null } {
  const curated = getPilotRewardMeaning(term);
  if (curated) {
    return { def: curated, source: "curated" };
  }
  if (!wordNetMap) {
    return { def: null, source: null };
  }
  const hit = lookupWordNetSync(wordNetMap, term);
  if (hit.defs.length === 0) {
    return { def: null, source: null };
  }
  return {
    def: pickBestDefinitionForSkill(hit.defs, skillType, term),
    source: hit.source === "derived" ? "derived" : "wordnet",
  };
}

export interface LookupWordDefinitionOptions {
  wordNetMap?: Map<string, string[]>;
  fetchWiktionaryExtract?: (title: string) => Promise<string | null>;
}

export async function lookupWordDefinitions(
  term: string,
  options?: LookupWordDefinitionOptions
): Promise<WordDefinitionLookupResult> {
  const map = options?.wordNetMap ?? (await getWordNetDefinitionsMap());
  const localHit = lookupWordNetSync(map, term);
  if (localHit.defs.length > 0) {
    return localHit;
  }

  // On-demand fallback via Japanese Wiktionary MediaWiki API (not bundled in repo)
  const wiktDefs = await lookupWiktionaryDefinitions(
    term,
    options?.fetchWiktionaryExtract
  );
  if (wiktDefs.length > 0) {
    return { defs: wiktDefs, source: "wiktionary" };
  }

  const curatedDefs = getSupplementalDetailDefinitions(term);
  if (curatedDefs.length > 0) {
    return { defs: curatedDefs, source: "curated" };
  }
  const rewardFallback = getPilotRewardMeaning(term);
  if (rewardFallback) {
    return { defs: [rewardFallback], source: "curated" };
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
 * Builds a 4-choice meaning quiz for `targetTerm` using WordNet / Wiktionary / curated glosses.
 */
export async function generateMeaningQuiz(
  targetTerm: string,
  candidateTerms: string[] = [],
  options?: LookupWordDefinitionOptions
): Promise<MeaningQuizQuestion | null> {
  const map = options?.wordNetMap ?? (await getWordNetDefinitionsMap());
  const targetResult = await lookupWordDefinitions(targetTerm, {
    wordNetMap: map,
    fetchWiktionaryExtract: options?.fetchWiktionaryExtract,
  });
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
    if (hit.defs.length > 0) {
      tryAddDistractor(cand, hit.defs);
    } else {
      const curated = getPilotRewardMeaning(cand);
      if (curated) tryAddDistractor(cand, [curated]);
    }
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

  // Offline / curated fallback so 4-choice generation always completes without external API
  if (distractorTexts.length < 3) {
    const curatedPairs = Object.entries(PILOT_REWARD_MEANINGS).sort(
      () => Math.random() - 0.5
    );
    for (const [term, def] of curatedPairs) {
      if (distractorTexts.length >= 3) break;
      tryAddDistractor(term, [def]);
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
