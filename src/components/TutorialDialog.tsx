"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { RotateCcw, Shield, Sparkles, Sword } from "lucide-react";
import { WordCard } from "@/components/WordCard";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { playCombatSound } from "@/lib/soundFx";
import type { WordMasterEntry } from "@/types/game";

interface TutorialDialogProps {
  open: boolean;
  dailyFreeAvailable?: boolean;
  onDismiss: (options?: { skipNamePrompt?: boolean }) => void;
}

const DEMO_SKILL_WORD: WordMasterEntry = {
  term: "疾風",
  reading: "しっぷう",
  pos: "noun",
  rank: "SR",
  attribute: "sense",
  cost: 1,
  baseAtk: 36,
  baseDef: 20,
  skillType: "mult_battle",
  skillPower: 2.5,
  skillDesc: "戦闘倍率 ×2.5",
};

type DemoPhase = "idle" | "selected" | "skilled" | "attacked";

export function TutorialDialog({
  open,
  dailyFreeAvailable = true,
  onDismiss,
}: TutorialDialogProps) {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1>(0);
  const [demoPhase, setDemoPhase] = useState<DemoPhase>("idle");
  const [demoMult, setDemoMult] = useState(1);
  const [demoShield, setDemoShield] = useState(0);
  const [demoEnemyHp, setDemoEnemyHp] = useState(90);

  const resetDemo = () => {
    setDemoPhase("idle");
    setDemoMult(1);
    setDemoShield(0);
    setDemoEnemyHp(90);
  };

  const handleClose = () => {
    setStep(0);
    resetDemo();
    onDismiss();
  };

  const handleGoTo = (href: string, switchPackTab = false) => {
    setStep(0);
    resetDemo();
    onDismiss({ skipNamePrompt: true });
    if (switchPackTab && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("goi-open-pack-tab"));
    }
    router.push(href);
  };

  const handleTapDemoCard = () => {
    if (demoPhase === "idle") {
      setDemoPhase("selected");
    } else if (demoPhase === "selected") {
      setDemoPhase("idle");
    } else if (demoPhase === "attacked") {
      resetDemo();
      setDemoPhase("selected");
    }
  };

  const handleDemoCommand = (role: "attack" | "skill" | "guard") => {
    if (demoPhase === "idle" || demoPhase === "attacked") return;
    if (role === "skill") {
      setDemoMult(2.5);
      setDemoPhase("skilled");
      playCombatSound({ kind: "skill", shakeLevel: 1 });
    } else if (role === "guard") {
      setDemoShield((s) => s + Math.round(DEMO_SKILL_WORD.baseDef * demoMult));
      playCombatSound({ kind: "guard", shakeLevel: 0 });
    } else {
      const dmg = Math.round(DEMO_SKILL_WORD.baseAtk * 1.25 * demoMult);
      setDemoEnemyHp((hp) => Math.max(0, hp - dmg));
      setDemoPhase("attacked");
      playCombatSound({
        kind: "attack",
        shakeLevel: demoMult > 1 ? 2 : 1,
        isLethal: demoMult > 1,
      });
    }
  };

  const guideMessage =
    demoPhase === "idle"
      ? "① 下のカードをタップしてみよう"
      : demoPhase === "selected"
        ? "② まずは「スキル」で倍率を上げよう！"
        : demoPhase === "skilled"
          ? "③ 倍率 ×2.5！今度こそ「こうげき」で撃破！"
          : demoEnemyHp === 0
            ? "完璧！この「スキル → こうげき」の順が勝ちパターン！"
            : "「こうげき」成功！先にスキルを使うと一撃で倒せます";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-none border border-[#8A7348] bg-[#110F16] p-4 text-[#ECE6D8] sm:max-w-lg sm:p-5">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="font-serif text-lg font-extrabold text-[#F7F3EA] sm:text-xl">
            {step === 0
              ? "言葉の意味に出会い、迷宮へ挑もう"
              : "1タップで体験：基本コンボ"}
          </DialogTitle>
        </DialogHeader>

        {/* Clean Minimal 2-Step Tabs */}
        <div className="flex items-center gap-6 border-b border-[#2C2520]">
          <button
            type="button"
            onClick={() => setStep(0)}
            className={`-mb-px cursor-pointer border-b-2 pb-2 font-serif text-xs font-extrabold transition-colors focus:outline-none sm:text-sm ${
              step === 0
                ? "border-[#D4AF37] text-[#F4D06F]"
                : "border-transparent text-[#8E8677] hover:text-[#EAE2D3]"
            }`}
          >
            1. 集め方
          </button>
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`-mb-px cursor-pointer border-b-2 pb-2 font-serif text-xs font-extrabold transition-colors focus:outline-none sm:text-sm ${
              step === 1
                ? "border-[#D4AF37] text-[#F4D06F]"
                : "border-transparent text-[#8E8677] hover:text-[#EAE2D3]"
            }`}
          >
            2. バトル体験（触れる）
          </button>
        </div>

        {/* STEP 0: Animated Visual Flow Diagram */}
        {step === 0 && (
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 sm:gap-2">
              {/* Stage 1: Pack or Text Mining */}
              <div className="flex flex-col items-center justify-between gap-1.5 border border-[#4A3D28] bg-[#16131C] p-2.5 text-center">
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  className="flex h-12 w-10 flex-col items-center justify-center border border-[#D4AF37] bg-[#21190B]"
                >
                  <span className="font-serif text-lg font-extrabold text-[#F4D06F]">
                    言
                  </span>
                </motion.div>
                <div className="space-y-0.5">
                  <div className="font-serif text-[11px] font-bold text-[#F4D06F]">
                    パック / 文章
                  </div>
                  <div className="font-mono text-[9px] text-[#9E9585]">
                    毎日無料あり
                  </div>
                </div>
              </div>

              <span className="font-mono text-sm font-bold text-[#8A7348]">›</span>

              {/* Stage 2: Card Acquisition */}
              <div className="flex flex-col items-center justify-between gap-1.5 border border-[#2E4D3E] bg-[#101C17] p-2.5 text-center">
                <motion.div
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{
                    duration: 2.2,
                    delay: 0.4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="flex h-12 w-10 flex-col items-center justify-between border border-[#529E7A] bg-[#0B1712] p-1"
                >
                  <span className="self-start font-mono text-[8px] text-[#9BD1B5]">
                    1
                  </span>
                  <span className="font-serif text-[10px] font-extrabold text-[#F7F3EA]">
                    語彙
                  </span>
                  <span className="font-mono text-[8px] text-[#E3B94E]">極</span>
                </motion.div>
                <div className="space-y-0.5">
                  <div className="font-serif text-[11px] font-bold text-[#B4E8CD]">
                    意味を見て仕分ける
                  </div>
                  <div className="font-mono text-[9px] text-[#9E9585]">
                    覚える／クイズで結晶
                  </div>
                </div>
              </div>

              <span className="font-mono text-sm font-bold text-[#8A7348]">›</span>

              {/* Stage 3: Dungeon */}
              <div className="flex flex-col items-center justify-between gap-1.5 border border-[#6E2822] bg-[#1F1010] p-2.5 text-center">
                <motion.div
                  animate={{ rotate: [0, -4, 4, 0] }}
                  transition={{
                    duration: 2.2,
                    delay: 0.8,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="flex h-12 w-10 flex-col items-center justify-center border border-[#C93A2B] bg-[#29100E]"
                >
                  <span className="font-pixel text-lg font-bold text-[#F08A7E]">
                    敵
                  </span>
                </motion.div>
                <div className="space-y-0.5">
                  <div className="font-serif text-[11px] font-bold text-[#F7ECE4]">
                    迷宮バトル
                  </div>
                  <div className="font-mono text-[9px] text-[#9E9585]">
                    意味×スキルで攻略
                  </div>
                </div>
              </div>
            </div>

            <p className="text-center text-xs leading-relaxed text-[#CFC8B8]">
              毎日無料の語彙パックや文章採掘で言葉と「意味」に出会い、覚えた語彙や報酬の言葉で迷宮に挑もう。
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="game-btn-gold flex-1 cursor-pointer py-2.5 font-serif text-xs font-extrabold sm:text-sm"
              >
                次へ：バトルを試してみる（3秒）
              </button>
              <button
                type="button"
                onClick={() => handleGoTo("/?mode=packs", true)}
                className="game-btn-emerald cursor-pointer px-4 py-2.5 font-serif text-xs font-bold"
              >
                {dailyFreeAvailable ? "すぐ無料パックを引く" : "パック棚を見る"}
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: Interactive 3-Second Combat Mini Simulator */}
        {step === 1 && (
          <div className="space-y-3 py-1">
            {/* Live Interactive Prompt */}
            <div className="flex items-center justify-between gap-2 border border-[#6A5730] bg-[#1B160D] px-3 py-2">
              <span className="font-serif text-xs font-bold text-[#F4D06F]">
                {guideMessage}
              </span>
              {demoPhase !== "idle" && (
                <button
                  type="button"
                  onClick={resetDemo}
                  aria-label="やり直す"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-mono text-[10px] text-[#A89F8E] hover:text-[#F4D06F]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>リセット</span>
                </button>
              )}
            </div>

            {/* Mini Battle Field */}
            <div className="space-y-3 border border-[#2C2520] bg-[#0B0A0E] p-3">
              {/* Mock Enemy + Live Multiplier */}
              <div className="flex items-center justify-between gap-3 border-b border-[#221D27] pb-2.5">
                <motion.div
                  animate={
                    demoPhase === "attacked"
                      ? { x: [0, -8, 8, -5, 4, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.3 }}
                  className="flex items-center gap-2.5"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center border font-pixel text-base font-bold ${
                      demoEnemyHp === 0
                        ? "border-[#3C7D60] bg-[#10231B] text-[#9BD1B5]"
                        : "border-[#C93A2B] bg-[#26100E] text-[#F08A7E]"
                    }`}
                  >
                    {demoEnemyHp === 0 ? "済" : "鬼"}
                  </div>
                  <div>
                    <div className="font-serif text-xs font-bold text-[#F2ECE0]">
                      練習用の小鬼
                    </div>
                    <div className="font-mono text-[11px] text-[#E05A47]">
                      HP {demoEnemyHp} / 90
                      {demoEnemyHp === 0 ? "（撃破！）" : ""}
                    </div>
                  </div>
                </motion.div>

                <div className="flex items-center gap-2 font-mono text-xs">
                  {demoShield > 0 && (
                    <span className="border border-[#4FA8D6]/50 bg-[#101C26] px-2 py-0.5 text-[#89CFF0]">
                      盾 {demoShield}
                    </span>
                  )}
                  <motion.span
                    key={demoMult}
                    initial={{ scale: 1.25 }}
                    animate={{ scale: 1 }}
                    className={`border px-2.5 py-0.5 font-extrabold ${
                      demoMult > 1
                        ? "border-[#D4AF37] bg-[#241C0C] text-[#F4D06F]"
                        : "border-[#332D3B] bg-[#141219] text-[#A89F8E]"
                    }`}
                  >
                    倍率 ×{demoMult}
                  </motion.span>
                </div>
              </div>

              {/* 3 Command Buttons + Card Stage */}
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-end">
                <div className="relative flex shrink-0 flex-col items-center">
                  <div
                    className={
                      demoPhase === "idle"
                        ? "ring-2 ring-[#F4D06F] ring-offset-2 ring-offset-[#0B0A0E]"
                        : ""
                    }
                  >
                    <WordCard
                      word={DEMO_SKILL_WORD}
                      selected={
                        demoPhase === "selected" || demoPhase === "skilled"
                      }
                      compact
                      onClick={handleTapDemoCard}
                      className="w-[116px]"
                    />
                  </div>
                </div>

                <div className="grid w-full flex-1 grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={demoPhase === "idle" || demoPhase === "attacked"}
                    onClick={() => handleDemoCommand("attack")}
                    className={`flex flex-col items-center justify-center gap-0.5 border py-2 font-serif text-xs font-extrabold transition-all ${
                      demoPhase === "skilled"
                        ? "cursor-pointer border-[#E05A47] bg-[#2B100E] text-[#F7ECE4] ring-2 ring-[#E05A47]"
                        : demoPhase === "selected"
                          ? "cursor-pointer border-[#C44639] bg-[#26100E] text-[#F7ECE4]"
                          : "cursor-not-allowed border-[#2A241E] bg-[#121016] text-[#5C564C]"
                    }`}
                  >
                    <Sword className="h-3.5 w-3.5" />
                    <span>こうげき</span>
                    <span className="font-mono text-[10px] opacity-85">
                      {Math.round(DEMO_SKILL_WORD.baseAtk * 1.25 * demoMult)}ダメ
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={demoPhase !== "selected"}
                    onClick={() => handleDemoCommand("skill")}
                    className={`flex flex-col items-center justify-center gap-0.5 border py-2 font-serif text-xs font-extrabold transition-all ${
                      demoPhase === "selected"
                        ? "cursor-pointer border-[#F4D06F] bg-[#241B0B] text-[#F4D06F] ring-2 ring-[#F4D06F]"
                        : "cursor-not-allowed border-[#2A241E] bg-[#121016] text-[#5C564C]"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>スキル</span>
                    <span className="font-mono text-[10px] opacity-85">
                      倍率×2.5
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={demoPhase === "idle" || demoPhase === "attacked"}
                    onClick={() => handleDemoCommand("guard")}
                    className={`flex flex-col items-center justify-center gap-0.5 border py-2 font-serif text-xs font-extrabold transition-all ${
                      demoPhase === "selected" || demoPhase === "skilled"
                        ? "cursor-pointer border-[#2E5C8A] bg-[#101822] text-[#89CFF0]"
                        : "cursor-not-allowed border-[#2A241E] bg-[#121016] text-[#5C564C]"
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>ぼうぎょ</span>
                    <span className="font-mono text-[10px] opacity-85">
                      盾+{Math.round(DEMO_SKILL_WORD.baseDef * demoMult)}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <AnimatePresence>
              {demoPhase === "attacked" && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center font-mono text-xs font-bold text-[#9BD1B5]"
                >
                  実戦の第1ターンも、この順番でガイドが出るので迷わず進めます！
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary Action CTAs */}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={() => handleGoTo("/?mode=packs", true)}
                className="game-btn-gold flex-1 cursor-pointer py-2.5 font-serif text-xs font-extrabold sm:text-sm"
              >
                {dailyFreeAvailable
                  ? "本日無料パックを開けてみる"
                  : "召喚の間へ"}
              </button>
              <button
                type="button"
                onClick={() => handleGoTo("/dungeon")}
                className="game-btn-crimson flex-1 cursor-pointer py-2.5 font-serif text-xs font-extrabold sm:text-sm"
              >
                すぐ迷宮へ挑む
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#25202B] pt-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer font-mono text-[11px] text-[#8E8677] hover:text-[#ECE6D8]"
          >
            スキップして閉じる
          </button>
          <span className="font-mono text-[10px] text-[#70695E]">
            上部の「遊び方」からいつでも見直せます
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
