"use client";

import { getTodayJstDateKey } from "@/lib/bignum";
import { getValidationCatalog } from "@/lib/rankingCatalog";
import {
  detectSuspiciousRun,
  validateRunConsistency,
  type RunProofSummary,
} from "@/lib/rankingValidation";
import type { RunHistoryEntry } from "@/types/game";

export const GAME_RANKING_VERSION = "1.0.0";

export type RankingGenre = "all" | "standard" | "daily" | "random" | "impromptu";

export const RANKING_GENRE_META: {
  id: RankingGenre;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: "all",
    label: "全体（全ルール）",
    shortLabel: "全体",
    description: "すべての迷宮・ルールを通じた総合トップ記録",
  },
  {
    id: "standard",
    label: "通常迷宮",
    shortLabel: "通常",
    description: "マイ辞書で挑む第一〜三層（日替わり除く）",
  },
  {
    id: "daily",
    label: "日替わり迷宮",
    shortLabel: "日替わり",
    description: "毎日同一シードで競う特別迷宮",
  },
  {
    id: "random",
    label: "混沌の無作為迷宮",
    shortLabel: "無作為",
    description: "マイ辞書不使用のランダム即席構築",
  },
  {
    id: "impromptu",
    label: "一文即興の迷宮",
    shortLabel: "一文即興",
    description: "1つの文章から生まれた語彙のみの限定戦",
  },
];

export function getRunRankingGenre(entry: {
  stageId: string;
  isDaily: boolean;
}): Exclude<RankingGenre, "all"> {
  if (entry.isDaily) return "daily";
  if (entry.stageId === "stage_random") return "random";
  if (entry.stageId === "stage_impromptu") return "impromptu";
  return "standard";
}

export interface RankingEntry {
  id: string;
  runId: string;
  playerName: string;
  stageId: string;
  stageName: string;
  isDaily: boolean;
  dailyDate: string | null;
  cleared: boolean;
  reachedFloor: number;
  maxDamage: number;
  relicIds: string[];
  gameVersion: string;
  createdAt: string;
}

interface RawRankingRow {
  id: string;
  run_id: string;
  player_name: string;
  stage_id: string;
  stage_name: string;
  is_daily: boolean;
  daily_date: string | null;
  cleared: boolean;
  reached_floor: number;
  is_inf: boolean;
  max_damage: number;
  relic_ids: string[] | null;
  game_version?: string | null;
  created_at: string;
}

const MAX_FINITE_DB_DAMAGE = 1.79e308;

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

function buildSupabaseHeaders(
  key: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    ...extra,
  };
  // Only legacy JWT anon keys go in Authorization Bearer; sb_publishable_* keys must use apikey only.
  if (!key.startsWith("sb_publishable_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export function isRankingConfigured(): boolean {
  return Boolean(getSupabaseConfig());
}

export interface SubmitRankingInput {
  runId: string;
  playerName: string;
  stageId: string;
  stageName: string;
  isDaily: boolean;
  dailyDate?: string | null;
  cleared: boolean;
  reachedFloor: number;
  maxDamage: number;
  relicIds: string[];
  gameVersion?: string;
  runProof?: RunProofSummary;
}

function isMissingAntiCheatColumnError(status: number, body: string): boolean {
  if (status !== 400 && status !== 404) return false;
  return (
    body.includes("is_flagged") ||
    body.includes("suspect_reason") ||
    body.includes("run_proof")
  );
}

async function formatSupabaseHttpError(
  res: Response,
  stageId?: string,
  preReadBody?: string
): Promise<string> {
  if (res.status === 400) {
    try {
      const body = preReadBody ?? (await res.text());
      if (body.includes("game_version")) {
        return "HTTP 400（Supabase側のバージョン列マイグレーション未適用）";
      }
      if (
        body.includes("cleared") ||
        body.includes("daily_date") ||
        body.includes("run_id") ||
        body.includes("relic")
      ) {
        return "HTTP 400（記録データの整合性チェックで拒否されました）";
      }
    } catch {
      // Ignore response read failure and fall back below
    }
    if (stageId === "stage_random" || stageId === "stage_impromptu") {
      return "HTTP 400（Supabase側の特殊迷宮制約マイグレーション未適用）";
    }
  }
  return `HTTP ${res.status}`;
}

export async function submitRankingScore(
  input: SubmitRankingInput
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, error: "Supabase未設定" };
  if (!(input.maxDamage > 0) && !Number.isFinite(input.maxDamage)) {
    return { ok: false, error: "記録対象外" };
  }
  if (input.maxDamage <= 0) {
    return { ok: false, error: "ダメージ記録なし" };
  }

  const catalog = getValidationCatalog();
  const consistency = validateRunConsistency(input, catalog);
  if (!consistency.ok) {
    return { ok: false, error: `送信拒否（${consistency.message}）` };
  }

  const trimmedName = input.playerName.trim().slice(0, 16) || "名無しの召喚士";
  const isInf = !Number.isFinite(input.maxDamage) && input.maxDamage > 0;
  const numericDamage = isInf
    ? MAX_FINITE_DB_DAMAGE
    : Math.min(MAX_FINITE_DB_DAMAGE, Math.max(0, Math.floor(input.maxDamage)));
  const suspect = detectSuspiciousRun(input, input.runProof);

  const legacyPayload = {
    run_id: input.runId.trim(),
    player_name: trimmedName,
    stage_id: input.stageId,
    stage_name: input.stageName.slice(0, 40),
    is_daily: Boolean(input.isDaily),
    daily_date: input.isDaily ? input.dailyDate ?? getTodayJstDateKey() : null,
    cleared: Boolean(input.cleared),
    reached_floor: Math.max(1, Math.min(9999, Math.floor(input.reachedFloor))),
    is_inf: isInf,
    max_damage: numericDamage,
    relic_ids: input.relicIds.slice(0, 100),
    game_version: input.gameVersion?.trim() || GAME_RANKING_VERSION,
  };

  const extendedPayload = {
    ...legacyPayload,
    is_flagged: suspect.isFlagged,
    suspect_reason: suspect.reasons.length > 0 ? suspect.reasons.join(",") : null,
    run_proof: input.runProof ?? {},
  };

  try {
    const endpoint = `${cfg.url}/rest/v1/rankings?on_conflict=run_id`;
    const headers = buildSupabaseHeaders(cfg.key, {
      Prefer: "return=minimal,resolution=ignore-duplicates",
    });

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(extendedPayload),
    });
    if (res.ok) return { ok: true };

    const errBody = await res.text().catch(() => "");
    if (isMissingAntiCheatColumnError(res.status, errBody)) {
      const retry = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(legacyPayload),
      });
      if (retry.ok) return { ok: true };
      return {
        ok: false,
        error: await formatSupabaseHttpError(retry, input.stageId),
      };
    }

    return {
      ok: false,
      error: await formatSupabaseHttpError(res, input.stageId, errBody),
    };
  } catch {
    return { ok: false, error: "通信エラー" };
  }
}

export function getHistoryDailyDate(
  h: Pick<RunHistoryEntry, "createdAt" | "dailyDate">
): string {
  return h.dailyDate ?? getTodayJstDateKey(new Date(h.createdAt));
}

export function getRunRankingBucketKey(
  h: Pick<RunHistoryEntry, "stageId" | "isDaily" | "createdAt" | "dailyDate">
): string {
  const genre = getRunRankingGenre(h);
  return genre === "daily"
    ? `daily_${getHistoryDailyDate(h)}`
    : `${genre}_${h.stageId}`;
}

export async function submitGenreBestRecords(
  histories: RunHistoryEntry[],
  playerName: string
): Promise<{
  submittedCount: number;
  failedCount: number;
  firstError?: string;
}> {
  const bestByBucket = new Map<string, RunHistoryEntry>();
  for (const h of histories) {
    if (h.maxDamage <= 0) continue;
    const bucketKey = getRunRankingBucketKey(h);
    const prev = bestByBucket.get(bucketKey);
    if (!prev || h.maxDamage > prev.maxDamage) {
      bestByBucket.set(bucketKey, h);
    }
  }

  const targets = Array.from(bestByBucket.values());
  if (targets.length === 0) {
    return { submittedCount: 0, failedCount: 0 };
  }

  const results = await Promise.all(
    targets.map((h) =>
      submitRankingScore({
        runId: h.id,
        playerName,
        stageId: h.stageId,
        stageName: h.stageName,
        isDaily: h.isDaily,
        dailyDate: h.isDaily ? getHistoryDailyDate(h) : null,
        cleared: h.cleared,
        reachedFloor: h.reachedFloor,
        maxDamage: h.maxDamage,
        relicIds: h.relicIds,
      })
    )
  );

  let submittedCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;
  for (const r of results) {
    if (r.ok) submittedCount += 1;
    else {
      failedCount += 1;
      if (!firstError && r.error) firstError = r.error;
    }
  }
  return { submittedCount, failedCount, firstError };
}

export async function fetchRankings(options?: {
  genre?: RankingGenre;
  dailyScope?: "today" | "all";
  dailyDate?: string;
  stageId?: string;
  version?: string | "all";
  limit?: number;
}): Promise<{ entries: RankingEntry[]; error?: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { entries: [], error: "Supabase未設定" };

  const buildFetchParams = (filterFlagged: boolean) => {
    const params = new URLSearchParams({
      select:
        "id,run_id,player_name,stage_id,stage_name,is_daily,daily_date,cleared,reached_floor,is_inf,max_damage,relic_ids,game_version,created_at",
      order: "is_inf.desc,max_damage.desc,reached_floor.desc,created_at.asc",
      limit: String(options?.limit ?? 50),
    });

    if (filterFlagged) {
      params.append("is_flagged", "eq.false");
    }

    const versionFilter = options?.version ?? GAME_RANKING_VERSION;
    if (versionFilter !== "all") {
      params.append("game_version", `eq.${versionFilter}`);
    }

    const genre = options?.genre ?? "all";
    if (genre === "daily") {
      params.append("is_daily", "eq.true");
      if (options?.dailyScope !== "all") {
        params.append("daily_date", `eq.${options?.dailyDate ?? getTodayJstDateKey()}`);
      }
    } else if (genre === "random") {
      params.append("is_daily", "eq.false");
      params.append("stage_id", "eq.stage_random");
    } else if (genre === "impromptu") {
      params.append("is_daily", "eq.false");
      params.append("stage_id", "eq.stage_impromptu");
    } else if (genre === "standard") {
      params.append("is_daily", "eq.false");
      if (options?.stageId && options.stageId !== "all") {
        params.append("stage_id", `eq.${options.stageId}`);
      } else {
        params.append("stage_id", "in.(stage_1,stage_2,stage_3)");
      }
    } else if (options?.stageId && options.stageId !== "all") {
      params.append("stage_id", `eq.${options.stageId}`);
    }
    return params;
  };

  try {
    let res = await fetch(
      `${cfg.url}/rest/v1/rankings?${buildFetchParams(true).toString()}`,
      {
        method: "GET",
        headers: buildSupabaseHeaders(cfg.key),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      if (isMissingAntiCheatColumnError(res.status, errBody)) {
        res = await fetch(
          `${cfg.url}/rest/v1/rankings?${buildFetchParams(false).toString()}`,
          {
            method: "GET",
            headers: buildSupabaseHeaders(cfg.key),
            cache: "no-store",
          }
        );
      } else {
        return {
          entries: [],
          error: await formatSupabaseHttpError(res, undefined, errBody),
        };
      }
    }
    if (!res.ok) {
      return { entries: [], error: await formatSupabaseHttpError(res) };
    }
    const rows = (await res.json()) as RawRankingRow[];
    const catalog = getValidationCatalog();
    const entries: RankingEntry[] = [];
    for (const row of rows) {
      const relicIds = Array.isArray(row.relic_ids) ? row.relic_ids : [];
      const maxDamage = row.is_inf ? Infinity : row.max_damage;
      const consistency = validateRunConsistency(
        {
          runId: row.run_id,
          playerName: row.player_name,
          stageId: row.stage_id,
          stageName: row.stage_name,
          isDaily: row.is_daily,
          dailyDate: row.daily_date,
          cleared: row.cleared,
          reachedFloor: row.reached_floor,
          maxDamage,
          relicIds,
          gameVersion: row.game_version ?? undefined,
        },
        catalog
      );
      if (!consistency.ok) continue;
      if (detectSuspiciousRun({ reachedFloor: row.reached_floor, maxDamage, relicIds, cleared: row.cleared }).isFlagged) {
        continue;
      }
      entries.push({
        id: row.id,
        runId: row.run_id,
        playerName: row.player_name,
        stageId: row.stage_id,
        stageName: row.stage_name,
        isDaily: row.is_daily,
        dailyDate: row.daily_date,
        cleared: row.cleared,
        reachedFloor: row.reached_floor,
        maxDamage,
        relicIds,
        gameVersion: row.game_version ?? "legacy",
        createdAt: row.created_at,
      });
    }
    return { entries };
  } catch {
    return { entries: [], error: "通信エラー" };
  }
}
