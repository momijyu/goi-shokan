"use client";

import { useEffect, useState } from "react";
import { Check, HelpCircle, RotateCcw, Sparkles, X } from "lucide-react";
import { useSaveData } from "@/components/GameShell";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  completeWordQuizInSave,
  WORD_QUIZ_FIRST_MASTERY_POINTS,
} from "@/lib/storage";
import {
  generateMeaningQuiz,
  type MeaningQuizQuestion,
} from "@/lib/wordDefinitions";
import {
  RANK_META,
  type OwnedWord,
  type WordLearningStatus,
  type WordMasterEntry,
} from "@/types/game";

/**
 * Picks up to `limit` owned words for a quiz session, prioritizing words
 * marked as "learning" first, then other unmastered words.
 */
export function selectQuizTargets(
  ownedWords: Record<string, OwnedWord>,
  learningStatus: Record<string, WordLearningStatus> = {},
  limit = 5
): WordMasterEntry[] {
  const all = Object.values(ownedWords).filter((w) => w.rank !== "F");
  const learning = all
    .filter((w) => learningStatus[w.term] === "learning")
    .sort(() => Math.random() - 0.5);
  const unmastered = all
    .filter((w) => {
      const s = learningStatus[w.term];
      return s !== "learning" && s !== "mastered";
    })
    .sort(() => Math.random() - 0.5);
  const fallback = all
    .filter((w) => learningStatus[w.term] === "mastered")
    .sort(() => Math.random() - 0.5);

  return [...learning, ...unmastered, ...fallback].slice(0, limit);
}

interface MeaningQuizRunnerProps {
  targets: WordMasterEntry[];
  candidateTerms?: string[];
  onAnswerResult?: (term: string, isCorrect: boolean) => void;
  onClose: () => void;
}

export function MeaningQuizRunner({
  targets,
  candidateTerms = [],
  onAnswerResult,
  onClose,
}: MeaningQuizRunnerProps) {
  const { save, setSave } = useSaveData();
  const [questionIndex, setQuestionIndex] = useState(0);
  const [quizState, setQuizState] = useState<{
    key: string;
    question: MeaningQuizQuestion | null;
  } | null>(null);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalEarnedPts, setTotalEarnedPts] = useState(0);
  const [lastRewardPts, setLastRewardPts] = useState(0);
  const [finished, setFinished] = useState(false);

  const currentTarget = targets[questionIndex] ?? null;
  const activeKey =
    !finished && currentTarget ? `${questionIndex}:${currentTarget.term}` : null;

  useEffect(() => {
    if (!activeKey || !currentTarget) return;
    let cancelled = false;
    const pool =
      candidateTerms.length > 0
        ? candidateTerms
        : Object.keys(save.ownedWords);
    generateMeaningQuiz(currentTarget.term, pool).then((question) => {
      if (!cancelled) {
        setQuizState({ key: activeKey, question });
      }
    });
    return () => {
      cancelled = true;
    };
    // Intentionally scoped to activeKey transitions so answers don't re-roll the question
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  if (!currentTarget || targets.length === 0) {
    return (
      <div className="space-y-3 border border-[#2E2822] bg-[#0B0A0E] p-4 text-center text-xs text-[#A89F8E]">
        <p>出題できる語彙がありません。</p>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer border border-[#3A332A] bg-[#16131C] px-4 py-1.5 font-mono text-xs text-[#ECE6D8]"
        >
          閉じる
        </button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="space-y-4 border border-[#8A7348] bg-[#121016] p-4 text-center">
        <div className="inline-flex items-center gap-1.5 border border-[#5A4722] bg-[#261E0E] px-3 py-1 font-mono text-xs font-bold text-[#F4D06F]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>語彙クイズ完了</span>
        </div>
        <div className="space-y-1">
          <p className="font-serif text-xl font-extrabold text-[#F7F3EA]">
            {targets.length}問中 {correctCount}問 正解！
          </p>
          {totalEarnedPts > 0 ? (
            <p className="font-mono text-xs font-bold text-[#7AC7A2]">
              新規習得ボーナス：結晶 +{totalEarnedPts}pt 獲得！
            </p>
          ) : (
            <p className="font-mono text-[11px] text-[#A89F8E]">
              復習完了（各単語の初回習得時に +{WORD_QUIZ_FIRST_MASTERY_POINTS}pt）
            </p>
          )}
        </div>
        <div className="flex justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setQuestionIndex(0);
              setSelectedChoiceIdx(null);
              setCorrectCount(0);
              setTotalEarnedPts(0);
              setLastRewardPts(0);
              setFinished(false);
            }}
            className="inline-flex cursor-pointer items-center gap-1 border border-[#3A332A] bg-[#1A1620] px-3.5 py-2 font-mono text-xs text-[#CFC8B8] hover:border-[#8A7348] hover:text-[#ECE6D8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>もう一度</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-gold cursor-pointer px-5 py-2 font-serif text-xs font-extrabold"
          >
            完了
          </button>
        </div>
      </div>
    );
  }

  const isLoading = quizState?.key !== activeKey;
  const question = quizState?.key === activeKey ? quizState.question : null;
  const rankMeta = RANK_META[currentTarget.rank];
  const isAnswered = selectedChoiceIdx !== null;
  const pickedChoice =
    isAnswered && question ? question.choices[selectedChoiceIdx] : null;
  const alreadyMastered =
    save.wordLearningStatus?.[currentTarget.term] === "mastered";

  const handleSelectChoice = (idx: number) => {
    if (isAnswered || !question) return;
    setSelectedChoiceIdx(idx);
    const chosen = question.choices[idx];
    const isCorrect = Boolean(chosen?.isCorrect);
    onAnswerResult?.(currentTarget.term, isCorrect);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      const { next, rewardPoints } = completeWordQuizInSave(
        save,
        currentTarget.term
      );
      setSave(next);
      setLastRewardPts(rewardPoints);
      setTotalEarnedPts((p) => p + rewardPoints);
    } else {
      setLastRewardPts(0);
    }
  };

  const handleNext = () => {
    if (questionIndex + 1 < targets.length) {
      setQuestionIndex((i) => i + 1);
      setSelectedChoiceIdx(null);
      setLastRewardPts(0);
    } else {
      setFinished(true);
    }
  };

  return (
    <div className="space-y-3 border border-[#4A3D28] bg-[#0E0D13] p-3.5">
      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1 font-bold text-[#F4D06F]">
          <HelpCircle className="h-3.5 w-3.5" />
          <span>
            意味クイズ（{questionIndex + 1} / {targets.length}）
          </span>
        </span>
        {alreadyMastered ? (
          <span className="border border-[#3C7D60] bg-[#142D22] px-1.5 py-0.5 text-[10px] font-bold text-[#7AC7A2]">
            ★ 習得済み
          </span>
        ) : (
          <span className="border border-[#5A4722] bg-[#231B0B] px-1.5 py-0.5 text-[10px] text-[#E3B94E]">
            初回正解で 結晶 +{WORD_QUIZ_FIRST_MASTERY_POINTS}pt
          </span>
        )}
      </div>

      {/* Question Word */}
      <div className="border border-[#2E2822] bg-[#141219] px-3 py-2.5 text-center">
        <div className="mb-1 flex items-center justify-center gap-1.5">
          <span
            style={{
              color: rankMeta.color,
              backgroundColor: rankMeta.bg,
              borderColor: rankMeta.border,
            }}
            className="inline-flex h-5 w-5 items-center justify-center border font-serif text-[11px] font-extrabold"
          >
            {rankMeta.kanji}
          </span>
          <span className="font-serif text-xl font-extrabold text-[#F7F3EA]">
            {currentTarget.term}
          </span>
        </div>
        <p className="font-sans text-xs text-[#A89F8E]">
          読み：{currentTarget.reading} — この言葉の意味として正しいものは？
        </p>
      </div>

      {/* Choices */}
      {isLoading ? (
        <div className="py-6 text-center font-mono text-xs text-[#8E8678]">
          問題を生成中…
        </div>
      ) : !question ? (
        <div className="space-y-2 border border-[#2E2822] bg-[#121016] p-3 text-center text-xs text-[#A89F8E]">
          <p>この語彙の辞書データが見つからなかったためクイズを作成できませんでした。</p>
          <button
            type="button"
            onClick={handleNext}
            className="cursor-pointer border border-[#8A7348] bg-[#261E0E] px-4 py-1.5 font-mono text-xs text-[#F4D06F]"
          >
            {questionIndex + 1 < targets.length ? "次の問題へ" : "閉じる"}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {question.choices.map((choice, idx) => {
            const isPicked = selectedChoiceIdx === idx;
            let btnClass =
              "border-[#322C24] bg-[#141219] text-[#ECE6D8] hover:border-[#8A7348] hover:bg-[#1C1822]";
            if (isAnswered) {
              if (choice.isCorrect) {
                btnClass =
                  "border-[#4EB887] bg-[#142D22] text-[#D8F8E7] font-bold";
              } else if (isPicked) {
                btnClass = "border-[#C93A2B] bg-[#291112] text-[#FFABA0]";
              } else {
                btnClass =
                  "border-[#242028] bg-[#0B0A0E] text-[#6E675C] opacity-70";
              }
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelectChoice(idx)}
                className={`flex w-full cursor-pointer items-start gap-2 border px-3 py-2 text-left text-xs leading-snug transition-colors disabled:cursor-default ${btnClass}`}
              >
                <span className="mt-0.5 shrink-0 font-mono text-[10px] opacity-80">
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span className="flex-1">{choice.text}</span>
                {isAnswered && choice.isCorrect && (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6EE7B7]" />
                )}
                {isAnswered && isPicked && !choice.isCorrect && (
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F07167]" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Feedback & Next */}
      {isAnswered && question && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <div className="text-xs">
            {pickedChoice?.isCorrect ? (
              <span className="font-bold text-[#7AC7A2]">
                正解！『{currentTarget.term}』を習得しました
                {lastRewardPts > 0 ? `（結晶 +${lastRewardPts}pt）` : ""}
              </span>
            ) : (
              <span className="font-bold text-[#E58A7E]">
                おしい！緑の選択肢が正しい意味です
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="game-btn-gold cursor-pointer px-4 py-1.5 font-serif text-xs font-extrabold"
          >
            {questionIndex + 1 < targets.length ? "次の問題へ" : "結果を見る"}
          </button>
        </div>
      )}
    </div>
  );
}

interface WordQuizDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  targets: WordMasterEntry[];
  candidateTerms?: string[];
  onAnswerResult?: (term: string, isCorrect: boolean) => void;
}

export function WordQuizDialog({
  open,
  onOpenChange,
  title = "語彙の意味クイズ",
  targets,
  candidateTerms,
  onAnswerResult,
}: WordQuizDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none border border-[#8A7348] bg-[#121016] text-[#ECE6D8] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg font-extrabold text-[#F4D06F]">
            {title}
          </DialogTitle>
        </DialogHeader>
        {open && (
          <MeaningQuizRunner
            key={targets.map((t) => t.term).join("|")}
            targets={targets}
            candidateTerms={candidateTerms}
            onAnswerResult={onAnswerResult}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
