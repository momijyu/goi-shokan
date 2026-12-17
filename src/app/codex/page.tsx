"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, HelpCircle, Lock, PackageOpen } from "lucide-react";
import { AttributeGuideBar } from "@/components/AttributeGuideBar";
import { DailyHighLowDialog } from "@/components/DailyHighLowDialog";
import { useSaveData } from "@/components/GameShell";
import {
  WordCard,
  WordCardDisplayToggle,
  type WordCardDisplayMode,
} from "@/components/WordCard";
import { WordDetailDialog } from "@/components/WordDetailDialog";
import {
  filterAndSortWords,
  WordFilterBar,
  type WordFilterState,
} from "@/components/WordFilterBar";
import {
  selectQuizTargets,
  WordQuizDialog,
} from "@/components/WordQuizDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS,
  getAchievementProgress,
} from "@/data/achievements";
import { RELIC_LIST } from "@/data/relics";
import { loadAllVocabPacks, VOCAB_PACK_DEFS } from "@/data/vocabPacks";
import { getWordMaster, THEME_PACKS } from "@/data/words";
import { hasDailyHighLowAvailable } from "@/lib/storage";
import {
  type EncounteredWordEntry,
  type OwnedWord,
  type WordMasterEntry,
} from "@/types/game";

export default function CodexPage() {
  const { save } = useSaveData();
  const [activeTab, setActiveTab] = useState("themes");
  const [vocabPools, setVocabPools] = useState<Record<string, WordMasterEntry[]>>({});
  const [vocabLoadDone, setVocabLoadDone] = useState(false);
  const [vocabStatusFilter, setVocabStatusFilter] = useState<
    "all" | "owned" | "unowned"
  >("all");
  const [vocabPageByPack, setVocabPageByPack] = useState<Record<string, number>>({});
  const [cardDisplayMode, setCardDisplayMode] =
    useState<WordCardDisplayMode>("meaning");
  const [quizTargets, setQuizTargets] = useState<WordMasterEntry[] | null>(null);
  const [dailyHighLowOpen, setDailyHighLowOpen] = useState(false);
  const [selectedWord, setSelectedWord] = useState<
    | (WordMasterEntry &
        Partial<Pick<OwnedWord, "obtainCount" | "firstSnippet">> &
        Partial<Pick<EncounteredWordEntry, "encounterCount">>)
    | null
  >(null);
  const [albumFilter, setAlbumFilter] = useState<WordFilterState>({
    search: "",
    attr: "all",
    rank: "all",
    skill: "all",
    learning: "all",
    sort: "rank_desc",
  });
  const [encounteredFilter, setEncounteredFilter] = useState<WordFilterState>({
    search: "",
    attr: "all",
    rank: "all",
    skill: "all",
    learning: "all",
    sort: "plus_desc",
  });

  const ownedList = Object.values(save.ownedWords);
  const urList = ownedList.filter((w) => w.rank === "UR");
  const unownedEncounteredList = Object.values(save.encounteredWords ?? {}).filter(
    (w) => !save.ownedWords[w.term]
  );
  const deckPoolSet = new Set(save.deckPoolTerms);
  const learningMap = save.wordLearningStatus ?? {};
  const filteredAlbum = filterAndSortWords(
    ownedList,
    albumFilter,
    deckPoolSet,
    save.aceTerm,
    learningMap
  );
  const filteredEncountered = filterAndSortWords(
    unownedEncounteredList,
    encounteredFilter,
    undefined,
    undefined,
    learningMap
  );

  const vocabLoading = activeTab === "vocab" && !vocabLoadDone;
  const learningCount = Object.values(learningMap).filter(
    (s) => s === "learning"
  ).length;
  const masteredCount = Object.values(learningMap).filter(
    (s) => s === "mastered"
  ).length;

  const handleLaunchQuiz = () => {
    const targets = selectQuizTargets(save.ownedWords, learningMap, 5);
    if (targets.length > 0) {
      setQuizTargets(targets);
    }
  };

  useEffect(() => {
    if (activeTab !== "vocab") return;
    if (Object.keys(vocabPools).length > 0) return;
    let cancelled = false;
    loadAllVocabPacks()
      .then((pools) => {
        if (!cancelled) {
          setVocabPools(pools);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setVocabLoadDone(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, vocabPools]);

  return (
    <div className="space-y-6">
      <section className="kaku-frame p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.22em] text-[#A89262]">
              ARCHIVE & TROPHIES
            </p>
            <h1 className="mt-1 font-serif text-2xl font-extrabold text-[#F7F3EA]">
              語彙図鑑 ＆ 実績
            </h1>
            <p className="mt-1 text-xs text-[#CFC8B8]">
              出会った言葉の意味を確かめ、「初見・覚える」に印をつけた語彙をクイズで習得できます（覚える中 {learningCount}語 ／ 習得済み {masteredCount}語）。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WordCardDisplayToggle
              value={cardDisplayMode}
              onChange={setCardDisplayMode}
            />
            <button
              type="button"
              onClick={() => setDailyHighLowOpen(true)}
              className={`inline-flex cursor-pointer items-center gap-1 border px-3 py-1.5 font-serif text-xs font-extrabold transition-colors ${
                hasDailyHighLowAvailable(save)
                  ? "border-[#D4AF37] bg-[#261E0E] text-[#F4D06F] hover:bg-[#3A2E14]"
                  : "border-[#3A332A] bg-[#141218] text-[#8E8678]"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>
                {hasDailyHighLowAvailable(save)
                  ? "デイリーハイ＆ロー"
                  : "ハイ＆ロー済"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleLaunchQuiz}
              className="game-btn-gold inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 font-serif text-xs font-extrabold"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>
                {learningCount > 0
                  ? `覚える語彙クイズ（${Math.min(5, learningCount)}問）`
                  : "意味クイズに挑戦"}
              </span>
            </button>
          </div>
        </div>
      </section>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-none border border-[#2E2822] bg-[#121016] p-1 group-data-horizontal/tabs:h-auto sm:flex sm:flex-wrap sm:justify-start">
          <TabsTrigger
            value="themes"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#E3B94E] sm:px-3 sm:text-xs"
          >
            テーマ別語彙図鑑
          </TabsTrigger>
          <TabsTrigger
            value="vocab"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#4E8E70] data-[state=active]:bg-[#14261E] data-[state=active]:text-[#7AC7A2] sm:px-3 sm:text-xs"
          >
            新出語彙
          </TabsTrigger>
          <TabsTrigger
            value="album"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#E3B94E] sm:px-3 sm:text-xs"
          >
            マイ語彙 ({ownedList.length})
          </TabsTrigger>
          <TabsTrigger
            value="ur"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#C44639] data-[state=active]:bg-[#291112] data-[state=active]:text-[#E05A47] sm:px-3 sm:text-xs"
          >
            異ラボ ({urList.length})
          </TabsTrigger>
          <TabsTrigger
            value="encountered"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#F4D06F] sm:px-3 sm:text-xs"
          >
            迷宮遭遇 ({unownedEncounteredList.length})
          </TabsTrigger>
          <TabsTrigger
            value="relics"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#E3B94E] sm:px-3 sm:text-xs"
          >
            遺物 ({save.discoveredRelics.length}/{RELIC_LIST.length})
          </TabsTrigger>
          <TabsTrigger
            value="achievements"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#E3B94E] sm:px-3 sm:text-xs"
          >
            実績 ({save.unlockedAchievements.length}/{ACHIEVEMENTS.length})
          </TabsTrigger>
        </TabsList>

        {/* Theme Packs */}
        <TabsContent value="themes" className="space-y-4">
          {THEME_PACKS.map((pack) => {
            const collectedCount = pack.terms.filter((t) =>
              Boolean(save.ownedWords[t])
            ).length;
            const pct = Math.round((collectedCount / pack.terms.length) * 100);
            return (
              <div
                key={pack.id}
                className="border border-[#2E2822] bg-[#121016] p-4 space-y-3"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-serif text-lg font-extrabold text-[#F7F3EA]">
                      {pack.name}
                    </h2>
                    <p className="text-xs text-[#A89F8E]">{pack.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="font-mono text-xs font-bold text-[#E3B94E]">
                      達成 {collectedCount} / {pack.terms.length}（{pct}%）
                    </div>
                    <Link
                      href={`/?mode=packs&pack=${pack.id}`}
                      className="inline-flex items-center gap-1 border border-[#8A7348] bg-[#261E0E] px-2.5 py-1 font-mono text-[11px] font-bold text-[#F4D06F] transition-colors hover:bg-[#3A2E14]"
                    >
                      <PackageOpen className="h-3.5 w-3.5" />
                      <span>このパックを引く</span>
                    </Link>
                  </div>
                </div>
                <div className="h-1.5 w-full bg-[#0B0A0E]">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full bg-[#D4AF37]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {pack.terms.map((term) => {
                    const owned = save.ownedWords[term];
                    const master = getWordMaster(term);
                    if (owned) {
                      return (
                        <WordCard
                          key={term}
                          word={owned}
                          compact
                          onClick={() => setSelectedWord(owned)}
                        />
                      );
                    }
                    return (
                      <div
                        key={term}
                        className="flex h-[118px] flex-col items-center justify-center border border-[#242028] bg-[#0B0A0E] p-2 text-center sm:h-[140px]"
                      >
                        <Lock className="mb-1 h-3.5 w-3.5 text-[#4A453C]" />
                        <span className="font-serif text-xs text-[#6B6459]">
                          {master?.term ?? "？？？"}
                        </span>
                        <span className="mt-1 font-mono text-[10px] text-[#4A453C]">
                          未発見
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </TabsContent>

        {/* New Vocabulary Expansion Packs (v1, v2...) */}
        <TabsContent value="vocab" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2E2822] bg-[#121016] px-3.5 py-2.5 text-xs text-[#CFC8B8]">
            <span>
              新出語彙パックの収録語彙図鑑です。未獲得のカードは「？？？」として秘匿されます。
            </span>
            <div className="flex items-center gap-1 font-mono text-[11px]">
              {(
                [
                  { id: "all", label: "すべて" },
                  { id: "owned", label: "発見済み" },
                  { id: "unowned", label: "未発見" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setVocabStatusFilter(opt.id);
                    setVocabPageByPack({});
                  }}
                  className={`cursor-pointer border px-2 py-1 transition-colors ${
                    vocabStatusFilter === opt.id
                      ? "border-[#7AC7A2] bg-[#14261E] font-bold text-[#7AC7A2]"
                      : "border-[#2E2822] bg-[#0B0A0E] text-[#968E7E] hover:text-[#ECE6D8]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {VOCAB_PACK_DEFS.map((vp) => {
            const entries = vocabPools[vp.id] ?? [];
            const totalCount =
              entries.length > 0 ? entries.length : vp.expectedWordCount;
            const collectedCount = entries.filter((e) =>
              Boolean(save.ownedWords[e.term])
            ).length;
            const masteredInPack = entries.filter(
              (e) => learningMap[e.term] === "mastered"
            ).length;
            const learningInPack = entries.filter(
              (e) => learningMap[e.term] === "learning"
            ).length;
            const pct =
              totalCount > 0 ? Math.round((collectedCount / totalCount) * 100) : 0;
            const masteredPct =
              totalCount > 0 ? Math.round((masteredInPack / totalCount) * 100) : 0;

            const filteredEntries = entries.filter((e) => {
              const isOwned = Boolean(save.ownedWords[e.term]);
              if (vocabStatusFilter === "owned") return isOwned;
              if (vocabStatusFilter === "unowned") return !isOwned;
              return true;
            });

            const pageSize = 50;
            const totalPages = Math.max(
              1,
              Math.ceil(filteredEntries.length / pageSize)
            );
            const currentPage = Math.min(
              vocabPageByPack[vp.id] ?? 0,
              totalPages - 1
            );
            const pageEntries = filteredEntries.slice(
              currentPage * pageSize,
              (currentPage + 1) * pageSize
            );

            return (
              <div
                key={vp.id}
                className="space-y-3 border border-[#2E2822] bg-[#121016] p-4"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-serif text-lg font-extrabold text-[#F7F3EA]">
                      {vp.name}
                    </h2>
                    <p className="text-xs text-[#A89F8E]">{vp.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold">
                      <span className="text-[#7AC7A2]">
                        {vocabLoading && entries.length === 0
                          ? `読込中... / ${totalCount}`
                          : `発見 ${collectedCount} / ${totalCount}（${pct}%）`}
                      </span>
                      {entries.length > 0 && (
                        <span className="border border-[#5A4722] bg-[#1E170A] px-1.5 py-0.5 text-[10.5px] text-[#F4D06F]">
                          ★ 習得 {masteredInPack}語
                          {learningInPack > 0 ? ` / 覚える ${learningInPack}` : ""}
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/?mode=packs&pack=${vp.id}`}
                      className="inline-flex items-center gap-1 border border-[#4E8E70] bg-[#14261E] px-2.5 py-1 font-mono text-[11px] font-bold text-[#7AC7A2] transition-colors hover:bg-[#1C382B]"
                    >
                      <PackageOpen className="h-3.5 w-3.5" />
                      <span>このパックを引く</span>
                    </Link>
                  </div>
                </div>

                <div className="relative h-1.5 w-full bg-[#0B0A0E]">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full bg-[#7AC7A2]/60"
                  />
                  {masteredPct > 0 && (
                    <div
                      style={{ width: `${masteredPct}%` }}
                      className="absolute top-0 left-0 h-full bg-[#F4D06F]"
                    />
                  )}
                </div>

                {vocabLoading && entries.length === 0 ? (
                  <div className="border border-[#242028] bg-[#0B0A0E] p-6 text-center font-mono text-xs text-[#8E8678]">
                    新出語彙パックデータを読み込み中...
                  </div>
                ) : filteredEntries.length === 0 ? (
                  <div className="border border-[#242028] bg-[#0B0A0E] p-6 text-center text-xs text-[#8E8678]">
                    該当するカードはありません。
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8">
                      {pageEntries.map((entry, idx) => {
                        const owned = save.ownedWords[entry.term];
                        const numberLabel = `#${String(
                          currentPage * pageSize + idx + 1
                        ).padStart(3, "0")}`;
                        if (owned) {
                          return (
                            <WordCard
                              key={entry.term}
                              word={owned}
                              compact
                              onClick={() => setSelectedWord(owned)}
                            />
                          );
                        }
                        return (
                          <div
                            key={`${vp.id}_${entry.term}`}
                            className="flex h-[118px] flex-col items-center justify-center border border-[#242028] bg-[#0B0A0E] p-2 text-center sm:h-[140px]"
                          >
                            <Lock className="mb-1 h-3.5 w-3.5 text-[#4A453C]" />
                            <span className="font-serif text-xs text-[#6B6459]">
                              ？？？
                            </span>
                            <span className="mt-1 font-mono text-[10px] text-[#4A453C]">
                              {vocabStatusFilter === "all" ? numberLabel : "未発見"}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {totalPages > 1 && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 font-mono text-xs">
                        {Array.from({ length: totalPages }, (_, pageIdx) => {
                          const startNum = pageIdx * pageSize + 1;
                          const endNum = Math.min(
                            (pageIdx + 1) * pageSize,
                            filteredEntries.length
                          );
                          const active = pageIdx === currentPage;
                          return (
                            <button
                              key={pageIdx}
                              type="button"
                              onClick={() =>
                                setVocabPageByPack((prev) => ({
                                  ...prev,
                                  [vp.id]: pageIdx,
                                }))
                              }
                              className={`cursor-pointer border px-2.5 py-1 transition-colors ${
                                active
                                  ? "border-[#7AC7A2] bg-[#14261E] font-bold text-[#7AC7A2]"
                                  : "border-[#2E2822] bg-[#0B0A0E] text-[#8E8678] hover:text-[#ECE6D8]"
                              }`}
                            >
                              {startNum}〜{endNum}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </TabsContent>

        {/* My Album with Sort & Skill Filter */}
        <TabsContent value="album" className="space-y-4">
          <AttributeGuideBar />
          <WordFilterBar
            value={albumFilter}
            onChange={setAlbumFilter}
            showLearningFilter
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
            {filteredAlbum.map((w) => (
              <WordCard
                key={w.term}
                word={w}
                displayMode={cardDisplayMode}
                learningStatus={learningMap[w.term]}
                inDeck={deckPoolSet.has(w.term)}
                isAce={save.aceTerm === w.term}
                onClick={() => setSelectedWord(w)}
              />
            ))}
          </div>
        </TabsContent>

        {/* UR Lab */}
        <TabsContent value="ur">
          {urList.length === 0 ? (
            <div className="border border-[#2E2822] bg-[#121016] p-8 text-center text-xs text-[#968E7E]">
              まだ未知語『異』は観測されていません。新語や独自の造語を含んだ文章を採掘してみてください。
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
              {urList.map((w) => (
                <WordCard
                  key={w.term}
                  word={w}
                  displayMode={cardDisplayMode}
                  learningStatus={learningMap[w.term]}
                  badgeText="未知語"
                  onClick={() => setSelectedWord(w)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Unowned Encountered Words in Dungeon */}
        <TabsContent value="encountered" className="space-y-4">
          <div className="border border-[#2E2822] bg-[#121016] px-3.5 py-2.5 text-xs text-[#CFC8B8]">
            混沌の無作為迷宮・一文即興の迷宮・道中のお試し枠などで出会った、まだマイ語彙に未所持の語彙一覧です。カードをクリックすると WordNet 辞書定義や詳細を確認できます。
          </div>
          {unownedEncounteredList.length === 0 ? (
            <div className="border border-[#2E2822] bg-[#121016] p-8 text-center text-xs text-[#968E7E]">
              まだ未所持の迷宮遭遇語彙はありません。「混沌の無作為迷宮」や通常迷宮のお試し報酬で未知の言葉に出会うと、ここに自動で記録されます。
            </div>
          ) : (
            <>
              <AttributeGuideBar />
              <WordFilterBar
                value={encounteredFilter}
                onChange={setEncounteredFilter}
                showLearningFilter
                plusDescLabel="遭遇回数が多い順"
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
                {filteredEncountered.map((w) => (
                  <WordCard
                    key={w.term}
                    word={w}
                    displayMode={cardDisplayMode}
                    learningStatus={learningMap[w.term]}
                    badgeText={`未所持・遭遇 ${w.encounterCount}回`}
                    onClick={() => setSelectedWord(w)}
                  />
                ))}
              </div>
            </>
          )}
        </TabsContent>

        {/* Relics */}
        <TabsContent value="relics">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {RELIC_LIST.map((r) => {
              const unlocked = save.discoveredRelics.includes(r.id);
              return (
                <div
                  key={r.id}
                  className={`border p-3.5 ${
                    unlocked
                      ? "border-[#8A7348] bg-[#16131C]"
                      : "border-[#242028] bg-[#0E0C12] opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-sm font-bold text-[#E3B94E]">
                      {unlocked ? r.name : "？？？"}
                    </span>
                    <span className="border border-[#3A332A] px-1.5 py-0.5 font-mono text-[10px] text-[#A89F8E]">
                      {r.rankLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#DCD4C2]">
                    {unlocked ? r.description : "迷宮内で獲得すると解放されます。"}
                  </p>
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* Achievements */}
        <TabsContent value="achievements" className="space-y-6">
          {ACHIEVEMENT_CATEGORIES.map((cat) => {
            const catItems = ACHIEVEMENTS.filter((a) => a.category === cat.id);
            const catUnlocked = catItems.filter((a) =>
              save.unlockedAchievements.includes(a.id)
            ).length;
            return (
              <section key={cat.id} className="space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#2E2822] pb-2">
                  <div>
                    <h2 className="font-serif text-base font-extrabold text-[#F2ECE0]">
                      {cat.label}
                    </h2>
                    <p className="text-[11px] text-[#968E7E]">{cat.description}</p>
                  </div>
                  <span className="border border-[#3A332A] bg-[#121016] px-2 py-0.5 font-mono text-xs text-[#E3B94E]">
                    {catUnlocked} / {catItems.length}
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {catItems.map((a) => {
                    const unlocked = save.unlockedAchievements.includes(a.id);
                    const progress = getAchievementProgress(a.id, save);
                    const pct = progress
                      ? Math.min(100, Math.round((progress.current / progress.target) * 100))
                      : unlocked
                        ? 100
                        : 0;
                    return (
                      <div
                        key={a.id}
                        className={`flex items-start gap-3 border p-3.5 ${
                          unlocked
                            ? "border-[#D4AF37] bg-[#1A1610]"
                            : "border-[#242028] bg-[#100E14] opacity-75"
                        }`}
                      >
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center border font-serif text-lg font-extrabold ${
                            unlocked
                              ? "border-[#D4AF37] bg-[#261E0E] text-[#E3B94E]"
                              : "border-[#3A332A] bg-[#0B0A0E] text-[#565047]"
                          }`}
                        >
                          {a.badgeKanji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate font-serif text-sm font-bold text-[#F2ECE0]">
                              {a.title}
                            </h3>
                            {unlocked && (
                              <span className="shrink-0 font-mono text-[10px] font-bold text-[#E3B94E]">
                                達成
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-snug text-[#A89F8E]">
                            {a.description}
                          </p>
                          {progress && (
                            <div className="mt-2 space-y-1">
                              <div className="flex justify-between font-mono text-[10px] text-[#968E7E]">
                                <span>進捗</span>
                                <span className={unlocked ? "text-[#E3B94E]" : ""}>
                                  {progress.current} / {progress.target}
                                  {progress.unit}
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-[#0B0A0E]">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={`h-full transition-all duration-300 ${
                                    unlocked ? "bg-[#D4AF37]" : "bg-[#6E5C3A]"
                                  }`}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </TabsContent>
      </Tabs>

      <WordDetailDialog
        word={selectedWord}
        isUnownedEncounter={Boolean(selectedWord && !save.ownedWords[selectedWord.term])}
        open={Boolean(selectedWord)}
        onOpenChange={(open) => !open && setSelectedWord(null)}
      />

      <WordQuizDialog
        open={Boolean(quizTargets)}
        onOpenChange={(open) => !open && setQuizTargets(null)}
        title={
          learningCount > 0
            ? "覚えるリストの意味クイズ"
            : "語彙の意味クイズ（5問チャレンジ）"
        }
        targets={quizTargets ?? []}
        candidateTerms={Object.keys(save.ownedWords)}
      />
      <DailyHighLowDialog
        open={dailyHighLowOpen}
        onOpenChange={setDailyHighLowOpen}
      />
    </div>
  );
}
