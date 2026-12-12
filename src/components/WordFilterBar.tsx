"use client";

import { ArrowUpDown, Search } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getEffectiveStats,
  SKILL_META,
  type Rank,
  type SkillType,
  type WordLearningStatus,
  type WordMasterEntry,
} from "@/types/game";

export type WordLearningFilter =
  | "all"
  | "learning"
  | "mastered"
  | "known"
  | "untagged";

export type WordSortKey =
  | "deck_first"
  | "atk_desc"
  | "def_desc"
  | "cost_asc"
  | "cost_desc"
  | "rank_desc"
  | "plus_desc";

export interface WordFilterState {
  search: string;
  attr: string;
  rank: string;
  skill: string;
  learning?: WordLearningFilter;
  sort: WordSortKey;
  onlyInDeck?: boolean;
}

const RANK_ORDER: Record<Rank, number> = {
  UR: 6,
  SSR: 5,
  SR: 4,
  R: 3,
  N: 2,
  F: 1,
};

const ATTR_FILTER_LABELS: Record<string, string> = {
  all: "全属性",
  logic: "論理",
  emotion: "感情",
  sense: "感覚",
  matter: "物質",
};

const RANK_FILTER_LABELS: Record<string, string> = {
  all: "全ランク",
  UR: "異 (UR)",
  SSR: "極 (SSR)",
  SR: "秀 (SR)",
  R: "良 (R)",
  N: "常 (N)",
  F: "不 (F)",
};

const SORT_LABELS: Record<WordSortKey, string> = {
  deck_first: "辞書IN優先",
  atk_desc: "攻撃力が高い順",
  def_desc: "防御力が高い順",
  rank_desc: "ランクが高い順",
  cost_asc: "コストが低い順",
  cost_desc: "コストが高い順",
  plus_desc: "発見回数が多い順",
};

const LEARNING_FILTER_LABELS: Record<WordLearningFilter, string> = {
  all: "全学習状態",
  learning: "覚える中",
  mastered: "★ 習得済み",
  known: "知ってた",
  untagged: "未仕分け",
};

export function filterAndSortWords<
  T extends WordMasterEntry & { obtainCount?: number; encounterCount?: number },
>(
  words: T[],
  filter: WordFilterState,
  deckPoolSet?: Set<string>,
  aceTerm?: string,
  learningStatusMap?: Record<string, WordLearningStatus>
): T[] {
  const q = filter.search.trim().toLowerCase();
  const learningFilter = filter.learning ?? "all";

  const filtered = words.filter((w) => {
    if (filter.onlyInDeck && deckPoolSet && !deckPoolSet.has(w.term)) {
      return false;
    }
    if (filter.attr !== "all" && w.attribute !== filter.attr) return false;
    if (filter.rank !== "all" && w.rank !== filter.rank) return false;
    if (filter.skill !== "all" && w.skillType !== filter.skill) return false;
    if (learningFilter !== "all" && learningStatusMap) {
      const status = learningStatusMap[w.term];
      if (learningFilter === "untagged") {
        if (status) return false;
      } else if (status !== learningFilter) {
        return false;
      }
    }
    if (q) {
      const hit =
        w.term.toLowerCase().includes(q) ||
        w.reading.toLowerCase().includes(q) ||
        w.skillDesc.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const statA = getEffectiveStats(a);
    const statB = getEffectiveStats(b);

    switch (filter.sort) {
      case "deck_first": {
        const aceA = aceTerm === a.term ? 2 : deckPoolSet?.has(a.term) ? 1 : 0;
        const aceB = aceTerm === b.term ? 2 : deckPoolSet?.has(b.term) ? 1 : 0;
        if (aceB !== aceA) return aceB - aceA;
        if (RANK_ORDER[b.rank] !== RANK_ORDER[a.rank]) {
          return RANK_ORDER[b.rank] - RANK_ORDER[a.rank];
        }
        return statB.atk - statA.atk;
      }
      case "atk_desc":
        return statB.atk - statA.atk || statB.def - statA.def;
      case "def_desc":
        return statB.def - statA.def || statB.atk - statA.atk;
      case "cost_asc":
        return a.cost - b.cost || statB.atk - statA.atk;
      case "cost_desc":
        return b.cost - a.cost || statB.atk - statA.atk;
      case "rank_desc":
        return (
          RANK_ORDER[b.rank] - RANK_ORDER[a.rank] || statB.atk - statA.atk
        );
      case "plus_desc":
        return (
          (b.obtainCount ?? b.encounterCount ?? 0) -
            (a.obtainCount ?? a.encounterCount ?? 0) ||
          RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
        );
    }
  });
}

interface WordFilterBarProps {
  value: WordFilterState;
  onChange: (next: WordFilterState) => void;
  showDeckOnlyToggle?: boolean;
  showDeckSort?: boolean;
  showLearningFilter?: boolean;
  plusDescLabel?: string;
}

export function WordFilterBar({
  value,
  onChange,
  showDeckOnlyToggle = false,
  showDeckSort = false,
  showLearningFilter = false,
  plusDescLabel = "発見回数が多い順",
}: WordFilterBarProps) {
  const update = (patch: Partial<WordFilterState>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="grid grid-cols-2 gap-2 border border-[#2A241E] bg-[#0B0A0E] p-2.5 sm:flex sm:flex-wrap sm:items-center">
      {/* Search */}
      <div className="relative col-span-2 sm:min-w-[160px] sm:flex-1 sm:max-w-[220px]">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#8E8678]" />
        <input
          type="text"
          value={value.search}
          onChange={(e) => update({ search: e.target.value })}
          placeholder="単語・読み・効果で検索..."
          className="h-9 w-full border border-[#3A332A] bg-[#141218] pr-2.5 pl-8 text-base text-[#ECE6D8] placeholder:text-xs placeholder:text-[#787166] focus:border-[#D4AF37] focus:outline-none sm:h-8 sm:text-xs"
        />
      </div>

      {/* Attribute Filter */}
      <Select value={value.attr} onValueChange={(v) => update({ attr: v ?? "all" })}>
        <SelectTrigger className="h-8 w-full rounded-none border-[#3A332A] bg-[#141218] text-xs text-[#ECE6D8] sm:w-24">
          <SelectValue placeholder="属性">
            {ATTR_FILTER_LABELS[value.attr] ?? "全属性"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="rounded-none border-[#8A7348] bg-[#141218] text-[#ECE6D8]">
          <SelectItem value="all">全属性</SelectItem>
          <SelectItem value="logic">論理</SelectItem>
          <SelectItem value="emotion">感情</SelectItem>
          <SelectItem value="sense">感覚</SelectItem>
          <SelectItem value="matter">物質</SelectItem>
        </SelectContent>
      </Select>

      {/* Rank Filter */}
      <Select value={value.rank} onValueChange={(v) => update({ rank: v ?? "all" })}>
        <SelectTrigger className="h-8 w-full rounded-none border-[#3A332A] bg-[#141218] text-xs text-[#ECE6D8] sm:w-24">
          <SelectValue placeholder="ランク">
            {RANK_FILTER_LABELS[value.rank] ?? "全ランク"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="rounded-none border-[#8A7348] bg-[#141218] text-[#ECE6D8]">
          <SelectItem value="all">全ランク</SelectItem>
          <SelectItem value="UR">異 (UR)</SelectItem>
          <SelectItem value="SSR">極 (SSR)</SelectItem>
          <SelectItem value="SR">秀 (SR)</SelectItem>
          <SelectItem value="R">良 (R)</SelectItem>
          <SelectItem value="N">常 (N)</SelectItem>
          <SelectItem value="F">不 (F)</SelectItem>
        </SelectContent>
      </Select>

      {/* Skill / Ability Filter */}
      <Select value={value.skill} onValueChange={(v) => update({ skill: v ?? "all" })}>
        <SelectTrigger className="h-8 w-full rounded-none border-[#3A332A] bg-[#141218] text-xs text-[#ECE6D8] sm:w-36">
          <SelectValue placeholder="能力フィルタ">
            {value.skill === "all"
              ? "全能力（スキル）"
              : (SKILL_META[value.skill as SkillType]?.label ?? value.skill)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="rounded-none border-[#8A7348] bg-[#141218] text-[#ECE6D8]">
          <SelectItem value="all">全能力（スキル）</SelectItem>
          {(Object.keys(SKILL_META) as SkillType[]).map((key) => (
            <SelectItem key={key} value={key}>
              {SKILL_META[key].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Learning Status Filter */}
      {showLearningFilter && (
        <Select
          value={value.learning ?? "all"}
          onValueChange={(v) =>
            update({ learning: (v ?? "all") as WordLearningFilter })
          }
        >
          <SelectTrigger className="h-8 w-full rounded-none border-[#3A332A] bg-[#141218] text-xs text-[#ECE6D8] sm:w-28">
            <SelectValue placeholder="学習状態">
              {LEARNING_FILTER_LABELS[value.learning ?? "all"]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="rounded-none border-[#8A7348] bg-[#141218] text-[#ECE6D8]">
            <SelectItem value="all">全学習状態</SelectItem>
            <SelectItem value="learning">覚える中</SelectItem>
            <SelectItem value="mastered">★ 習得済み</SelectItem>
            <SelectItem value="known">知ってた</SelectItem>
            <SelectItem value="untagged">未仕分け</SelectItem>
          </SelectContent>
        </Select>
      )}

      {/* Sort */}
      <Select
        value={value.sort}
        onValueChange={(v) => update({ sort: (v ?? "atk_desc") as WordSortKey })}
      >
        <SelectTrigger className="h-8 w-full rounded-none border-[#8A7348] bg-[#1B1722] text-xs text-[#E3B94E] sm:w-36">
          <ArrowUpDown className="mr-1 h-3 w-3 shrink-0" />
          <SelectValue placeholder="並び替え">
            {value.sort === "plus_desc"
              ? plusDescLabel
              : (SORT_LABELS[value.sort] ?? value.sort)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="rounded-none border-[#8A7348] bg-[#141218] text-[#ECE6D8]">
          {showDeckSort && (
            <SelectItem value="deck_first">辞書IN優先</SelectItem>
          )}
          <SelectItem value="atk_desc">攻撃力が高い順</SelectItem>
          <SelectItem value="def_desc">防御力が高い順</SelectItem>
          <SelectItem value="rank_desc">ランクが高い順</SelectItem>
          <SelectItem value="cost_asc">コストが低い順</SelectItem>
          <SelectItem value="cost_desc">コストが高い順</SelectItem>
          <SelectItem value="plus_desc">{plusDescLabel}</SelectItem>
        </SelectContent>
      </Select>

      {/* Only In Deck toggle */}
      {showDeckOnlyToggle && (
        <button
          type="button"
          onClick={() => update({ onlyInDeck: !value.onlyInDeck })}
          className={`col-span-2 h-8 w-full border px-3 font-mono text-xs font-bold transition-colors sm:w-auto ${
            value.onlyInDeck
              ? "border-[#4EB887] bg-[#173629] text-[#6EE7B7]"
              : "border-[#3A332A] bg-[#141218] text-[#A89F8E] hover:border-[#8A7348] hover:text-[#ECE6D8]"
          }`}
        >
          {value.onlyInDeck ? "辞書INのみ: ON" : "辞書INのみ"}
        </button>
      )}
    </div>
  );
}
