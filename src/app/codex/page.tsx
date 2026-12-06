"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, PackageOpen } from "lucide-react";
import { AttributeGuideBar } from "@/components/AttributeGuideBar";
import { useSaveData } from "@/components/GameShell";
import { WordCard } from "@/components/WordCard";
import { WordDetailDialog } from "@/components/WordDetailDialog";
import {
  filterAndSortWords,
  WordFilterBar,
  type WordFilterState,
} from "@/components/WordFilterBar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS,
  getAchievementProgress,
} from "@/data/achievements";
import { RELIC_LIST } from "@/data/relics";
import { getWordMaster, THEME_PACKS } from "@/data/words";
import {
  type EncounteredWordEntry,
  type OwnedWord,
  type WordMasterEntry,
} from "@/types/game";

export default function CodexPage() {
  const { save } = useSaveData();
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
    sort: "rank_desc",
  });
  const [encounteredFilter, setEncounteredFilter] = useState<WordFilterState>({
    search: "",
    attr: "all",
    rank: "all",
    skill: "all",
    sort: "plus_desc",
  });

  const ownedList = Object.values(save.ownedWords);
  const urList = ownedList.filter((w) => w.rank === "UR");
  const unownedEncounteredList = Object.values(save.encounteredWords ?? {}).filter(
    (w) => !save.ownedWords[w.term]
  );
  const deckPoolSet = new Set(save.deckPoolTerms);
  const filteredAlbum = filterAndSortWords(
    ownedList,
    albumFilter,
    deckPoolSet,
    save.aceTerm
  );
  const filteredEncountered = filterAndSortWords(
    unownedEncounteredList,
    encounteredFilter
  );

  return (
    <div className="space-y-6">
      <section className="kaku-frame p-4 sm:p-5">
        <p className="font-mono text-[11px] tracking-[0.22em] text-[#A89262]">
          ARCHIVE & TROPHIES
        </p>
        <h1 className="mt-1 font-serif text-2xl font-extrabold text-[#F7F3EA]">
          語彙図鑑 ＆ 実績
        </h1>
        <p className="mt-1 text-xs text-[#CFC8B8]">
          テーマ別厳選パックのコンプリートと、未知語『異』・遺物・実績の収集記録。
        </p>
      </section>

      <Tabs defaultValue="themes" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-none border border-[#2E2822] bg-[#121016] p-1 group-data-horizontal/tabs:h-auto sm:flex sm:flex-wrap sm:justify-start">
          <TabsTrigger
            value="themes"
            className="min-h-[34px] rounded-none border border-transparent px-2 py-1.5 font-serif text-[11px] data-[state=active]:border-[#8A7348] data-[state=active]:bg-[#261E0E] data-[state=active]:text-[#E3B94E] sm:px-3 sm:text-xs"
          >
            テーマ別語彙図鑑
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

        {/* My Album with Sort & Skill Filter */}
        <TabsContent value="album" className="space-y-4">
          <AttributeGuideBar />
          <WordFilterBar value={albumFilter} onChange={setAlbumFilter} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
            {filteredAlbum.map((w) => (
              <WordCard
                key={w.term}
                word={w}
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
                plusDescLabel="遭遇回数が多い順"
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
                {filteredEncountered.map((w) => (
                  <WordCard
                    key={w.term}
                    word={w}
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
    </div>
  );
}
