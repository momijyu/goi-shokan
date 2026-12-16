import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";
import { getPilotRewardMeaning } from "../../data/pilotRewardMeanings";
import { getWordMaster, WORD_MASTER_LIST } from "../../data/words";
import {
  extractJapaneseWiktionaryDefs,
  extractWiktionaryRedirectTerm,
  generateMeaningQuiz,
  lookupWordDefinitions,
  resolveRewardCardMeaning,
} from "../wordDefinitions";

function loadLocalWordNetMap(): Map<string, string[]> {
  const dictPath = path.join(process.cwd(), "public/dict/wnja_defs.tsv.gz");
  const text = zlib.gunzipSync(fs.readFileSync(dictPath)).toString("utf8");
  const map = new Map<string, string[]>();
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const parts = line.split("\t");
    const term = parts[0];
    const defs = parts.slice(1).filter(Boolean);
    if (term && defs.length > 0) {
      map.set(term, defs);
    }
  }
  return map;
}

// Offline fixtures matching live ja.wiktionary.org MediaWiki extracts
const WIKTIONARY_FIXTURES: Record<string, string> = {
  明鏡止水: `
日本語


成句
明鏡止水（めいきょうしすい）

（「明鏡」とは曇りのない澄んだ鏡、「止水」は静かに澄み、たまっている水）何の邪念も無く、静かに落ち着き澄み切っている心の状態。


由来
『荘子・徳充符篇』の以下の二句よりとされる（「鑑」と「鏡」は同じ）。「明鏡止水」の形は明代に見られる。
「人莫鑑於流水，而鑑於止水，唯止能止眾止。」
「鑑明則塵垢不止，止則不明也。」


中国語


成句
明鏡止水 (míngjìngzhǐshuǐ 簡体字:明镜止水)

邪念なく、落ち着いた心の状態。
`,
  縦横無尽: `縱橫無盡 も参照。


日本語


発音
(東京式) じゅうおーむじん [jùúóómújíń] (平板型 – [0])(東京式) じゅうおーむじん [jùúóꜜòmùjìǹ] (中高型 – [3])(東京式) じゅうおーむじん [jùúóómúꜜjìǹ] (中高型 – [5])IPA(?): [d͡ʑɨːo̞ːmɯ̟ʑĩɴ]
じゅ↗ーお↘ーむ↗じん


名詞・形容動詞
縦横 無尽（じゅうおうむじん）

自由自在に思う存分物事をするさま。


翻訳
中国語: 纵横驰骋/縱橫馳騁
`,
  背水の陣: `
日本語


成句
背水の陣（はいすいのじん）

これ以上下がれない状態で、必死に物事を行うこと。
後がない状態に身を置く、置かれること。
いよいよ覚悟をきめた、私は其中庵を解消して遠い旅に出かけよう、背水の陣をしくのだ、捨身の構へだ、行乞山頭火でないとほんたうの句が出来ない、俳人山頭火になりきれない。（種田山頭火『道中記』）


出典
司馬遷『史記・淮陰侯列伝』より
【白文】信乃使萬人先行、出背水陣（「陳」とするテキストが多数）。趙軍望見而大笑。


翻訳
中国語:背水阵/背水陣
`,
  諸刃: `
日本語


和語の漢字表記
諸刃

「もろは」参照。
`,
  もろは: `
日本語


名詞
もろは【両刃・諸刃】

特に刀剣において刀身の両側が刃になっているもの。


関連語
諸刃の剣


対義語
片刃
`,
};

test("extractJapaneseWiktionaryDefs reproduces and fixes 明鏡止水, 縦横無尽, 背水の陣, and 諸刃", () => {
  const meikyo = extractJapaneseWiktionaryDefs(WIKTIONARY_FIXTURES["明鏡止水"], "明鏡止水");
  assert.deepEqual(meikyo, [
    "（「明鏡」とは曇りのない澄んだ鏡、「止水」は静かに澄み、たまっている水）何の邪念も無く、静かに落ち着き澄み切っている心の状態。",
  ]);

  const juou = extractJapaneseWiktionaryDefs(WIKTIONARY_FIXTURES["縦横無尽"], "縦横無尽");
  assert.deepEqual(juou, ["自由自在に思う存分物事をするさま。"]);

  const haisui = extractJapaneseWiktionaryDefs(WIKTIONARY_FIXTURES["背水の陣"], "背水の陣");
  assert.deepEqual(haisui, [
    "これ以上下がれない状態で、必死に物事を行うこと。",
    "後がない状態に身を置く、置かれること。",
  ]);

  assert.deepEqual(extractJapaneseWiktionaryDefs(WIKTIONARY_FIXTURES["諸刃"], "諸刃"), []);
  assert.equal(extractWiktionaryRedirectTerm(WIKTIONARY_FIXTURES["諸刃"]), "もろは");
  const moroha = extractJapaneseWiktionaryDefs(WIKTIONARY_FIXTURES["もろは"], "もろは");
  assert.deepEqual(moroha, ["特に刀剣において刀身の両側が刃になっているもの。"]);
});

test("extractJapaneseWiktionaryDefs ignores examples, pronunciations, and foreign language sections", () => {
  const noisyExtract = `
中国語

名詞
試作（shìzuò）

これは中国語の説明なので拾ってはいけない。

英語

名詞
test

English gloss should never be picked.

日本語

発音
（東京式）てすと [tèꜜsùtò]
て↗す↘と
IPA(?): [te̞sɨᵝto̞]

名詞・形容動詞
試作（しさく）
（古語）
（発音）しさく
本物の前に試験的に作ること。
例：新薬の試作を進める。
（例）これは例文なので除外する。
「試作を繰り返す」（夏目漱石『試作記』）

例文
試験的に制作した品物を並べる。

用例
ロボットを試作した。

古典日本語

名詞
古語での説明も拾わないこと。

朝鮮語

名詞
한국어 설명은 제외한다.
`;

  const defs = extractJapaneseWiktionaryDefs(noisyExtract, "試作");
  assert.deepEqual(defs, ["本物の前に試験的に作ること。"]);

  const foreignOnlyExtract = `
中国語

成句
一心不乱

中国語のみの項目。
`;
  assert.deepEqual(extractJapaneseWiktionaryDefs(foreignOnlyExtract, "一心不乱"), []);
});

test("reward meaning pathway resolves all 8 target words locally and preserves existing 諸刃 gloss", () => {
  const wordNetMap = loadLocalWordNetMap();
  const targetTerms = [
    "因果律",
    "モノリス",
    "明鏡止水",
    "縦横無尽",
    "背水之陣",
    "連撃",
    "冷やり",
    "えっと",
  ];

  for (const term of targetTerms) {
    const master = getWordMaster(term);
    assert.ok(master, `Expected card '${term}' in WORD_MASTER_LIST`);
    const resolved = resolveRewardCardMeaning(term, wordNetMap, master.skillType);
    assert.ok(
      resolved.def && resolved.def.trim().length > 0,
      `Expected reward meaning for '${term}'`
    );
    assert.equal(resolved.source, "curated");
  }

  // Card term for 背水之陣 must stay unchanged
  assert.equal(getWordMaster("背水之陣")?.term, "背水之陣");

  // 諸刃 must retain its exact curated reward gloss
  assert.equal(
    getPilotRewardMeaning("諸刃"),
    "刀身の両側に刃があること。自分も傷つく危険のたとえ。"
  );
  assert.equal(
    resolveRewardCardMeaning("諸刃", wordNetMap, getWordMaster("諸刃")?.skillType).def,
    "刀身の両側に刃があること。自分も傷つく危険のたとえ。"
  );

  // WordNet-backed words continue resolving locally
  const sword = resolveRewardCardMeaning("剣", wordNetMap, getWordMaster("剣")?.skillType);
  assert.ok(sword.def && sword.source === "wordnet");

  // All 157 cards in WORD_MASTER_LIST must resolve a local meaning without falling back to card skill text
  const missingTerms = WORD_MASTER_LIST.filter(
    (w) => !resolveRewardCardMeaning(w.term, wordNetMap, w.skillType).def
  ).map((w) => w.term);
  assert.deepEqual(missingTerms, []);
});

test("detail lookup pathway resolves all 8 target words and 諸刃 offline without external API", async () => {
  const wordNetMap = loadLocalWordNetMap();
  const mockFetchExtract = async (title: string) => WIKTIONARY_FIXTURES[title] ?? null;

  // 1) With mocked Wiktionary fixture (verifying parser + alias + redirect integration)
  const wiktCases: { term: string; snippet: string }[] = [
    { term: "明鏡止水", snippet: "何の邪念も無く" },
    { term: "縦横無尽", snippet: "自由自在に思う存分物事をするさま。" },
    { term: "背水之陣", snippet: "これ以上下がれない状態で" },
    { term: "諸刃", snippet: "刀身の両側が刃になっているもの。" },
  ];
  for (const { term, snippet } of wiktCases) {
    const res = await lookupWordDefinitions(term, {
      wordNetMap,
      fetchWiktionaryExtract: mockFetchExtract,
    });
    assert.equal(res.source, "wiktionary", `${term} should resolve via Wiktionary`);
    assert.ok(
      res.defs.some((d) => d.includes(snippet)),
      `${term} detail defs should include '${snippet}', got: ${JSON.stringify(res.defs)}`
    );
  }

  // 2) Non-Wiktionary words resolve via curated local fallback
  const localOnlyTerms = ["因果律", "モノリス", "連撃", "冷やり", "えっと"];
  for (const term of localOnlyTerms) {
    const res = await lookupWordDefinitions(term, {
      wordNetMap,
      fetchWiktionaryExtract: mockFetchExtract,
    });
    assert.equal(res.source, "curated", `${term} should resolve via curated fallback`);
    assert.ok(res.defs.length > 0 && res.defs[0].length > 0);
  }

  // 3) Complete offline (Wiktionary unreachable): all 8 + 諸刃 still resolve cleanly
  for (const term of [...localOnlyTerms, "明鏡止水", "縦横無尽", "背水之陣", "諸刃"]) {
    const offlineRes = await lookupWordDefinitions(term, {
      wordNetMap,
      fetchWiktionaryExtract: async () => null,
    });
    assert.equal(offlineRes.source, "curated", `${term} offline should degrade to curated`);
    assert.ok(offlineRes.defs.length > 0);
  }
});

test("generateMeaningQuiz generates 4-choice questions offline for curated and WordNet cards", async () => {
  const wordNetMap = loadLocalWordNetMap();
  const candidates = ["因果律", "モノリス", "明鏡止水", "縦横無尽", "疾風", "示唆"];
  for (const term of ["因果律", "疾風", "示唆"]) {
    const q = await generateMeaningQuiz(term, candidates, {
      wordNetMap,
      fetchWiktionaryExtract: async () => null,
    });
    assert.ok(q, `Expected 4-choice quiz for ${term}`);
    assert.equal(q.choices.length, 4);
    assert.equal(q.choices.filter((c) => c.isCorrect).length, 1);
  }
});
