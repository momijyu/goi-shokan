"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { BoosterPackArt } from "@/components/BoosterPackArt";
import { DailyHighLowDialog } from "@/components/DailyHighLowDialog";
import { useSaveData } from "@/components/GameShell";
import { SummonCeremonyPanel } from "@/components/MiningRevealEffects";
import { PackOpeningTheater } from "@/components/PackOpeningTheater";
import { WordDetailDialog } from "@/components/WordDetailDialog";
import {
  analyzeTextForPack,
  MINING_SAMPLE_TEXTS,
  type AnalyzeSummary,
  type MinedCardResult,
} from "@/lib/analyzer";
import {
  loadAllVocabPacks,
  loadVocabPackWords,
} from "@/data/vocabPacks";
import {
  drawMultiPack,
  drawRandomPack,
  getPackCatalogEntry,
  PACK_CATALOG,
} from "@/lib/packEngine";
import {
  playMiningRevealSound,
  playMiningStartSound,
  playPackTearSound,
} from "@/lib/soundFx";
import {
  addPackPointsInSave,
  applyMiningPackToSave,
  applyRandomPackToSave,
  getPackPoints,
  getTodayDailyHighLowState,
  hasDailyFreePackAvailable,
  hasDailyHighLowAvailable,
  setWordLearningStatusInSave,
  updateDeckPoolInSave,
} from "@/lib/storage";
import type { Rank, WordLearningStatus, WordMasterEntry } from "@/types/game";

function parseLocalDevCrystalCommand(rawText: string): number | null {
  if (typeof window === "undefined") return null;
  const host = window.location.hostname;
  if (host !== "localhost" && host !== "127.0.0.1") return null;
  const match = rawText.trim().match(/^!crystal(?:\s+(\d+))?$/i);
  if (!match) return null;
  const amount = match[1] ? Number(match[1]) : 1000;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.min(99999, Math.floor(amount));
}

function getTopRank(cards: MinedCardResult[]): Rank {
  if (cards.some((c) => c.entry.rank === "UR")) return "UR";
  if (cards.some((c) => c.entry.rank === "SSR")) return "SSR";
  if (cards.some((c) => c.entry.rank === "SR")) return "SR";
  if (cards.some((c) => c.entry.rank === "R")) return "R";
  if (cards.every((c) => c.entry.rank === "F")) return "F";
  return "N";
}

interface RevealPackMeta {
  packId: string;
  source: "mining" | "pack";
  title: string;
  subtitle: string;
  accentColor: string;
  earnedPackPoints: number;
  packCount?: number;
}

export default function SummonHallPage() {
  const { save, hydrated, setSave, openTutorial, openAccountModal } =
    useSaveData();
  const [summonTabOverride, setSummonTab] = useState<
    "mining" | "packs" | "packs10" | null
  >(null);
  const [highlightedPackOverride, setHighlightedPackId] = useState<string | null>(
    null
  );
  const urlSearchParams =
    hydrated && typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : null;
  const summonTab =
    summonTabOverride ??
    (urlSearchParams?.get("mode") === "packs10"
      ? "packs10"
      : urlSearchParams?.get("mode") === "packs"
        ? "packs"
        : "mining");
  const highlightedPackId =
    highlightedPackOverride ??
    (urlSearchParams?.get("pack")
      ? getPackCatalogEntry(urlSearchParams.get("pack")!).id
      : null);

  const [textDraft, setTextDraft] = useState<string | null>(null);
  const text =
    textDraft ??
    (hydrated && save.totalSummons === 0 ? MINING_SAMPLE_TEXTS[0].text : "");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState(false);
  const [result, setResult] = useState<AnalyzeSummary | null>(null);
  const [revealMeta, setRevealMeta] = useState<RevealPackMeta | null>(null);
  const [newTerms, setNewTerms] = useState<string[]>([]);
  const [upgradedTerms, setUpgradedTerms] = useState<string[]>([]);
  const [revealSeq, setRevealSeq] = useState(0);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [showCeremony, setShowCeremony] = useState(false);
  const [selectedCard, setSelectedCard] = useState<MinedCardResult | null>(
    null
  );
  const [vocabPools, setVocabPools] = useState<Record<string, WordMasterEntry[]>>({});
  const [dailyHighLowOpen, setDailyHighLowOpen] = useState(false);

  const packPoints = hydrated ? getPackPoints(save) : 0;
  const dailyFreeAvailable = hydrated ? hasDailyFreePackAvailable(save) : false;
  const dailyHighLowAvailable = hydrated ? hasDailyHighLowAvailable(save) : false;
  const dailyHighLowState = hydrated ? getTodayDailyHighLowState(save) : null;

  useEffect(() => {
    const onOpenPackTab = () => {
      setSummonTab("packs");
      setErrorMsg(null);
    };
    window.addEventListener("goi-open-pack-tab", onOpenPackTab);
    return () => window.removeEventListener("goi-open-pack-tab", onOpenPackTab);
  }, []);

  useEffect(() => {
    if (
      summonTab !== "packs" &&
      summonTab !== "packs10" &&
      !highlightedPackId?.startsWith("vocab_")
    ) {
      return;
    }
    let cancelled = false;
    loadAllVocabPacks().then((pools) => {
      if (!cancelled) {
        setVocabPools(pools);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [summonTab, highlightedPackId]);

  const handleMine = async () => {
    if (loading) return;
    if (!text.trim()) {
      setErrorMsg("文章を入力してください。");
      return;
    }

    const devCrystalBonus = parseLocalDevCrystalCommand(text);
    if (devCrystalBonus !== null) {
      setSave(addPackPointsInSave(save, devCrystalBonus));
      setErrorMsg(null);
      setTextDraft("");
      return;
    }

    if (textDraft === null) {
      setTextDraft(text);
    }
    setLoading(true);
    setShowCeremony(true);
    setErrorMsg(null);
    setDuplicateNotice(false);
    playMiningStartSound();
    try {
      const [summary] = await Promise.all([
        analyzeTextForPack(text),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 340);
        }),
      ]);
      if (summary.packCards.length === 0) {
        setErrorMsg(
          "抽出できる語彙が見つかりませんでした。もう少し日本語の名詞・動詞・形容詞を含めてください。"
        );
        setResult(null);
        setTheaterOpen(false);
      } else {
        const applied = applyMiningPackToSave(save, summary.packCards, text);
        setSave(applied.next);
        setNewTerms(applied.newTerms);
        setUpgradedTerms(applied.upgradedTerms);
        setDuplicateNotice(applied.isDuplicateText);
        setResult(summary);
        setRevealMeta({
          packId: "mining_pack",
          source: "mining",
          title: "言霊採掘パック",
          subtitle: `抽出 ${summary.totalExtractedWords}語から厳選`,
          accentColor: "#E3B94E",
          earnedPackPoints: applied.earnedPackPoints,
        });
        setRevealSeq((n) => n + 1);
        setTheaterOpen(true);
      }
    } catch {
      setErrorMsg("形態素辞書の読み込みに失敗しました。再試行してください。");
    } finally {
      setShowCeremony(false);
      setLoading(false);
    }
  };

  const handleOpenThemePack = async (packId: string, requestedCount?: 1 | 10) => {
    if (loading) return;
    const entry = getPackCatalogEntry(packId);
    const count: 1 | 10 = requestedCount ?? (summonTab === "packs10" ? 10 : 1);
    const useFreeDaily = count === 1 && entry.allowFreeDaily && dailyFreeAvailable;
    const totalCost = useFreeDaily ? 0 : entry.costPoints * count;
    if (!useFreeDaily && packPoints < totalCost) {
      setErrorMsg(
        `語彙結晶が不足しています（必要: ${totalCost}pt / 所持: ${packPoints}pt）。迷宮挑戦や新規語彙採掘で貯まります。`
      );
      return;
    }

    setErrorMsg(null);
    setDuplicateNotice(false);
    setHighlightedPackId(entry.id);

    let customPool: WordMasterEntry[] | undefined;
    if (entry.isLazyVocabPack) {
      const existingPool = vocabPools[entry.id];
      if (existingPool && existingPool.length > 0) {
        customPool = existingPool;
      } else {
        setLoading(true);
        try {
          const loaded = await loadVocabPackWords(entry.id);
          if (loaded.length === 0) {
            setErrorMsg(
              "新出語彙パックデータの読み込みに失敗しました。再試行してください。"
            );
            return;
          }
          setVocabPools((prev) => ({ ...prev, [entry.id]: loaded }));
          customPool = loaded;
        } finally {
          setLoading(false);
        }
      }
    }

    const drawn =
      count > 1
        ? drawMultiPack(entry.id, save.ownedWords, count, customPool)
        : drawRandomPack(entry.id, save.ownedWords, customPool);
    const applied = applyRandomPackToSave(save, drawn.packCards, {
      useFreeDaily,
      pointCost: entry.costPoints,
      packCount: count,
    });
    if (!applied.ok) return;

    setSave(applied.next);
    setNewTerms(applied.newTerms);
    setUpgradedTerms(applied.upgradedTerms);
    setResult({
      packCards: drawn.packCards,
      totalExtractedWords: entry.isLazyVocabPack
        ? customPool?.length ?? entry.expectedWordCount ?? 200
        : entry.terms.length,
      attributeCounts: drawn.attributeCounts,
      repeatedTerms: [],
      hasPredicate: true,
    });
    setRevealMeta({
      packId: entry.id,
      source: "pack",
      title: count > 1 ? `${entry.name}（${count}連）` : entry.name,
      subtitle:
        count > 1
          ? `${count}パック・合計${drawn.packCards.length}枚`
          : entry.subtitle,
      accentColor: entry.accentColor,
      earnedPackPoints: 0,
      packCount: count,
    });
    setRevealSeq((n) => n + 1);
    setTheaterOpen(true);
    playMiningStartSound();
  };

  const handleTearPackOpen = () => {
    if (!result) return;
    playPackTearSound(getTopRank(result.packCards));
  };

  const handleSkipToSummary = () => {
    if (!result) return;
    playMiningRevealSound(getTopRank(result.packCards));
  };

  const handleTogglePool = (term: string) => {
    const exists = save.deckPoolTerms.includes(term);
    if (exists) {
      if (save.deckPoolTerms.length <= 6) return;
      const nextPool = save.deckPoolTerms.filter((t) => t !== term);
      const nextAce = save.aceTerm === term ? nextPool[0] : save.aceTerm;
      setSave(updateDeckPoolInSave(save, nextPool, nextAce));
    } else {
      if (save.deckPoolTerms.length >= 30) return;
      const nextPool = [...save.deckPoolTerms, term];
      setSave(updateDeckPoolInSave(save, nextPool, save.aceTerm));
    }
  };

  const handleSetWordLearningStatus = (
    term: string,
    status: WordLearningStatus | null
  ) => {
    setSave(setWordLearningStatusInSave(save, term, status));
  };

  const currentPackCatalog =
    revealMeta?.source === "pack"
      ? getPackCatalogEntry(revealMeta.packId)
      : null;
  const activePackRepeatCount: 1 | 10 = revealMeta?.packCount === 10 ? 10 : 1;
  const repeatCost = currentPackCatalog
    ? currentPackCatalog.costPoints * activePackRepeatCount
    : 0;
  const canDrawAgain = Boolean(currentPackCatalog && packPoints >= repeatCost);

  return (
    <div className="space-y-6">
      {/* Unboxed Atmospheric Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#2C2520] pb-5 sm:flex-row sm:items-end">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-serif text-3xl font-extrabold tracking-wide text-[#F7F3EA]">
              召喚の間
            </h1>
            <p className="text-xs text-[#B6AE9E] sm:text-sm">
              言葉を集め、迷宮へ持ち込む「マイ辞書」を鍛えよう。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="game-stat-pill border border-[#322B22] px-3 py-1 font-mono text-xs text-[#E3B94E]">
              語彙結晶 {hydrated ? `${packPoints} pt` : "..."}
            </div>

            <button
              type="button"
              onClick={openAccountModal}
              className="game-btn-slate hidden cursor-pointer px-3 py-1 font-mono text-xs sm:inline-block"
            >
              {hydrated ? `${save.guestName} ✎` : "読込中"}
            </button>

            {dailyFreeAvailable && (
              <button
                type="button"
                onClick={() => setSummonTab("packs")}
                className="game-btn-emerald cursor-pointer px-3 py-1 font-mono text-xs font-bold"
              >
                本日無料パックあり
              </button>
            )}

            {hydrated && (
              <button
                type="button"
                onClick={() => setDailyHighLowOpen(true)}
                className={`cursor-pointer border px-3 py-1 font-mono text-xs font-bold transition-colors ${
                  dailyHighLowAvailable
                    ? "border-[#D4AF37] bg-[#261E0E] text-[#F4D06F] hover:bg-[#352A14]"
                    : "border-[#322B22] bg-[#141218] text-[#8E8678] hover:border-[#5A4722]"
                }`}
              >
                {dailyHighLowAvailable
                  ? dailyHighLowState && dailyHighLowState.streak > 0
                    ? `ハイ＆ロー挑戦中（${dailyHighLowState.streak}勝）`
                    : "デイリーハイ＆ロー（本日未挑戦）"
                  : `ハイ＆ロー済（+${dailyHighLowState?.awardedPoints ?? 0}pt）`}
              </button>
            )}

            <button
              type="button"
              onClick={openTutorial}
              className="hidden cursor-pointer px-2 py-1 font-mono text-xs text-[#9E9585] underline underline-offset-4 transition-colors hover:text-[#E3B94E] sm:inline-block"
            >
              遊び方
            </button>
          </div>
        </div>

        <Link
          href="/dungeon"
          className="game-btn-crimson inline-flex shrink-0 items-center justify-center px-6 py-2.5 font-serif text-sm font-extrabold"
        >
          迷宮へ挑む
        </Link>
      </header>

      {/* Primary Mode Switcher (Clean Engraved Tab Seam) */}
      <div className="flex items-center gap-4 border-b border-[#2C2520] sm:gap-6">
        <button
          type="button"
          onClick={() => {
            setSummonTab("mining");
            setErrorMsg(null);
          }}
          className={`relative -mb-px cursor-pointer whitespace-nowrap border-b-2 pb-2.5 font-serif text-[13px] font-extrabold tracking-wide transition-colors sm:text-sm ${
            summonTab === "mining"
              ? "border-[#D4AF37] text-[#F4D06F]"
              : "border-transparent text-[#8E8677] hover:text-[#EAE2D3]"
          }`}
        >
          文章から採掘
        </button>

        <button
          type="button"
          onClick={() => {
            setSummonTab("packs");
            setErrorMsg(null);
          }}
          className={`relative -mb-px inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 font-serif text-[13px] font-extrabold tracking-wide transition-colors sm:gap-2 sm:text-sm ${
            summonTab === "packs"
              ? "border-[#D4AF37] text-[#F4D06F]"
              : "border-transparent text-[#8E8677] hover:text-[#EAE2D3]"
          }`}
        >
          <span>パック棚</span>
          {dailyFreeAvailable && (
            <span className="border border-[#3B7C5E] bg-[#0F2119] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#9BD1B5]">
              無料
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSummonTab("packs10");
            setErrorMsg(null);
          }}
          className={`relative -mb-px cursor-pointer whitespace-nowrap border-b-2 pb-2.5 font-serif text-[13px] font-extrabold tracking-wide transition-colors sm:text-sm ${
            summonTab === "packs10"
              ? "border-[#D4AF37] text-[#F4D06F]"
              : "border-transparent text-[#8E8677] hover:text-[#EAE2D3]"
          }`}
        >
          10連パック棚
        </button>
      </div>

      {/* Main Workspace: Manuscript Mining vs Physical Booster Shelf */}
      {summonTab === "mining" ? (
        <section className="kaku-frame p-4 sm:p-6">
          <div className="mb-3 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-serif text-sm font-bold text-[#E3B94E]">
                文章を捧げて語彙を呼び出す
              </span>
              {hydrated && save.totalSummons === 0 && (
                <span className="border border-[#5A4722] bg-[#1E170A] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4D06F]">
                  サンプル入力済み・そのまま開封OK
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MINING_SAMPLE_TEXTS.map((s) => {
                const isSelected = text === s.text;
                return (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setTextDraft(isSelected ? "" : s.text)}
                    className={`cursor-pointer border px-3 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? "border-[#D4AF37] bg-[#241C0C] font-bold text-[#F4D06F]"
                        : "game-btn-slate"
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{
              backgroundImage:
                "repeating-linear-gradient(to bottom, transparent, transparent 27px, rgba(212, 175, 55, 0.05) 28px)",
            }}
            className="border border-[#322C26] bg-[#0B0A0E] p-1 focus-within:border-[#D4AF37]"
          >
            <textarea
              value={text}
              onChange={(e) => setTextDraft(e.target.value)}
              maxLength={2500}
              rows={5}
              placeholder="ここに日記・メモ・小説・企画書などの文章を貼り付けてください（最大2,500文字）..."
              className="w-full resize-y bg-transparent p-3 text-base leading-7 text-[#F2ECE0] placeholder:text-sm placeholder:text-[#70695E] focus:outline-none sm:text-sm"
            />
          </div>

          <div className="mt-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-[#9E9585]">
              <span>{text.length} / 2,500字</span>
              <span>・</span>
              <span>所持語彙 {Object.keys(save.ownedWords).length}種</span>
              {text.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTextDraft("")}
                  className="game-btn-slate inline-flex cursor-pointer items-center gap-1 px-2.5 py-0.5 text-[11px] hover:border-[#C93A2B] hover:text-[#F07167]"
                >
                  <X className="h-3 w-3" />
                  <span>消去</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleMine}
              disabled={loading}
              className={`game-btn-gold inline-flex cursor-pointer items-center justify-center gap-2 px-7 py-2.5 font-serif text-sm font-extrabold tracking-wider disabled:opacity-75 ${
                loading ? "animate-pulse" : ""
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>言霊解析中...</span>
                </>
              ) : (
                <span>パックを生成して開封（最大6枚）</span>
              )}
            </button>
          </div>

          {errorMsg && (
            <p className="mt-3 border border-[#5C3530] bg-[#261A19] px-3 py-2 text-xs text-[#E05A47]">
              {errorMsg}
            </p>
          )}
        </section>
      ) : (() => {
        const isTenPullShelf = summonTab === "packs10";
        const shelfPackCount: 1 | 10 = isTenPullShelf ? 10 : 1;
        const vocabSeriesPacks = PACK_CATALOG.filter((p) => p.isLazyVocabPack);
        const standardPacks = PACK_CATALOG.filter((p) => !p.isLazyVocabPack);

        const renderPackCard = (pack: (typeof PACK_CATALOG)[number]) => {
          const lazyPool = pack.isLazyVocabPack
            ? vocabPools[pack.id]
            : undefined;
          const totalCount = pack.isLazyVocabPack
            ? lazyPool?.length ?? pack.expectedWordCount ?? 200
            : pack.terms.length;
          const collected = pack.isLazyVocabPack
            ? lazyPool
              ? lazyPool.filter((w) => Boolean(save.ownedWords[w.term])).length
              : null
            : pack.terms.filter((t) => Boolean(save.ownedWords[t])).length;
          const progressText =
            collected !== null
              ? `${collected}/${totalCount}`
              : `.../${totalCount}`;
          const isFree =
            !isTenPullShelf && pack.allowFreeDaily && dailyFreeAvailable;
          const neededPoints = pack.costPoints * shelfPackCount;
          const affordable = isFree || packPoints >= neededPoints;
          const isFocused = highlightedPackId === pack.id;

          return (
            <button
              key={`${summonTab}_${pack.id}`}
              type="button"
              disabled={!affordable || loading}
              onClick={() => handleOpenThemePack(pack.id, shelfPackCount)}
              className={`group flex flex-col items-center gap-2 text-center transition-transform ${
                affordable
                  ? "cursor-pointer hover:-translate-y-1"
                  : "cursor-not-allowed opacity-55"
              }`}
            >
              <div
                style={
                  isFocused
                    ? { boxShadow: `0 0 0 2px ${pack.accentColor}` }
                    : undefined
                }
                className="w-full rounded-[6px]"
              >
                <BoosterPackArt
                  packId={pack.id}
                  title={pack.name}
                  subtitle={pack.subtitle}
                  badgeText={
                    isTenPullShelf
                      ? `10連・${pack.badgeLabel}`
                      : pack.badgeLabel
                  }
                  cardCount={4 * shelfPackCount}
                  accentColor={pack.accentColor}
                  isFree={isFree}
                  progressText={progressText}
                  size="shelf"
                />
              </div>

              <span
                className={`font-mono text-xs font-bold tracking-wide ${
                  isFree
                    ? "text-[#7AC7A2]"
                    : affordable
                      ? "text-[#D4B158] group-hover:text-[#F4D06F]"
                      : "text-[#6E675C]"
                }`}
              >
                {isFree
                  ? "本日無料で開封"
                  : isTenPullShelf
                    ? affordable
                      ? `${neededPoints} pt で10連`
                      : `${neededPoints} pt（不足）`
                    : affordable
                      ? `${neededPoints} pt で開封`
                      : `${neededPoints} pt（不足）`}
              </span>
            </button>
          );
        };

        return (
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-lg font-extrabold text-[#F7F3EA]">
                {isTenPullShelf
                  ? "10連言霊パック棚（10パック＝40枚）"
                  : "言霊パック棚（1パック4枚入り）"}
              </h2>
              <p className="mt-0.5 text-xs text-[#9E9585]">
                {isTenPullShelf
                  ? "選んだテーマを10パックまとめて開封します（上位10枚をハイライト演出・全40枚獲得）。"
                  : "パックを選ぶとそのまま開封シアターへ移ります。結晶は迷宮挑戦や新規語彙採掘で獲得できます。"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 font-mono text-xs text-[#F4D06F]">
              <span>
                所持結晶：{packPoints} pt
                {dailyFreeAvailable && !isTenPullShelf
                  ? "（本日無料枠あり）"
                  : ""}
              </span>
              {hydrated && (
                <button
                  type="button"
                  onClick={() => setDailyHighLowOpen(true)}
                  className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    dailyHighLowAvailable
                      ? "border-[#D4AF37] bg-[#261E0E] text-[#F4D06F] hover:bg-[#3A2E14]"
                      : "border-[#322B22] bg-[#141218] text-[#8E8678]"
                  }`}
                >
                  {dailyHighLowAvailable
                    ? "ハイ＆ローで結晶を稼ぐ"
                    : `ハイ＆ロー済 (+${dailyHighLowState?.awardedPoints ?? 0}pt)`}
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <p className="border border-[#5C3530] bg-[#261A19] px-3 py-2 text-xs text-[#E05A47]">
              {errorMsg}
            </p>
          )}

          {/* Upper Shelf: New Vocabulary Expansion Series (v1, v2...) */}
          {vocabSeriesPacks.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-bold tracking-wider text-[#7AC7A2]">
                  新出語彙シリーズ
                </span>
                <div className="h-px flex-1 bg-[#2C2520]" />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
                {vocabSeriesPacks.map(renderPackCard)}
              </div>
            </div>
          )}

          {/* Lower Shelf: Basic All-Pack & Theme Packs */}
          <div className="space-y-3 border-t border-[#2C2520] pt-5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-bold tracking-wider text-[#A89262]">
                基本・テーマ別パック
              </span>
              <div className="h-px flex-1 bg-[#2C2520]" />
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
              {standardPacks.map(renderPackCard)}
            </div>
          </div>
        </section>
        );
      })()}

      {/* Compact Re-open Strip if Theater was closed */}
      {result && !theaterOpen && !showCeremony && (
        <div className="flex flex-col justify-between gap-3 border border-[#4A3E2A] bg-[#131018] px-4 py-3 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-0.5">
            <div className="font-serif text-sm font-bold text-[#F4D06F]">
              直前の開封：{revealMeta?.title ?? "召喚パック"}（{result.packCards.length}枚）
            </div>
            <div className="truncate font-mono text-xs text-[#9E9585]">
              {result.packCards.map((c) => `『${c.entry.term}』`).join(" ")}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTheaterOpen(true)}
              className="game-btn-gold cursor-pointer px-4 py-2 font-serif text-xs font-extrabold"
            >
              もう一度演出・結果を見る
            </button>
            <Link
              href="/deck"
              className="game-btn-slate px-3.5 py-2 font-mono text-xs font-bold text-[#F4D06F]"
            >
              マイ辞書 ({save.deckPoolTerms.length}/30)
            </Link>
          </div>
        </div>
      )}

      {/* Mining Analysis Brief Ceremony */}
      <AnimatePresence mode="wait">
        {showCeremony && <SummonCeremonyPanel key="summon_ceremony" />}
      </AnimatePresence>

      {/* Fullscreen Pocket / YouTuber Style Pack Opening Theater */}
      {result && revealMeta && (
        <PackOpeningTheater
          key={revealSeq}
          open={theaterOpen}
          packId={revealMeta.packId}
          packTitle={revealMeta.title}
          packSubtitle={revealMeta.subtitle}
          accentColor={revealMeta.accentColor}
          source={revealMeta.source}
          earnedPackPoints={revealMeta.earnedPackPoints}
          result={result}
          revealSeq={revealSeq}
          newTerms={newTerms}
          upgradedTerms={upgradedTerms}
          duplicateNotice={duplicateNotice}
          deckPoolTerms={save.deckPoolTerms}
          aceTerm={save.aceTerm}
          wordLearningStatus={save.wordLearningStatus}
          canDrawAgain={canDrawAgain}
          drawAgainLabel={
            currentPackCatalog
              ? activePackRepeatCount === 10
                ? `もう一度10連（${repeatCost}pt）`
                : `もう一度引く（${repeatCost}pt）`
              : undefined
          }
          onTearOpen={handleTearPackOpen}
          onSkipToSummary={handleSkipToSummary}
          onClose={() => setTheaterOpen(false)}
          onTogglePool={handleTogglePool}
          onSetWordLearningStatus={handleSetWordLearningStatus}
          onInspectCard={(card) => setSelectedCard(card)}
          onDrawAgain={
            currentPackCatalog
              ? () => handleOpenThemePack(currentPackCatalog.id, activePackRepeatCount)
              : undefined
          }
        />
      )}

      <WordDetailDialog
        word={
          selectedCard
            ? {
                ...selectedCard.entry,
                obtainCount:
                  save.ownedWords[selectedCard.entry.term]?.obtainCount ?? 1,
                firstSnippet: selectedCard.snippet,
              }
            : null
        }
        open={Boolean(selectedCard)}
        onOpenChange={(open) => !open && setSelectedCard(null)}
        actionButton={
          selectedCard ? (
            <button
              type="button"
              onClick={() => handleTogglePool(selectedCard.entry.term)}
              className="w-full cursor-pointer border border-[#8A7348] bg-[#261E0E] py-2 font-serif text-xs font-bold text-[#E3B94E] hover:bg-[#352A14]"
            >
              {save.deckPoolTerms.includes(selectedCard.entry.term)
                ? "マイ辞書から外す"
                : `マイ辞書に追加する (${save.deckPoolTerms.length}/30)`}
            </button>
          ) : null
        }
      />
      <DailyHighLowDialog
        open={dailyHighLowOpen}
        onOpenChange={setDailyHighLowOpen}
      />
    </div>
  );
}
