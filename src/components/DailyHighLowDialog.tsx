"use client";

import { useEffect, useState } from "react";
import { Check, Flame, HelpCircle, ShieldCheck, Sparkles, Trophy, X } from "lucide-react";
import { useSaveData } from "@/components/GameShell";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WORD_MASTER_LIST } from "@/data/words";
import { getTodayJstDateKey } from "@/lib/bignum";
import {
  calcDailyHighLowMissReward,
  calcDailyHighLowReward,
  cashOutDailyHighLowInSave,
  getTodayDailyHighLowState,
  resolveDailyHighLowAnswerInSave,
  setDailyHighLowCurrentTermInSave,
} from "@/lib/storage";
import {
  generateMeaningQuiz,
  type MeaningQuizQuestion,
} from "@/lib/wordDefinitions";
import { RANK_META, type WordMasterEntry } from "@/types/game";

interface DailyHighLowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getEligibleHighLowPool(
  ownedWords: Record<string, WordMasterEntry>,
  usedTerms: string[]
): WordMasterEntry[] {
  const usedSet = new Set(usedTerms);
  const byTerm = new Map<string, WordMasterEntry>();
  for (const w of WORD_MASTER_LIST) {
    if (w.rank !== "F" && !usedSet.has(w.term)) {
      byTerm.set(w.term, w);
    }
  }
  for (const w of Object.values(ownedWords)) {
    if (w.rank !== "F" && !usedSet.has(w.term) && !byTerm.has(w.term)) {
      byTerm.set(w.term, w);
    }
  }
  return Array.from(byTerm.values());
}

function pickRandomEntry(pool: WordMasterEntry[]): WordMasterEntry | null {
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function DailyHighLowDialog({
  open,
  onOpenChange,
}: DailyHighLowDialogProps) {
  const { save, setSave } = useSaveData();
  const todayKey = getTodayJstDateKey();
  const dailyState = getTodayDailyHighLowState(save, todayKey);

  const [quizState, setQuizState] = useState<{
    term: string;
    question: MeaningQuizQuestion | null;
  } | null>(null);
  const [lastCorrectInfo, setLastCorrectInfo] = useState<{
    term: string;
    reading: string;
    meaning: string;
  } | null>(null);
  const [lastMissInfo, setLastMissInfo] = useState<{
    term: string;
    reading: string;
    chosenText: string;
    correctText: string;
  } | null>(null);

  const wordLookupMap = (() => {
    const map = new Map<string, WordMasterEntry>();
    for (const w of WORD_MASTER_LIST) map.set(w.term, w);
    for (const w of Object.values(save.ownedWords)) {
      if (!map.has(w.term)) map.set(w.term, w);
    }
    return map;
  })();

  const candidateTerms = Array.from(wordLookupMap.keys());
  const currentTerm = dailyState.currentTerm;
  const shouldAutoStartFirstQuestion =
    open &&
    dailyState.status === "in_progress" &&
    dailyState.streak === 0 &&
    !currentTerm;

  const advanceToNextQuestion = () => {
    const pool = getEligibleHighLowPool(save.ownedWords, dailyState.usedTerms);
    const picked = pickRandomEntry(pool);
    if (!picked) {
      const finished = cashOutDailyHighLowInSave(save, todayKey, true);
      setSave(finished.next);
      return;
    }
    setLastCorrectInfo(null);
    setQuizState(null);
    setSave(setDailyHighLowCurrentTermInSave(save, picked.term, todayKey));
  };

  useEffect(() => {
    if (!shouldAutoStartFirstQuestion) return;
    const pool = getEligibleHighLowPool(save.ownedWords, dailyState.usedTerms);
    const picked = pickRandomEntry(pool);
    if (picked) {
      setSave(setDailyHighLowCurrentTermInSave(save, picked.term, todayKey));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoStartFirstQuestion]);

  useEffect(() => {
    if (!open || dailyState.status !== "in_progress" || !currentTerm) return;
    let cancelled = false;
    generateMeaningQuiz(currentTerm, candidateTerms).then((question) => {
      if (cancelled) return;
      if (!question) {
        // Skip unresolvable words cleanly without penalizing streak
        const nextUsed = dailyState.usedTerms.includes(currentTerm)
          ? dailyState.usedTerms
          : [...dailyState.usedTerms, currentTerm];
        const fallbackPool = getEligibleHighLowPool(save.ownedWords, nextUsed);
        const retryPick = pickRandomEntry(fallbackPool);
        if (!retryPick) {
          if (dailyState.streak >= 1) {
            setSave(cashOutDailyHighLowInSave(save, todayKey, true).next);
          }
          return;
        }
        setSave({
          ...save,
          dailyHighLow: {
            ...dailyState,
            usedTerms: nextUsed,
            currentTerm: retryPick.term,
          },
        });
        return;
      }
      setQuizState({ term: currentTerm, question });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dailyState.status, currentTerm]);

  const currentEntry = currentTerm ? wordLookupMap.get(currentTerm) ?? null : null;
  const activeQuestion =
    currentTerm && quizState?.term === currentTerm ? quizState.question : null;
  const isLoadingQuestion = Boolean(currentTerm) && !activeQuestion;

  const pendingReward = calcDailyHighLowReward(dailyState.streak);
  const nextWinReward = calcDailyHighLowReward(dailyState.streak + 1);
  const missRewardNow = calcDailyHighLowMissReward(dailyState.streak);

  const handleSelectChoice = (idx: number) => {
    if (!currentTerm || !activeQuestion || dailyState.status !== "in_progress") return;
    const chosen = activeQuestion.choices[idx];
    if (!chosen) return;
    const correctChoice = activeQuestion.choices.find((c) => c.isCorrect);
    const isCorrect = Boolean(chosen.isCorrect);
    const res = resolveDailyHighLowAnswerInSave(
      save,
      currentTerm,
      isCorrect,
      todayKey
    );
    setSave(res.next);

    if (isCorrect) {
      setLastCorrectInfo({
        term: currentTerm,
        reading: currentEntry?.reading ?? "",
        meaning: correctChoice?.text ?? chosen.text,
      });
      setLastMissInfo(null);
      setQuizState(null);
    } else {
      setLastCorrectInfo(null);
      setLastMissInfo({
        term: currentTerm,
        reading: currentEntry?.reading ?? "",
        chosenText: chosen.text,
        correctText: correctChoice?.text ?? "",
      });
      setQuizState(null);
    }
  };

  const handleCashOut = () => {
    const res = cashOutDailyHighLowInSave(save, todayKey, false);
    setSave(res.next);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuizState(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none border border-[#8A7348] bg-[#121016] text-[#ECE6D8] sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#F4D06F]" />
            <DialogTitle className="font-serif text-xl font-extrabold text-[#F7F3EA]">
              デイリー語彙ハイ＆ロー
            </DialogTitle>
            <span className="border border-[#5A4722] bg-[#1E170A] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4D06F]">
              1日1回限定
            </span>
          </div>
          <p className="text-xs text-[#A89F8E]">
            意味の4択に連続正解するほど報酬増加（
            <span className="font-mono text-[#F4D06F]">150 + 連勝×10 pt</span>
            ）。降りれば全額確定、途中で外れるとその時点の半額持ち帰り！
          </p>
        </DialogHeader>

        {/* Live Stake Summary */}
        <div className="grid grid-cols-3 gap-2 border border-[#2E2822] bg-[#0B0A0E] p-2.5 text-center font-mono">
          <div>
            <span className="block text-[10px] text-[#8E8678]">現在の連勝</span>
            <strong className="text-base text-[#F4D06F]">
              {dailyState.streak}勝
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-[#8E8678]">確定できる結晶</span>
            <strong className="text-base text-[#7AC7A2]">
              {pendingReward > 0 ? `${pendingReward} pt` : "0 pt"}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-[#8E8678]">誤答時の半額</span>
            <strong className="text-base text-[#E05A47]">
              {missRewardNow} pt
            </strong>
          </div>
        </div>

        {/* Finished states (cashed_out / busted / exhausted) */}
        {dailyState.status !== "in_progress" ? (
          <div className="space-y-3 border border-[#3A332A] bg-[#141219] p-4 text-center">
            <div className="inline-flex items-center gap-1.5 border border-[#5A4722] bg-[#261E0E] px-3 py-1 font-mono text-xs font-bold text-[#F4D06F]">
              {dailyState.status === "busted" ? (
                <X className="h-3.5 w-3.5 text-[#E05A47]" />
              ) : (
                <Trophy className="h-3.5 w-3.5 text-[#F4D06F]" />
              )}
              <span>
                {dailyState.status === "busted"
                  ? "チャレンジ終了（不正解）"
                  : dailyState.status === "exhausted"
                    ? "全語彙制覇！完全勝利"
                    : "結晶を受け取りました！"}
              </span>
            </div>

            {lastMissInfo && (
              <div className="space-y-1.5 border border-[#5C3530] bg-[#1E1012] p-3 text-left text-xs">
                <p className="font-bold text-[#FFABA0]">
                  出題：「{lastMissInfo.term}」
                  {lastMissInfo.reading ? `（${lastMissInfo.reading}）` : ""}
                </p>
                <p className="text-[#A89F8E]">あなたの回答：{lastMissInfo.chosenText}</p>
                <p className="font-bold text-[#9DE2C1]">
                  正しい意味：{lastMissInfo.correctText}
                </p>
              </div>
            )}

            <div>
              <p className="font-mono text-xs text-[#A89F8E]">
                本日の記録：{dailyState.streak}連勝
              </p>
              <p className="mt-1 font-serif text-2xl font-extrabold text-[#7AC7A2]">
                獲得結晶 +{dailyState.awardedPoints} pt
              </p>
            </div>

            <p className="font-mono text-[11px] text-[#8E8678]">
              デイリーハイ＆ローは日本時間 0:00 にリセットされます。
            </p>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="game-btn-gold cursor-pointer px-6 py-2 font-serif text-xs font-extrabold"
            >
              閉じる
            </button>
          </div>
        ) : !currentTerm && dailyState.streak >= 1 ? (
          /* Decision Checkpoint: Cash out vs Continue High & Low */
          <div className="space-y-4 border border-[#8A7348] bg-[#141219] p-4">
            <div className="space-y-1.5 text-center">
              <div className="inline-flex items-center gap-1.5 border border-[#3C7D60] bg-[#142D22] px-3 py-1 font-mono text-xs font-bold text-[#7AC7A2]">
                <Check className="h-3.5 w-3.5" />
                <span>{dailyState.streak}問連続正解！</span>
              </div>
              {lastCorrectInfo && (
                <div className="mt-2 border border-[#2E2822] bg-[#0B0A0E] p-2.5 text-left text-xs">
                  <p className="font-bold text-[#F7F3EA]">
                    {lastCorrectInfo.term}
                    {lastCorrectInfo.reading ? `（${lastCorrectInfo.reading}）` : ""}
                  </p>
                  <p className="mt-0.5 text-[#CFC8B8]">{lastCorrectInfo.meaning}</p>
                </div>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCashOut}
                className="flex cursor-pointer flex-col items-center justify-center gap-1 border border-[#D4AF37] bg-[#261E0E] px-3 py-3 text-center transition-colors hover:bg-[#3A2E14]"
              >
                <span className="inline-flex items-center gap-1.5 font-serif text-sm font-extrabold text-[#F4D06F]">
                  <ShieldCheck className="h-4 w-4" />
                  ここで降りて確定
                </span>
                <span className="font-mono text-xs font-bold text-[#7AC7A2]">
                  +{pendingReward} pt を安全に獲得
                </span>
              </button>

              <button
                type="button"
                onClick={advanceToNextQuestion}
                className="flex cursor-pointer flex-col items-center justify-center gap-1 border border-[#C44639] bg-[#26100E] px-3 py-3 text-center transition-colors hover:bg-[#381613]"
              >
                <span className="inline-flex items-center gap-1.5 font-serif text-sm font-extrabold text-[#F7ECE4]">
                  <Sparkles className="h-4 w-4 text-[#F4D06F]" />
                  次の問題に挑む
                </span>
                <span className="font-mono text-[11px] text-[#FFABA0]">
                  正解で {nextWinReward} pt / 誤答で半額 {missRewardNow} pt
                </span>
              </button>
            </div>
          </div>
        ) : (
          /* Active Question View */
          <div className="space-y-3 border border-[#3A332A] bg-[#141219] p-4">
            <div className="flex items-center justify-between font-mono text-[11px] text-[#8E8678]">
              <span className="inline-flex items-center gap-1 font-bold text-[#F4D06F]">
                <HelpCircle className="h-3.5 w-3.5" />
                <span>第 {dailyState.streak + 1} 問</span>
              </span>
              <span>正解すると {nextWinReward} pt 到達</span>
            </div>

            {currentEntry && (
              <div className="border border-[#2E2822] bg-[#0B0A0E] p-3 text-center">
                <div className="inline-flex items-center gap-2">
                  <span
                    style={{
                      color: RANK_META[currentEntry.rank].color,
                      borderColor: RANK_META[currentEntry.rank].border,
                      backgroundColor: RANK_META[currentEntry.rank].bg,
                    }}
                    className="inline-flex h-5 w-5 items-center justify-center border font-serif text-[11px] font-extrabold"
                  >
                    {RANK_META[currentEntry.rank].kanji}
                  </span>
                  <span className="font-serif text-2xl font-extrabold text-[#F7F3EA]">
                    {currentEntry.term}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-[#A89F8E]">
                  {currentEntry.reading}
                </p>
              </div>
            )}

            {isLoadingQuestion ? (
              <p className="py-6 text-center text-xs text-[#8E8678]">
                問題を作成中…
              </p>
            ) : activeQuestion ? (
              <div className="space-y-2">
                {activeQuestion.choices.map((choice, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectChoice(idx)}
                    className="flex w-full cursor-pointer items-start gap-2.5 border border-[#3A332A] bg-[#0B0A0E] px-3 py-2.5 text-left text-xs leading-relaxed text-[#EFE7D6] transition-colors hover:border-[#8A7348] hover:bg-[#191520]"
                  >
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center border border-[#3A332A] font-mono text-[10px] font-bold text-[#A89F8E]">
                      {idx + 1}
                    </span>
                    <span className="flex-1">{choice.text}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
