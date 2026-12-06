"use client";

import { motion } from "framer-motion";
import type { Rank } from "@/types/game";

const PACK_KANJI_MAP: Record<string, string> = {
  all_pack: "万",
  logic_pack: "論",
  emotion_pack: "情",
  sense_pack: "感",
  taboo_combo_pack: "禁",
  idiom_pack: "極",
  maniac_pack: "異",
  mining_pack: "言",
  vocab_v1: "壱",
  vocab_v2: "弐",
};

interface BoosterPackArtProps {
  packId: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  cardCount: number;
  accentColor?: string;
  omenRank?: Rank;
  isFree?: boolean;
  progressText?: string;
  size?: "shelf" | "hero";
  tearProgress?: number;
  isTearing?: boolean;
}

/**
 * Physical vertical booster pack illustration with crimped foil edges,
 * diagonal sheen, wax-seal kanji emblem, and rarity aura omens.
 */
export function BoosterPackArt({
  packId,
  title,
  subtitle,
  badgeText,
  cardCount,
  accentColor = "#E3B94E",
  omenRank,
  isFree = false,
  progressText,
  size = "shelf",
  tearProgress = 0,
  isTearing = false,
}: BoosterPackArtProps) {
  const isHero = size === "hero";
  const kanji =
    PACK_KANJI_MAP[packId] ?? (packId.startsWith("vocab_") ? "新" : "語");
  const isUR = omenRank === "UR";
  const isSSR = omenRank === "SSR";
  const isF = omenRank === "F";

  const glowColor = isUR
    ? "#E05A47"
    : isSSR
      ? "#F4D06F"
      : isF
        ? "#9F7AEA"
        : accentColor;

  return (
    <motion.div
      animate={
        isTearing
          ? {
              x: [0, -6, 7, -5, 5, -2, 0],
              rotate: [0, -2, 2.2, -1.5, 1.5, 0],
              scale: [1, 1.04, 1.06, 1.02],
            }
          : isHero && tearProgress > 0
            ? { scale: 1 + tearProgress * 0.025 }
            : isHero && (isUR || isSSR)
              ? {
                  x: [0, -2, 2, -1.5, 1.5, 0, 0, 0, 0],
                  rotate: [0, -0.9, 0.9, -0.6, 0.6, 0, 0, 0, 0],
                }
              : { x: 0, rotate: 0, scale: 1 }
      }
      transition={
        isTearing
          ? { duration: 0.42, ease: "easeOut" }
          : isHero && tearProgress === 0 && (isUR || isSSR)
            ? {
                duration: isUR ? 0.8 : 1.05,
                repeat: Infinity,
                ease: "easeInOut",
              }
            : { duration: 0.1 }
      }
      style={{
        borderColor: glowColor,
        boxShadow: isHero
          ? isTearing
            ? `0 0 90px ${glowColor}, 0 0 140px ${glowColor}99`
            : isUR || isSSR
              ? `0 0 56px ${glowColor}66, 0 18px 40px rgba(0,0,0,0.75)`
              : `0 0 28px ${glowColor}38, 0 16px 36px rgba(0,0,0,0.7)`
          : `0 8px 20px rgba(0,0,0,0.55)`,
      }}
      className={`relative flex select-none flex-col justify-between overflow-hidden rounded-[6px] border-2 bg-gradient-to-b from-[#231D2B] via-[#131018] to-[#0A080D] ${
        isHero ? "h-[360px] w-[246px] sm:h-[410px] sm:w-[276px]" : "h-[248px] w-full"
      }`}
    >
      {/* Top Crimped Foil Tear Strip */}
      <motion.div
        animate={
          isTearing
            ? { y: -76, x: -24, rotate: -14, opacity: 0 }
            : { x: tearProgress * 22, rotate: tearProgress * -3 }
        }
        transition={isTearing ? { duration: 0.36, ease: "easeOut" } : { duration: 0 }}
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 5px)",
          borderBottomColor: `${glowColor}88`,
        }}
        className={`relative z-20 flex items-center justify-between border-b-2 border-dashed bg-[#2A2233] px-3 ${
          isHero ? "h-11" : "h-7"
        }`}
      >
        <span
          style={{ color: glowColor }}
          className="font-mono text-[10px] font-extrabold tracking-widest"
        >
          語彙召喚
        </span>
        {isFree && !isHero ? (
          <span className="rounded bg-[#26875D] px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-white shadow-sm">
            無料・{cardCount}枚
          </span>
        ) : (
          <span className="font-mono text-[10px] font-bold text-[#DCD4C2]">
            {cardCount}枚入
          </span>
        )}
      </motion.div>

      {/* Light Beam Erupting Along Tear Seam */}
      {isHero && (tearProgress > 0 || isTearing) && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={
            isTearing
              ? {
                  width: "160%",
                  height: ["4px", "18px", "2px"],
                  opacity: [1, 1, 0],
                }
              : {
                  width: `${Math.max(10, Math.round(tearProgress * 100))}%`,
                  height: "4px",
                  opacity: 0.95,
                }
          }
          transition={isTearing ? { duration: 0.44, ease: "easeOut" } : { duration: 0 }}
          style={{
            background: `linear-gradient(90deg, #FFFFFF, ${glowColor}, #FFFFFF)`,
            boxShadow: `0 0 24px ${glowColor}, 0 0 44px #FFFFFF`,
          }}
          className="pointer-events-none absolute top-11 left-0 z-30 -translate-y-1/2 rounded-full"
        />
      )}

      {/* Metallic Foil Sweep */}
      <motion.span
        aria-hidden="true"
        animate={{ x: ["-140%", "240%"] }}
        transition={{
          duration: isHero ? 2.2 : 3.2,
          repeat: Infinity,
          repeatDelay: isHero ? 0.9 : 2.2,
          ease: "easeInOut",
        }}
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
      />

      {/* Inner Vertical Foil Highlight */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at 50% 44%, ${glowColor}2B 0%, transparent 66%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Center Pack Artwork */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 text-center">
        {badgeText && (
          <span
            style={{ color: glowColor, borderColor: `${glowColor}66` }}
            className="mb-2 rounded-full border bg-[#0B0A0E]/80 px-2.5 py-0.5 font-mono text-[10px] font-bold"
          >
            {badgeText}
          </span>
        )}

        {/* Crest Seal */}
        <div
          style={{
            borderColor: glowColor,
            boxShadow: `0 0 20px ${glowColor}44, inset 0 0 12px ${glowColor}22`,
          }}
          className={`flex items-center justify-center rounded-full border-2 bg-[#0B0A0E]/90 ${
            isHero ? "h-24 w-24 sm:h-28 sm:w-28" : "h-14 w-14"
          }`}
        >
          <span
            style={{ color: glowColor }}
            className={`font-serif font-extrabold ${
              isHero ? "text-5xl sm:text-6xl" : "text-2xl"
            }`}
          >
            {kanji}
          </span>
        </div>

        <h3
          className={`mt-2.5 font-serif font-extrabold leading-tight text-[#F7F3EA] ${
            isHero ? "text-xl sm:text-2xl" : "text-sm sm:text-base"
          }`}
        >
          {title}
        </h3>

        {subtitle && (
          <p
            className={`mt-1 line-clamp-2 leading-snug text-[#B8B0A0] ${
              isHero ? "text-xs" : "text-[10px]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>

      {/* Bottom Crimped Foil Edge */}
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 5px)",
          borderTopColor: `${glowColor}55`,
        }}
        className={`relative z-10 flex items-center justify-between border-t bg-[#1B1722] px-3 font-mono ${
          isHero ? "h-10 text-xs" : "h-8 text-[10px]"
        }`}
      >
        <span className="text-[#968E7E]">{progressText ?? "言霊封入"}</span>
        <span style={{ color: glowColor }} className="font-extrabold">
          {isHero ? (isTearing ? "開封中！" : "なぞる / タップ") : "引く ›"}
        </span>
      </div>
    </motion.div>
  );
}
