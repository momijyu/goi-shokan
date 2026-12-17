import type { Attribute, EnemyDef, EnemyGimmickType } from "@/types/game";

export interface StageDef {
  id: string;
  name: string;
  subtitle: string;
  recommendedPower: string;
  totalFloors: number;
  baseHpScale: number;
  earlyHalfHpFloors?: number;
  enemies: EnemyDef[];
  boss: EnemyDef;
}

export const STAGES: StageDef[] = [
  {
    id: "stage_1",
    name: "第一層：口癖の沼地",
    subtitle: "曖昧な言葉が漂う入門迷宮。基礎を固めて抜け出せ。",
    recommendedPower: "初級（初期デッキ可）",
    totalFloors: 5,
    baseHpScale: 1,
    enemies: [
      {
        id: "slime_yabai",
        name: "濁音スライム",
        title: "思考停止の塊",
        spriteId: "slime",
        attribute: "emotion",
        maxHp: 110,
        pattern: [
          { type: "attack", value: 7, label: "体当たり 7" },
          { type: "curse_f", value: 1, label: "口癖混入（不+1）" },
          { type: "attack", value: 9, label: "暴言飛沫 9" },
        ],
      },
      {
        id: "wisp_filler",
        name: "接続の亡霊",
        title: "話が噛み合わない霊",
        spriteId: "wisp",
        attribute: "sense",
        maxHp: 140,
        gimmickType: "heavy_dampen",
        gimmickDesc: "重圧耐性：コスト2以上の単発攻撃は威力40%軽減（コスト0〜1は等倍）",
        pattern: [
          { type: "attack", value: 8, label: "曖昧斬り 8" },
          { type: "defend", value: 12, label: "煙幕防御 +12" },
          { type: "heavy_attack", value: 12, label: "堂々巡り 12" },
        ],
      },
      {
        id: "oni_slang",
        name: "俗語の小鬼",
        title: "流行語の暴走体",
        spriteId: "oni",
        attribute: "emotion",
        maxHp: 190,
        isElite: true,
        gimmickType: "curse_aura",
        gimmickDesc: "口癖汚染：開戦時、捨札に『不』を1枚混ぜる",
        pattern: [
          { type: "curse_f", value: 1, label: "スラング感染（不+1）" },
          { type: "heavy_attack", value: 14, label: "感情暴走 14" },
          { type: "buff", value: 3, label: "勢い上昇 ATK+3" },
        ],
      },
    ],
    boss: {
      id: "boss_diary",
      name: "白紙の日記魔人",
      title: "第一層守護者",
      spriteId: "golem",
      attribute: "matter",
      maxHp: 550,
      isBoss: true,
      gimmickType: "combo_armor",
      gimmickDesc: "連撃障壁：1ターン3枚目までの攻撃を35%軽減。4枚目以降は防御が崩れ1.4倍通る",
      pattern: [
        { type: "attack", value: 11, label: "凡庸な一撃 11" },
        { type: "defend", value: 20, label: "先延ばしの壁 +20" },
        { type: "curse_f", value: 2, label: "三日坊主（不+2）" },
        { type: "heavy_attack", value: 18, label: "白紙の重圧 18" },
      ],
    },
  },
  {
    id: "stage_2",
    name: "第二層：論理の城塞",
    subtitle: "硬直した定型文と鉄壁の盾が待ち受ける中級迷宮。",
    recommendedPower: "中級（遺物の連携推奨）",
    totalFloors: 6,
    baseHpScale: 2.2,
    enemies: [
      {
        id: "knight_bureau",
        name: "定型文の騎士",
        title: "前例踏襲の番人",
        spriteId: "knight",
        attribute: "logic",
        maxHp: 480,
        gimmickType: "combo_armor",
        gimmickDesc: "連撃障壁：1ターン3枚目までの攻撃を35%軽減。4枚目以降は1.4倍",
        pattern: [
          { type: "defend", value: 30, label: "形式主義の盾 +30" },
          { type: "attack", value: 14, label: "規律の一閃 14" },
          { type: "heavy_attack", value: 20, label: "冷徹な却下 20" },
        ],
      },
      {
        id: "golem_jargon",
        name: "難語ゴーレム",
        title: "過積載の怪文書",
        spriteId: "golem",
        attribute: "matter",
        maxHp: 720,
        isElite: true,
        gimmickType: "heavy_dampen",
        gimmickDesc: "難語吸収：コスト2以上の攻撃を40%軽減。軽量な『常』連撃が有効",
        pattern: [
          { type: "buff", value: 4, label: "抽象化 ATK+4" },
          { type: "attack", value: 18, label: "難解連打 18" },
          { type: "shield_shred", value: 24, label: "砕盾の概念圧 24" },
        ],
      },
      {
        id: "tengu_sense",
        name: "修辞の天狗",
        title: "言葉の剣豪",
        spriteId: "tengu",
        attribute: "sense",
        maxHp: 580,
        pattern: [
          { type: "attack", value: 15, label: "烈風句 15" },
          { type: "curse_f", value: 1, label: "言葉詰まり（不+1）" },
          { type: "heavy_attack", value: 20, label: "修辞連撃 20" },
        ],
      },
    ],
    boss: {
      id: "boss_fortress",
      name: "堅牢なる論理要塞",
      title: "第二層守護者",
      spriteId: "dragon",
      attribute: "logic",
      maxHp: 3200,
      isBoss: true,
      gimmickType: "combo_armor",
      gimmickDesc: "絶対連撃壁：1ターン3枚目まで35%軽減。4枚目以降の連撃で打ち砕け",
      pattern: [
        { type: "defend", value: 65, label: "絶対論理障壁 +65" },
        { type: "attack", value: 18, label: "論破の光弾 18" },
        { type: "buff", value: 6, label: "体系構築 ATK+6" },
        { type: "heavy_attack", value: 28, label: "完全帰結砲 28" },
      ],
    },
  },
  {
    id: "stage_3",
    name: "第三層：文豪の深淵",
    subtitle: "底知れぬ耐久を誇る異界の言葉たち。研ぎ澄ました乗算の極致で貫け。",
    recommendedPower: "上級（乗算・連鎖の備え推奨）",
    totalFloors: 7,
    baseHpScale: 6,
    enemies: [
      {
        id: "phantom_ink",
        name: "墨染めの亡霊",
        title: "推敲されし怨念",
        spriteId: "wisp",
        attribute: "sense",
        maxHp: 2400,
        gimmickType: "heavy_dampen",
        gimmickDesc: "重圧耐性：コスト2以上の攻撃を40%軽減",
        pattern: [
          { type: "attack", value: 18, label: "墨飛沫 18" },
          { type: "curse_f", value: 2, label: "誤字呪詛（不+2）" },
          { type: "heavy_attack", value: 28, label: "抹消の刃 28" },
        ],
      },
      {
        id: "dragon_syntax",
        name: "文脈竜・キメラ",
        title: "四属性の融合獣",
        spriteId: "dragon",
        attribute: "emotion",
        maxHp: 4800,
        isElite: true,
        gimmickType: "curse_aura",
        gimmickDesc: "口癖汚染：開戦時、捨札に『不』を1枚混ぜる",
        pattern: [
          { type: "buff", value: 8, label: "龍脈覚醒 ATK+8" },
          { type: "heavy_attack", value: 28, label: "激昂の咆哮 28" },
          { type: "shield_shred", value: 34, label: "龍爪の砕盾撃 34" },
        ],
      },
    ],
    boss: {
      id: "boss_bungo",
      name: "深淵の言霊神",
      title: "最終守護者",
      spriteId: "overlord",
      attribute: "logic",
      maxHp: 32000,
      isBoss: true,
      gimmickType: "combo_armor",
      gimmickDesc: "深淵障壁：1ターン3枚目まで35%軽減。軽量カードの連打から大技へ繋げ",
      pattern: [
        { type: "defend", value: 180, label: "森羅万象の盾 +180" },
        { type: "attack", value: 24, label: "神罰の句 24" },
        { type: "curse_f", value: 2, label: "沈黙の呪い（不+2）" },
        { type: "heavy_attack", value: 38, label: "天地開闢 38" },
      ],
    },
  },
];

export const SPECIAL_STAGES: StageDef[] = [
  {
    id: "stage_random",
    name: "混沌の無作為迷宮",
    subtitle: "マイ辞書不使用。毎回ランダム選出される即席デッキで戦う純粋ローグライク。",
    recommendedPower: "中級",
    totalFloors: STAGES[1].totalFloors,
    baseHpScale: STAGES[1].baseHpScale,
    earlyHalfHpFloors: 2,
    enemies: STAGES[1].enemies,
    boss: STAGES[1].boss,
  },
  {
    id: "stage_impromptu",
    name: "一文即興の迷宮",
    subtitle: "入力した1つの文章から生まれた語彙だけで挑む限定戦。",
    recommendedPower: "中級",
    totalFloors: STAGES[1].totalFloors,
    baseHpScale: STAGES[1].baseHpScale,
    earlyHalfHpFloors: 2,
    enemies: STAGES[1].enemies,
    boss: STAGES[1].boss,
  },
];

export function getStageDef(stageId: string): StageDef {
  return (
    STAGES.find((s) => s.id === stageId) ??
    SPECIAL_STAGES.find((s) => s.id === stageId) ??
    STAGES[0]
  );
}

const ENDLESS_SPRITES = ["slime", "wisp", "oni", "knight", "golem", "tengu", "dragon", "overlord"];
const ENDLESS_ATTRS: Attribute[] = ["logic", "emotion", "sense", "matter"];

/**
 * Generates an enemy for Endless (無間) floors above the stage boss.
 * HP scales exponentially so blue-sky builds can keep pushing limits.
 */
export function generateEndlessEnemy(floor: number, baseHp: number, rng: () => number): EnemyDef {
  const endlessDepth = Math.max(1, floor);
  const spriteId = ENDLESS_SPRITES[Math.floor(rng() * ENDLESS_SPRITES.length)];
  const attribute = ENDLESS_ATTRS[Math.floor(rng() * ENDLESS_ATTRS.length)];

  // Smooth Endless entry (first 4 depths ramp gently ×1.55 from stage boss HP),
  // then accelerate through mid (×2.65) and deep Endless (×8.5) so deep runs still reach 京〜無量大数.
  const anchor = Math.max(baseHp, 500);
  const introDepth = Math.min(4, endlessDepth);
  const midDepth = Math.max(0, Math.min(39, endlessDepth - 4));
  const deepDepth = Math.max(0, endlessDepth - 43);
  const rawHp =
    anchor *
    Math.pow(1.55, introDepth) *
    Math.pow(2.65, midDepth) *
    Math.pow(8.5, deepDepth);
  const hp = Number.isFinite(rawHp) ? Math.min(1e300, Math.floor(rawHp)) : 1e300;
  const atkScale = Math.min(
    1e12,
    Math.floor(24 * Math.pow(1.075, endlessDepth))
  );
  const isBoss = endlessDepth % 3 === 0;
  const bossGimmick: EnemyGimmickType =
    endlessDepth % 6 === 3 ? "repeat_resist" : "combo_armor";

  return {
    id: `endless_${endlessDepth}_${spriteId}`,
    name: isBoss ? `無間の主` : `深淵の言葉`,
    title: `無間 ${endlessDepth}層目`,
    spriteId: isBoss ? "overlord" : spriteId,
    attribute,
    maxHp: hp,
    isBoss,
    gimmickType: isBoss
      ? bossGimmick
      : endlessDepth % 3 === 1
        ? "heavy_dampen"
        : undefined,
    gimmickDesc: isBoss
      ? bossGimmick === "repeat_resist"
        ? "同語耐性：同じ語彙で連続攻撃すると軽減（2連続45%減・3連続75%減）。別のカードを挟むと解除"
        : "無間障壁：1ターン3枚目まで35%軽減。手数と乗算を重ねて貫け"
      : endlessDepth % 3 === 1
        ? "重圧耐性：コスト2以上の攻撃を40%軽減"
        : undefined,
    pattern: [
      { type: "attack", value: atkScale, label: `深淵撃 ${atkScale}` },
      { type: "defend", value: Math.min(1e298, Math.floor(hp * 0.015)), label: `虚無障壁` },
      { type: "curse_f", value: isBoss ? 2 : 1, label: `侵食（不+${isBoss ? 2 : 1}）` },
      { type: "heavy_attack", value: Math.floor(atkScale * 1.4), label: `崩壊の一太刀 ${Math.floor(atkScale * 1.4)}` },
    ],
  };
}
