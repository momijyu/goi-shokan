"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  Check,
  Info,
  Lightbulb,
  Pause,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { BoosterPackArt } from "@/components/BoosterPackArt";
import { SummonPortalFlash } from "@/components/MiningRevealEffects";
import { WordCard } from "@/components/WordCard";
import type { AnalyzeSummary, MinedCardResult } from "@/lib/analyzer";
import {
  buildMiningShareText,
  downloadMiningShareImage,
  openXShareIntent,
} from "@/lib/shareUtils";
import { playCardFlipSound } from "@/lib/soundFx";
import {
  lookupWordDefinitions,
  type WordDefinitionLookupResult,
} from "@/lib/wordDefinitions";
import {
  ATTR_META,
  RANK_META,
  type Attribute,
  type Rank,
  type WordLearningStatus,
} from "@/types/game";

export type TheaterPhase = "sealed" | "opening" | "summary";

const TEAR_SPARKS = [
  { x: -160, y: -120, size: 7, delay: 0 },
  { x: -120, y: -165, size: 6, delay: 0.03 },
  { x: -75, y: -190, size: 8, delay: 0.01 },
  { x: -20, y: -200, size: 6, delay: 0.04 },
  { x: 35, y: -195, size: 8, delay: 0.02 },
  { x: 95, y: -170, size: 6, delay: 0.05 },
  { x: 145, y: -135, size: 7, delay: 0.02 },
  { x: 180, y: -75, size: 6, delay: 0.06 },
  { x: -185, y: -55, size: 6, delay: 0.04 },
  { x: -145, y: 20, size: 5, delay: 0.07 },
  { x: 160, y: 15, size: 5, delay: 0.05 },
  { x: -90, y: -105, size: 9, delay: 0.01 },
  { x: 90, y: -110, size: 9, delay: 0.02 },
  { x: 0, y: -145, size: 10, delay: 0 },
];

const FLIP_SPARKS = [
  { x: -180, y: -140, size: 7, delay: 0 },
  { x: -210, y: -45, size: 6, delay: 0.02 },
  { x: -175, y: 95, size: 7, delay: 0.03 },
  { x: -95, y: -195, size: 8, delay: 0.01 },
  { x: 0, y: -215, size: 9, delay: 0 },
  { x: 105, y: -190, size: 8, delay: 0.02 },
  { x: 185, y: -135, size: 7, delay: 0.01 },
  { x: 215, y: -35, size: 6, delay: 0.03 },
  { x: 180, y: 105, size: 7, delay: 0.02 },
  { x: 100, y: 185, size: 6, delay: 0.04 },
  { x: -105, y: 180, size: 6, delay: 0.04 },
  { x: 0, y: 200, size: 7, delay: 0.03 },
];

const EMBER_MOTES = [
  { left: "14%", delay: 0, duration: 2.3 },
  { left: "30%", delay: 0.5, duration: 2.0 },
  { left: "48%", delay: 0.2, duration: 2.5 },
  { left: "68%", delay: 0.7, duration: 2.1 },
  { left: "84%", delay: 0.35, duration: 2.4 },
];

const JACKPOT_SHARDS = [
  { x: -380, y: -240, size: 11, rot: 25, delay: 0 },
  { x: -310, y: -110, size: 8, rot: 60, delay: 0.02 },
  { x: -410, y: 20, size: 10, rot: 15, delay: 0.04 },
  { x: -330, y: 165, size: 9, rot: 75, delay: 0.01 },
  { x: -240, y: -280, size: 10, rot: 40, delay: 0.03 },
  { x: -130, y: -310, size: 12, rot: 10, delay: 0 },
  { x: -40, y: -330, size: 9, rot: 55, delay: 0.05 },
  { x: 65, y: -320, size: 12, rot: 35, delay: 0.01 },
  { x: 185, y: -285, size: 10, rot: 70, delay: 0.03 },
  { x: 295, y: -225, size: 11, rot: 20, delay: 0.02 },
  { x: 390, y: -120, size: 9, rot: 50, delay: 0.04 },
  { x: 420, y: 30, size: 11, rot: 80, delay: 0.01 },
  { x: 350, y: 175, size: 10, rot: 30, delay: 0.03 },
  { x: 245, y: 270, size: 9, rot: 65, delay: 0.05 },
  { x: 120, y: 295, size: 11, rot: 45, delay: 0.02 },
  { x: -10, y: 310, size: 8, rot: 15, delay: 0.06 },
  { x: -140, y: 280, size: 11, rot: 70, delay: 0.03 },
  { x: -255, y: 245, size: 9, rot: 35, delay: 0.04 },
  { x: -195, y: -175, size: 13, rot: 45, delay: 0 },
  { x: 205, y: -165, size: 13, rot: 45, delay: 0.01 },
];

interface PackOpeningTheaterProps {
  open: boolean;
  packId: string;
  packTitle: string;
  packSubtitle: string;
  accentColor: string;
  source: "mining" | "pack";
  earnedPackPoints: number;
  result: AnalyzeSummary;
  revealSeq: number;
  newTerms: string[];
  upgradedTerms: string[];
  duplicateNotice: boolean;
  deckPoolTerms: string[];
  aceTerm: string | null;
  wordLearningStatus?: Record<string, WordLearningStatus>;
  canDrawAgain: boolean;
  drawAgainLabel?: string;
  onTearOpen: () => void;
  onSkipToSummary: () => void;
  onClose: () => void;
  onTogglePool: (term: string) => void;
  onSetWordLearningStatus?: (
    term: string,
    status: WordLearningStatus | null
  ) => void;
  onInspectCard: (card: MinedCardResult) => void;
  onDrawAgain?: () => void;
}

function getTopRank(cards: MinedCardResult[]): Rank {
  if (cards.some((c) => c.entry.rank === "UR")) return "UR";
  if (cards.some((c) => c.entry.rank === "SSR")) return "SSR";
  if (cards.some((c) => c.entry.rank === "SR")) return "SR";
  if (cards.some((c) => c.entry.rank === "R")) return "R";
  if (cards.every((c) => c.entry.rank === "F")) return "F";
  return "N";
}

function getOmenTheme(rank: Rank) {
  switch (rank) {
    case "UR":
      return {
        glow: "#E05A47",
        ray: "rgba(224, 90, 71, 0.22)",
        label: "『異』未知の波動が漏れている…！",
        badgeClass: "border-[#E05A47]/80 bg-[#27100E] text-[#FFABA0]",
      };
    case "SSR":
      return {
        glow: "#E3B94E",
        ray: "rgba(227, 185, 78, 0.20)",
        label: "『極』黄金の閃光が脈打っている",
        badgeClass: "border-[#C9A449]/80 bg-[#231B0B] text-[#F4D06F]",
      };
    case "SR":
      return {
        glow: "#C9BFA8",
        ray: "rgba(201, 191, 168, 0.14)",
        label: "白銀の輝きを帯びた封蝋",
        badgeClass: "border-[#C9BFA8]/60 bg-[#17161D] text-[#EAE2D3]",
      };
    default:
      return {
        glow: "#8A7348",
        ray: "rgba(138, 115, 72, 0.10)",
        label: "封緘された言霊パック",
        badgeClass: "border-[#4A3D28] bg-[#141219] text-[#CEC1A4]",
      };
  }
}

export function PackOpeningTheater({
  open,
  packId,
  packTitle,
  packSubtitle,
  accentColor,
  earnedPackPoints,
  result,
  revealSeq,
  newTerms,
  upgradedTerms,
  duplicateNotice,
  deckPoolTerms,
  aceTerm,
  wordLearningStatus,
  canDrawAgain,
  drawAgainLabel,
  onTearOpen,
  onSkipToSummary,
  onClose,
  onTogglePool,
  onSetWordLearningStatus,
  onInspectCard,
  onDrawAgain,
}: PackOpeningTheaterProps) {
  const [phase, setPhase] = useState<TheaterPhase>("sealed");
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [flippedIndices, setFlippedIndices] = useState<boolean[]>(() =>
    result.packCards.map(() => false)
  );
  const [tearProgress, setTearProgress] = useState(0);
  const [isTearing, setIsTearing] = useState(false);
  const [flipImpactSeq, setFlipImpactSeq] = useState(0);
  const [savedShareImg, setSavedShareImg] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [stageDefLookup, setStageDefLookup] = useState<{
    term: string;
    result: WordDefinitionLookupResult;
  } | null>(null);

  const theaterScrollRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const autoScrollDelayRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; active: boolean } | null>(
    null
  );
  const tornRef = useRef(false);
  const tearTimerRef = useRef<number | null>(null);

  const cancelAutoScrollTimers = useCallback(() => {
    if (autoScrollDelayRef.current !== null) {
      window.clearTimeout(autoScrollDelayRef.current);
      autoScrollDelayRef.current = null;
    }
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const stopAutoScroll = useCallback(() => {
    cancelAutoScrollTimers();
    setAutoScrolling(false);
  }, [cancelAutoScrollTimers]);

  const startAutoScroll = useCallback(
    (delayMs = 0) => {
      cancelAutoScrollTimers();
      const el = theaterScrollRef.current;
      if (!el) return;
      const runScroll = () => {
        const node = theaterScrollRef.current;
        if (!node) return;
        const remaining = node.scrollHeight - node.clientHeight - node.scrollTop;
        if (remaining <= 8) {
          setAutoScrolling(false);
          return;
        }
        setAutoScrolling(true);
        const totalOverflow = Math.max(1, node.scrollHeight - node.clientHeight);
        const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
        // Mobile 2-col 40-card layout is much taller; run ~2x faster (~5s) vs PC (~10s)
        const speedPxPerSec = isMobile
          ? Math.max(320, Math.min(960, totalOverflow / 5))
          : Math.max(150, Math.min(440, totalOverflow / 10));
        let lastTs: number | null = null;
        let carry = 0;

        const step = (ts: number) => {
          const cur = theaterScrollRef.current;
          if (!cur) return;
          if (lastTs === null) {
            lastTs = ts;
            autoScrollRafRef.current = window.requestAnimationFrame(step);
            return;
          }
          const dt = Math.min(0.05, (ts - lastTs) / 1000);
          lastTs = ts;
          carry += speedPxPerSec * dt;
          if (carry >= 1) {
            const delta = Math.floor(carry);
            carry -= delta;
            cur.scrollTop += delta;
          }
          if (cur.scrollTop + cur.clientHeight >= cur.scrollHeight - 2) {
            autoScrollRafRef.current = null;
            setAutoScrolling(false);
            return;
          }
          autoScrollRafRef.current = window.requestAnimationFrame(step);
        };

        autoScrollRafRef.current = window.requestAnimationFrame(step);
      };

      if (delayMs > 0) {
        autoScrollDelayRef.current = window.setTimeout(() => {
          autoScrollDelayRef.current = null;
          runScroll();
        }, delayMs);
      } else {
        runScroll();
      }
    },
    [cancelAutoScrollTimers]
  );

  const jumpToBottom = useCallback(() => {
    stopAutoScroll();
    const el = theaterScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [stopAutoScroll]);

  useEffect(() => {
    return () => {
      if (tearTimerRef.current) {
        window.clearTimeout(tearTimerRef.current);
      }
      cancelAutoScrollTimers();
    };
  }, [cancelAutoScrollTimers]);

  useEffect(() => {
    if (!open) {
      return cancelAutoScrollTimers;
    }
    const el = theaterScrollRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    if (phase === "summary" && result.packCards.length > 6) {
      startAutoScroll(680);
    } else {
      cancelAutoScrollTimers();
    }
    return cancelAutoScrollTimers;
  }, [open, phase, result.packCards.length, startAutoScroll, cancelAutoScrollTimers]);

  const RANK_SCORE: Record<Rank, number> = {
    UR: 6,
    SSR: 5,
    SR: 4,
    R: 3,
    N: 2,
    F: 1,
  };
  const cards = result.packCards;
  const isMultiPack = cards.length > 10;
  const summaryCards = isMultiPack
    ? [...cards].sort((a, b) => RANK_SCORE[b.entry.rank] - RANK_SCORE[a.entry.rank])
    : cards;
  const stageCards = isMultiPack
    ? summaryCards.slice(0, 10).reverse()
    : cards;
  const currentCard = stageCards[activeIndex] ?? stageCards[0];
  const currentFlipped = Boolean(flippedIndices[activeIndex]);
  const activeLookupTerm =
    open && phase === "opening" && currentFlipped && currentCard
      ? currentCard.entry.term
      : null;

  useEffect(() => {
    if (!activeLookupTerm) return;
    let cancelled = false;
    lookupWordDefinitions(activeLookupTerm).then((lookupRes) => {
      if (!cancelled) {
        setStageDefLookup({ term: activeLookupTerm, result: lookupRes });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeLookupTerm]);

  if (!open) return null;

  const topRank = getTopRank(cards);
  const omen = getOmenTheme(topRank);

  const triggerTearOpen = () => {
    if (tornRef.current) return;
    tornRef.current = true;
    setTearProgress(1);
    setIsTearing(true);
    onTearOpen();
    tearTimerRef.current = window.setTimeout(() => {
      setIsTearing(false);
      setPhase("opening");
    }, 460);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== "sealed" || tornRef.current) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start?.active || phase !== "sealed" || tornRef.current) return;
    const dx = Math.abs(e.clientX - start.x);
    const nextProgress = Math.min(1, dx / 115);
    setTearProgress(nextProgress);
    if (nextProgress >= 0.85) {
      dragStartRef.current = null;
      triggerTearOpen();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start?.active || phase !== "sealed" || tornRef.current) return;
    const dx = Math.abs(e.clientX - start.x);
    const dy = Math.abs(e.clientY - start.y);
    if (dx < 18 && dy < 18) {
      triggerTearOpen();
    } else if (tearProgress >= 0.55) {
      triggerTearOpen();
    } else {
      setTearProgress(0);
    }
  };

  const handleFlipCurrentCard = () => {
    if (currentFlipped || !currentCard) return;
    setFlippedIndices((prev) =>
      prev.map((v, idx) => (idx === activeIndex ? true : v))
    );
    setFlipImpactSeq((n) => n + 1);
    playCardFlipSound(currentCard.entry.rank);
  };

  const handleAdvanceCard = () => {
    if (!currentFlipped) {
      handleFlipCurrentCard();
      return;
    }
    if (activeIndex < stageCards.length - 1) {
      setActiveIndex((idx) => idx + 1);
    } else {
      setFlippedIndices(cards.map(() => true));
      setPhase("summary");
      onSkipToSummary();
    }
  };

  const handleRevealAllSummary = () => {
    setFlippedIndices(cards.map(() => true));
    setPhase("summary");
    onSkipToSummary();
  };

  const totalAttrCount = Object.values(result.attributeCounts).reduce(
    (a, b) => a + b,
    0
  );

  const stageSpotlightColor =
    phase === "opening" && currentFlipped
      ? RANK_META[currentCard.entry.rank].color
      : omen.glow;

  const isCurrentHighRank =
    currentFlipped &&
    (currentCard.entry.rank === "UR" || currentCard.entry.rank === "SSR");

  const getStatusBadge = (card: MinedCardResult) => {
    if (duplicateNotice) return "解析済";
    if (newTerms.includes(card.entry.term)) return "NEW";
    if (upgradedTerms.includes(card.entry.term)) return "再発見";
    return undefined;
  };

  const newBadgeCount = duplicateNotice ? 0 : newTerms.length;
  const upgradedBadgeCount = duplicateNotice ? 0 : upgradedTerms.length;

  return (
    <div
      ref={theaterScrollRef}
      role="dialog"
      aria-modal="true"
      aria-label="パック開封シアター"
      onWheel={() => {
        if (autoScrolling) stopAutoScroll();
      }}
      onTouchStart={() => {
        if (autoScrolling) stopAutoScroll();
      }}
      className="fixed inset-0 z-[45] h-dvh overflow-y-auto overscroll-y-contain bg-[#07060A]/96 backdrop-blur-md"
    >
      {/* Ambient Radial + Conic Spotlight */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          style={{
            background: `radial-gradient(circle at 50% 42%, ${stageSpotlightColor}28 0%, transparent 62%)`,
          }}
          className="absolute inset-0 transition-all duration-500"
        />
        {phase !== "summary" && !prefersReducedMotion && (
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, ${omen.ray} 22deg, transparent 48deg, ${omen.ray} 112deg, transparent 142deg, ${omen.ray} 220deg, transparent 255deg, ${omen.ray} 320deg, transparent 360deg)`,
            }}
            className="absolute left-1/2 top-[42%] h-[135vmax] w-[135vmax] -translate-x-1/2 -translate-y-1/2 opacity-50"
          />
        )}
      </div>

      {/* Fullscreen Light Flash on Pack Tear */}
      <AnimatePresence>
        {isTearing && (
          <motion.div
            key="tear_flash_bloom"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.78, 0.15] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            style={{
              background: `radial-gradient(circle at 50% 44%, #FFFFFF 0%, ${omen.glow}CC 38%, transparent 74%)`,
            }}
            className="pointer-events-none fixed inset-0 z-40"
          />
        )}
      </AnimatePresence>

      {/* SSR (極) & UR (異) Full-Viewport Jackpot Awakening Choreography */}
      <AnimatePresence>
        {phase === "opening" && isCurrentHighRank && currentCard && (
          <div
            key={`jackpot_${activeIndex}_${flipImpactSeq}`}
            className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
          >
            {/* Initial Screen Flash */}
            <motion.div
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.52, ease: "easeOut" }}
              style={{
                background:
                  currentCard.entry.rank === "UR"
                    ? "radial-gradient(circle at 50% 46%, #FFFFFF 0%, rgba(224,90,71,0.72) 45%, rgba(0,0,0,0.92) 85%)"
                    : "radial-gradient(circle at 50% 46%, #FFFFFF 0%, rgba(244,208,111,0.72) 45%, rgba(0,0,0,0.9) 85%)",
              }}
              className="absolute inset-0"
            />

            {/* Sky-to-Earth Radiant Summoning Pillar */}
            <motion.div
              initial={{ scaleX: 0.15, opacity: 0.98 }}
              animate={{ scaleX: [0.15, 1.5, 0.7], opacity: [0.98, 0.85, 0] }}
              transition={{ duration: 0.85, ease: "easeOut" }}
              style={{
                background:
                  currentCard.entry.rank === "UR"
                    ? "linear-gradient(90deg, transparent, rgba(224,90,71,0.45), rgba(255,235,230,0.95), rgba(224,90,71,0.45), transparent)"
                    : "linear-gradient(90deg, transparent, rgba(244,208,111,0.45), rgba(255,250,224,0.95), rgba(244,208,111,0.45), transparent)",
              }}
              className="absolute inset-y-0 left-1/2 w-72 -translate-x-1/2 blur-[2px] sm:w-96"
            />

            {/* Giant Sacred Kanji Watermark (極 / 異) */}
            <motion.div
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: [0.55, 1.18, 1.32], opacity: [0, 0.34, 0] }}
              transition={{ duration: 0.95, ease: "easeOut" }}
              style={{
                color:
                  currentCard.entry.rank === "UR" ? "#E05A47" : "#F4D06F",
                textShadow:
                  currentCard.entry.rank === "UR"
                    ? "0 0 60px rgba(224,90,71,0.9)"
                    : "0 0 60px rgba(244,208,111,0.9)",
              }}
              className="absolute inset-0 flex items-center justify-center font-serif text-[230px] font-black select-none sm:text-[330px]"
            >
              {currentCard.entry.rank === "UR" ? "異" : "極"}
            </motion.div>

            {/* Full-Viewport X-Cross Slashes */}
            <motion.div
              initial={{ scaleX: 0, opacity: 1 }}
              animate={{ scaleX: [0, 1.2, 1], opacity: [1, 1, 0] }}
              transition={{ duration: 0.62, ease: "easeOut" }}
              style={{
                background:
                  currentCard.entry.rank === "UR"
                    ? "linear-gradient(90deg, transparent, #FFFFFF, #E05A47, transparent)"
                    : "linear-gradient(90deg, transparent, #FFFFFF, #F4D06F, transparent)",
                boxShadow:
                  currentCard.entry.rank === "UR"
                    ? "0 0 32px #E05A47"
                    : "0 0 32px #F4D06F",
              }}
              className="absolute top-1/2 -right-24 -left-24 h-2.5 -translate-y-1/2 -rotate-[18deg]"
            />
            <motion.div
              initial={{ scaleX: 0, opacity: 1 }}
              animate={{ scaleX: [0, 1.2, 1], opacity: [1, 1, 0] }}
              transition={{ duration: 0.62, delay: 0.08, ease: "easeOut" }}
              style={{
                background:
                  currentCard.entry.rank === "UR"
                    ? "linear-gradient(90deg, transparent, #FFFFFF, #E05A47, transparent)"
                    : "linear-gradient(90deg, transparent, #FFFFFF, #F4D06F, transparent)",
                boxShadow:
                  currentCard.entry.rank === "UR"
                    ? "0 0 28px #E05A47"
                    : "0 0 28px #F4D06F",
              }}
              className="absolute top-1/2 -right-24 -left-24 h-2 -translate-y-1/2 rotate-[18deg]"
            />

            {/* Screen-Wide 20 Radial Starburst Shards */}
            <div className="absolute top-1/2 left-1/2">
              {JACKPOT_SHARDS.map((sh, idx) => (
                <motion.span
                  key={idx}
                  initial={{ x: 0, y: 0, scale: 0.2, rotate: sh.rot, opacity: 1 }}
                  animate={{
                    x: sh.x,
                    y: sh.y,
                    scale: [0.4, 1.35, 0],
                    rotate: sh.rot + 90,
                    opacity: [1, 1, 0],
                  }}
                  transition={{
                    duration: 0.78,
                    delay: sh.delay,
                    ease: "easeOut",
                  }}
                  style={{
                    width: sh.size,
                    height: sh.size,
                    backgroundColor:
                      idx % 3 === 0
                        ? "#FFFFFF"
                        : currentCard.entry.rank === "UR"
                          ? "#E05A47"
                          : "#F4D06F",
                    boxShadow:
                      currentCard.entry.rank === "UR"
                        ? "0 0 14px #E05A47"
                        : "0 0 14px #F4D06F",
                  }}
                  className="absolute"
                />
              ))}
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Minimal Top Bar */}
      <div className="sticky top-0 z-30 border-b border-[#25202B] bg-[#09080D]/95 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md sm:px-4 sm:py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              style={{ backgroundColor: accentColor }}
              className="h-2 w-2 shrink-0 rounded-full"
            />
            <span className="truncate font-serif text-sm font-extrabold text-[#F7F3EA]">
              {packTitle}
            </span>
            <span className="hidden truncate font-mono text-[11px] text-[#857D6E] sm:inline">
              {packSubtitle}
            </span>
          </div>

          {phase !== "summary" ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleRevealAllSummary}
                className="game-btn-slate cursor-pointer px-2.5 py-1.5 font-mono text-xs"
              >
                スキップして一覧へ
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              {summaryCards.length > 6 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      autoScrolling ? stopAutoScroll() : startAutoScroll(0)
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                      autoScrolling
                        ? "border-[#C8A145] bg-[#21190B] text-[#F4D06F]"
                        : "border-[#332D3B] bg-[#141219] text-[#CFC8B8] hover:border-[#7E6A44]"
                    }`}
                  >
                    {autoScrolling ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span>停止</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        <span>自動</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={jumpToBottom}
                    title="最下部へ移動"
                    aria-label="最下部へ移動"
                    className="game-btn-slate inline-flex cursor-pointer items-center gap-1 px-2 py-1.5 font-mono text-[11px]"
                  >
                    <ArrowDown className="h-3 w-3" />
                    <span className="hidden sm:inline">一番下</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="game-btn-slate inline-flex cursor-pointer items-center gap-1 px-2.5 py-1.5 font-serif text-xs font-bold"
              >
                <X className="h-3.5 w-3.5" />
                <span>戻る</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Theater Stage (Entire viewport shakes intensely on SSR/UR awakening) */}
      <motion.div
        key={`viewport_quake_${phase}_${activeIndex}_${currentFlipped}`}
        animate={
          prefersReducedMotion
            ? { x: 0, y: 0, rotate: 0 }
            : phase === "opening" && currentFlipped && isCurrentHighRank
              ? {
                  x: [0, -24, 24, -20, 20, -16, 16, -12, 12, -8, 8, -5, 4, -2, 0],
                  y: [0, 14, -14, 12, -12, 9, -9, 7, -6, 4, -3, 2, 0],
                  rotate: [0, -1.2, 1.2, -1, 1, -0.6, 0.6, 0],
                }
              : isTearing
                ? {
                    x: [0, -8, 8, -6, 6, -4, 4, 0],
                    y: [0, 5, -5, 4, -4, 2, 0],
                  }
                : { x: 0, y: 0, rotate: 0 }
        }
        transition={{
          duration: phase === "opening" && currentFlipped && isCurrentHighRank ? 0.95 : 0.48,
          ease: "easeOut",
        }}
        className="relative z-10 mx-auto max-w-5xl px-4 py-6 sm:py-8"
      >
        <AnimatePresence mode="wait">
          {/* PHASE 1: SEALED HERO PACK */}
          {phase === "sealed" && (
            <motion.div
              key={`sealed_${revealSeq}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.24 }}
              className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center"
            >
              <div className="space-y-2">
                <span
                  className={`inline-block rounded-sm border px-3 py-1 font-serif text-xs font-bold ${omen.badgeClass}`}
                >
                  {omen.label}
                </span>
                <p className="font-mono text-xs text-[#A89F8E]">
                  パック上部をなぞるか、タップして封を切る
                </p>
              </div>

              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  dragStartRef.current = null;
                  if (!tornRef.current) setTearProgress(0);
                }}
                className="relative flex cursor-pointer touch-none select-none items-center justify-center p-2"
              >
                {/* Radial Tear Spark Fountain */}
                {isTearing && (
                  <div className="pointer-events-none absolute top-14 left-1/2 z-40">
                    {TEAR_SPARKS.map((sp, i) => (
                      <motion.span
                        key={i}
                        initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
                        animate={{
                          x: sp.x,
                          y: sp.y,
                          scale: [0.4, 1.3, 0],
                          opacity: [1, 1, 0],
                        }}
                        transition={{
                          duration: 0.42,
                          delay: sp.delay,
                          ease: "easeOut",
                        }}
                        style={{
                          width: sp.size,
                          height: sp.size,
                          backgroundColor: i % 3 === 0 ? "#FFFFFF" : omen.glow,
                          boxShadow: `0 0 12px ${omen.glow}`,
                        }}
                        className="absolute rotate-45"
                      />
                    ))}
                  </div>
                )}

                <BoosterPackArt
                  packId={packId}
                  title={packTitle}
                  cardCount={cards.length}
                  accentColor={accentColor}
                  omenRank={topRank}
                  size="hero"
                  tearProgress={tearProgress}
                  isTearing={isTearing}
                />
              </div>

              <button
                type="button"
                onClick={triggerTearOpen}
                className="game-btn-gold cursor-pointer px-8 py-2.5 font-serif text-sm font-extrabold tracking-wider"
              >
                パックを開封する（{cards.length}枚）
              </button>
            </motion.div>
          )}

          {/* PHASE 2: ONE-BY-ONE CENTER CARD FLIP (LOCKED IDENTICAL SIZE) */}
          {phase === "opening" && currentCard && (
            <motion.div
              key={`opening_${revealSeq}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex min-h-[70vh] flex-col items-center justify-between gap-5 py-2"
            >
              {/* Progress Dots & Quick Skip */}
              <div className="flex w-full max-w-md items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#E3B94E]">
                    {activeIndex + 1} / {stageCards.length}
                    {isMultiPack ? `（全${cards.length}枚厳選）` : ""}
                  </span>
                  <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
                    {stageCards.map((c, idx) => {
                      const done = flippedIndices[idx];
                      const active = idx === activeIndex;
                      const dotColor = done
                        ? RANK_META[c.entry.rank].color
                        : active
                          ? "#F7F3EA"
                          : "#342E3D";
                      return (
                        <button
                          key={`${c.entry.term}_${idx}`}
                          type="button"
                          onClick={() => setActiveIndex(idx)}
                          aria-label={`${idx + 1}枚目へ移動`}
                          className="inline-flex h-8 min-w-[20px] cursor-pointer items-center justify-center px-1"
                        >
                          <span
                            style={{ backgroundColor: dotColor }}
                            className={`h-2 rounded-full transition-all ${
                              active ? "w-5" : "w-2 opacity-80"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRevealAllSummary}
                  className="font-mono text-xs text-[#9E9585] underline underline-offset-4 hover:text-[#E3B94E]"
                >
                  まとめて一覧へ
                </button>
              </div>

              {/* Center Showcase — Fixed identical outer card dimensions */}
              <motion.div
                key={`stage_${activeIndex}_${flipImpactSeq}`}
                animate={
                  prefersReducedMotion
                    ? { x: 0, y: 0 }
                    : currentFlipped && isCurrentHighRank
                      ? {
                          x: [0, -16, 16, -14, 14, -10, 10, -7, 7, -4, 4, 0],
                          y: [0, 10, -10, 8, -8, 6, -6, 4, -3, 2, 0],
                        }
                      : currentFlipped && currentCard.entry.rank === "SR"
                        ? {
                            x: [0, -5, 5, -3, 2, 0],
                            y: [0, 2, -2, 1, 0],
                          }
                        : { x: 0, y: 0 }
                }
                transition={{ duration: isCurrentHighRank ? 0.68 : 0.28, ease: "easeOut" }}
                className="relative flex w-full flex-col items-center justify-center gap-3"
              >
                {/* Persistent Rotating Halo God-Rays Behind Landed SSR / UR */}
                {isCurrentHighRank && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.65 }}
                    animate={
                      prefersReducedMotion
                        ? { opacity: 0.55, scale: 1 }
                        : { opacity: 0.7, scale: 1, rotate: 360 }
                    }
                    transition={{
                      opacity: { duration: 0.35 },
                      scale: { duration: 0.45, ease: "easeOut" },
                      rotate: { duration: 22, repeat: Infinity, ease: "linear" },
                    }}
                    style={{
                      background:
                        currentCard.entry.rank === "UR"
                          ? "conic-gradient(from 0deg, transparent 0deg, rgba(224,90,71,0.34) 15deg, transparent 36deg, rgba(224,90,71,0.24) 75deg, transparent 105deg, rgba(224,90,71,0.34) 160deg, transparent 195deg, rgba(224,90,71,0.26) 250deg, transparent 290deg, rgba(224,90,71,0.3) 330deg, transparent 360deg)"
                          : "conic-gradient(from 0deg, transparent 0deg, rgba(244,208,111,0.34) 15deg, transparent 36deg, rgba(244,208,111,0.24) 75deg, transparent 105deg, rgba(244,208,111,0.34) 160deg, transparent 195deg, rgba(244,208,111,0.26) 250deg, transparent 290deg, rgba(244,208,111,0.3) 330deg, transparent 360deg)",
                      maskImage:
                        "radial-gradient(circle, black 30%, transparent 70%)",
                      WebkitMaskImage:
                        "radial-gradient(circle, black 30%, transparent 70%)",
                    }}
                    className="pointer-events-none absolute top-1/2 left-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2"
                  />
                )}

                {isCurrentHighRank && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.65, y: -8 }}
                    animate={{ opacity: 1, scale: [0.65, 1.15, 1], y: 0 }}
                    transition={{ duration: 0.38, ease: "easeOut" }}
                    className={`relative z-20 rounded-sm border-2 px-5 py-1 font-serif text-xs font-extrabold tracking-[0.26em] shadow-xl ${
                      currentCard.entry.rank === "UR"
                        ? "border-[#E05A47] bg-[#2D100D] text-[#FFD0C9] shadow-[0_0_24px_rgba(224,90,71,0.6)]"
                        : "border-[#F4D06F] bg-[#2A1F0A] text-[#FFE8A3] shadow-[0_0_24px_rgba(244,208,111,0.55)]"
                    }`}
                  >
                    {currentCard.entry.rank === "UR"
                      ? "◆ 未知言霊『異』顕現 ◆"
                      : "★ 極致言霊『極』降臨 ★"}
                  </motion.div>
                )}

                <div
                  style={{ perspective: "1100px" }}
                  className="relative h-[284px] w-[224px] sm:h-[304px] sm:w-[242px]"
                >
                  {/* Pre-flip Tension Aura & Rising Embers for SR+ */}
                  {!currentFlipped &&
                    (currentCard.entry.rank === "UR" ||
                      currentCard.entry.rank === "SSR" ||
                      currentCard.entry.rank === "SR") && (
                      <div className="pointer-events-none absolute -inset-4 overflow-hidden">
                        <motion.div
                          animate={{
                            opacity: [0.25, 0.75, 0.25],
                            scale: [0.98, 1.04, 0.98],
                          }}
                          transition={{
                            duration: 1.4,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                          style={{
                            borderColor: RANK_META[currentCard.entry.rank].color,
                          }}
                          className="absolute inset-2 border"
                        />
                        {EMBER_MOTES.map((m, idx) => (
                          <motion.span
                            key={idx}
                            initial={{ y: 260, opacity: 0 }}
                            animate={{
                              y: -20,
                              opacity: [0, 0.95, 0],
                            }}
                            transition={{
                              duration: m.duration,
                              delay: m.delay,
                              repeat: Infinity,
                              ease: "easeOut",
                            }}
                            style={{
                              left: m.left,
                              backgroundColor:
                                RANK_META[currentCard.entry.rank].color,
                              boxShadow: `0 0 8px ${RANK_META[currentCard.entry.rank].color}`,
                            }}
                            className="absolute h-1.5 w-1.5 rounded-full"
                          />
                        ))}
                      </div>
                    )}

                  <AnimatePresence mode="wait">
                    {!currentFlipped ? (
                      <button
                        key={`back_${activeIndex}`}
                        type="button"
                        onClick={handleFlipCurrentCard}
                        className="relative block h-full w-full cursor-pointer text-center"
                      >
                        <motion.div
                          initial={{ scale: 0.92, opacity: 0 }}
                          animate={
                            currentCard.entry.rank === "UR"
                              ? {
                                  scale: 1,
                                  opacity: 1,
                                  x: [0, -6, 6, -7, 7, -5, 5, -3, 3, 0],
                                  y: [0, 4, -4, 5, -5, 3, -3, 2, 0],
                                  rotate: [0, -2.8, 3, -2.5, 2.5, -1.5, 1.5, 0],
                                }
                              : currentCard.entry.rank === "SSR"
                                ? {
                                    scale: 1,
                                    opacity: 1,
                                    x: [0, -5, 5, -5, 5, -3, 3, 0],
                                    y: [0, 3, -3, 3.5, -3.5, 2, -2, 0],
                                    rotate: [0, -2.2, 2.2, -1.8, 1.8, -1, 1, 0],
                                  }
                                : currentCard.entry.rank === "SR"
                                  ? {
                                      scale: 1,
                                      opacity: 1,
                                      x: [0, -1.8, 1.8, 0, 0, 0, 0],
                                    }
                                  : { scale: 1, opacity: 1 }
                          }
                          exit={{ scale: 1.06, rotateY: 88, opacity: 0 }}
                          transition={
                            currentCard.entry.rank === "UR" ||
                            currentCard.entry.rank === "SSR" ||
                            currentCard.entry.rank === "SR"
                              ? {
                                  scale: { duration: 0.18 },
                                  opacity: { duration: 0.18 },
                                  x: {
                                    duration:
                                      currentCard.entry.rank === "UR"
                                        ? 0.34
                                        : currentCard.entry.rank === "SSR"
                                          ? 0.42
                                          : 1.2,
                                    repeat: Infinity,
                                    ease: "linear",
                                  },
                                  y: {
                                    duration:
                                      currentCard.entry.rank === "UR"
                                        ? 0.34
                                        : 0.42,
                                    repeat: Infinity,
                                    ease: "linear",
                                  },
                                  rotate: {
                                    duration:
                                      currentCard.entry.rank === "UR"
                                        ? 0.34
                                        : 0.42,
                                    repeat: Infinity,
                                    ease: "linear",
                                  },
                                }
                              : { duration: 0.16, ease: "easeIn" }
                          }
                          style={{
                            borderColor:
                              currentCard.entry.rank === "UR"
                                ? "#E05A47"
                                : currentCard.entry.rank === "SSR"
                                  ? "#C9A449"
                                  : currentCard.entry.rank === "SR"
                                    ? "#B5AB96"
                                    : "#4F4028",
                            boxShadow:
                              currentCard.entry.rank === "UR"
                                ? "0 0 42px rgba(224,90,71,0.5)"
                                : currentCard.entry.rank === "SSR"
                                  ? "0 0 36px rgba(201,164,73,0.42)"
                                  : "0 16px 36px rgba(0,0,0,0.65)",
                          }}
                          className="relative flex h-full w-full flex-col items-center justify-center border-2 bg-gradient-to-br from-[#191522] via-[#0E0C13] to-[#17130E] p-5 text-center transition-colors hover:brightness-110"
                        >
                          <div className="pointer-events-none absolute inset-2.5 border border-dashed border-[#8A7348]/35" />
                          <motion.div
                            animate={
                              currentCard.entry.rank === "UR" ||
                              currentCard.entry.rank === "SSR"
                                ? { scale: [1, 1.07, 1] }
                                : undefined
                            }
                            transition={{
                              duration: 1.2,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            style={{
                              borderColor: RANK_META[currentCard.entry.rank].color,
                              color: RANK_META[currentCard.entry.rank].color,
                            }}
                            className="flex h-20 w-20 items-center justify-center rounded-full border-2 bg-[#0B0A0E]/90 font-serif text-4xl font-extrabold"
                          >
                            語
                          </motion.div>
                          <div className="mt-5 font-serif text-xs font-extrabold tracking-widest text-[#E3B94E]">
                            {currentCard.entry.rank === "UR"
                              ? "！！未知の波動！！"
                              : currentCard.entry.rank === "SSR"
                                ? "！極上の気配！"
                                : "タップしてめくる"}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-[#8E8677]">
                            {activeIndex + 1} / {stageCards.length}
                          </div>
                        </motion.div>
                      </button>
                    ) : (
                      <motion.div
                        key={`front_${activeIndex}`}
                        initial={{ scale: 0.88, rotateY: -88, opacity: 0 }}
                        animate={{
                          scale: isCurrentHighRank
                            ? [0.76, 1.18, 0.98, 1]
                            : [0.9, 1.06, 1],
                          rotateY: 0,
                          opacity: 1,
                        }}
                        transition={{
                          duration: isCurrentHighRank ? 0.42 : 0.28,
                          ease: "easeOut",
                        }}
                        className="relative h-full w-full"
                      >
                        {/* Diagonal Slash Light Streak (SR tier) */}
                        {currentCard.entry.rank === "SR" && (
                          <motion.div
                            initial={{ scaleX: 0, opacity: 0.95 }}
                            animate={{ scaleX: [0, 1.5, 0], opacity: [0.95, 1, 0] }}
                            transition={{ duration: 0.42, ease: "easeOut" }}
                            style={{
                              background: `linear-gradient(90deg, transparent, #FFFFFF, ${RANK_META[currentCard.entry.rank].color}, transparent)`,
                              boxShadow: `0 0 24px ${RANK_META[currentCard.entry.rank].color}`,
                            }}
                            className="pointer-events-none absolute top-1/2 -right-14 -left-14 z-30 h-2 -translate-y-1/2 -rotate-12"
                          />
                        )}

                        {/* Expanding Shockwave Rings */}
                        <motion.div
                          initial={{ opacity: 0.9, scale: 0.9 }}
                          animate={{ opacity: 0, scale: 1.4 }}
                          transition={{ duration: 0.55, ease: "easeOut" }}
                          style={{
                            borderColor: RANK_META[currentCard.entry.rank].color,
                          }}
                          className="pointer-events-none absolute inset-0 z-20 border-2"
                        />
                        {isCurrentHighRank && (
                          <motion.div
                            initial={{ opacity: 0.85, scale: 0.94 }}
                            animate={{ opacity: 0, scale: 1.65 }}
                            transition={{
                              duration: 0.72,
                              delay: 0.08,
                              ease: "easeOut",
                            }}
                            style={{
                              borderColor:
                                RANK_META[currentCard.entry.rank].color,
                            }}
                            className="pointer-events-none absolute inset-0 z-20 border"
                          />
                        )}

                        {/* Radial Card Sparks on Reveal */}
                        {(currentCard.entry.rank === "UR" ||
                          currentCard.entry.rank === "SSR" ||
                          currentCard.entry.rank === "SR") && (
                          <div className="pointer-events-none absolute top-1/2 left-1/2 z-30">
                            {FLIP_SPARKS.map((sp, i) => (
                              <motion.span
                                key={i}
                                initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
                                animate={{
                                  x: sp.x,
                                  y: sp.y,
                                  scale: [0.4, 1.25, 0],
                                  opacity: [1, 1, 0],
                                }}
                                transition={{
                                  duration: 0.55,
                                  delay: sp.delay,
                                  ease: "easeOut",
                                }}
                                style={{
                                  width: sp.size,
                                  height: sp.size,
                                  backgroundColor:
                                    i % 3 === 0
                                      ? "#FFFFFF"
                                      : RANK_META[currentCard.entry.rank].color,
                                  boxShadow: `0 0 10px ${RANK_META[currentCard.entry.rank].color}`,
                                }}
                                className="absolute rotate-45"
                              />
                            ))}
                          </div>
                        )}

                        {/* Continuous Violent Power-Surge Tremble on Revealed SSR / UR Card */}
                        <div
                          onClick={() => onInspectCard(currentCard)}
                          className="h-full w-full cursor-pointer"
                        >
                          <motion.div
                            animate={
                              isCurrentHighRank
                                ? {
                                    x: [0, -4, 4, -3.5, 3.5, -2.5, 2.5, 0],
                                    y: [0, 2.5, -2.5, 2, -2, 1.5, -1.5, 0],
                                    rotate: [0, -1.2, 1.2, -1, 1, -0.5, 0.5, 0],
                                  }
                                : { x: 0, y: 0, rotate: 0 }
                            }
                            transition={
                              isCurrentHighRank
                                ? {
                                    duration:
                                      currentCard.entry.rank === "UR" ? 0.18 : 0.24,
                                    repeat: Infinity,
                                    ease: "linear",
                                  }
                                : { duration: 0 }
                            }
                            className="pointer-events-none h-full w-full"
                          >
                            <WordCard
                              word={currentCard.entry}
                              plusLevel={0}
                              learningStatus={wordLearningStatus?.[currentCard.entry.term]}
                              badgeText={getStatusBadge(currentCard)}
                              inDeck={deckPoolTerms.includes(currentCard.entry.term)}
                              isAce={aceTerm === currentCard.entry.term}
                              disableLift
                              className="!h-full !w-full shadow-[0_24px_56px_rgba(0,0,0,0.82)]"
                            />
                          </motion.div>
                        </div>

                        {/* Continuous Holographic Foil Sweep for SR / SSR / UR */}
                        {(currentCard.entry.rank === "UR" ||
                          currentCard.entry.rank === "SSR" ||
                          currentCard.entry.rank === "SR") && (
                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            <motion.div
                              animate={{ x: ["-130%", "230%"] }}
                              transition={{
                                duration: 1.6,
                                repeat: Infinity,
                                repeatDelay: 1.2,
                                ease: "easeInOut",
                              }}
                              className="h-full w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                            />
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="w-full max-w-md">
                  {currentFlipped ? (() => {
                    const currentTerm = currentCard.entry.term;
                    const currentStatus = wordLearningStatus?.[currentTerm];
                    const isDefLoading = stageDefLookup?.term !== currentTerm;
                    const stageDefs =
                      stageDefLookup?.term === currentTerm
                        ? stageDefLookup.result.defs
                        : [];
                    return (
                      <div className="space-y-2 border border-[#3E3427] bg-[#141219]/95 px-3.5 py-2.5 text-left">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#A89262]">
                            <BookOpen className="h-3 w-3" />
                            <span>言葉の意味</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectCard(currentCard)}
                            className="cursor-pointer font-mono text-[10px] text-[#9E9585] underline hover:text-[#E3B94E]"
                          >
                            詳細・辞典を開く
                          </button>
                        </div>

                        {isDefLoading ? (
                          <p className="text-xs text-[#8F8779]">語釈を読み込み中…</p>
                        ) : stageDefs.length > 0 ? (
                          <ul className="space-y-1 text-xs leading-snug text-[#EFE7D6]">
                            {stageDefs.slice(0, 2).map((d, i) => (
                              <li key={i} className="line-clamp-2">
                                <span className="mr-1 font-mono text-[10px] text-[#8A7348]">
                                  {i + 1}.
                                </span>
                                {d}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#9E9585]">
                            辞書語釈が見つかりませんでした（詳細からWeb辞典で確認できます）
                          </p>
                        )}

                        {onSetWordLearningStatus && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                            {currentStatus === "mastered" ? (
                              <span className="inline-flex items-center gap-1 border border-[#3C7D60] bg-[#142D22] px-2.5 py-1 font-mono text-[11px] font-bold text-[#7AC7A2]">
                                <Sparkles className="h-3 w-3" />
                                <span>★ 意味クイズ習得済み</span>
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetWordLearningStatus(
                                      currentTerm,
                                      currentStatus === "known" ? null : "known"
                                    )
                                  }
                                  className={`cursor-pointer border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                                    currentStatus === "known"
                                      ? "border-[#5D8C78] bg-[#172A22] text-[#9DE2C1]"
                                      : "border-[#3A332A] bg-[#0B0A0E] text-[#CFC8B8] hover:border-[#6B6254]"
                                  }`}
                                >
                                  {currentStatus === "known" ? "✓ 知ってた" : "知ってた"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetWordLearningStatus(
                                      currentTerm,
                                      currentStatus === "learning" ? null : "learning"
                                    )
                                  }
                                  className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                                    currentStatus === "learning"
                                      ? "border-[#D4AF37] bg-[#2D230E] text-[#F4D06F]"
                                      : "border-[#3A332A] bg-[#0B0A0E] text-[#CFC8B8] hover:border-[#D4AF37] hover:text-[#F4D06F]"
                                  }`}
                                >
                                  <Lightbulb className="h-3 w-3" />
                                  <span>
                                    {currentStatus === "learning"
                                      ? "✓ 覚えるリスト入り"
                                      : "初めて知った！(覚える)"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <p className="text-center font-mono text-[11px] text-[#8F8779]">
                      カードをタップしても開けます
                    </p>
                  )}
                </div>
              </motion.div>

              {/* Clean Single Bottom Action */}
              <div className="flex items-center justify-center gap-3">
                {currentFlipped ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onTogglePool(currentCard.entry.term)}
                      className={`cursor-pointer rounded-sm border px-4 py-2 font-mono text-xs font-bold transition-colors ${
                        deckPoolTerms.includes(currentCard.entry.term)
                          ? "border-[#3C7D60] bg-[#163427] text-[#CBEAD9]"
                          : "game-btn-slate"
                      }`}
                    >
                      {deckPoolTerms.includes(currentCard.entry.term)
                        ? "✓ 辞書登録済み"
                        : "辞書に追加"}
                    </button>

                    <button
                      type="button"
                      onClick={handleAdvanceCard}
                      className="game-btn-gold cursor-pointer px-7 py-2 font-serif text-sm font-extrabold"
                    >
                      {activeIndex < stageCards.length - 1
                        ? "次のカードへ"
                        : "結果一覧へ"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleFlipCurrentCard}
                    className="game-btn-gold cursor-pointer px-8 py-2.5 font-serif text-sm font-extrabold"
                  >
                    このカードをめくる
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* PHASE 3: CALM, UNCLUTTERED SUMMARY */}
          {phase === "summary" && (
            <motion.div
              key={`summary_${revealSeq}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="space-y-6 pb-[calc(3rem+env(safe-area-inset-bottom))]"
            >
              <SummonPortalFlash
                revealSeq={revealSeq}
                hasUR={cards.some((c) => c.entry.rank === "UR")}
                hasSSR={cards.some((c) => c.entry.rank === "SSR")}
              />

              {/* Single Clean Result Heading */}
              <div className="border-b border-[#25202B] pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-serif text-xl font-extrabold text-[#F7F3EA]">
                      獲得カード（{cards.length}枚）
                    </h2>
                    {newBadgeCount > 0 && (
                      <span className="border border-[#3C7D60] bg-[#142D22] px-2 py-0.5 font-mono text-[11px] font-bold text-[#BBEAD4]">
                        NEW {newBadgeCount}
                      </span>
                    )}
                    {upgradedBadgeCount > 0 && (
                      <span className="border border-[#6A5730] bg-[#1E180B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#E3B94E]">
                        再発見 {upgradedBadgeCount}
                      </span>
                    )}
                    {earnedPackPoints > 0 && (
                      <span className="border border-[#5A4722] bg-[#19140B] px-2 py-0.5 font-mono text-[11px] text-[#E3B94E]">
                        結晶 +{earnedPackPoints}pt
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-[#857D6E]">
                    カードをクリックで詳細確認できます
                  </p>
                </div>
              </div>

              {duplicateNotice && (
                <div className="flex items-start gap-2 border border-[#4A3D28] bg-[#16130E] px-3 py-2 text-xs text-[#D5B567]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    直近で採掘済みの文章のため、今回はカード解析のみ表示しています。
                  </span>
                </div>
              )}

              {result.repeatedTerms.length > 0 && (
                <div className="flex items-start gap-2 border border-[#5C3530] bg-[#211414] px-3 py-2 text-xs text-[#E58A7E]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    過度な連呼を検出（{result.repeatedTerms.join("・")}）：『不』カードとして排出されました。
                  </span>
                </div>
              )}

              {/* Drawn Cards Grid with Quiet Per-Card Toggle */}
              <div
                className={
                  summaryCards.length <= 4
                    ? "grid grid-cols-2 gap-4 sm:grid-cols-4"
                    : "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
                }
              >
                {summaryCards.map((item, idx) => {
                  const inPool = deckPoolTerms.includes(item.entry.term);
                  return (
                    <motion.div
                      key={`${revealSeq}_${item.entry.term}_${idx}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: idx * 0.03 }}
                      className="flex flex-col gap-1.5"
                    >
                      <WordCard
                        word={item.entry}
                        plusLevel={0}
                        learningStatus={wordLearningStatus?.[item.entry.term]}
                        badgeText={getStatusBadge(item)}
                        inDeck={inPool}
                        isAce={aceTerm === item.entry.term}
                        onClick={() => onInspectCard(item)}
                      />
                      {onSetWordLearningStatus && (() => {
                        const status = wordLearningStatus?.[item.entry.term];
                        if (status === "mastered") {
                          return (
                            <div className="flex items-center justify-center border border-[#3C7D60]/70 bg-[#142D22] py-0.5 font-mono text-[10px] font-bold text-[#7AC7A2]">
                              ★ 習得済み
                            </div>
                          );
                        }
                        return (
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onSetWordLearningStatus(
                                  item.entry.term,
                                  status === "known" ? null : "known"
                                )
                              }
                              className={`cursor-pointer border py-0.5 font-mono text-[10px] transition-colors ${
                                status === "known"
                                  ? "border-[#5D8C78] bg-[#172A22] font-bold text-[#9DE2C1]"
                                  : "border-[#2A241E] bg-[#0B0A0E] text-[#8F8779] hover:text-[#EFE7D6]"
                              }`}
                            >
                              {status === "known" ? "✓ 知ってた" : "知ってた"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSetWordLearningStatus(
                                  item.entry.term,
                                  status === "learning" ? null : "learning"
                                )
                              }
                              className={`cursor-pointer border py-0.5 font-mono text-[10px] transition-colors ${
                                status === "learning"
                                  ? "border-[#D4AF37] bg-[#2D230E] font-bold text-[#F4D06F]"
                                  : "border-[#2A241E] bg-[#0B0A0E] text-[#8F8779] hover:border-[#D4AF37] hover:text-[#F4D06F]"
                              }`}
                            >
                              {status === "learning" ? "✓ 覚える" : "初見・覚える"}
                            </button>
                          </div>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => onTogglePool(item.entry.term)}
                        className={`flex cursor-pointer items-center justify-center gap-1 py-1 font-mono text-[11px] transition-colors ${
                          inPool
                            ? "text-[#7AC7A2]"
                            : "text-[#A89F8E] hover:text-[#E3B94E]"
                        }`}
                      >
                        {inPool ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>辞書登録済み</span>
                          </>
                        ) : (
                          <span>+ 辞書に入れる</span>
                        )}
                      </button>
                    </motion.div>
                  );
                })}
              </div>

              {/* Quiet Single Utility & Action Footer */}
              <div className="flex flex-col justify-between gap-4 border-t border-[#25202B] pt-4 sm:flex-row sm:items-center">
                {/* Left: Compact Attribute Ratios */}
                {totalAttrCount > 0 ? (
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                    {(
                      ["logic", "emotion", "sense", "matter"] as Attribute[]
                    ).map((attr) => {
                      const count = result.attributeCounts[attr];
                      if (count === 0) return null;
                      const pct = Math.round((count / totalAttrCount) * 100);
                      return (
                        <span
                          key={attr}
                          style={{ color: ATTR_META[attr].color }}
                        >
                          {ATTR_META[attr].label} {pct}%
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div />
                )}

                {/* Right: 投稿 / 画像保存 / もう一度引く / 戻る */}
                <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      openXShareIntent(
                        buildMiningShareText(cards, result.totalExtractedWords)
                      )
                    }
                    className="cursor-pointer border border-[#7D7568] bg-[#1B1921] px-4 py-2 font-mono text-xs font-bold text-[#F2ECE0] transition-colors hover:border-[#F2ECE0] hover:bg-[#26232E]"
                  >
                    𝕏 投稿
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadMiningShareImage(
                        cards,
                        result.totalExtractedWords
                      );
                      setSavedShareImg(true);
                    }}
                    className="game-btn-slate cursor-pointer px-4 py-2 font-serif text-xs font-bold"
                  >
                    {savedShareImg ? "画像保存済み" : "画像保存"}
                  </button>
                  {canDrawAgain && onDrawAgain && (
                    <button
                      type="button"
                      onClick={onDrawAgain}
                      className="game-btn-gold cursor-pointer px-5 py-2 font-serif text-xs font-extrabold"
                    >
                      {drawAgainLabel ?? "もう一度引く"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="game-btn-slate cursor-pointer px-5 py-2 font-serif text-xs font-bold"
                  >
                    戻る
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
