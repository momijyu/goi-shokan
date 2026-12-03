"use client";

import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Sparkles, Scissors } from "lucide-react";
import type { Rank } from "@/types/game";

interface ExcavationBannerBurstProps {
  revealSeq: number;
  newCount: number;
  upgradedCount: number;
  hasUR: boolean;
  hasSSR: boolean;
  isDuplicate: boolean;
  bannerLabel?: string;
  earnedPackPoints?: number;
}

const BURST_PARTICLES = [
  { x: -160, y: -60 },
  { x: 165, y: -55 },
  { x: -220, y: 15 },
  { x: 225, y: 20 },
  { x: -110, y: -95 },
  { x: 115, y: -90 },
  { x: -140, y: 85 },
  { x: 145, y: 90 },
  { x: 0, y: -110 },
  { x: 0, y: 105 },
];

/**
 * Brief high-energy summon ritual seal shown right before pack cards appear.
 */
export function SummonCeremonyPanel() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.18 }}
      className="kaku-frame relative flex flex-col items-center justify-center overflow-hidden py-14 text-center"
    >
      <div
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at center, rgba(212,175,55,0.22) 0%, transparent 65%)",
        }}
        className="pointer-events-none absolute inset-0"
      />
      <motion.svg
        viewBox="0 0 120 120"
        animate={{ rotate: 180, scale: [0.82, 1.06, 0.96] }}
        transition={{ duration: 0.48, ease: "easeInOut" }}
        className="h-24 w-24 text-[#E3B94E] drop-shadow-[0_0_18px_rgba(244,208,111,0.55)]"
      >
        <polygon
          points="60,6 98,22 114,60 98,98 60,114 22,98 6,60 22,22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <rect
          x="26"
          y="26"
          width="68"
          height="68"
          fill="none"
          stroke="#F4D06F"
          strokeWidth="1.8"
          transform="rotate(45 60 60)"
        />
        <circle cx="60" cy="60" r="18" fill="none" stroke="#E05A47" strokeWidth="2" />
      </motion.svg>
      <motion.p
        initial={{ opacity: 0.4, letterSpacing: "0.18em" }}
        animate={{ opacity: 1, letterSpacing: "0.32em" }}
        transition={{ duration: 0.35 }}
        className="mt-3 font-serif text-base font-extrabold text-[#F7F3EA]"
      >
        言霊召喚 — 解析中
      </motion.p>
    </motion.div>
  );
}

/**
 * Full-panel summon burst overlay triggered right when a pack is excavated.
 */
export function SummonPortalFlash({
  revealSeq,
  hasUR,
  hasSSR,
}: {
  revealSeq: number;
  hasUR: boolean;
  hasSSR: boolean;
}) {
  const accent = hasUR
    ? "rgba(224, 90, 71, 0.45)"
    : hasSSR
      ? "rgba(244, 208, 111, 0.4)"
      : "rgba(212, 175, 55, 0.24)";
  const sparkColor = hasUR ? "#F07167" : hasSSR ? "#F4D06F" : "#E3B94E";

  return (
    <div
      key={`portal_flash_${revealSeq}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden"
    >
      <motion.div
        initial={{ opacity: 0.95, scale: 0.84 }}
        animate={{ opacity: 0, scale: 1.18 }}
        transition={{ duration: hasUR ? 0.78 : 0.56, ease: "easeOut" }}
        style={{
          background: `radial-gradient(circle at 50% 35%, ${accent} 0%, transparent 68%)`,
        }}
        className="absolute inset-0"
      />
      {(hasUR || hasSSR) && (
        <motion.div
          initial={{ scale: 0.3, opacity: 0.9, rotate: 0 }}
          animate={{ scale: 2.2, opacity: 0, rotate: 90 }}
          transition={{ duration: 0.72, ease: "easeOut" }}
          style={{ borderColor: sparkColor }}
          className="h-36 w-36 rounded-full border-2"
        />
      )}
      {BURST_PARTICLES.map((p, idx) => (
        <motion.span
          key={`${p.x}_${p.y}`}
          initial={{ x: 0, y: -40, scale: 1.3, opacity: 0.95 }}
          animate={{
            x: p.x * (hasUR ? 1.35 : 1),
            y: -40 + p.y * (hasUR ? 1.35 : 1),
            scale: 0.2,
            opacity: 0,
          }}
          transition={{ duration: 0.62, delay: idx * 0.015, ease: "easeOut" }}
          style={{ backgroundColor: idx % 2 === 0 ? "#F7F3EA" : sparkColor }}
          className="absolute h-2 w-2"
        />
      ))}
    </div>
  );
}

/**
 * Displays a crisp celebratory highlight strip & scan flash when a pack is excavated.
 */
export function ExcavationBannerBurst({
  revealSeq,
  newCount,
  upgradedCount,
  hasUR,
  hasSSR,
  isDuplicate,
  bannerLabel,
  earnedPackPoints = 0,
}: ExcavationBannerBurstProps) {
  return (
    <motion.div
      key={`burst_${revealSeq}`}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="relative mb-3 overflow-hidden border border-[#5A4722] bg-[#16130E] px-3 py-2"
    >
      {/* Sweeping Excavation Light */}
      <motion.span
        aria-hidden="true"
        initial={{ x: "-100%", opacity: 0.65 }}
        animate={{ x: "220%", opacity: 0 }}
        transition={{ duration: 0.75, ease: "easeOut" }}
        className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#F4D06F]/25 to-transparent"
      />

      <div className="relative flex flex-wrap items-center gap-2 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1 font-bold text-[#F4D06F]">
          <Sparkles className="h-3.5 w-3.5 text-[#E3B94E]" />
          <span>
            {bannerLabel ?? (isDuplicate ? "解析スキャン完了" : "言霊採掘成功！")}
          </span>
        </span>
        {earnedPackPoints > 0 && (
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 450, damping: 20, delay: 0.1 }}
            className="border border-[#5A4722] bg-[#221A0E] px-1.5 py-0.5 font-bold text-[#E3B94E]"
          >
            結晶 +{earnedPackPoints}pt
          </motion.span>
        )}
        {newCount > 0 && (
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 450, damping: 20, delay: 0.12 }}
            className="border border-[#2F7D5B] bg-[#11221B] px-1.5 py-0.5 font-bold text-[#6EE7B7]"
          >
            NEW ×{newCount}
          </motion.span>
        )}
        {upgradedCount > 0 && (
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 450, damping: 20, delay: 0.18 }}
            className="border border-[#8A7348] bg-[#261E0E] px-1.5 py-0.5 font-bold text-[#F4D06F]"
          >
            再発見強化 ×{upgradedCount}
          </motion.span>
        )}
        {hasSSR && (
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 460, damping: 18, delay: 0.24 }}
            className="border border-[#D4AF37] bg-[#2D220D] px-1.5 py-0.5 font-bold text-[#F7DF9C]"
          >
            『極』出土！
          </motion.span>
        )}
        {hasUR && (
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: [0.7, 1.15, 1], opacity: 1 }}
            transition={{ duration: 0.36, delay: 0.28 }}
            className="border border-[#E05A47] bg-[#301214] px-1.5 py-0.5 font-bold text-[#F7B5AD]"
          >
            未知語『異』観測！
          </motion.span>
        )}
      </div>
    </motion.div>
  );
}

interface MiningCardRevealFrameProps {
  revealSeq: number;
  index: number;
  rank: Rank;
  isNew: boolean;
  isUpgraded: boolean;
  children: ReactNode;
}

/**
 * Staggers mined card entry with rarity-tuned summon flash, shimmer sweep,
 * UR shockwave, and F-rank glitch tremor.
 */
export function MiningCardRevealFrame({
  revealSeq,
  index,
  rank,
  isNew,
  isUpgraded,
  children,
}: MiningCardRevealFrameProps) {
  const delay = (index % 2) * 0.085 + Math.floor(index / 2) * 0.06;
  const isUR = rank === "UR";
  const isSSR = rank === "SSR";
  const isF = rank === "F";
  const hasShine = isUR || isSSR || isNew || isUpgraded;

  const ringColor = isUR
    ? "border-[#E05A47] bg-[#E05A47]/25 shadow-[0_0_26px_rgba(224,90,71,0.55)]"
    : isSSR
      ? "border-[#F4D06F] bg-[#F4D06F]/22 shadow-[0_0_22px_rgba(244,208,111,0.45)]"
      : "border-[#6EE7B7] bg-[#6EE7B7]/14";

  const frameGlowClass = isUR
    ? "shadow-[0_0_18px_rgba(224,90,71,0.28)]"
    : isSSR
      ? "shadow-[0_0_16px_rgba(244,208,111,0.24)]"
      : "";

  return (
    <motion.div
      key={`mine_card_${revealSeq}_${index}`}
      initial={{ opacity: 0, scale: 0.78, y: 18, rotateY: 28 }}
      whileInView={
        isF
          ? { opacity: 1, scale: 1, y: 0, rotateY: 0, x: [0, -3, 3, -2, 0] }
          : { opacity: 1, scale: [0.78, 1.08, 1], y: 0, rotateY: 0 }
      }
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        delay,
        duration: isUR ? 0.44 : 0.3,
        ease: "easeOut",
      }}
      className={`relative flex flex-col gap-1.5 ${frameGlowClass}`}
    >
      {/* Summon Shockwave Ring for High Rank / New Discoveries */}
      {(isUR || isSSR || isNew) && (
        <motion.div
          aria-hidden="true"
          initial={{ scale: 0.8, opacity: 0.85 }}
          whileInView={{ scale: isUR ? 1.18 : 1.1, opacity: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ delay: delay + 0.05, duration: isUR ? 0.58 : 0.44, ease: "easeOut" }}
          className={`pointer-events-none absolute -inset-1 z-10 border-2 ${ringColor}`}
        />
      )}

      {/* Diagonal Shimmer Sweep over newly mined highlight cards */}
      {hasShine && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: [0, 1, 0] }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ delay: delay + 0.06, duration: 0.55 }}
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        >
          <motion.span
            initial={{ x: "-120%" }}
            whileInView={{ x: "220%" }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ delay: delay + 0.06, duration: 0.52, ease: "easeOut" }}
            className={`block h-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent ${
              isUR
                ? "via-[#F7B5AD]/35"
                : isSSR
                  ? "via-[#F7DF9C]/40"
                  : "via-[#9BD1B5]/25"
            } to-transparent`}
          />
        </motion.div>
      )}

      {children}
    </motion.div>
  );
}

interface SealedPackPromptProps {
  packTitle: string;
  packSubtitle: string;
  cardCount: number;
  topRank: Rank;
  accentColor?: string;
  onTearComplete: () => void;
  onSkipAll: () => void;
}

/**
 * Interactive sealed booster pack shown before revealing cards.
 * Displays rarity aura omens (UR/SSR) and triggers a slash-tear opening transition.
 */
export function SealedPackPrompt({
  packTitle,
  packSubtitle,
  cardCount,
  topRank,
  accentColor = "#E3B94E",
  onTearComplete,
  onSkipAll,
}: SealedPackPromptProps) {
  const [tearing, setTearing] = useState(false);
  const isUR = topRank === "UR";
  const isSSR = topRank === "SSR";
  const isF = topRank === "F";

  const omenColor = isUR
    ? "#E05A47"
    : isSSR
      ? "#F4D06F"
      : isF
        ? "#A78BFA"
        : accentColor;

  const omenHint = isUR
    ? "未知なる『異』の気配が脈動している…！"
    : isSSR
      ? "黄金の『極』オーラが封蝋から漏れている…！"
      : isF
        ? "怪しいノイズがパックを震わせている…"
        : "封印を解いて言霊を解き放とう";

  const handleTear = () => {
    if (tearing) return;
    setTearing(true);
    window.setTimeout(() => {
      onTearComplete();
    }, 320);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
      className="relative flex flex-col items-center justify-center overflow-hidden border border-[#3A332A] bg-[#0E0C12] px-4 py-8 text-center sm:py-10"
    >
      {/* Background Omen Pulse */}
      <motion.div
        aria-hidden="true"
        animate={{
          opacity: isUR || isSSR ? [0.22, 0.55, 0.22] : [0.12, 0.28, 0.12],
          scale: [0.95, 1.06, 0.95],
        }}
        transition={{ duration: isUR ? 1.1 : 1.7, repeat: Infinity, ease: "easeInOut" }}
        style={{
          background: `radial-gradient(circle at center, ${omenColor}44 0%, transparent 65%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Interactive Booster Pack Card (Stationary hit target wrapping animated visual) */}
      <button
        type="button"
        onClick={handleTear}
        disabled={tearing}
        className="group relative cursor-pointer focus:outline-none"
      >
        <motion.div
          whileHover={tearing ? undefined : { scale: 1.03, y: -4 }}
          whileTap={tearing ? undefined : { scale: 0.97 }}
          animate={
            tearing
              ? { scale: [1, 1.12, 1.24], opacity: [1, 1, 0] }
              : isUR || isSSR
                ? { y: [0, -4, 0], rotate: [0, -0.6, 0.6, 0] }
                : { y: [0, -2, 0] }
          }
          transition={
            tearing
              ? { duration: 0.32, ease: "easeOut" }
              : { duration: isUR ? 1.4 : 2.2, repeat: Infinity, ease: "easeInOut" }
          }
          style={{
            borderColor: omenColor,
            boxShadow:
              isUR || isSSR
                ? `0 0 32px ${omenColor}55, inset 0 0 20px ${omenColor}22`
                : `0 0 18px ${omenColor}28`,
          }}
          className="relative flex h-64 w-48 flex-col items-center justify-between overflow-hidden border-2 bg-gradient-to-b from-[#1D1924] via-[#131018] to-[#0B0A0E] p-4 shadow-2xl sm:h-72 sm:w-52"
        >
        {/* Top Crimped Foil Strip */}
        <div
          style={{ borderColor: `${omenColor}66` }}
          className="flex w-full items-center justify-between border-b pb-2 font-mono text-[10px] font-bold tracking-widest text-[#CFC8B8]"
        >
          <span>GOI-SHOKAN</span>
          <span style={{ color: omenColor }}>{cardCount}枚封入</span>
        </div>

        {/* Diagonal Foil Sheen */}
        <motion.span
          aria-hidden="true"
          animate={{ x: ["-130%", "230%"] }}
          transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 1.2, ease: "easeInOut" }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
        />

        {/* Center Wax Seal */}
        <div className="relative my-2 flex flex-col items-center">
          <div
            style={{
              borderColor: omenColor,
              backgroundColor: `${omenColor}18`,
            }}
            className="flex h-20 w-20 items-center justify-center rounded-full border-2 shadow-inner transition-transform group-hover:scale-105"
          >
            <span
              style={{ color: omenColor }}
              className="font-serif text-3xl font-extrabold"
            >
              封
            </span>
          </div>
          <h3 className="mt-3 font-serif text-base font-extrabold leading-tight text-[#F7F3EA]">
            {packTitle}
          </h3>
          <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#A89F8E]">
            {packSubtitle}
          </p>
        </div>

        {/* Bottom Call to Action */}
        <div
          style={{ borderColor: `${omenColor}77`, color: omenColor }}
          className="inline-flex w-full items-center justify-center gap-1.5 border bg-[#0B0A0E]/85 py-1.5 font-mono text-xs font-extrabold"
        >
          <Scissors className="h-3.5 w-3.5" />
          <span>{tearing ? "開封中..." : "タップして開封！"}</span>
        </div>

        {/* Slash Tear Line */}
        {tearing && (
          <motion.div
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 1.3, opacity: [1, 1, 0] }}
            transition={{ duration: 0.28 }}
            style={{ backgroundColor: omenColor }}
            className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 shadow-[0_0_24px_#fff]"
          />
        )}
        </motion.div>
      </button>

      <p
        style={{ color: isUR || isSSR ? omenColor : "#A89F8E" }}
        className="mt-4 font-mono text-xs font-bold"
      >
        {omenHint}
      </p>

      <button
        type="button"
        onClick={onSkipAll}
        className="mt-2 font-mono text-[11px] text-[#787166] underline underline-offset-4 hover:text-[#CFC8B8]"
      >
        演出をスキップしてすべて公開
      </button>
    </motion.div>
  );
}

const RANK_BACK_STYLE: Record<
  Rank,
  { border: string; glow: string; label: string; badge: string }
> = {
  UR: {
    border: "#E05A47",
    glow: "rgba(224,90,71,0.5)",
    label: "『異』兆候",
    badge: "text-[#F7B5AD] border-[#E05A47]/70 bg-[#301214]",
  },
  SSR: {
    border: "#F4D06F",
    glow: "rgba(244,208,111,0.45)",
    label: "『極』兆候",
    badge: "text-[#F7DF9C] border-[#D4AF37]/70 bg-[#2D220D]",
  },
  SR: {
    border: "#57B889",
    glow: "rgba(87,184,137,0.3)",
    label: "『雅』兆候",
    badge: "text-[#9BD1B5] border-[#2F7D5B]/70 bg-[#11221B]",
  },
  R: {
    border: "#69A3D9",
    glow: "rgba(105,163,217,0.22)",
    label: "『粋』",
    badge: "text-[#9DC7EE] border-[#2E5C8A]/70 bg-[#101822]",
  },
  N: {
    border: "#6E6556",
    glow: "rgba(138,115,72,0.16)",
    label: "『常』",
    badge: "text-[#CFC8B8] border-[#4A4236] bg-[#16131C]",
  },
  F: {
    border: "#9F7AEA",
    glow: "rgba(159,122,234,0.34)",
    label: "不穏…",
    badge: "text-[#D6BCFA] border-[#805AD5]/70 bg-[#221738]",
  },
};

/**
 * Interactive card slot inside an opened pack: stays face-down with a rank-colored omen
 * until tapped (or revealed via "Reveal All"), then flips into the real card frame.
 */
export function PackRevealCardSlot({
  revealSeq,
  index,
  rank,
  isNew,
  isUpgraded,
  revealed,
  onReveal,
  children,
}: {
  revealSeq: number;
  index: number;
  rank: Rank;
  isNew: boolean;
  isUpgraded: boolean;
  revealed: boolean;
  onReveal: () => void;
  children: ReactNode;
}) {
  if (revealed) {
    return (
      <MiningCardRevealFrame
        revealSeq={revealSeq}
        index={0}
        rank={rank}
        isNew={isNew}
        isUpgraded={isUpgraded}
      >
        {children}
      </MiningCardRevealFrame>
    );
  }

  const style = RANK_BACK_STYLE[rank];
  const isHigh = rank === "UR" || rank === "SSR";

  return (
    <motion.button
      type="button"
      onClick={onReveal}
      initial={{ opacity: 0, y: 14, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.05, duration: 0.24 }}
      whileHover={{ y: -4, scale: 1.02 }}
      whileTap={{ scale: 0.96 }}
      style={{
        borderColor: style.border,
        boxShadow: isHigh ? `0 0 22px ${style.glow}` : `0 0 10px ${style.glow}`,
      }}
      className="group relative flex min-h-[212px] w-full cursor-pointer flex-col items-center justify-between overflow-hidden border-2 bg-gradient-to-b from-[#17131D] via-[#100D14] to-[#0B0A0E] p-3 text-center"
    >
      <div className="flex w-full items-center justify-between font-mono text-[10px]">
        <span className="text-[#787166]">#{index + 1}</span>
        <span className={`border px-1.5 py-0.5 font-bold ${style.badge}`}>
          {style.label}
        </span>
      </div>

      <motion.div
        animate={
          isHigh
            ? { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }
            : { scale: [1, 1.03, 1] }
        }
        transition={{ duration: isHigh ? 1.1 : 2, repeat: Infinity, ease: "easeInOut" }}
        style={{ borderColor: style.border }}
        className="flex h-16 w-16 items-center justify-center rounded-full border bg-[#0B0A0E]/80"
      >
        <span
          style={{ color: style.border }}
          className="font-serif text-2xl font-extrabold"
        >
          語
        </span>
      </motion.div>

      <div className="w-full border-t border-[#2E2822] pt-2 font-mono text-[11px] font-bold text-[#E3B94E] group-hover:text-[#F7F3EA]">
        タップしてめくる
      </div>
    </motion.button>
  );
}
