/**
 * Curated 10-word pilot definitions for the Dungeon Reward Screen (#72 / #73).
 * Each entry provides a single concise meaning specifically framed to connect
 * directly with the card's combat skill without cluttering the reward card.
 * Full multi-sense WordNet/Wiktionary glosses remain in WordDetailDialog.
 */
export const PILOT_REWARD_MEANINGS: Record<string, string> = {
  傀儡: "糸などで操る人形。",
  諸刃: "刀身の両側に刃があること。自分も傷つく危険のたとえ。",
  生贄: "神や祈りのために命や大切なものを差し出すこと。",
  起死回生: "絶望的な状態から一気に立て直すこと。",
  一刀両断: "ひと振りの太刀でためらわず真っ二つに斬り伏せること。",
  画竜点睛: "最後に大切なひと手間を加えて全体を完成させること。",
  齟齬: "歯車がかみ合わず、計画や意見が食い違うこと。",
  万華鏡: "のぞくたびに多彩な模様が次々と変化して見える筒。",
  堅忍: "どんな苦難にも心を固く保ってじっと耐え忍ぶこと。",
  乾坤一擲: "運命を懸けてただ一度の大勝負に出ること。",
};

export function getPilotRewardMeaning(term: string): string | null {
  return PILOT_REWARD_MEANINGS[term] ?? null;
}
