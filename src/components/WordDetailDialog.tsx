"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Shield,
  Sparkles,
  Sword,
} from "lucide-react";
import { useSaveData } from "@/components/GameShell";
import { MeaningQuizRunner } from "@/components/WordQuizDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  setWordLearningStatusInSave,
  WORD_QUIZ_FIRST_MASTERY_POINTS,
} from "@/lib/storage";
import {
  lookupWordDefinitions,
  type WordDefinitionLookupResult,
} from "@/lib/wordDefinitions";
import {
  ATTR_META,
  getEffectiveStats,
  RANK_META,
  SKILL_META,
  type EncounteredWordEntry,
  type OwnedWord,
  type WordMasterEntry,
} from "@/types/game";

interface WordDetailDialogProps {
  word:
    | (WordMasterEntry &
        Partial<Pick<OwnedWord, "obtainCount" | "firstSnippet">> &
        Partial<Pick<EncounteredWordEntry, "encounterCount">>)
    | null;
  plusLevel?: number;
  isUnownedEncounter?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionButton?: React.ReactNode;
}

export function WordDetailDialog({
  word,
  plusLevel = 0,
  isUnownedEncounter = false,
  open,
  onOpenChange,
  actionButton,
}: WordDetailDialogProps) {
  const { save, setSave } = useSaveData();
  const [defLookup, setDefLookup] = useState<{
    term: string;
    result: WordDefinitionLookupResult;
  } | null>(null);
  const [quizTerm, setQuizTerm] = useState<string | null>(null);
  const targetTerm = open && word ? word.term : null;

  useEffect(() => {
    if (!targetTerm) return;
    let cancelled = false;
    lookupWordDefinitions(targetTerm).then((result) => {
      if (!cancelled) {
        setDefLookup({ term: targetTerm, result });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetTerm]);

  if (!word) return null;

  const rankMeta = RANK_META[word.rank];
  const attrMeta = ATTR_META[word.attribute];
  const skillMeta = SKILL_META[word.skillType];
  const stats = getEffectiveStats(word, plusLevel);
  const isLoadingDefs = defLookup?.term !== word.term;
  const defs = defLookup?.term === word.term ? defLookup.result.defs : [];
  const defSource = defLookup?.term === word.term ? defLookup.result.source : null;
  const learningStatus = save.wordLearningStatus?.[word.term];
  const isQuizActive = open && quizTerm === word.term;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuizTerm(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none border border-[#8A7348] bg-[#121016] text-[#ECE6D8] sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span
              style={{
                color: rankMeta.color,
                backgroundColor: rankMeta.bg,
                borderColor: rankMeta.border,
              }}
              className="inline-flex h-7 w-7 items-center justify-center border font-serif text-sm font-extrabold"
            >
              {rankMeta.kanji}
            </span>
            <DialogTitle className="font-serif text-2xl font-extrabold tracking-wide text-[#F2ECE0]">
              {word.term}
            </DialogTitle>
            {stats.plusLevel > 0 && (
              <span className="border border-[#8A7348] bg-[#261E0E] px-1.5 py-0.5 font-mono text-xs font-bold text-[#E3B94E]">
                +{stats.plusLevel}
              </span>
            )}
            {isUnownedEncounter && (
              <span className="border border-[#5A4722] bg-[#1E170A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F4D06F]">
                未所持・迷宮遭遇
              </span>
            )}
          </div>
          <p className="font-sans text-xs text-[#A89F8E]">
            読み：{word.reading} ／ ランク：{rankMeta.label}（{rankMeta.kanji}） ／ 属性：
            <span style={{ color: attrMeta.color }} className="font-bold">
              {attrMeta.label}（{attrMeta.roleHint}）
            </span>
            {typeof word.obtainCount === "number" && (
              <span> ／ 発見回数：{word.obtainCount}回</span>
            )}
            {typeof word.encounterCount === "number" && (
              <span> ／ 迷宮遭遇：{word.encounterCount}回</span>
            )}
          </p>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          {/* Primary Focus: Word Meaning & Learning Actions */}
          {isQuizActive ? (
            <MeaningQuizRunner
              key={word.term}
              targets={[word]}
              candidateTerms={Object.keys(save.ownedWords)}
              onClose={() => setQuizTerm(null)}
            />
          ) : (
            <div className="space-y-2.5 border border-[#8A7348]/70 bg-[#141219] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F4D06F]">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>言葉の意味</span>
                </span>
                <a
                  href={`https://ja.wiktionary.org/wiki/${encodeURIComponent(word.term)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border border-[#3A332A] bg-[#0B0A0E] px-2 py-0.5 font-mono text-[10px] text-[#CFC8B8] hover:border-[#8A7348] hover:text-[#E3B94E]"
                >
                  <span>Wiktionaryで調べる</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              {isLoadingDefs ? (
                <p className="text-[11px] text-[#8E8678]">語釈を読み込み中…</p>
              ) : defs.length > 0 ? (
                <div className="space-y-1.5">
                  <ul className="space-y-1.5 text-[13px] leading-relaxed text-[#F2ECE0]">
                    {defs.map((d, i) => (
                      <li key={i}>
                        <span className="mr-1.5 font-mono text-[11px] text-[#A89262]">
                          {i + 1}.
                        </span>
                        {d}
                      </li>
                    ))}
                  </ul>
                  {(defSource === "wordnet" ||
                    defSource === "derived" ||
                    defSource === "wiktionary" ||
                    defSource === "curated") && (
                    <p className="flex flex-wrap items-center justify-between gap-2 pt-0.5 font-mono text-[10px] text-[#7D7568]">
                      <span>
                        {defSource === "wordnet" ? (
                          "出典：日本語WordNet (NICT)"
                        ) : defSource === "derived" ? (
                          "出典：日本語WordNet (NICT) 語幹参照"
                        ) : defSource === "curated" ? (
                          "出典：語彙召喚 収録語釈"
                        ) : (
                          <>
                            出典：
                            <a
                              href={`https://ja.wiktionary.org/wiki/${encodeURIComponent(word.term)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-[#E3B94E]"
                            >
                              日本語版Wiktionary
                            </a>
                            （一部抜粋・整形 /{" "}
                            <a
                              href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-[#E3B94E]"
                            >
                              CC BY-SA 4.0
                            </a>
                            ）
                          </>
                        )}
                      </span>
                      <a
                        href="/THIRD_PARTY_NOTICES.txt"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#E3B94E]"
                      >
                        権利表記・免責
                      </a>
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[#8E8678]">
                  収録語釈が見つかりませんでした。上のリンクからWeb辞典で確認できます。
                </p>
              )}

              {/* Learning Status + 4-Choice Meaning Quiz */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                {learningStatus === "mastered" ? (
                  <span className="inline-flex items-center gap-1 border border-[#3C7D60] bg-[#142D22] px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#7AC7A2]">
                    <Sparkles className="h-3 w-3" />
                    <span>★ 習得済み</span>
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSave(
                          setWordLearningStatusInSave(
                            save,
                            word.term,
                            learningStatus === "known" ? null : "known"
                          )
                        )
                      }
                      className={`cursor-pointer border px-2 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                        learningStatus === "known"
                          ? "border-[#5D8C78] bg-[#172A22] text-[#9DE2C1]"
                          : "border-[#3A332A] bg-[#0B0A0E] text-[#CFC8B8] hover:border-[#6B6254]"
                      }`}
                    >
                      {learningStatus === "known" ? "✓ 知ってた" : "知ってた"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSave(
                          setWordLearningStatusInSave(
                            save,
                            word.term,
                            learningStatus === "learning" ? null : "learning"
                          )
                        )
                      }
                      className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                        learningStatus === "learning"
                          ? "border-[#D4AF37] bg-[#2D230E] text-[#F4D06F]"
                          : "border-[#3A332A] bg-[#0B0A0E] text-[#CFC8B8] hover:border-[#D4AF37] hover:text-[#F4D06F]"
                      }`}
                    >
                      <Lightbulb className="h-3 w-3" />
                      <span>
                        {learningStatus === "learning" ? "✓ 覚える" : "初見・覚える"}
                      </span>
                    </button>
                  </div>
                )}

                {defs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuizTerm(word.term)}
                    className="inline-flex cursor-pointer items-center gap-1 border border-[#8A7348] bg-[#261E0E] px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#F4D06F] transition-colors hover:bg-[#3A2E14]"
                  >
                    <HelpCircle className="h-3 w-3" />
                    <span>
                      {learningStatus === "mastered"
                        ? "意味クイズで復習"
                        : `意味クイズ（+${WORD_QUIZ_FIRST_MASTERY_POINTS}pt）`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {word.firstSnippet && (
            <div className="border-l-2 border-[#8A7348] bg-[#0B0A0E] px-3 py-2 text-xs text-[#A89F8E]">
              <span className="block font-mono text-[10px] text-[#8A7348]">
                初発見の文脈
              </span>
              <span className="mt-0.5 block italic text-[#DCD4C2]">
                「{word.firstSnippet}」
              </span>
            </div>
          )}

          {/* Secondary Info: Battle Stats & Skill Effect */}
          <div className="space-y-2 border border-[#2A241E] bg-[#0E0D12] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#A89262]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>バトル時の能力・スキル</span>
              </span>
              <span
                style={{ color: skillMeta.color }}
                className="border border-[#3A332A] bg-[#0B0A0E] px-2 py-0.5 font-mono text-[10px] font-bold"
              >
                {skillMeta.shortTag}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 border border-[#2E2822] bg-[#0B0A0E] p-2.5 font-mono">
              <div>
                <span className="block text-[10px] text-[#8E8678]">コスト</span>
                <span className="text-base font-bold text-[#ECE6D8]">{word.cost}</span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E8678]">基礎攻撃</span>
                <span className="inline-flex items-center gap-1 text-base font-bold text-[#F07167]">
                  <Sword className="h-3.5 w-3.5" />
                  {stats.atk}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E8678]">基礎防御</span>
                <span className="inline-flex items-center gap-1 text-base font-bold text-[#69A3D9]">
                  <Shield className="h-3.5 w-3.5" />
                  {stats.def}
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#CFC8B8]">{word.skillDesc}</p>
            <div className="text-[11px] text-[#A89F8E]">
              <span style={{ color: attrMeta.color }} className="font-bold">
                [{attrMeta.label}特性]
              </span>{" "}
              {attrMeta.battleEffect}
            </div>
          </div>

          {actionButton && <div className="pt-1">{actionButton}</div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
